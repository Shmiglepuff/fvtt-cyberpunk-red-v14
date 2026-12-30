import { assigned } from "./c93/profiles.js";
import { ledgerChange } from "../actor/blocks/actor-ledger.js";
import { roleKey } from "../gm-console/core/downtime.js";
import { esc, serial } from "../ops/core.js";
import { injuries } from "./data.js";
import {
  sys,
  installed,
  card,
  requireThat as ok,
  number,
  now,
  day,
  hp,
  stat,
  round,
  state,
  key,
  skill,
  price,
  gear,
  choke,
  free,
  critical,
  grip,
  movement,
} from "./rules.js";
export const lock = (work) => serial("six-actions", work);
export const ask = (title, msg) =>
  foundry.applications.api.DialogV2.confirm({
    window: { title },
    content: `<p>${esc(msg)}</p>`,
    rejectClose: false,
  });
export const die = async (formula) =>
  (await new foundry.dice.Roll(formula).evaluate()).total;
export const role = (a, k) => a.itemTypes.role?.find((i) => roleKey(i) === k);
export const rank = (a, k) => Number(role(a, k)?.system.rank ?? 0);
export const put = (a, x, patch = {}) =>
  a.update({
    ...patch,
    ...Object.fromEntries(Object.entries(x).map(([k, v]) => [key(k), v])),
  });
export const HP = "system.derivedStats.hp.value";
export function pay(a, n, title, prop = "wealth") {
  ok(a.system[prop].value >= n, "Недостаточно средств или очков");
  return ledgerChange(a, prop, -n, title);
}
export async function level(a, id, to, expected) {
  const i = a.items.get(id),
    hist = state(a).xp ?? [];
  ok(i, "Карточка удалена");
  const r = i.type === "role",
    prop = r ? "rank" : "level",
    before = i.system[prop],
    cost = price(i, to);
  ok(before === expected, "Уровень изменился. Обновите расчёт");
  if (r && !before)
    ok(
      !a.itemTypes.role.some((t) => t.system.rank > 0 && t.system.rank < 4),
      "Сначала поднимите текущую роль до 4",
    );
  const patch = pay(a, cost, i.name + " → " + to, "improvementPoints");
  await put(
    a,
    {
      xp: [
        {
          id,
          name: i.name,
          before,
          to,
          cost,
          balance: a.system.improvementPoints.value - cost,
          prop,
        },
        ...hist,
      ].slice(0, 40),
    },
    { ...patch, items: [{ _id: id, ["system." + prop]: to }] },
  );
  return `${i.name} • ${before} → ${to} • списано ${cost} ОР`;
}
export async function refund(a) {
  const [x, ...tail] = state(a).xp ?? [],
    i = a.items.get(x?.id);
  ok(
    i &&
      i.system[x.prop] === x.to &&
      a.system.improvementPoints.value === x.balance,
    "После покупки данные изменились. Проверьте журнал",
  );
  if (x.prop === "rank")
    ok(
      !i.system.abilities?.some((b) => b.rank > 0),
      "Сначала освободите распределённые очки",
    );
  await put(
    a,
    { xp: tail },
    {
      ...ledgerChange(a, "improvementPoints", x.cost, "Отмена • " + i.name),
      items: [{ _id: i.id, ["system." + x.prop]: x.before }],
    },
  );
  return `Возвращено ${x.cost} ОР`;
}
export async function check(a, name, attribute, bonus = 0) {
  const i = skill(a, name);
  let base = stat(a, attribute) + Number(i?.system.level ?? 0);
  if (i?.createRoll) {
    const r = await i.createRoll("skill", a);
    if (r?.totalMods) base += r.totalMods();
    if (r?.spendCorgo) {
      const result = base + bonus + (await die("1d10red"));
      await r.spendCorgo();
      return result;
    }
  }
  return base + bonus + (await die("1d10red"));
}
export function medicine(a, surgery = false) {
  const list = role(a, "medtech")?.system.abilities ?? [];
  const v = (n) => Number(list.find((b) => b.name === n)?.rank ?? 0);
  const calc = surgery
    ? v("Surgery") * 2
    : v("Medical Tech (Cryosystem Operation)") +
      v("Medical Tech (Pharmaceuticals)");
  return Math.max(calc, v(surgery ? "Surgery Skill" : "Medical Tech Skill"));
}
export const clock = () =>
  game.combat?.started
    ? round() + "/" + (game.combat.combatant?.id ?? game.combat.turn)
    : null;
