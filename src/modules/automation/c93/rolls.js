import {
  sys,
  stat,
  round,
  now,
  key,
  card,
  skillName,
  orig,
  state,
  injury,
  installed,
  requireThat as ok,
} from "../rules.js";
import { check, die, status, put } from "../actions.js";
import { cards, injuries } from "../data.js";
import {
  meta,
  slot,
  prefix,
  relicStage,
  assigned,
  items,
  has,
  profile,
  byName,
  mode,
  networkUse,
  aim,
  skillBonuses,
  enabled,
  allowed,
  range,
  token,
  shotAmmo,
  arm,
  brawl,
  ranged,
  isArm,
  isMantis,
  isWire,
  isMelee,
  readyPair,
  hasJump,
  noHarm,
  tier,
  epoch,
  turn,
} from "./profiles.js";
export const edit = (a, changes) =>
  a.update(
    Object.fromEntries(
      Object.entries(changes).map(([k, v]) => [key("loadout." + k), v]),
    ),
  );
const stamp = () => game.combat?.round ?? 0;
const table = {
  "DV Snubnose Pistol": "DV Long-Barrel Pistol",
  "DV Pistol": "DV Subcompact SMG",
  "DV Long-Barrel Pistol": "DV Carbine",
};
export function optic(i, aimed) {
  const dv = i.system.dvTable;
  const lens = aimed && assigned(i.actor, 6, i);
  return lens && !slot(lens).off ? (table[dv] ?? dv) : dv;
}
export function shotProfile(a, i, type, ctx) {
  const shots = shotAmmo(i),
    aimed = type === "aimed",
    single = type === "attack" || aimed;
  const scope =
    [33, 38].includes(card(i)) ||
    i
      .getInstalledItems?.("itemUpgrade")
      ?.some((o) => /long scope|дальн.*прицел/i.test(orig(o)));
  const bonuses = [],
    add = (n, value) => bonuses.push({ value, source: cards[n].ru });
  if (
    shots.hvap &&
    single &&
    (byName(a, i.system.weaponSkill) >= 7 || tier(a, /solo|соло/i) > 0)
  )
    add(card(shots.ammo), aimed ? 2 : 1);
  if (
    single &&
    ranged(i) &&
    ctx.d >= 13 &&
    ctx.d <= 50 &&
    (has(a, 81) || has(a, 85)) &&
    (!scope || has(a, 77))
  )
    add(has(a, 81) ? 81 : 85, 1);
  if (type === "autofire" && arm(a, i, 122)) add(122, 1);
  if (mode(a, "link") && has(a, 63) && ranged(i) && mode(a, "mounted"))
    add(63, 1);
  if (
    shots.types.includes("smart") &&
    ctx.target &&
    (has(ctx.target, 96) || has(ctx.target, 135))
  )
    add(has(ctx.target, 96) ? 96 : 135, -2);
  if (shots.types.includes("explosive")) {
    ok(!aimed, "С этим боеприпасом нельзя целиться");
    add(39, -2);
  }
  if (slot(shots.ammo).effects?.length && i.system.quality === "excellent")
    add(card(shots.ammo), -1);
  if (
    isWire(i) &&
    state(a).hold?.wire &&
    state(a).hold?.lead &&
    i.system.quality !== "excellent"
  )
    add(121, 1);
  if (
    isMantis(i) &&
    assigned(a, 119, i) &&
    readyPair(a, 119) &&
    hasJump(a) &&
    mode(a, "dual") &&
    i.system.quality !== "excellent"
  )
    add(119, 1);
  if (relicStage(a) < 4 && mode(a, "engramSkill")) add(136, 2);
  return {
    bonuses,
    evade: shots.hvap ? -2 : 0,
    types: shots.types,
    combo: !!slot(shots.ammo).effects?.length,
    dv: optic(i, aimed),
  };
}
export function shotRules(a, i) {
  const n = profile(i),
    s = shotAmmo(i),
    t = meta(a);
  const tagged = (k) => !!assigned(a, k, i);
  const mono = isWire(i),
    mantis = isMantis(i),
    gorilla = isArm(i);
  const enhanced = mono && state(a).hold?.wire && state(a).hold?.lead;
  const loaded = items(a, 106).find(
    (j) => slot(j).host === i.id && slot(j).end <= now(),
  );
  const tunnel = mono && loaded && t.charge === turn();
  const pair =
    mantis && tagged(119) && readyPair(a, 119) && hasJump(a) && mode(a, "dual");
  const jump = mantis && has(a, 118) && t.jump === turn();
  const spring =
    brawl(i) &&
    has(a, 128) &&
    round() &&
    t.spring !== round() &&
    mode(a, "spring");
  const knee = !!(
    state(a).hold &&
    slot(i).socket &&
    card(a.items.get(slot(i).socket)) === 126 &&
    assigned(a, 125, a.items.get(slot(i).socket))
  );
  const thermal = (mantis || gorilla) && tagged(109);
  return {
    tags: [...s.types],
    ranged: ranged(i),
    melee: isMelee(i),
    extraSP:
      Number(thermal) +
      Number(mantis && tagged(119)) +
      Number(!!spring) +
      (jump ? 2 : 0),
    spring: !!spring,
    headChoices: n === 29 && enabled(i) && stat(a, "body") >= 11 ? 2 : 1,
    edge: tagged(114),
    hyper: gorilla && tagged(112),
    knee,
    bypass: !!enhanced,
    marrow: has(a, 88) && isMelee(i),
    formula: jump ? "6d6" : tunnel ? "3d6" : pair || enhanced ? "4d6" : null,
    mapping: mantis && has(a, 118) && hasJump(a),
    tunnel: tunnel ? slot(loaded).quickhack : null,
    reach: pair
      ? 4
      : enhanced
        ? 6
        : slot(assigned(a, 1, i)).extended &&
            slot(assigned(a, 1, i)).until <= now()
          ? 4
          : 2,
  };
}
const seen = new WeakSet();
function onceAfter(r, fn) {
  const roll = r.roll;
  if (typeof roll !== "function") return;
  r.roll = async function (...args) {
    const res = await roll.apply(this, args);
    if (!seen.has(this)) {
      seen.add(this);
      await fn(this);
    }
    return res;
  };
}
export function modifyNative(r, a, i, type, extra = {}) {
  if (!r?.addMod || !a || !i) return r;
  const ctx = aim(a, extra),
    skill = i.type === "skill",
    name = skillName(i);
  if (type === "skill" || skill) {
    if (
      name === "Evasion" &&
      state(a).hold?.wire &&
      state(a).hold?.lead === false &&
      extra.wire
    )
      throw Error("Этот удар моноструной не допускает уклонения");
    const bonuses = skillBonuses(a, i, ctx);
    if (bonuses.length) r.addMod(bonuses);
    const balance = name === "Evasion" && state(a).offBalance;
    if (a.isOwner && (bonuses.length || balance)) {
      const spend = async () => {
        const flags = {};
        if (networkUse(a)) flags.linkedUse = round();
        if (
          name === "Evasion" &&
          mode(a, "kinetic") &&
          bonuses.some((b) => b.source === cards[124].ru)
        )
          flags.kinetic = round();
        if (
          meta(a).help &&
          meta(a).helpSkill === i.id &&
          i.system.stat === "tech"
        )
          flags.help = null;
        if (balance && state(a).offBalance === balance)
          await a.update({ [key("offBalance")]: null });
        if (Object.keys(flags).length) await edit(a, flags);
      };
      // Fast skill checks use their own die and still spend the same resources.
      r.spendCorgo = spend;
      onceAfter(r, spend);
    }
    return r;
  }
  if (
    ![
      "attack",
      "aimed",
      "autofire",
      "charged",
      "ricochet",
      "suppressive",
      "suppressiveFire",
    ].includes(type)
  )
    return r;
  const err = allowed(a, i, type);
  if (err) {
    globalThis.ui?.notifications?.warn(err);
    throw Error(err);
  }
  const shot = shotProfile(a, i, type, ctx);
  if (shot.bonuses.length) r.addMod(shot.bonuses);
  if (networkUse(a)) r.addMod([{ value: 1, source: cards[76].ru }]);
  r.rollCardExtraArgs ??= {};
  Object.assign(r.rollCardExtraArgs, {
    c93Evade: shot.evade,
    c93Table: shot.dv,
    c93Weapon: i.uuid,
  });

  if (slot(i).blocked || slot(i).jam) throw Error("Сначала устраните задержку");
  if (
    i.isOwner &&
    (meta(a).charge === turn() ||
      networkUse(a) ||
      shot.combo ||
      [15, 18, 28, 30, 36, 37, 38].includes(profile(i)))
  )
    onceAfter(r, async (roll) => {
      if (networkUse(a)) await edit(a, { linkedUse: round() });
      if (meta(a).charge === turn() && !isWire(i))
        await edit(a, { charge: null });
      if (shot.combo && i.system.quality === "poor")
        await i.update({ [prefix + "damaged"]: true });
      if (!enabled(i) && !shot.combo) return;
      const n = enabled(i) ? profile(i) : undefined;
      if (n === 15 && type === "autofire" && epoch()) {
        const before = slot(i).lastBurst;
        const flags = { [prefix + "lastBurst"]: round() };
        if (before === epoch() + "/" + (stamp() - 1))
          flags[prefix + "rerollFor"] = round();
        await i.update(flags);
      }
      if (n === 28 && roll.initialRoll === 1) {
        await recoil(a, i, roll);
      }
      if (
        roll.initialRoll === 1 &&
        (n === 30 ||
          (shot.combo && i.system.quality === "standard") ||
          [36, 37, 38].includes(n))
      )
        await i.update({ [prefix + "jam"]: n === 30 ? 2 : 1 });
    });
  return r;
}
export const limitedRoll = (r) =>
  r?.dice?.[0]?.results?.filter((x) => x.active && !x.cprBonus) ?? [];
