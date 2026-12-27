import { feature } from "../night-city/registry.js";
import { ledgerChange } from "../actor/blocks/actor-ledger.js";
import CPRChat from "../chat/cpr-chat.js";
import { repairQuote } from "../gm-console/core/downtime.js";
import {
  sys,
  key,
  path,
  read,
  enabled,
  now,
  escape as e,
  requireThat as guard,
  integer,
  endurance,
  patchable,
  canFill,
  restored,
  firearm,
  wins,
  masked,
  matches,
  chopTransfer,
} from "./rules.js";

export const coverOf = (wall) => wall?.getFlag(sys, "npcCover");
export const quote = (item) => repairQuote(item?.system.price?.market);
export const funds = (a) => a?.system.wealth?.value;
const ensureGM = () => guard(game.user.isGM, "Требуется мастер.");
const source = "Everyday Items v1.3";

export const adjacent = (a, b) => {
  if (
    !a ||
    !b ||
    a.id === b.id ||
    a.parent?.id !== b.parent?.id ||
    a.hidden ||
    b.hidden ||
    a._source.level !== b._source.level
  )
    return false;
  const g = a.parent.grid,
    unit = g.distance || 2;
  const dx =
    Math.abs((a._source.x - b._source.x) / g.size + (a.width - b.width) / 2) -
    (a.width + b.width) / 2;
  const dy =
    Math.abs((a._source.y - b._source.y) / g.size + (a.height - b.height) / 2) -
    (a.height + b.height) / 2;
  return dx < 0.05 && dy < 0.05 && Math.abs(a.elevation - b.elevation) <= unit;
};
export function nearby(a) {
  const tokens = canvas.scene?.tokens?.contents ?? [];
  const own = tokens.filter((t) => t.actor?.uuid === a?.uuid);
  return tokens.filter(
    (t) =>
      t.actor && t.actor.uuid !== a?.uuid && own.some((me) => adjacent(me, t)),
  );
}
export function eventCard(a, text) {
  const whisper = game.users
    .filter((u) => u.isGM || a?.testUserPermission(u, "OWNER"))
    .map((u) => u.id);
  return ChatMessage.create({
    whisper,
    content:
      "<b>Everyday Items · " +
      e(a?.name ?? "Найт-Сити") +
      "</b><p>" +
      e(text) +
      "</p>",
  });
}
export function itemData(entry, extra = {}) {
  const {
    name,
    img,
    key: slug,
    page,
    cost,
    price,
    rule,
    body,
    en,
    pack,
  } = entry;
  const boat = slug === "dinghy";
  const detail = [en + " · " + cost, body, rule]
    .filter(Boolean)
    .map((t) => "<p>" + e(t).replaceAll("\n", "<br>") + "</p>")
    .join("");
  const system = {
    description: { value: detail },
    price: { market: price ?? 0 },
    sources: [{ book: source, page }],
  };
  if (boat)
    Object.assign(system, {
      sdp: 20,
      seats: 4,
      speedCombat: 10,
      speedNarrative: "15 mph / 24 км/ч",
    });
  else system.amount = 1;
  return {
    type: boat ? "vehicle" : "gear",
    name,
    img,
    system,
    flags: {
      [sys]: {
        [key]: { key: slug, ...(pack > 1 ? { left: pack } : {}), ...extra },
      },
    },
  };
}
async function cash(a, change, reason, doWork) {
  if (!change) return doWork();
  const original = funds(a);
  guard(
    Number.isFinite(original) && original + change >= 0,
    "Недостаточно евробаксов.",
  );
  const old = a.system.wealth.transactions ?? [];
  await a.update(ledgerChange(a, "wealth", change, reason));
  try {
    return await doWork();
  } catch (err) {
    if (funds(a) === original + change)
      await a.update({
        "system.wealth.value": original,
        "system.wealth.transactions": old,
      });
    throw err;
  }
}
function authorized(a) {
  guard(
    enabled() && a?.isOwner && ["character", "mook"].includes(a.type),
    "Дополнение отключено или нет доступа к персонажу.",
  );
}
export async function acquire(a, entry, gift, form) {
  authorized(a);
  if (gift) ensureGM();
  else guard(entry.price !== null, "Этот предмет может выдать только мастер.");
  const extra = {};
  if (entry.key === "chop") {
    const model = form.model === "R/WM" ? "R/WM" : "WORM";
    const protection =
      form.protection === "none"
        ? ""
        : form.protection === "bio"
          ? "биометрия"
          : "код";
    const balance = integer(form.load);
    const dv = integer(form.dv, 1, 99);
    Object.assign(extra, {
      model,
      protection,
      balance,
      dv,
      locked: !!protection && gift && !!form.locked,
      holder: a.uuid,
    });
  }
  const record = itemData(entry, extra);
  if (entry.key === "chop")
    record.name += " · " + extra.model + " №" + foundry.utils.randomID(5);
  const payment = gift ? 0 : entry.price + (extra.balance ?? 0);
  return cash(a, -payment, entry.name, async () => {
    const [item] = await a.createEmbeddedDocuments("Item", [record], {
      CPRsplitStack: true,
    });
    guard(item, "Система отклонила создание предмета.");
    return item;
  });
}
async function check(a, kind, reason, mod = 0, dv = null) {
  const fallback = {
    tech: ["Электроника/безопасность", "tech"],
    gun: ["Оружейные технологии", "tech"],
    fake: ["Фальсификация", "tech"],
    search: ["Скрыть/обнаружить объект", "int"],
    face: ["Проницательность", "emp"],
  };
  const item =
    a.items.find((i) => matches(i, kind)) ??
    new CONFIG.Item.documentClass(
      {
        name: fallback[kind][0],
        type: "skill",
        system: { level: 0, stat: fallback[kind][1] },
      },
      { parent: a },
    );
  const roll = item.createRoll("skill", a);
  if (mod) roll.addMod([{ source: reason, value: mod }]);
  await roll.roll();
  roll.entityData = {
    actor: a.id,
    token: a.token?.id ?? null,
    tokens: [],
    item: item.id,
  };
  await CPRChat.RenderRollCard(roll);
  const total = roll.resultTotal;
  if (dv === null) return reason + " · " + total;
  const success = wins(total, dv);
  const label =
    reason +
    " · " +
    total +
    " / DV " +
    dv +
    " · " +
    (success ? "успех" : "неудача");
  await eventCard(a, label);
  return { success, label };
}
async function consume(item, pack = 1) {
  const left = read(item).left ?? pack;
  if (left > 1) return item.update({ [path + ".left"]: left - 1 });
  if (item.system.amount > 1)
    return item.update({
      "system.amount": item.system.amount - 1,
      ...(pack > 1 ? { [path + ".left"]: pack } : {}),
    });
  return item.delete();
}
async function begin(item, target, field, value) {
  await target.update({ [path + "." + field]: value });
  try {
    await consume(item);
  } catch (error) {
    await target.update({ [path + "." + field]: null });
    throw error;
  }
}
function validTarget(a, id) {
  const item = a.items.get(id);
  guard(item, "Сначала выберите предмет.");
  return item;
}
const lockState = (d, a) => !!d.protection && (d.locked || d.holder !== a.uuid);
export { lockState };
export async function act(a, entry, i, op, f) {
  authorized(a);
  const slug = entry.key;
  if (slug === "mask" && op === "readFace") {
    const target = Array.from(game.user.targets);
    guard(
      target.length === 1 && masked(target[0].actor),
      "Выберите одну цель в маске Bodyfree на сцене.",
    );
    return check(a, "face", "Bodyfree · мимика", -1);
  }
  if (slug === "watch" && op === "search")
    return (await check(a, "search", "DataTel Treasure", 0, 21)).label;
  guard(
    i &&
      a.items.get(i.id) === i &&
      read(i).key === slug &&
      (i.system.amount ?? 1) > 0,
    "Вещи нет в инвентаре.",
  );
  const d = read(i),
    set = (patch) =>
      i.update(
        Object.fromEntries(
          Object.entries(patch).map(([k, v]) => [path + "." + k, v]),
        ),
      );
  if (op === "sheet") {
    i.sheet.render(true);
    return "";
  }
  if (entry.pack > 1 || slug === "cigar") {
    await consume(i, entry.pack);
    return "Использовано 1 шт.";
  }
  switch (slug) {
    case "enduru":
      guard(
        !endurance(read(a).enduru, now()),
        "Идёт действие EndurU или спад. Эффекты не складываются.",
      );
      await begin(i, a, "enduru", now());
      return "Выносливость +1 на 2 ч, затем -1 на 1 ч.";
    case "tan":
      await begin(i, a, "tan", now() + 86400);
      return "Автозагар на 24 часа.";
    case "chop": {
      const locked = lockState(d, a);
      if (op === "hack") {
        guard(locked, "Чип уже разблокирован.");
        const { success, label } = await check(
          a,
          "tech",
          "Чоп " + d.model,
          0,
          d.dv,
        );
        if (success)
          await set({
            locked: false,
            holder: a.uuid,
            protection: f.reset === "bio" ? "биометрия" : "код",
          });
        return label;
      }
      if (op === "unlock" || op === "lock") {
        ensureGM();
        guard(d.protection, "Защита не установлена.");
        await set({ locked: op === "lock", holder: a.uuid });
        return op === "lock" ? "Доступ закрыт." : "Владелец подтверждён.";
      }
      guard(["deposit", "withdraw"].includes(op), "Неизвестная операция.");
      const { balance, change } = chopTransfer(
        { ...d, locked },
        integer(f.money),
        op === "deposit",
        funds(a),
      );
      await cash(a, change, i.name, () => set({ balance }));
      return "Остаток на чипе " + balance + " эб.";
    }
    case "scope":
      await set({ micro: !d.micro });
      return "Режим изменён без Действия.";
    case "badge":
      return check(a, "fake", "Danshi · подделка пропуска", 2);
    case "mask": {
      const on = i.system.equipped !== "equipped";
      await i.update({ "system.equipped": on ? "equipped" : "carried" });
      return on ? "Маска надета." : "Маска снята.";
    }
    case "watch": {
      const chip = d.chip ? a.items.get(d.chip) : a.items.get(f.chip);
      if (!chip && d.chip) {
        await set({ chip: "" });
        return "Чип отсутствует. Тайник пуст.";
      }
      guard(
        chip &&
          chip.type === "gear" &&
          !read(chip).key &&
          chip !== i &&
          /memory.chip|чип.*памят|карт.*памят/i.test(
            chip.name + " " + chip.img,
          ),
        "Нужен чип памяти в инвентаре.",
      );
      const hide = !d.chip;
      guard(
        !hide || !chip.system.concealable.isConcealed,
        "Этот чип уже спрятан.",
      );
      await a.updateEmbeddedDocuments("Item", [
        {
          _id: chip.id,
          "system.concealable.concealable": hide || !!d.wasConcealable,
          "system.concealable.isConcealed": hide,
        },
        {
          _id: i.id,
          [path + ".chip"]: hide ? chip.id : "",
          [path + ".wasConcealable"]: chip.system.concealable.concealable,
        },
      ]);
      return hide ? "Чип спрятан." : "Чип извлечён.";
    }
    case "patch": {
      const [id, loc] = (f.armor ?? "").split(":");
      const armor = validTarget(a, id);
      guard(
        !read(armor).repair && patchable(armor, loc),
        "Нужна броня с потерей от 1 до 3 SP.",
      );
      await begin(i, armor, "repair", { loc, until: now() + 3600 });
      return "Ремонт начат. До завершения 1 игровой час.";
    }
    case "clean": {
      const weapon = validTarget(a, f.gun);
      const old = read(weapon);
      guard(
        firearm(weapon) && !old.repair,
        "Выберите огнестрельное оружие без текущего ремонта.",
      );
      if (op === "damage" || op === "destroy") {
        ensureGM();
        await weapon.update({ [path + ".condition"]: op });
        return "Состояние отмечено.";
      }
      if (op === "clean") {
        guard(!old.condition, "Оружие уже повреждено.");
        await weapon.update({ [path + ".maintained"]: true });
        return "Оружие на регулярном обслуживании.";
      }
      const q = quote(weapon);
      guard(q && old.condition, "Нужно повреждённое оружие с указанной ценой.");
      const hours = old.maintained ? 1 : q.hours;
      const result = await check(a, "gun", "Ремонт · " + weapon.name, 0, q.dv);
      await weapon.update({
        [path + ".repair"]: {
          success: result.success,
          until: now() + 3600 * hours,
        },
      });
      return result.label + " · длительность ремонта, ч. " + hours;
    }
    case "fill": {
      ensureGM();
      const wall = canvas.scene?.walls.get(f.wall);
      guard(
        wall && !wall.door && canFill(coverOf(wall), read(wall)),
        "Нужна повреждённая целая секция, ещё не обработанная пеной.",
      );
      await begin(i, wall, "fill", {
        until: now() + 300,
        glass: wall.sight === 0 || !!f.glass,
      });
      return "SpeedFill нанесён. До завершения 5 игровых минут.";
    }
    case "ring": {
      ensureGM();
      await set({ hot: !d.hot });
      return !d.hot
        ? "Кольцо нагрелось и покраснело."
        : "Радиационный фон в норме.";
    }
    case "gen": {
      ensureGM();
      guard((d.until ?? -Infinity) <= now(), "Генератор уже работает.");
      const load = integer(f.load, 1, 6);
      guard(f.fuel, "Подтвердите расход галлона CHOOH2.");
      await set({
        until: now() + 14400,
        load,
        mode: f.mode === "batt" ? "аккумуляторов" : "приборов",
      });
      return "Генератор запущен на 4 часа.";
    }
    case "trodes": {
      if (d.observer) {
        await set({ observer: "" });
        return "Наблюдатель отключён.";
      }
      const target = nearby(a).find((t) => t.uuid === f.observer);
      guard(target, "Наблюдатель должен быть рядом на сцене.");
      guard(
        a.getFlag(sys, "siteRunning") ||
          a.items.some(
            (x) =>
              x.type === "cyberdeck" ||
              (x.type === "cyberware" && /cyberdeck|кибердек/i.test(x.name)),
          ),
        "У нетраннера нет кибердеки.",
      );
      await set({ observer: target.uuid });
      return "Электроды подключены. Наблюдатель может открыть трансляцию.";
    }
    case "news": {
      const api = feature("cpr-agent-net")?.api;
      guard(api?.openNews, "Для ленты нужен активный модуль Агента.");
      api.openNews();
      return "";
    }
    default:
      i.sheet.render(true);
      return "";
  }
}

