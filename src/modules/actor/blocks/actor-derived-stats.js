import { gear as corgo } from "../../automation/rules.js";
import { active as usingDose, fixed, limits } from "../../automation/rules.js";
import { relief, passiveRelief } from "../../combat/npc-care.js";
import SystemUtils from "../../utils/cpr-systemUtils.js";

/**
 * Base bonus initialization, derived stats computation, wound states,
 * and max HP / max Humanity calculations for CPRActor.
 */

const STATIC_BONUS_KEYS = [
  "run",
  "walk",
  "deathSavePenalty",
  "hands",
  "initiative",
  "maxHp",
  "maxHumanity",
  "universalAttack",
  "universalDamage",
  "universalDamageReduction",
  "hasPainSuppression",
  "speed",
  "perception_net",
  "attack",
  "defense",
  "rez",
  "brainDamageReduction",
  "aimedShot",
  "melee",
  "ranged",
  "autofire",
  "suppressive",
  "singleShot",
  "allActions",
];

export function initActorBonuses(actor) {
  const bonuses = {};
  for (const item of actor.items) {
    if (item.type === "skill") {
      bonuses[SystemUtils.slugify(item.name)] = 0;
    } else if (item.type === "role") {
      bonuses[SystemUtils.slugify(item.system.mainRoleAbility)] = 0;
      for (const ability of item.system.abilities ?? []) {
        bonuses[SystemUtils.slugify(ability.name)] = 0;
      }
    }
  }
  for (const key of STATIC_BONUS_KEYS) {
    bonuses[key] = 0;
  }
  actor.bonuses = bonuses;
}

export function setWoundState(actor) {
  const { derivedStats } = actor.system;
  let newState = "invalidState";
  if (derivedStats.hp.value < 1) {
    newState = "mortallyWounded";
  } else if (derivedStats.hp.value < derivedStats.seriouslyWounded) {
    newState = "seriouslyWounded";
  } else if (derivedStats.hp.value < derivedStats.hp.max) {
    newState = "lightlyWounded";
  } else if (derivedStats.hp.value === derivedStats.hp.max) {
    newState = "notWounded";
  }
  derivedStats.currentWoundState = newState;
}

export function calculateDerivedStats(actor) {
  const cprData = actor.system;
  const { derivedStats } = cprData;

  limits(actor);
  derivedStats.walk.value = Math.max(
    0,
    cprData.stats.move.value * 2 + (actor.bonuses?.walk ?? 0),
  );
  derivedStats.run.value = Math.max(
    0,
    cprData.stats.move.value * 4 +
      (corgo(actor, 120) ? 8 : 0) +
      (actor.bonuses?.run ?? 0),
  );
  derivedStats.seriouslyWounded = Math.ceil(derivedStats.hp.max / 2);

  const overrides = actor.flags?.["cyberpunk-red-core"]?.manualDerived;
  if (overrides && actor.type === "character") {
    for (const key of ["walk", "run", "seriouslyWounded"]) {
      const value = overrides[key];
      if (!Number.isSafeInteger(value) || value < 0) continue;
      if (key === "seriouslyWounded") derivedStats.seriouslyWounded = value;
      else derivedStats[key].value = value;
    }
  }

  let basePenalty = 0;
  for (const criticalInjury of actor.itemTypes.criticalInjury ?? []) {
    if (!fixed(criticalInjury) && criticalInjury.system.deathSaveIncrease) {
      basePenalty += 1;
    }
  }
  derivedStats.deathSave.basePenalty = basePenalty;
  derivedStats.deathSave.value =
    derivedStats.deathSave.penalty + derivedStats.deathSave.basePenalty;

  derivedStats.hp.value = Math.min(derivedStats.hp.value, derivedStats.hp.max);
  derivedStats.humanity.value = Math.min(
    derivedStats.humanity.value,
    derivedStats.humanity.max,
  );

  setWoundState(actor);
}

export function getWoundStateMods(actor) {
  const state = actor.getWoundState();
  if (state === "mortallyWounded") return relief(actor, true) ? 0 : -4;
  if (
    state === "seriouslyWounded" &&
    (usingDose(actor, "Stim") || usingDose(actor, "Black Lace"))
  )
    return 0;
  if (state === "seriouslyWounded" && relief(actor)) return 0;
  if (state === "seriouslyWounded" && !passiveRelief(actor)) {
    return -2;
  }
  return 0;
}

export function calcMaxHp(actor) {
  const { stats } = actor.system;
  return (
    10 +
    5 * Math.ceil((stats.will.value + stats.body.value) / 2) +
    (actor.bonuses?.maxHp ?? 0)
  );
}

export function calcMaxHumanity(actor) {
  const { stats } = actor.system;
  let cyberwarePenalty = 0;
  const installedCyberware = (actor.itemTypes.cyberware ?? []).filter(
    (cw) => cw.system.isInstalledInActor,
  );
  for (const cyberware of installedCyberware) {
    if (cyberware.system.type === "borgware") {
      cyberwarePenalty += 4;
    } else if (parseInt(cyberware.system.humanityLoss.static, 10) > 0) {
      cyberwarePenalty += 2;
    }
  }
  return (
    10 * stats.emp.max - cyberwarePenalty + (actor.bonuses?.maxHumanity ?? 0)
  );
}

export async function setMaxHumanity(actor) {
  const maxHumanity = calcMaxHumanity(actor);
  const { humanity } = actor.system.derivedStats;
  const empValue = Math.floor(Math.min(humanity.value, maxHumanity) / 10);
  const updateData = {
    "system.derivedStats.humanity.max": maxHumanity,
    "system.stats.emp.value": empValue,
  };
  if (humanity.value > maxHumanity) {
    updateData["system.derivedStats.humanity.value"] = maxHumanity;
  }
  return actor.update(updateData);
}
