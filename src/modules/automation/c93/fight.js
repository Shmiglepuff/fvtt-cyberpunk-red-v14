import {
  sys,
  stat,
  state,
  card,
  skill,
  requireThat as ok,
  grip,
  hp,
} from "../rules.js";
import { die, check, put, clock, ready } from "../actions.js";
import {
  has,
  enabled,
  prefix,
  assigned,
  token,
  range,
  online,
  meta,
  ranged,
  brawl,
  turn,
} from "./profiles.js";
import { shotRules, shotProfile } from "./rolls.js";
import { esc } from "../../ops/core.js";
import { threshold } from "./dv.js";
export function cluster(t, meters) {
  const scene = t.parent,
    scale = scene.grid.distance / scene.grid.size;
  return Array.from(scene.tokens).filter(
    (v) =>
      v.actor?.system?.derivedStats?.hp &&
      Math.max(Math.abs(t.x - v.x), Math.abs(t.y - v.y)) * scale <= meters / 2,
  );
}
export async function contest(a, b, d) {
  const i = a.items.get(d.id),
    t = token(a),
    u = token(b),
    distance = range(t, u);
  ok(
    a.isOwner && b.isOwner && b !== a && a.system.stats && b.system.stats,
    "Выберите другую доступную цель",
  );
  if (d.mode === "disarm") {
    ready(a);
    const gun = b.items.get(d.other);
    ok(
      gun?.type === "weapon" &&
        grip(gun) > 0 &&
        distance !== null &&
        distance <= 2,
      "Цель должна держать оружие и быть рядом",
    );
    const sling = !!assigned(b, 7, gun);
    const x = await check(a, "Brawling", "dex", sling ? -2 : 0),
      y = await check(b, "Brawling", "dex");
    await put(a, { act: clock() });
    if (x > y)
      await gun.update({
        "system.equipped": "owned",
        [prefix + "hanging"]: sling,
      });
    return (
      x +
      " против " +
      y +
      (x > y
        ? sling
          ? " • оружие на ремне"
          : " • оружие выбито"
        : " • противник удержал оружие")
    );
  }
  ok(
    i &&
      online(a, i) &&
      (i.type === "weapon" ||
        (i.system.isWeapon && ![126, 127].includes(card(i)))) &&
      i.system.damage,
    "Нужно активное оружие",
  );
  const type = d.mode;
  ok(
    ["aimed", "attack", "autofire", "charged"].includes(type),
    "Неизвестный режим огня",
  );
  const x = shotRules(a, i),
    gun = ranged(i),
    burst = type === "autofire",
    aimed = type === "aimed";
  if (x.bypass) ok(state(a).hold.peer === b.uuid, "Удерживается другая цель");
  if (burst) ok(i.system.fireModes?.autoFire, "Нет режима стрельбы очередью");
  if (type === "charged")
    ok(card(i) === 30 && meta(a).bolt === turn(), "Сначала зарядите арбалет");
  if (gun)
    ok(distance !== null, "Выставьте оба токена на сцену для замера дальности");
  else ok(distance === null || distance <= x.reach, "Цель вне досягаемости");
  const shot = shotProfile(a, i, type, { target: b, d: distance });
  const base =
    threshold(shot.dv + (burst ? " (Autofire)" : ""), distance) ??
    (burst ? threshold(shot.dv, distance) : null);
  const wire = x.bypass && state(a).hold.peer === b.uuid;
  const eligible =
    !wire &&
    !state(b).ko &&
    !state(b).hold?.shield &&
    (has(b, 66) || b.getStat("ref") + b.getArmorPenaltyMods("ref") >= 8);
  const dodge =
    !wire && !state(b).ko && (!gun || (eligible && d.evade === true));
  ok(!gun || dodge || base, "Недопустимая дальность");
  if (x.mapping && x.formula === "6d6")
    ok(meta(a).jumpTarget === b.uuid, "Выберите цель прыжка");
  if (clock()) ready(a);
  const limit =
      burst || aimed || type === "charged"
        ? 1
        : Math.max(1, Number(i.system.rof ?? 1)),
    hits = meta(a).rateAt === clock() ? (meta(a).shots ?? 0) + 1 : 1;
  if (clock()) ok(hits <= limit, "Недостаточно выстрелов в этом ходу");
  const attack = i.createRoll(type, a, {
    corgoTarget: u ?? b,
    corgoMeters: distance,
  });
  if (gun) ok(i.hasAmmo(attack), "Недостаточно патронов выбранного типа");
  const evasion = skill(b, "Evasion");
  const defense =
    dodge && evasion
      ? evasion.createRoll("skill", b, {
          corgoTarget: t ?? a,
          corgoMeters: distance,
          c93Melee: !gun,
        })
      : null;
  if (defense && shot.evade)
    defense.addMod([{ value: shot.evade, source: "HVAP" }]);
  if (defense && b.isOwner) {
    await evasion.confirmRoll(defense);
    await defense.roll();
  }
  await i.confirmRoll(attack);
  await attack.roll();
  if (clock())
    await put(a, {
      ...(hits >= limit ? { act: clock() } : {}),
      loadout: { ...meta(a), rateAt: clock(), shots: hits },
    });
  const dv = defense ? defense.resultTotal : gun ? base : 0;
  const rolls = defense ? [attack, defense] : [attack];
  const success = attack.resultTotal > dv;
  let result = i.name + " • " + attack.resultTotal + " против " + dv;
  if (!success) result += " • промах";
  else {
    const r = i.createRoll("damage", a, burst ? { damageType: type } : {});
    if (burst)
      r.autofireMultiplier = Math.min(
        attack.resultTotal - dv,
        r.autofireMultiplierMax,
      );
    await r.roll();
    rolls.push(r);
    const args = r.rollCardExtraArgs ?? {},
      bonus = r.wasCritical() ? Number(r.bonusDamage ?? 5) : 0;
    const splash = card(i) === 31 && enabled(i) && u;
    const targets = splash ? cluster(u, 6).map((v) => v.actor) : [b];
    ok(
      targets.every((v) => v.isOwner),
      "Для урона по площади нужен ведущий",
    );
    for (const v of new Set(targets)) {
      const before = hp(v).value;
      await v._applyDamage(
        r.resultTotal,
        bonus,
        aimed ? "head" : "body",
        args.ablationValue ?? 1,
        args.ammoVariety ?? "basic",
        Math.max(!gun && !brawl(i) ? 50 : 0, args.ignoreArmorPercent ?? 0),
        args.ignoreBelowSP ?? 0,
        !shot.types.includes("rubber"),
        {
          damageReductionRole: true,
          damageReductionAE: true,
          useShield: true,
          ranged: gun,
          distance: range(t, token(v)),
          weaponRef: i.uuid,
        },
      );
      result += " • " + v.name + " −" + (before - hp(v).value) + " ПЗ";
    }
  }
  await ChatMessage.create({
    speaker: ChatMessage.getSpeaker({ actor: a }),
    rolls,
    content: "<b>CORGO</b> • " + esc(result),
  });
  return result;
}
function intersects(a, b, c, d) {
  const side = (p, q, r) =>
    (q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x);
  return (
    side(a, b, c) * side(a, b, d) <= 0 && side(c, d, a) * side(c, d, b) <= 0
  );
}
export async function smash(a, b, d) {
  ok(
    (game.user.isGM && has(a, 123)) ||
      (game.user.isGM && card(a.items.get(d.id)) === 28),
    "Нужен ведущий и подходящее снаряжение",
  );
  const scene = canvas.scene,
    t = token(a),
    wall = scene?.walls.get(d.wall),
    u = token(b);
  ok(
    t && wall?.getFlag(sys, "npcCover")?.hp && t.parent === scene,
    "Выберите подготовленное укрытие",
  );
  const i = a.items.get(d.id),
    shot = card(i) === 28;
  const scale = scene.grid.distance / scene.grid.size;
  const p = t.object.center,
    [x, y, x1, y1] = wall.c;
  const k = Math.max(
    0,
    Math.min(
      1,
      ((p.x - x) * (x1 - x) + (p.y - y) * (y1 - y)) /
        Math.max(1, (x1 - x) ** 2 + (y1 - y) ** 2),
    ),
  );
  const dist =
    Math.hypot(p.x - x - k * (x1 - x), p.y - y - k * (y1 - y)) * scale;
  let damage;
  ready(a);
  if (shot) {
    const r = i.createRoll("attack", a, { corgoMeters: dist });
    ok(i.hasAmmo(r) && online(a, i), "Зарядите и возьмите оружие");
    await i.confirmRoll(r);
    await r.roll();
    const dv = threshold(i.system.dvTable, dist);
    await put(a, { act: clock() });
    if (!dv || r.resultTotal <= dv) return "Промах";
    const dr = i.createRoll("damage", a);
    await dr.roll();
    damage = dr.resultTotal;
  } else {
    ok(dist <= 2, "Подойдите к укрытию");
    const body = stat(a, "body");
    const base = body < 5 ? 1 : body < 7 ? 2 : body < 11 ? 3 : 4;
    damage = await die(base + 1 + "d6");
    await put(a, { act: clock() });
  }
  const { hitCover } = await import("../../combat/npc-cover.js");
  const [left] = await hitCover(scene, [wall], damage);
  if (
    shot &&
    left === 0 &&
    b !== a &&
    u &&
    u.parent === scene &&
    intersects(p, u.object.center, { x, y }, { x: x1, y: y1 })
  )
    await b._applyDamage(damage, 0, "body", 1, "basic", 0, 0, true, {
      ranged: true,
      weaponRef: i.uuid,
    });
  return "Урон укрытию " + damage + " • остаток " + left;
}