// Only the active GM resolves finished jobs. No forced jumps of the world clock.
const pending = new Map();
export function track(doc) {
  if (!doc?.uuid) return;
  const data = read(doc);
  const job = doc.documentName === "Wall" ? data.fill : data.repair;
  if (job && Number.isFinite(job.until)) pending.set(doc.uuid, job.until);
  else pending.delete(doc.uuid);
}
export function indexJobs() {
  pending.clear();
  if (!enabled() || game.users.activeGM !== game.user) return;
  for (const a of game.actors) for (const i of a.items) track(i);
  for (const s of game.scenes) {
    for (const w of s.walls) track(w);
    for (const t of s.tokens)
      if (!t.actorLink) for (const i of t.actor?.items ?? []) track(i);
  }
  settle();
}
let running = false;
export async function settle() {
  if (!enabled() || game.users.activeGM !== game.user || running) return;
  running = true;
  try {
    for (const [uuid, due] of pending) {
      if (due > now() || !enabled()) continue;
      try {
        const doc = fromUuidSync(uuid);
        if (!doc) {
          pending.delete(uuid);
          continue;
        }
        const state = read(doc);
        if (doc.documentName === "Wall" && state.fill?.until === due) {
          const c = coverOf(doc);
          if (c?.hp > 0 && c.hp < c.max && !state.filled) {
            const r = await new Roll("3d6").evaluate();
            const hp = restored(c.hp, c.max, r.total);
            await doc.update({
              [path + ".fill"]: null,
              [path + ".filled"]: true,
              ["flags." + sys + ".npcCover.hp"]: hp,
              ...(state.fill.glass
                ? { sight: CONST.WALL_SENSE_TYPES.NORMAL }
                : {}),
            });
            await r.toMessage({
              flavor:
                "SpeedFill · " + c.hp + " → " + hp + " / " + c.max + " HP",
            });
          } else
            await doc.update({
              [path + ".fill"]: null,
              [path + ".filled"]: true,
            });
        } else if (
          doc.documentName === "Item" &&
          doc.actor &&
          state.repair?.until === due
        ) {
          const job = state.repair,
            changes = { [path + ".repair"]: null };
          let text = "Ремонт не удался.";
          if (patchable(doc, job.loc)) {
            changes["system." + job.loc + ".ablation"] = 0;
            text = "Броня восстановлена до полного SP.";
          } else if (firearm(doc) && job.success && state.condition) {
            changes[path + ".condition"] = "";
            text = "Оружие отремонтировано.";
          }
          await doc.update(changes);
          await eventCard(doc.actor, doc.name + " · " + text);
        }
        track(doc);
      } catch (err) {
        console.error("Everyday Items", err);
      }
    }
  } finally {
    running = false;
  }
}