export function ready(a) {
  const x = state(a);
  ok(!x.ko && !x.skip, "Персонаж без сознания или пропускает действие");
  ok(!clock() || x.act !== clock(), "Действие в этот ход уже потрачено");
  if (game.combat?.started && game.combat.combatant?.actor)
    ok(game.combat.combatant.actor.uuid === a.uuid, "Дождитесь своего хода");
}
const tokens = (a) =>
  a.isToken ? [a.token] : (a.getActiveTokens?.(false, true) ?? []);
export function token(a) {
  const list = tokens(a);
  return list.find((t) => t.object?.controlled) ?? list[0];
}
export function distance(t, u) {
  if (!t || !u) return null;
  ok(t.parent?.id === u.parent?.id, "Цель на другой сцене");
  const g = t.parent.grid,
    dx = Math.max(
      0,
      Math.abs(t.x - u.x + ((t.width - u.width) * g.size) / 2) / g.size -
        (t.width + u.width) / 2 +
        1,
    ),
    dy = Math.max(
      0,
      Math.abs(t.y - u.y + ((t.height - u.height) * g.size) / 2) / g.size -
        (t.height + u.height) / 2 +
        1,
    );
  return Math.max(dx, dy) * g.distance;
}
export async function status(a, k, on) {
  if (CONFIG.statusEffects.some((e) => e.id === k) && a.statuses?.has(k) !== on)
    await a.toggleStatusEffect(k, { active: on });
}
export async function paired(a) {
  const h = state(a).hold;
  if (!h) return null;
  const b = await fromUuid(h.peer);
  return b && state(b).hold?.peer === a.uuid ? b : null;
}
async function pair(a, b, x, y) {
  const before = state(a).hold ?? null,
    act = state(a).act ?? null;
  await put(a, x);
  try {
    await put(b, y);
  } catch (e) {
    await put(a, { hold: before, act });
    throw e;
  }
}
export async function fight(a, b, mode, arg = 0) {
  const x = state(a),
    h = x.hold,
    c = clock();
  if (
    mode === "stand" ||
    mode === "skip" ||
    mode === "wake" ||
    mode === "clear"
  ) {
    if (mode === "stand") {
      ready(a);
      ok(x.prone, "Персонаж уже стоит");
      await put(a, { act: c, prone: false });
      await status(a, "prone", false);
      return "Персонаж встал";
    }
    if (mode === "wake") {
      ok(game.user.isGM, "Только ведущий");
      await put(a, { ko: false, wakeAt: null });
      await status(a, "unconscious", false);
      return "В сознании";
    }
    if (mode === "clear") {
      ok(x.skipMove, "Нет ограничения движения");
      await put(a, { skipMove: false });
      return "Перемещение пропущено";
    }
    ok(x.skip, "Нет пропуска хода");
    await put(a, { skip: Math.max(0, Number(x.skip) - 1), act: c });
    return "Действие пропущено";
  }
  if (mode === "grab" || mode === "wire" || mode === "rescue") {
    ready(a);
    ok(b && a.uuid !== b.uuid && !h, "Выберите другую свободную цель");
    const t = token(a),
      u = token(b),
      d = distance(t, u);
    if (t && u && mode !== "rescue")
      ok(u.width <= t.width && u.height <= t.height, "Цель крупнее атакующего");
    ok(d === null || d <= (mode === "wire" ? 6 : 2), "Цель вне досягаемости");
    ok(mode !== "wire" || gear(a, 121), "Нужен усилитель моноструны");
    ok(free(a) > 0, "Освободите руку");
    const rescue = mode === "rescue",
      foe = rescue ? await paired(b) : b;
    ok(
      rescue ? foe && state(foe).hold.lead : !state(b).hold,
      "Проверьте, кто удерживает цель",
    );
    const l = await check(a, "Brawling", "dex"),
      r = await check(foe, "Brawling", "dex"),
      line = `Драка • ${l} против ${r}`;
    if (l <= r) {
      await put(a, { act: c });
      return line + " • неудача";
    }
    if (rescue) {
      await pair(b, foe, { hold: null }, { hold: null });
      await put(a, { act: c });
      return line + " • цель спасена";
    }
    await pair(
      a,
      b,
      {
        act: c,
        hold: {
          peer: b.uuid,
          lead: true,
          token: t?.uuid ?? null,
          wire: mode === "wire",
        },
      },
      { hold: { peer: a.uuid, lead: false, token: u?.uuid ?? null } },
    );
    return line + " • захват • обоим −2";
  }
  const target = await paired(a);
  if (!target) {
    if (h) await put(a, { hold: null });
    return "Захват уже завершён";
  }
  if (mode === "release" && h.lead) {
    if (h.corpse) ready(a);
    await pair(
      a,
      target,
      { hold: null, ...(h.corpse ? { act: c } : {}) },
      { hold: null },
    );
    return "Захват снят";
  }
  if (mode !== "intercept") ready(a);
  if (mode === "escape" && !h.lead) {
    const l = await check(a, "Brawling", "dex"),
      r = await check(target, "Brawling", "dex");
    if (l > r) await pair(a, target, { hold: null, act: c }, { hold: null });
    else await put(a, { act: c });
    return `${l} против ${r} • ${l > r ? "освобождение" : "захват сохраняется"}`;
  }
  ok(h.lead, "Удерживает другой персонаж");
  const y = state(target),
    body = stat(a, "body"),
    health = hp(target).value;
  if (h.wire)
    ok(
      (distance(token(a), token(target)) ?? 0) <= 2,
      "Сначала приблизьтесь на 2 м",
    );
  if (mode === "shield") {
    ok(!h.shield, "Цель уже прикрывает вас");
    await pair(
      a,
      target,
      { hold: { ...h, shield: true }, act: c },
      { hold: { ...y.hold, shield: true } },
    );
    return "Живой щит • корпус прикрыт от видимых выстрелов";
  }
  if (mode === "intercept") {
    ok(h.shield, "Сначала поднимите щит");
    const damage = number(arg, 1, 999);
    if (h.corpse || target.statuses?.has("dead")) {
      const rest = Math.max(0, (h.corpse ?? stat(target, "body")) - damage);
      await pair(
        a,
        target,
        { hold: rest ? { ...h, corpse: rest } : null },
        { hold: rest ? y.hold : null },
      );
      return "Прочность щита • " + rest;
    }
    await target._applyDamage(damage, 0, "body", 1, "basic", 0, 0, true, {
      useShield: false,
    });
    return `${target.name} • ${health} → ${hp(target).value} ПЗ`;
  }
  if (mode === "throw") {
    await pair(a, target, { hold: null, act: c }, { hold: null, prone: true });
    await target.update({ [HP]: Math.max(0, health - body) });
    await status(target, "prone", true);
    return `Бросок • −${body} ПЗ без брони • цель сбита с ног`;
  }
  ok(mode === "choke" && health > 0, "Нельзя душить эту цель");
  const n = game.combat?.round ?? 0,
    streak =
      (h.battle === (game.combat?.id ?? null) && (!c || h.last === n - 1)
        ? (h.streak ?? 0)
        : 0) + 1;
  const result = choke(health, body, streak);
  await put(a, {
    act: c,
    hold: { ...h, last: n, battle: game.combat?.id ?? null, streak },
  });
  await put(target, { ko: result.out }, { [HP]: result.value });
  if (result.out) await status(target, "unconscious", true);
  return `Удушение ${streak}/3 • ${health} → ${result.value} ПЗ${result.out ? " • без сознания" : ""}`;
}
export async function trauma(a, i) {
  const n = injuries[critical(i)]?.name;
  if (!n) return;
  const x = state(a);
  if (n === "Spinal Injury") await put(a, { skip: 1 });
  if (/Broken Arm|Dismembered (Hand|Arm)/.test(n)) {
    let deficit = -free(a);
    const items = [];
    for (const item of a.items
      .filter((v) => grip(v) > 0)
      .sort((j, k) => grip(k) - grip(j))) {
      if (deficit <= 0) break;
      deficit -= grip(item);
      items.push({
        _id: item.id,
        "system.equipped": "owned",
        ...(assigned(a, 7, item)
          ? { ["flags." + sys + ".sixGear.hanging"]: true }
          : {}),
      });
    }
    if (items.length) await a.update({ items });
    if (deficit > 0 && x.hold?.lead) await fight(a, null, "release");
  }
}
export async function walk(a, meters, finish) {
  const x = state(a),
    m = (x.meters ?? 0) + meters;
  const travel = round()
    ? {
        shieldRound: round(),
        shieldMeters:
          (x.shieldRound === round() ? (x.shieldMeters ?? 0) : 0) + meters,
      }
    : {};
  if (!finish) {
    await put(a, { meters: m, ...travel });
    return "Движение • " + m + " м";
  }
  const cost = movement(a, m);
  if (clock() && x.walkEnd === clock()) return "Движение уже учтено";
  await put(
    a,
    {
      meters: 0,
      ...travel,
      walkEnd: clock(),
      skipMove: x.skipMove || cost.skip,
    },
    cost.damage ? { [HP]: Math.max(0, hp(a).value - cost.damage) } : {},
  );
  return `${m} м • −${cost.damage} ПЗ${cost.skip ? " • следующее движение пропущено" : ""}`;
}
export async function treat(a, b, id, method, full, cyber) {
  const i = b.items.get(id),
    entry = injuries[critical(i)];
  ok(
    i?.type === "criticalInjury" && entry,
    "Травма уже вылечена или не распознана",
  );
  ok(
    !i.flags?.[sys]?.firstAidUntil ||
      i.flags[sys].firstAidUntil <= now() ||
      full,
    "Помощь уже оказана",
  );
  const data = full ? entry.treatment : entry.quickFix;
  ok(!full || a.uuid !== b.uuid, "Лечение требует другого специалиста");
  const burrow = i.flags?.[sys]?.burrow;
  ok(
    !burrow || full || entry.treatment.type === "quickFix",
    "Застрявший снаряд • требуется полное лечение",
  );
  const dv =
    Number(data["dv" + method]) + (burrow && data["dv" + method] > 0 ? 2 : 0);
  ok(dv > 0, "Способ неприменим");
  const surgery = method === "Surgery";
  if (surgery && !cyber) ok(medicine(a, true), "Нет навыка хирургии");
  const total = cyber
    ? await check(a, "Cybertech", "tech")
    : surgery
      ? stat(a, "tech") +
        medicine(a, true) +
        Number(
          a.items.filter((u) => card(u) === 117 && installed(a, u)).length >= 2,
        ) +
        (await die("1d10red"))
      : await check(
          a,
          method === "FirstAid" ? "First Aid" : "Paramedic",
          "tech",
        );
  const line = `${i.name} • ${full ? "4 ч" : "1 мин"} • ${total} против СЛ ${dv}`;
  if (total <= dv) return line + " • неудача";
  if (!full && entry.treatment.type !== "quickFix") {
    await i.setFlag(sys, "firstAidUntil", (Math.floor(now() / day) + 1) * day);
    b.reset();
    return line + " • помощь до конца дня";
  }
  if (/Dismembered|Lost /.test(entry.name))
    await put(b, { lost: [...(state(b).lost ?? []), entry.name] });
  await b.deleteEmbeddedDocuments("Item", [id]);
  return line + " • вылечено";
}
