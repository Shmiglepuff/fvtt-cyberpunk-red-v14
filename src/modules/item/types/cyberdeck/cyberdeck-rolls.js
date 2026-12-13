import CPR from "../../../system/config.js";
import * as CPRRolls from "../../../rolls/cpr-rolls.js";
import CPRMod from "../../../rolls/cpr-modifiers.js";
import LOGGER from "../../../utils/cpr-logger.js";
import SystemUtils from "../../../utils/cpr-systemUtils.js";

/**
 * Cyberdeck Program & Interface roll construction helpers for CPRCyberdeckItem.
 */

function applyCyberdeckRollModifiers(
  cprRoll,
  actor,
  { isDamage, abilityKey, roleName },
) {
  const effects = Array.from(actor.allApplicableEffects());
  const filteredMods = CPRMod.getAllModifiers(effects).filter(
    (m) => !m.isSituational || (m.isSituational && m.onByDefault),
  );

  if (isDamage) {
    cprRoll.addMod(CPRMod.getRelevantMods(filteredMods, "universalDamage"));
    return;
  }

  cprRoll.addMod(CPRMod.getRelevantMods(filteredMods, abilityKey));
  cprRoll.addMod(
    CPRMod.getRelevantMods(filteredMods, SystemUtils.slugify(roleName)),
  );
  cprRoll.addMod(
    CPRMod.getRelevantMods(filteredMods, [
      "allActions",
      "allActionsSpeech",
      "allActionsHands",
    ]),
  );
  cprRoll.addMod([
    {
      value: actor.getWoundStateMods(),
      source: SystemUtils.Localize(
        "CPR.rolls.modifiers.sources.woundStatePenalty",
      ),
    },
  ]);
}

export function createCyberdeckProgramRoll(cyberdeck, actor, extraData = {}) {
  const { programId, executionType } = extraData;
  const program = actor.getOwnedItem(programId);
  if (!program) {
    LOGGER.error(
      `_createCyberdeckRoll | CPRCyberdeckItem | Unable to locate program ${programId}.`,
    );
    return CPRRolls.CPRRoll.create("Unknown Program", "1d10");
  }

  const roleName = extraData.netRoleItem?.system?.mainRoleAbility ?? "";
  const roleValue =
    Number.parseInt(extraData.netRoleItem?.system?.rank, 10) || 0;
  const pgmName = program.name;
  const statValue = program.system[executionType];
  const statName = SystemUtils.Localize(
    `CPR.global.blackIce.stats.${executionType}`,
  );
  const damageFormula =
    program.system.damage.standard || program.system.damage.blackIce || "1d6";

  let cprRoll;
  switch (executionType) {
    case "atk": {
      cprRoll = CPRRolls.CPRInterfaceRoll.create(
        "attack",
        roleName,
        roleValue,
        statName,
        statValue,
      );
      cprRoll.rollCardExtraArgs.program = program;
      cprRoll.rollCardExtraArgs.cyberdeck = cyberdeck;
      cprRoll.ability = "attack";
      cprRoll.setProgramRollCard();
      break;
    }
    case "def": {
      cprRoll = CPRRolls.CPRInterfaceRoll.create(
        "defense",
        roleName,
        roleValue,
        statName,
        statValue,
      );
      cprRoll.ability = "defense";
      break;
    }
    case "damage": {
      cprRoll = CPRRolls.CPRDamageRoll.create(
        pgmName,
        damageFormula,
        "program",
      );
      cprRoll.rollCardExtraArgs.program = program;
      cprRoll.setNetCombat(pgmName);
      break;
    }
    default:
      break;
  }

  if (!cprRoll) return null;
  cprRoll.rollTitle = pgmName;

  applyCyberdeckRollModifiers(cprRoll, actor, {
    isDamage: executionType === "damage",
    abilityKey: cprRoll.ability,
    roleName,
  });
  return cprRoll;
}

export function createCyberdeckInterfaceRoll(cyberdeck, actor, rollInfo = {}) {
  const roleName = rollInfo.netRoleItem?.system?.mainRoleAbility ?? "";
  const roleValue =
    Number.parseInt(rollInfo.netRoleItem?.system?.rank, 10) || 0;
  const interfaceAbility =
    rollInfo.interfaceAbility === "perception"
      ? "perception_net"
      : rollInfo.interfaceAbility;

  let rollTitle;
  switch (interfaceAbility) {
    case "speed":
      rollTitle = SystemUtils.Localize("CPR.global.generic.speed");
      break;
    case "defense":
      rollTitle = SystemUtils.Localize("CPR.global.generic.defense");
      break;
    case "perception_net":
      rollTitle = SystemUtils.Localize(
        CPR.interfaceAbilities.perception ?? "CPR.effectSheet.netrun.perception",
      );
      break;
    default:
      rollTitle = SystemUtils.Localize(CPR.interfaceAbilities[interfaceAbility]);
  }

  let cprRoll;
  if (rollInfo.executionType === "damage") {
    const zap = SystemUtils.Localize(
      "CPR.global.role.netrunner.interfaceAbility.zap",
    );
    cprRoll = CPRRolls.CPRDamageRoll.create(zap, "1d6", "program");
    cprRoll.setNetCombat(zap);
  } else {
    const rollType = interfaceAbility === "zap" ? "attack" : "action";
    cprRoll = CPRRolls.CPRInterfaceRoll.create(rollType, roleName, roleValue);
    cprRoll.ability = interfaceAbility;
    cprRoll.rollCardExtraArgs.cyberdeck = cyberdeck;
  }

  cprRoll.rollTitle = rollTitle;
  applyCyberdeckRollModifiers(cprRoll, actor, {
    isDamage: rollInfo.executionType === "damage",
    abilityKey: interfaceAbility,
    roleName,
  });
  return cprRoll;
}
