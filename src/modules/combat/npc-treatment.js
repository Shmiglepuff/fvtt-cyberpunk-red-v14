import { recordWound } from "../gm-console/core/downtime.js";
import { isEra2077 } from "../system/era-2077.js";
import { SYSTEM_ID as sys, esc } from "../gm-console/core/util.js";
import { alias, check } from "./npc-actions.js";
import { battlefield } from "./npc-board.js";
import { stamp } from "./npc-field.js";
import { currentTherapy, supplies, therapy, careState } from "./npc-care.js";
import { inReach, hour, day } from "./npc-triage.js";
import { label as t } from "./npc-labels.js";

const flag = "flags." + sys + ".npcCare.";
const hpKey = "system.derivedStats.hp.value";
const humanityKey = "system.derivedStats.humanity.value";
const stop = () => {
  throw Error(t("pauseReason"));
};
function validate(c, plan) {
  const { board, self } = battlefield(c);
  const u = c.parent.combatants.get(plan.target);
  const option = board.care?.find(
    (v) =>
      v.target === plan.target &&
      v.action === plan.action &&
      v.item === plan.care.item &&
      v.armor === plan.care.armor &&
      v.dv === plan.dv &&
      v.skill === plan.care.skill,
  );
  if (!u || !option || (!option.self && !inReach(board, self.p, option.p)))
    stop();
  return { a: u.actor, unit: u, option };
}
async function timed(actor, kind, timer, extra = {}) {
  const wake = kind === "outCold";
  const data = {
    name: t(kind),
    img: wake
      ? "icons/svg/unconscious.svg"
      : (extra.img ?? "icons/svg/regen.svg"),
    statuses: wake ? ["unconscious"] : [],
    transfer: false,
    flags: { [sys]: { npcTherapy: { kind, ...timer, ...extra } } },
  };
  const existing = actor.effects.find((e) => therapy(e)?.kind === kind);
  if (existing) await existing.update({ ...data, disabled: false });
  else await actor.createEmbeddedDocuments("ActiveEffect", [data]);
}
async function stabilize(c, plan, guard, rolls) {
  const { option } = validate(c, plan);
  const skill = check(c.actor, option.skill);
  if (!supplies(c.actor).bag) skill.addMod([{ value: -2, source: t("noKit") }]);
  await skill.roll();
  rolls.push(skill);
  guard();
  const { a, unit } = validate(c, plan);
  const result =
    t(option.skill) +
    " " +
    skill.resultTotal +
    " / " +
    t("dv") +
    " " +
    plan.dv +
    " · ";
  if (skill.resultTotal <= plan.dv) {
    await c.setFlag(sys, "npcAidAttempts." + unit.id, {
      hp: a.system.derivedStats.hp.value,
      base: option.base,
    });
    return result + t("failAid");
  }
  const changes = { [flag + "stable"]: true };
  if (plan.dv === 15) {
    changes[hpKey] = 1;
    changes["system.derivedStats.deathSave.penalty"] = 0;
    await timed(a, "outCold", stamp(c.parent));
  }
  await a.update(changes);
  return result + t("stable") + (plan.dv === 15 ? " · " + t("outCold") : "");
}
async function administer(c, plan, guard, rolls) {
  const { a, option } = validate(c, plan);
  const kind = option.action,
    item = c.actor.items.get(option.item);
  if (!item || item.system.amount < 1) stop();
  const now = game.time.worldTime;
  const change = {};
  let detail = "",
    loss = 0;
  if (kind === "lace") {
    const roll = await new Roll("2d6").evaluate();
    rolls.push(roll);
    loss = roll.total;
    guard();
    validate(c, plan);
    change[humanityKey] = a.system.derivedStats.humanity.value - loss;
    change["system.stats.emp.value"] = Math.floor(change[humanityKey] / 10);
    detail = " · " + t("hl") + " −" + loss;
  } else {
    change[flag + kind] = now + day;
    if (kind === "speedheal") {
      change[hpKey] = a.system.derivedStats.hp.value + option.healing;
      detail = " · +" + option.healing + " HP";
    }
  }
  // Resource commit is the boundary for GM takeover. Never duplicate a dose.
  const before = item.system.amount;
  await item.update({ "system.amount": before - 1 });
  try {
    await a.update(change);
  } catch (error) {
    if (item.system.amount === before - 1)
      await item.update({ "system.amount": before });
    throw error;
  }
  if (kind !== "speedheal")
    await timed(
      a,
      kind,
      { until: now + (kind === "stim" ? hour : day) },
      { img: item.img, loss },
    );
  return t(kind) + detail;
}
export async function treat(c, plan, guard) {
  guard();
  const { a, unit, option } = validate(c, plan);
  const rolls = [];
  const now = game.time.worldTime;
  let outcome;
  switch (plan.action) {
    case "stabilize":
      outcome = await stabilize(c, plan, guard, rolls);
      break;
    case "berserk": {
      const item = a.items.get(option.item);
      await timed(a, "berserk", stamp(c.parent), {
        source: item.id,
        img: item.img,
      });
      await a.update({ [flag + "berserk"]: now + 60 + hour });
      outcome = t("berserk");
      break;
    }
    case "repair": {
      const armor = a.items.get(option.armor);
      const patch = {};
      for (const location of ["bodyLocation", "headLocation"])
        if (armor.system[location]?.ablation > 0)
          patch["system." + location + ".ablation"] = 0;
      await armor.update(patch);
      await a.update({ [flag + "repair"]: now + day });
      outcome = t("repair") + " · " + armor.name;
      break;
    }
    case "lace":
    case "stim":
    case "speedheal":
      outcome = await administer(c, plan, guard, rolls);
      break;
    default:
      stop();
  }
  const title = alias(c) + (unit === c ? "" : " → " + alias(unit));
  await ChatMessage.create({
    speaker: { scene: c.parent.scene.id, token: c.token.id, alias: alias(c) },
    content: "<b>" + esc(title) + "</b><br>" + esc(outcome),
    rolls,
  });
  return title + " · " + outcome;
}