async function reroll(i, r) {
  if (!r.isAutofire || !round() || slot(i).rerollFor !== round() || !i.isOwner)
    return;
  const results = limitedRoll(r);
  if (results.length !== 2) return;
  const idx = Number(results[0].result > results[1].result);
  await i.update({ [prefix + "rerollFor"]: null });
  if (
    results[idx].result >= 6 ||
    !(await foundry.applications.api.DialogV2.confirm({
      window: { title: i.name },
      content: `<p>Перебросить меньшую кость (${results[idx].result})? Новый результат обязателен.</p>`,
      rejectClose: false,
    }))
  )
    return;
  const value = (await new foundry.dice.Roll("1d6").evaluate()).total;
  results[idx].result = value;
  const count = r.critConfig?.count ?? 2,
    threshold = r.critConfig?.threshold || 6;
  const crit =
    count > 0 && results.filter((v) => v.result >= threshold).length >= count;
  r.dice[0].options.cprDamageIsCrit = crit;
  for (const v of results) v.cprSuccess = crit && v.result >= threshold;
  r._readDiceResults();
  r._computeResult();
}
export function damageNative(r, a, i) {
  if (!r || !a || !i) return r;
  r.rollCardExtraArgs ??= {};
  const x = shotRules(a, i),
    args = r.rollCardExtraArgs;
  args.c93Weapon = i.uuid;
  args.c93Tags = JSON.stringify(x.tags);
  if (x.formula && !r.isAutofire) {
    r.singleShotFormula = x.formula;
    r.baseDamageFormula = x.formula;
    r.formula = x.formula;
  }
  if (x.edge) {
    args.ignoreBelowSP = Math.max(11, Number(args.ignoreBelowSP ?? 0));
    args.ignoreArmorPercent = Math.max(
      50,
      Number(args.ignoreArmorPercent ?? 0),
    );
  }
  if (x.knee) {
    r.bonusDamage = Number(r.bonusDamage ?? 5) + 5;
    r.critConfig.bonus = r.bonusDamage;
  }
  if (x.tags.includes("armorPiercing"))
    args.ablationValue = Math.max(2, args.ablationValue ?? 1);
  if (x.tags.includes("rubber")) {
    args.ammoType = "rubber";
    args.ablationValue = 0;
    r.bonusDamage = 0;
    r.critConfig.bonus = 0;
  }
  if (x.tags.includes("explosive")) {
    r.critConfig.threshold = 5;
  }
  if (
    x.tags.some(noHarm) ||
    x.tags.includes("rubber") ||
    x.tags.includes("explosive") ||
    (card(i) === 15 && enabled(i))
  )
    onceAfter(r, async (result) => {
      if (x.tags.some(noHarm) || x.tags.includes("rubber")) {
        if (x.tags.some(noHarm)) result.resultTotal = 0;
        result.bonusDamage = 0;
        result.dice[0].options.cprDamageIsCrit = false;
        return;
      }
      if (card(i) === 15) await reroll(i, result);
      if (
        x.tags.includes("explosive") &&
        limitedRoll(result).filter((z) => z.result >= 5).length >= 2
      )
        result.dice[0].options.cprDamageIsCrit = true;
    });
  return r;
}
export function sourceOf(attack) {
  const ref = attack?.weaponRef;
  if (
    typeof ref !== "string" ||
    !/^(?:Scene\.\w{16}\.Token\.\w{16}\.)?Actor\.\w{16}\.Item\.\w{16}$/.test(
      ref,
    )
  )
    return null;
  return globalThis.fromUuidSync?.(ref) ?? null;
}
export function pending(actor, attack, form = {}) {
  const i = sourceOf(attack),
    a = i?.actor;
  if (!a) return { attack, form };
  const x = shotRules(a, i);
  if (attack.tags) x.tags = attack.tags;
  const d = range(token(a), token(actor));
  const settings = { ...form, ranged: x.ranged, distance: d ?? form.distance };
  const ap = Number(attack.ablation ?? 0);
  const harmless = x.tags.some(noHarm),
    soft = x.tags.includes("rubber");
  return {
    a,
    i,
    x,
    form: settings,
    attack: {
      ...attack,
      ...(soft || harmless ? { bonusDamage: 0, damageLethal: !soft } : {}),
      ...(harmless ? { damage: 0 } : {}),
      ablation: !harmless && !soft && ap > 0 ? ap + x.extraSP : 0,
    },
  };
}
async function choices(target, loc, count) {
  const list = injuries.filter((_, idx) =>
    loc === "head" ? idx >= 11 : idx < 11,
  );
  const result = [];
  for (let j = 0; j < count; j++) {
    const n = (await new foundry.dice.Roll("2d6").evaluate()).total;
    result.push(list.find((i) => i.roll === n));
  }
  if (count < 2 || result[0] === result[1]) return result[0];
  const n = await foundry.applications.api.DialogV2.wait({
    window: { title: "Выберите травму • " + target.name },
    content: "<p>Применится один результат.</p>",
    buttons: result.map((v, idx) => ({
      action: String(idx),
      label: v.ru,
      callback: () => idx,
    })),
    rejectClose: false,
  });
  return result[Number(n)] ?? result[0];
}
export async function plan(actor, attack, form) {
  const p = pending(actor, attack, form);
  const types = p.x?.tags ?? [];
  if (
    types.length > 1 &&
    actor.system?.stats &&
    !actor.flags?.[sys]?.krShell?.now
  ) {
    for (const [type, dv, dice] of [
      ["biotoxin", 15, 3],
      ["poison", 13, 2],
      ["sleep", 13, 0],
    ]) {
      if (
        !types.includes(type) ||
        (await check(actor, "Resist Torture/Drugs", "will")) > dv
      )
        continue;
      if (dice) {
        p.attack = {
          ...p.attack,
          damage: p.attack.damage + (await die(dice + "d6")),
          location: "body",
          ignoreArmorPercent: 100,
          ablation: 0,
          damageLethal: true,
        };
        p.form = { ...p.form, useShield: false };
      } else p.sleep = true;
    }
  }
  const crit = p.attack.bonusDamage > 0,
    head = p.attack.location === "head";
  if (
    !crit ||
    !actor.itemTypes?.criticalInjury ||
    (!p.x?.hyper &&
      !(p.x?.headChoices > 1) &&
      !has(actor, 87) &&
      !attack.bio &&
      !types.includes("expansive"))
  )
    return p;
  const chosen = await choices(
    actor,
    head || attack.bio ? "head" : "body",
    p.x?.headChoices ?? 1,
  );
  if (!chosen) return p;
  p.form = { ...p.form, criticalName: chosen.name };
  const list = [chosen];
  if (
    p.x?.hyper ||
    (types.includes("expansive") && chosen.name.startsWith("Foreign Object"))
  ) {
    const existing = new Set(
      actor.itemTypes.criticalInjury.map((j) => orig(j)),
    );
    existing.add(chosen.name);
    const pool = injuries.filter(
      (v, idx) => (head ? idx >= 11 : idx < 11) && !existing.has(v.name),
    );
    if (pool.length) {
      const weighted = pool.flatMap((v) =>
        Array(6 - Math.abs(7 - v.roll)).fill(v),
      );
      list.push(
        weighted[
          (await new foundry.dice.Roll("1d" + weighted.length).evaluate())
            .total - 1
        ],
      );
    }
  }
  p.wounds = list;
  return p;
}
export async function wounds(actor, list, burrow, event) {
  if (!list?.length) return;
  const docs = [];
  for (const inj of list) {
    const head = injuries.indexOf(inj) >= 11;
    const ref = await game.packs
      .get(sys + ".core_critical-injuries-" + (head ? "head" : "body"))
      .getDocument(inj.id);
    const data = ref.toObject();
    delete data._id;
    data.folder = null;
    data.flags ??= {};
    data.flags[sys] = { ...data.flags[sys], hitId: event, burrow: !!burrow };
    docs.push(data);
  }
  await actor.createEmbeddedDocuments("Item", docs);
}
export async function onImpact(actor, p, card, event) {
  if (card.blocked || (card.shieldAblation > 0 && card.hpReduction === 0))
    return;
  const { x, a, i } = p;
  if (p.sleep) {
    await put(actor, { ko: true, wakeAt: now() + 60 });
    await status(actor, "unconscious", true);
    await status(actor, "prone", true);
  }
  if (p.wounds) await wounds(actor, p.wounds, x?.hyper, event);
  if (!x) return;
  if (x.marrow)
    await actor.update({
      [key("offBalance")]: round() ?? true,
      [key("balanceHit")]: event,
    });
  if (x.tags.includes("incendiary") && card.rawDamageDealt > 0) {
    const { ignite } = await import("./time.js");
    await ignite(actor);
  }
  if (!a?.isOwner) return;
  const flags = {};
  if (x.spring && card.ablation > 0) flags.spring = round();
  if (x.mapping && epoch()) {
    flags.hit = round();
    flags.jump = null;
    flags.jumpTarget = null;
  }
  if (x.tunnel) {
    flags.charge = null;
    if (tier(a, /netrunner|нетран/i) > 0)
      flags.freeHack = { target: actor.uuid, id: x.tunnel, turn: turn() };
  }
  if (Object.keys(flags).length) await edit(a, flags);
  if (isWire(i) && x.tunnel)
    ui.notifications.info("Прямое соединение • доступен загруженный скрипт");
}

async function recoil(a, i, r) {
  const n = card(i);
  if (
    n === 28 &&
    r.initialRoll === 1 &&
    !a.flags?.[sys]?.krShell?.now &&
    !a.items.some(
      (o) => /cyberskull|киберчереп/i.test(orig(o)) && installed(a, o),
    )
  ) {
    const rows = [];
    for (const name of ["Concussion", "Damaged Ear"]) {
      if (injury(a).includes(name)) continue;
      const ref = injuries.find((j) => j.name === name);
      const data = (
        await game.packs
          .get(sys + ".core_critical-injuries-head")
          .getDocument(ref.id)
      ).toObject();
      delete data._id;
      data.flags[sys].recoilEnd = {
        at: now() + 6,
        battle: game.combat?.id ?? null,
        round: (game.combat?.round ?? 0) + 1,
      };
      rows.push(data);
    }
    if (rows.length) await a.createEmbeddedDocuments("Item", rows);
  }
}
