import { mode, relicStage, has } from "../../automation/c93/profiles.js";
import { awaken } from "../../automation/c93/time.js";
import { modify } from "../../automation/rules.js";
import CPR from "../../system/config.js";
import * as CPRRolls from "../../rolls/cpr-rolls.js";
import SystemUtils from "../../utils/cpr-systemUtils.js";
import CPRMod from "../../rolls/cpr-modifiers.js";

/**
 * Actor-level roll creation and Death Save processing helpers.
 */

function getActiveActorMods(actor) {
  const effects = Array.from(actor.allApplicableEffects());
  const allMods = CPRMod.getAllModifiers(effects);
  return allMods.filter(
    (m) => !m.isSituational || (m.isSituational && m.onByDefault),
  );
}

export function createStatRoll(actor, statName) {
  const niceStatName = SystemUtils.Localize(CPR.statList[statName]);
  const statValue = actor.getStat(statName);
  const cprRoll = CPRRolls.CPRStatRoll.create(niceStatName, statValue);

  const filteredMods = getActiveActorMods(actor);
  const allActionsMods = CPRMod.getRelevantMods(filteredMods, [
    "allActions",
    "allActionsSpeech",
    "allActionsHands",
  ]);

  cprRoll.addMod(allActionsMods);
  cprRoll.addMod([
    {
      value: actor.getArmorPenaltyMods(statName),
      source: SystemUtils.Format("CPR.rolls.modifiers.sources.armorPenalty", {
        stat: niceStatName,
      }),
    },
    {
      value: actor.getWoundStateMods(),
      source: SystemUtils.Localize(
        "CPR.rolls.modifiers.sources.woundStatePenalty",
      ),
    },
  ]);
  return modify(cprRoll, actor);
}

export function createFacedownRoll(actor) {
  const statName = "cool";
  const niceStatName = SystemUtils.Localize(CPR.statList[statName]);
  const statValue = actor.getStat(statName);
  const repValue =
    actor.system.reputation.value +
    (has(actor, 136) && mode(actor, "witness") && relicStage(actor) < 9
      ? 2
      : 0);
  const cprRoll = CPRRolls.CPRFacedownRoll.create(
    niceStatName,
    statValue,
    repValue,
  );

  const filteredMods = getActiveActorMods(actor);
  cprRoll.addMod(
    CPRMod.getRelevantMods(filteredMods, [
      "allActions",
      "allActionsSpeech",
      "allActionsHands",
    ]),
  );
  return modify(cprRoll, actor);
}

export function createDeathSaveRoll(actor) {
  const deathSavePenalty = actor.system.derivedStats.deathSave.penalty;
  const deathSaveBasePenalty = actor.system.derivedStats.deathSave.basePenalty;
  const bodyStat = actor.system.stats.body.value;
  const cprRoll = CPRRolls.CPRDeathSaveRoll.create(
    deathSavePenalty,
    deathSaveBasePenalty,
    bodyStat,
  );

  const filteredMods = getActiveActorMods(actor);
  cprRoll.addMod(CPRMod.getRelevantMods(filteredMods, "deathSavePenalty"));
  return cprRoll;
}

export function createLuckRoll(actor) {
  const variant = game.settings.get(game.system.id, "homebrewLuckRollVariant");
  const { luck } = actor.system.stats;
  const luckTarget = variant === "current" ? luck.value : luck.max;
  return CPRRolls.CPRLuckRoll.create(luckTarget, variant);
}

export function createActorRoll(actor, type, name) {
  switch (type) {
    case CPRRolls.rollTypes.STAT:
      return createStatRoll(actor, name);
    case CPRRolls.rollTypes.DEATHSAVE:
      return createDeathSaveRoll(actor);
    case CPRRolls.rollTypes.LUCKROLL:
      return createLuckRoll(actor);
    case CPRRolls.rollTypes.FACEDOWN:
      return createFacedownRoll(actor);
    default:
      return undefined;
  }
}

export async function processDeathSave(actor, cprRoll) {
  const success = SystemUtils.Localize("CPR.rolls.success");
  const failed = SystemUtils.Localize("CPR.rolls.failed");
  let saveResult =
    cprRoll.resultTotal < actor.system.stats.body.value ? success : failed;
  if (cprRoll.initialRoll === 10) {
    saveResult = failed;
  }
  if (saveResult === failed && (await awaken(actor)))
    return "Релик • пробуждение через 6 ч";
  if (saveResult === success) {
    const deathPenalty = actor.system.derivedStats.deathSave.penalty + 1;
    await actor.update({
      "system.derivedStats.deathSave.penalty": deathPenalty,
    });
  }
  return saveResult;
}

export function increaseDeathPenalty(actor) {
  const deathPenalty = actor.system.derivedStats.deathSave.penalty + 1;
  return actor.update({
    "system.derivedStats.deathSave.penalty": deathPenalty,
  });
}

export function resetDeathPenalty(actor) {
  return actor.update({ "system.derivedStats.deathSave.penalty": 0 });
}
