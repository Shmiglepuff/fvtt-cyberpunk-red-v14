import {
  sys,
  state,
  stat,
  orig,
  now,
  card,
  skillName,
  round,
  requireThat as ok,
  installed,
  equipped,
} from "../rules.js";
import { put, clock, ready, check, ask } from "../actions.js";
import {
  slot,
  prefix,
  owned,
  links,
  meta,
  modes,
  mode,
  has,
  token,
  range,
  accepts,
  sizes,
  children,
  hasJump,
  isWire,
  isArm,
  isMantis,
  turn,
  epoch,
  profile,
  online,
  enabled,
} from "./profiles.js";
import { edit } from "./rolls.js";
import { QUICKHACKS_2077_CATALOG as hacks } from "../../system/era-2077.js";
export const scripts = hacks.filter((v) => v.dv <= 8);
export const active = (i, x) =>
  i.update(
    Object.fromEntries(Object.entries(x).map(([k, v]) => [prefix + k, v])),
  );
export async function toggle(a, k) {
  const old = modes(a),
    next = old.filter((v) => v !== k);
  if (!old.includes(k)) next.push(k);
  await edit(a, {
    modes: next.filter(
      (v) =>
        !["ownMemory", "engramMemory"].includes(k) ||
        !["ownMemory", "engramMemory"].includes(v) ||
        v === k,
    ),
  });
  return mode(a, k) ? "Режим включён" : "Режим выключен";
}
export const needsHost = [
  1, 6, 7, 59, 64, 67, 70, 78, 79, 80, 91, 100, 101, 103, 106, 109, 111, 112,
  114, 118, 119, 120, 121, 122, 123, 124, 125, 128,
];
export function host(i, t) {
  if (i === t || !t) return false;
  const n = card(i),
    k = orig(t) + " " + (t.system.type ?? ""),
    gun = t.type === "weapon";
  const sub =
    t.type === "armor" &&
    (card(t) === 98 || /subdermal|подкожн/i.test(k)) &&
    !/dragoon|драгун/i.test(k);
  if ([100, 101].includes(n))
    return (
      (sub || (t.type === "armor" && /skinweave|кожн.*плетен/i.test(k))) &&
      t.system.isBodyLocation &&
      t.system.bodyLocation.sp <= 12 === (n === 100)
    );
  if (n === 111) return !i.actor.flags?.[sys]?.krShell?.now && sub;
  if (n === 103) return sub;
  if (n === 91) return sub || /subdermal|подкожн/i.test(k);
  if (n === 70)
    return t.type === "cyberware" && installed(i.actor, t) && card(t) !== 70;
  if (n === 6)
    return (
      gun &&
      t.system.weaponSkill === "Handgun" &&
      /Pistol$/.test(t.system.dvTable)
    );
  if (n === 1)
    return (
      gun &&
      !t
        .getInstalledItems("itemUpgrade")
        .some((o) => /gatling barrel|heavy barrel|тяж.*ствол/i.test(orig(o)))
    );
  if ([7, 122].includes(n)) return gun;
  if (n === 67) return card(t) === 66 || /kerenzikov|керезников/i.test(k);
  if (n === 64) return /neural link|neuroport|нейропорт|нейронн.*связ/i.test(k);
  if (n === 59) return /techhair|техноволос|техноволокн/i.test(k);
  if (n === 125) return card(t) === 126;
  if (n === 120) return /skate foot|роликов.*стоп|кибернога/i.test(k);
  if ([78, 79, 80].includes(n))
    return /cybereye|киберглаз|image enhance|улучшени.*изображ/i.test(k);
  if ([123, 124, 128].includes(n)) return /linear frame|линейн.*рам/i.test(k);
  if ([106, 121].includes(n)) return isWire(t);
  if (n === 112) return isArm(t);
  if ([109, 114, 118, 119].includes(n))
    return isMantis(t) || (n === 109 && isArm(t));
  return false;
}
function acyclic(a, i, t) {
  const seen = new Set([t.id]);
  for (const id of seen) {
    ok(id !== i.id, "Циклическая установка невозможна");
    for (const v of children(a, a.items.get(id))) seen.add(v);
  }
}
const list = "system.installedItems.list";
const slots = (i, arr) => ({ _id: i.id, [list]: [...arr] });
export async function bind(i, t) {
  const a = i.actor,
    n = profile(i),
    old = links(a, i),
    remove = slot(i).host === t?.id || old.includes(t);
  ok(
    a.isOwner && enabled(i) && t?.actor === a && (remove || host(i, t)),
    "Неподходящий носитель",
  );
  if (n === 70) {
    ok(
      remove ||
        owned(a).filter(
          (v) => v !== i && card(v) === 70 && slot(v).host === t.id,
        ).length < 3,
      "Не больше трёх модулей",
    );
    await i.update({
      [prefix + "host"]: remove ? null : t.id,
      "flags.cpr-night-city-2077.pair": remove ? null : t.id,
    });
    return;
  }
  const patches = [{ _id: i.id, [prefix + "host"]: remove ? null : t.id }];
  if (i.type === "itemUpgrade") {
    for (const prev of old)
      patches.push(
        slots(
          prev,
          [...children(a, prev)].filter((id) => id !== i.id),
        ),
      );
    if (!remove) {
      acyclic(a, t, i);
      ok(
        ![...children(a, t)].some((id) => card(a.items.get(id)) === n),
        "Уже установлено",
      );
      if ([1, 6].includes(n))
        ok(
          t.system.installedItems.slots -
            (t.system.installedItems.usedSlots ?? 0) >=
            1,
          "Нет мест для модификаций",
        );
      patches.push(slots(t, new Set([...children(a, t), i.id])));
    }
  }
  if (n === 7 && remove) {
    const row = patches.find((v) => v._id === t.id);
    if (row) row[prefix + "hanging"] = false;
  }
  await a.update({ items: patches });
  return remove ? "Снято" : "Подключено • " + t.name;
}
export function fits(a, i) {
  return owned(a).filter(
    (t) =>
      accepts(i, t) &&
      !links(a, t).length &&
      !a.system.installedItems?.list?.includes(t.id),
  );
}
export async function socket(i, t) {
  const a = i.actor,
    n = card(i),
    arr = children(a, i),
    out = arr.has(t?.id);
  ok(
    a.isOwner && t?.actor === a && enabled(i) && sizes[n] && online(a, i),
    "Сначала наденьте или установите носитель",
  );
  const cost = [31, 83].includes(n),
    popup = [31, 126, 127].includes(n);
  if (cost) ready(a);
  if (out) {
    ok(
      slot(t).socket === i.id || accepts(i, t),
      "Для этого предмета используйте управление боеприпасами или модификациями",
    );
    arr.delete(t.id);
  } else {
    ok(fits(a, i).includes(t), "Этот предмет не подходит или уже используется");
    acyclic(a, i, t);
    const weight = (v) =>
      n === 126 && card(v) === 125
        ? 0
        : Math.max(1, Number(v?.system?.slotsUsed ?? 1));
    ok(
      [...arr]
        .map((id) => a.items.get(id))
        .filter((v) => v && (slot(v).socket === i.id || accepts(i, v)))
        .reduce((sum, v) => sum + weight(v), 0) +
        weight(t) <=
        (n === 82 ? 4 : sizes[n]),
      "Не хватает свободных мест",
    );
    if (n === 91)
      ok(
        !owned(a).some(
          (o) =>
            /bodyweight suit|костюм.*бодивейт/i.test(orig(o)) &&
            installed(a, o),
        ),
        "Дополнительное место уже даёт костюм",
      );
    arr.add(t.id);
  }
  const human =
    !out &&
    t.type === "cyberware" &&
    !slot(t).paid &&
    t.system.humanityLoss?.static > 0;
  const patch = { _id: t.id, [prefix + "socket"]: out ? null : i.id };
  if (human) patch[prefix + "paid"] = true;
  if (popup) patch["system.equipped"] = "owned";
  await put(a, cost ? { act: clock() } : {}, {
    items: [{ ...slots(i, arr), [prefix + "open"]: !out && n === 31 }, patch],
  });
  if (human) {
    const { loseHumanityValue } =
      await import("../../actor/blocks/actor-humanity-loss.js");
    await loseHumanityValue(a, [t], "roll");
  }
  return out ? "Извлечено" : "Установлено • " + t.name;
}
export async function wearItem(i) {
  const a = i.actor,
    n = card(i);
  if (i.type === "cyberware") {
    if ([129, 130, 131, 132, 133, 134].includes(n)) {
      const all = new Set(a.system.installedItems.list);
      if (all.has(i.id)) all.delete(i.id);
      else all.add(i.id);
      await a.update({ [list]: [...all] });
      return;
    }
    ok(!online(a, i), "Снятие импланта выполняется в реестре");
    if (n === 86)
      ok(
        !owned(a).some(
          (v) => /cyber.?mask|кибермаск/i.test(orig(v)) && installed(a, v),
        ),
        "Несовместимо с кибермаской",
      );
    if (n === 104) ok(!has(a, 104), "Уже есть заднее крепление");
    if (n === 102)
      ok(
        owned(a).filter((v) => card(v) === 102 && installed(a, v)).length < 2,
        "Не более двух установок",
      );
    await a.installCyberware(i.id);
    return;
  }
  if (slot(i).hanging) {
    ready(a);
    await put(
      a,
      { act: clock() },
      {
        items: [
          {
            _id: i.id,
            [prefix + "hanging"]: false,
            "system.equipped": "equipped",
          },
        ],
      },
    );
    return;
  }
  // Use the same hand limits, armor slots and installed-item updates as the backpack.
  const { setItemEquipState } =
    await import("../../actor/sheet/blocks/character/character-equipment.js");
  await setItemEquipState(a, i, equipped(i) ? "owned" : "equipped");
}
export async function action(i, what, f) {
  const a = i.actor,
    n = card(i),
    g = slot(i);
  ok(i.isOwner && enabled(i), "Нет доступа");
  if (what === "pop") {
    const v = a.items.get(f.installed);
    ok(v && children(a, i).has(v.id) && online(a, i), "Установите оружие");
    await a.update({
      items: [
        { _id: i.id, [prefix + "open"]: !g.open },
        { _id: v.id, "system.equipped": g.open ? "owned" : "equipped" },
      ],
    });
    return;
  }
  if (what === "visor") {
    if ([46, 47].includes(n)) ready(a);
    await put(a, [46, 47].includes(n) ? { act: clock() } : {}, {
      items: [{ _id: i.id, [prefix + "closed"]: !(g.closed ?? n === 48) }],
    });
    return;
  }
  if (what === "jam" && g.jam > 0) {
    ready(a);
    await put(
      a,
      { act: clock() },
      {
        items: [
          {
            _id: i.id,
            [prefix + "jam"]: g.jam - 1,
            ["flags." + sys + ".npcJam"]: false,
          },
        ],
      },
    );
    return;
  }
  if (what === "breath") {
    ok(online(a, i), "Имплант не активен");
    await edit(a, {
      breath: meta(a).breath ? null : now() + 120 * stat(a, "body"),
    });
    return;
  }
  if (what === "load") {
    ready(a);
    ok(
      online(a, i) && scripts.some((v) => v.id === f.hack) && !(g.end > now()),
      "Проверьте установку и время загрузки",
    );
    await put(
      a,
      { act: clock() },
      {
        items: [
          {
            _id: i.id,
            [prefix + "quickhack"]: f.hack,
            [prefix + "end"]: now() + 14400,
          },
        ],
      },
    );
    return;
  }
  if (what === "charge") {
    ready(a);
    ok(
      !state(a).meters && round() && online(a, i),
      "Зарядите до движения в свой ход",
    );
    if (n === 106) {
      ok(
        meta(a).tunnelBattle !== epoch() && g.quickhack && g.end <= now(),
        "Загрузка не завершена или заряд уже потрачен",
      );
      await put(a, {
        skipMove: true,
        loadout: { ...meta(a), charge: turn(), tunnelBattle: epoch() },
      });
    } else
      await put(a, { half: round(), loadout: { ...meta(a), bolt: turn() } });
    return;
  }
  if (what === "leap") {
    const t = token(a),
      u = game.user.targets.first()?.document,
      d = range(t, u),
      r = meta(a).hit;
    ready(a);
    ok(
      online(a, i) &&
        hasJump(a) &&
        r?.startsWith(epoch() + "/") &&
        game.combat.round - Number(r.split("/")[1]) <= 2,
      "Нужна пара усилителей прыжка и попадание клинками за два раунда",
    );
    ok(
      d !== null &&
        d > 0 &&
        d <= 10 &&
        !t.object.checkCollision(u.object.center, { type: "sight" }),
      "Цель должна быть видна и находиться не дальше 10 м",
    );
    const frac = Math.min(8, Math.max(0, d - 2)) / d;
    const dest = { x: t.x + (u.x - t.x) * frac, y: t.y + (u.y - t.y) * frac };
    ok(
      !t.object.checkCollision({
        x: dest.x + t.object.w / 2,
        y: dest.y + t.object.h / 2,
      }),
      "Путь перекрыт",
    );
    await t.update(dest, { sixDrag: true });
    await edit(a, { jump: turn(), jumpTarget: u.actor.uuid, hit: null });
    return;
  }
  if (what === "extinguish") {
    ready(a);
    await put(a, { act: clock(), loadout: { ...meta(a), flames: false } });
    return;
  }
  throw Error("Действие недоступно");
}
export async function shared(a, b, d) {
  const i = a.items.get(d.id),
    n = card(i);
  ok(
    a.isOwner && b.isOwner && a !== b && online(a, i),
    "Нужны два персонажа и активная экипировка",
  );
  if (n === 68) {
    const v = b.items.get(d.other);
    ok(
      v?.type === "skill" && v.system.stat === "tech",
      "Выберите технический навык",
    );
    ready(a);
    const score = await check(a, skillName(v), "tech");
    await put(a, { act: clock() });
    if (score > 13) await edit(b, { help: 2, helpSkill: v.id });
    return (
      v.name + " • " + score + (score > 13 ? " • помощь +2" : " • неудача")
    );
  }
  if (n === 76) {
    const peers = (x) => (meta(x).peers ?? []).filter((v) => v.end > now());
    const drop = peers(a).some((v) => v.id === b.uuid),
      d0 = range(token(a), token(b));
    if (!drop) {
      ok(
        has(b, 76) && d0 !== null && d0 <= 6,
        "Нужны два импланта и расстояние до 6 м",
      );
      const seen = new Set([a, b]);
      for (const x of seen)
        for (const edge of peers(x)) {
          const peer = fromUuidSync(edge.id);
          if (peer) seen.add(peer);
        }
      ok(seen.size <= 6, "В сети уже шесть участников");
      ok(
        await ask(
          "Синхронизация",
          b.name + " согласен на соединение с " + a.name + "?",
        ),
        "Отказ",
      );
    }
    const before = peers(a),
      pair = (x, y) =>
        drop
          ? peers(x).filter((e) => e.id !== y.uuid)
          : [...peers(x), { id: y.uuid, start: now() + 9, end: now() + 86409 }];
    await edit(a, { peers: pair(a, b) });
    try {
      await edit(b, { peers: pair(b, a) });
    } catch (e) {
      await edit(a, { peers: before });
      throw e;
    }
    return drop
      ? "Соединение разорвано"
      : "Синхронизация • 9 секунд • связь на сутки";
  }
  throw Error("Недоступная операция");
}
export async function improve(a, f, kind) {
  const r = state(a).relic;
  ok(r?.awake && has(a, 136), "Релик не активен");
  if (kind === "stat") {
    const allowed = (r.stab < 10 ? 2 : 0) + (r.stab < 1 ? 4 : 0),
      spent = r.spent ?? 0;
    const statKey = f.stat,
      base = a._source.system.stats[statKey];
    ok(
      Object.hasOwn(a.system.stats, statKey) &&
        spent < allowed &&
        base.value < 10,
      "Достигнут предел",
    );
    await put(
      a,
      { relic: { ...r, spent: spent + 1 } },
      { ["system.stats." + statKey + ".value"]: base.value + 1 },
    );
    return;
  }
  const high = kind === "ten",
    cap = high ? 10 : 4;
  const loss = a.items.get(f.lose),
    targets = [a.items.get(f.gain), ...(high ? [] : [a.items.get(f.gain2)])];
  ok(
    r.stab < (high ? 2 : 6) &&
      !r[kind] &&
      loss?.type === "skill" &&
      loss.system.level >= 4 &&
      new Set([loss, ...targets]).size === targets.length + 1 &&
      targets.every((v) => v?.type === "skill" && v.system.level < cap),
    "Выберите разные навыки и допустимые уровни",
  );
  await put(
    a,
    { relic: { ...r, [kind]: true } },
    {
      items: [
        { _id: loss.id, "system.level": Math.max(0, loss.system.level - cap) },
        ...targets.map((v) => ({ _id: v.id, "system.level": cap })),
      ],
    },
  );
}