// Track only actors with a pending effect. The active GM settles each timer once,
// including when game time advances between encounters.
const patients = new Map();
const pending = new Set();
function track(a) {
  if (!a?.uuid || !a.effects) return;
  if (a.effects.some((e) => therapy(e))) patients.set(a.uuid, a);
  else patients.delete(a.uuid);
}
async function withdrawal(a, e) {
  const data = therapy(e);
  const roll = check(a, "resistTortureOrDrugs");
  await roll.roll();
  const success = roll.resultTotal > 17;
  if (success) {
    const h = a.system.derivedStats.humanity;
    const restored = Math.min(h.max, h.value + data.loss);
    await a.update({
      [humanityKey]: restored,
      "system.stats.emp.value": Math.floor(restored / 10),
    });
    await e.delete();
  } else {
    await e.update({
      name: t("addict"),
      ["flags." + sys + ".npcTherapy"]:
        new foundry.data.operators.ForcedDeletion(),
      ["flags." + sys + ".npcAddiction"]: true,
      "system.changes": [
        { key: "system.stats.ref.value", type: "add", value: "-2" },
      ],
    });
  }
  await ChatMessage.create({
    whisper: ChatMessage.getWhisperRecipients("GM").map((u) => u.id),
    rolls: [roll],
    content:
      esc(a.name) +
      " · " +
      roll.resultTotal +
      " / " +
      t("dv") +
      " 17 · " +
      t(success ? "restoreHL" : "addict"),
  });
}
async function settle() {
  if (game.user !== game.users.activeGM) return;
  for (const [id, original] of patients) {
    const a = fromUuidSync(id);
    if (!a) {
      patients.delete(id);
      continue;
    }
    if (a !== original) track(a);
    for (const e of Array.from(a.effects)) {
      const data = therapy(e);
      if (!data || pending.has(e.uuid) || currentTherapy(data)) continue;
      const key = e.uuid;
      pending.add(key);
      try {
        if (data.kind === "lace") await withdrawal(a, e);
        else await e.delete();
      } finally {
        pending.delete(key);
      }
    }
    track(a);
  }
}
export function registerCare() {
  const refresh = () => {
    for (const a of game.actors) track(a);
    for (const token of canvas.scene?.tokens ?? [])
      if (!token.actorLink) track(token.actor);
    settle().catch(console.warn);
  };
  Hooks.on("ready", refresh);
  Hooks.on("canvasReady", refresh);
  Hooks.on("createActiveEffect", (e) => {
    if (e.parent?.documentName === "Actor" && therapy(e)) track(e.parent);
  });
  Hooks.on("preUpdateActor", (a, patch) => {
    const value = foundry.utils.getProperty(patch, hpKey);
    if (
      a.type === "character" &&
      Number.isFinite(value) &&
      value < a.system.derivedStats.hp.value &&
      isEra2077()
    ) {
      const { year, month } = game.time.components;
      const records = recordWound(
        a.flags?.[sys]?.downtime?.injuries,
        year + "-" + (month + 1),
        a.system.derivedStats.hp,
        value,
      );
      if (records)
        foundry.utils.setProperty(
          patch,
          "flags." + sys + ".downtime.injuries",
          records,
        );
    }
    if (
      careState(a).stable &&
      Number.isFinite(value) &&
      value < a.system.derivedStats.hp.value
    )
      foundry.utils.setProperty(patch, flag + "stable", false);
  });
  for (const event of [
    "updateWorldTime",
    "updateCombat",
    "deleteCombat",
    "userConnected",
  ])
    Hooks.on(event, () => {
      if (patients.size) settle().catch(console.warn);
    });
}
