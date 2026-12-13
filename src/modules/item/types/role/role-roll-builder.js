import * as CPRRolls from "../../../rolls/cpr-rolls.js";
import CPRMod from "../../../rolls/cpr-modifiers.js";
import SystemUtils from "../../../utils/cpr-systemUtils.js";

/**
 * Role ability roll construction helpers for CPRRoleItem.
 */

function resolveAbilityRollInputs(actor, { stat, skill }) {
  let statName = "--";
  let statValue = 0;
  let skillName = "--";
  let skillValue = 0;
  let skillList;

  if (stat && stat !== "--") {
    statName = stat;
    statValue = actor.getStat(statName);
  }

  if (skill && skill !== "--" && skill !== "varying") {
    skillName = skill?.name ?? skill;
    const skillObject = actor.itemTypes.skill.find((i) => skillName === i.name);
    if (skillObject !== undefined) {
      skillValue = skillObject.system.level;
    } else {
      SystemUtils.DisplayMessage(
        "error",
        SystemUtils.Localize("CPR.noskillbythatname"),
      );
    }
  } else if (skill === "varying") {
    skillName = "varying";
    skillList =
      stat && stat !== "--"
        ? actor.itemTypes.skill.filter((s) => s.system.stat === stat)
        : actor.itemTypes.skill;
  }

  return { statName, statValue, skillName, skillValue, skillList };
}

export function buildRoleAbilityRoll(roleItem, actor, rollInfo) {
  const cprItemData = roleItem.system;
  let roleName = cprItemData.mainRoleAbility;
  let roleValue = 0;
  let resolved = {
    statName: "--",
    statValue: 0,
    skillName: "--",
    skillValue: 0,
    skillList: undefined,
  };

  if (rollInfo.rollSubType === "mainRoleAbility") {
    if (cprItemData.addRoleAbilityRank) {
      roleValue = Number.parseInt(cprItemData.rank, 10) || 0;
    }
    resolved = resolveAbilityRollInputs(actor, {
      stat: cprItemData.stat,
      skill: cprItemData.skill,
    });
  } else if (rollInfo.rollSubType === "subRoleAbility") {
    const subRoleAbility = cprItemData.abilities.find(
      (a) => a.name === rollInfo.subRoleName,
    );
    if (subRoleAbility) {
      roleName = subRoleAbility.name;
      roleValue = Number.parseInt(subRoleAbility.rank, 10) || 0;
      resolved = resolveAbilityRollInputs(actor, {
        stat: subRoleAbility.stat,
        skill: subRoleAbility.skill,
      });
    }
  }

  const effects = Array.from(actor.allApplicableEffects());
  const filteredMods = CPRMod.getAllModifiers(effects).filter(
    (m) => !m.isSituational || (m.isSituational && m.onByDefault),
  );

  const skillSlug = SystemUtils.slugify(resolved.skillName);
  const skillMods = CPRMod.getRelevantMods(filteredMods, [
    skillSlug,
    `${skillSlug}Hearing`,
    `${skillSlug}Sight`,
  ]);
  const roleMods = CPRMod.getRelevantMods(
    filteredMods,
    SystemUtils.slugify(roleName),
  );
  const allActionsMods = CPRMod.getRelevantMods(filteredMods, [
    "allActions",
    "allActionsSpeech",
    "allActionsHands",
  ]);

  const cprRoll = CPRRolls.CPRRoleRoll.create(
    roleName,
    roleValue,
    resolved.skillName,
    resolved.skillValue,
    resolved.statName,
    resolved.statValue,
    resolved.skillList,
  );
  cprRoll.addMod(skillMods);
  cprRoll.addMod(roleMods);
  cprRoll.addMod(allActionsMods);
  cprRoll.addMod([
    {
      value: actor.getWoundStateMods(),
      source: SystemUtils.Localize(
        "CPR.rolls.modifiers.sources.woundStatePenalty",
      ),
    },
  ]);
  return cprRoll;
}
