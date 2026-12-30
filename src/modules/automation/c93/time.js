import {
  sys,
  hp,
  key,
  state,
  stat,
  now,
  round,
  card,
  orig,
  day,
  requireThat as ok,
} from "../rules.js";
import { die, put, status, HP, lock } from "../actions.js";
import {
  slot,
  prefix,
  enabled,
  burn,
  has,
  meta,
  turn,
  online,
  owned,
} from "./profiles.js";
const edit = (a, changes) => put(a, { loadout: { ...meta(a), ...changes } });
const locs = ["headLocation", "bodyLocation"];
const armor = (i) =>
  i.type === "armor" &&
  (([53, 98, 135].includes(card(i)) && enabled(i)) ||
    /skinweave|subdermal|подкожн|кожн.*плетен/i.test(orig(i)));
export function wear(i, data) {
  if (!armor(i)) return;
  for (const loc of locs) {
    const v =
      data.system?.[loc]?.ablation ?? data["system." + loc + ".ablation"];
    if (v > i.system?.[loc]?.ablation) {
      foundry.utils.setProperty(data, prefix + loc, {
        loss: now(),
        checked: Math.floor(now() / day),
      });
    }
  }
}
export async function maintain(a, natural = false) {
  const patches = [],
    today = Math.floor(now() / day);
  for (const i of owned(a).filter(armor)) {
    const n = card(i),
      patch = { _id: i.id };
    for (const loc of locs) {
      const value = i.system[loc]?.ablation;
      if (!value) continue;
      const saved = slot(i)[loc],
        loss = saved?.loss ?? now();
      let repair = 0;
      if (n === 135) {
        if (now() - loss >= 600) repair = value;
      } else if (n === 98 || n === 53)
        repair = Math.max(
          0,
          today - Math.max(saved?.checked ?? today, Math.floor(loss / day) + 1),
        );
      else if (natural && online(a, i)) repair = 1;
      if (natural && ![53, 135].includes(n) && online(a, i) && has(a, 95))
        repair++;
      if (!saved || saved.checked !== today || repair)
        patch[prefix + loc] = { loss, checked: today };
      if (repair)
        patch["system." + loc + ".ablation"] = Math.max(0, value - repair);
    }
    if (Object.keys(patch).length > 1) patches.push(patch);
  }
  if (patches.length) await a.updateEmbeddedDocuments("Item", patches);
}
export async function awaken(a) {
  if (!has(a, 136) || state(a).relic || hp(a).value > 0) return false;
  await put(a, {
    ko: true,
    wakeAt: null,
    relic: { at: now() + 21600, awake: false },
  });
  await status(a, "unconscious", true);
  return true;
}
export async function instability(a) {
  const r = state(a).relic;
  ok(
    game.user.isGM && r?.awake && r.stab < 8,
    "Приступ назначает ГМ при СТАБ ниже 8",
  );
  const cost = await die("1d6"),
    passed = r.stab < 5 && cost === 6;
  await put(a, {
    skip: (state(a).skip || 0) + 2,
    relic: {
      ...r,
      stab: r.stab - cost,
      ...(r.stab - cost < 0 && r.stab >= 0 ? { at: now() + 3600 } : {}),
      ...(passed ? { engramUntil: now() + 3600 } : {}),
    },
  });
  return "СТАБ −" + cost + (passed ? " • энграмма управляет телом час" : "");
}
export async function tick93(a) {
  const r = state(a).relic,
    m = meta(a);
  if (m.breath && m.breath <= now() && !round()) {
    const hits = Math.floor((now() - m.breath) / 3) + 1;
    await a.update({
      [key("loadout.breath")]: m.breath + hits * 3,
      [HP]: hp(a).value - Number(stat(a, "body")) * hits,
    });
  }
  if (r?.engramUntil && r.engramUntil <= now()) {
    const until = r.engramUntil + 15,
      ko = until > now();
    await put(a, {
      relic: { ...r, engramUntil: null },
      ...(ko ? { ko: true, wakeAt: until } : {}),
    });
    if (ko) await status(a, "unconscious", true);
  }
  await maintain(a);
}
export async function ignite(a) {
  if (!burn(a, 2)) return;
  await edit(a, { flames: true });
}
export async function newTurn(a) {
  const m = meta(a),
    f = {};
  if (m.netBonus) f.netBonus = null;
  if (m.breath && m.breath <= now() && m.gasp !== turn()) {
    f.gasp = turn();
    f.breath = now() + 3;
    await a.update({ [HP]: hp(a).value - stat(a, "body") });
  }
  if (Object.keys(f).length) await edit(a, f);
}
export async function endTurn(a) {
  const m = meta(a),
    f = {};
  if (m.flames && m.burnAt !== turn()) {
    const damage = burn(a, 2);
    f.burnAt = turn();
    if (!damage) f.flames = false;
    if (damage) await a.update({ [HP]: hp(a).value - damage });
  }
  if (Object.keys(f).length) await edit(a, f);
}
export async function initiative(a, combat = game.combat, rolled = false) {
  if (!combat?.started || !a) return;
  const c = combat.combatants.find((v) => v.actor?.uuid === a.uuid);
  if (!c || !Number.isFinite(c.initiative)) return;
  const prev = c.flags?.[sys]?.mox;
  const active = has(a, 9) && (combat.round === 1 || !!prev);
  if (prev === active || (!active && prev == null)) return;
  if (prev == null && combat.round > 1) return;
  await c.update({
    ["flags." + sys + ".mox"]: active,
    ...(!rolled ? { initiative: c.initiative + (active ? 1 : -1) } : {}),
  });
}
export function netBonus(a) {
  return has(a, 71) && meta(a).netBonus === turn() ? 1 : 0;
}
export async function netCheck(a, roll, dv) {
  const m = meta(a),
    changes = {};
  let score = roll.total;
  if (
    has(a, 89) &&
    roll.dice?.[0]?.results?.[0]?.result === 1 &&
    (!round() || m.phoenix !== round())
  ) {
    const first = roll.dice[0];
    score += 1 - first.total;
    changes.phoenix = round();
  }
  if (score > dv && m.netBonus) changes.netBonus = null;
  if (score <= dv && has(a, 71) && !(m.netReady > now()) && !m.netBonus) {
    changes.netBonus = turn();
    changes.netReady = now() + 60;
  }
  if (Object.keys(changes).length) await edit(a, changes);
  return score;
}
export function registerTime(handles) {
  Hooks.on("preUpdateItem", wear);
  Hooks.on("preUpdateActor", (a, data) => {
    if (Array.isArray(data.items))
      for (const row of data.items) {
        const i = a.items.get(row._id);
        if (i) wear(i, row);
      }
  });
  const run = (fn) =>
    void lock(fn).catch((e) => ui.notifications.warn(e.message));
  for (const name of ["createItem", "deleteItem"]) {
    Hooks.on(name, (i) => {
      if (card(i) === 9 && handles(i.actor)) run(() => initiative(i.actor));
    });
  }
  Hooks.on("updateItem", (i, c) => {
    if (card(i) === 9 && handles(i.actor) && c.system?.equipped !== undefined)
      run(() => initiative(i.actor));
  });
  Hooks.on("updateActor", (a, c) => {
    if (
      handles(a) &&
      c.items?.some?.(
        (row) =>
          card(a.items.get(row._id)) === 9 &&
          row.system?.equipped !== undefined,
      )
    )
      run(() => initiative(a));
  });
  Hooks.on("updateCombat", (combat, data) => {
    if (!("round" in data || "turn" in data) || !combat.started) return;
    if (
      combat.previous?.round === combat.round &&
      combat.previous?.combatantId === combat.combatant?.id
    )
      return;
    const prev = combat.combatants.get(combat.previous?.combatantId)?.actor;
    if (handles(prev) && meta(prev).flames) run(() => endTurn(prev));
    const next = combat.combatant?.actor;
    if (handles(next)) run(() => newTurn(next));
    if (combat.round === 1)
      for (const c of combat.combatants)
        if (handles(c.actor) && c.actor.items.some((i) => card(i) === 9))
          run(() => initiative(c.actor, combat, true));
  });
}
