import SystemUtils from "../utils/cpr-systemUtils.js";

/**
 * Per-roll-type situational modifier resolution extracted from CPRMod.
 */

const GLOBAL_ACTION_KEYS = new Set([
  "bonuses.allActions",
  "bonuses.allActionsSpeech",
  "bonuses.allActionsHands",
]);

/**
 * Gather situational modifiers applicable to the given roll across active
 * effects, roles, and upgradable items.
 *
 * @param {Array<CPRMod>} allSituationalMods
 * @param {CPRRoll} rollData
 * @param {CPRItem|null} item
 * @param {CPRActor|null} actor
 * @returns {Array<CPRMod>}
 */
export function resolveSituationalRollMods(
  allSituationalMods,
  rollData,
  item,
  actor,
) {
  const prototypeChain = SystemUtils.getPrototypeChain(rollData);
  const roles = actor?.itemTypes?.role ?? [];
  let filteredMods = [];

  // Global action mods (excluded from death saves, luck, damage, initiative).
  if (
    !prototypeChain.includes("CPRDeathSaveRoll") &&
    !prototypeChain.includes("CPRLuckRoll") &&
    !prototypeChain.includes("CPRDamageRoll") &&
    !prototypeChain.includes("CPRInitiative")
  ) {
    filteredMods = filteredMods.concat(
      allSituationalMods.filter((m) => GLOBAL_ACTION_KEYS.has(m.key)),
    );
  }

  // Skill mods.
  if (
    (prototypeChain.includes("CPRSkillRoll") ||
      prototypeChain.includes("CPRRoleRoll")) &&
    !prototypeChain.includes("CPRInterfaceRoll")
  ) {
    const skillSlug = SystemUtils.slugify(rollData.skillName ?? "");
    const skillKeys = new Set([
      `bonuses.${skillSlug}`,
      `bonuses.${skillSlug}Hearing`,
      `bonuses.${skillSlug}Sight`,
    ]);
    filteredMods = filteredMods.concat(
      allSituationalMods.filter((m) => skillKeys.has(m.key)),
    );

    for (const r of roles) {
      filteredMods = filteredMods.concat(
        r.getRoleMods(rollData.skillName).filter((m) => m.isSituational),
      );
    }
  }

  // Initiative mods.
  if (prototypeChain.includes("CPRInitiative")) {
    filteredMods = filteredMods.concat(
      allSituationalMods.filter((m) => m.key === "bonuses.initiative"),
    );
    for (const r of roles) {
      filteredMods = filteredMods.concat(
        r.getRoleMods("initiative", true).filter((m) => m.isSituational),
      );
    }
  }

  // Attack mods.
  if (prototypeChain.includes("CPRAttackRoll")) {
    const attackRollBonusKeys = new Set(["bonuses.universalAttack"]);
    if (item?.system?.isRanged) {
      attackRollBonusKeys.add("bonuses.ranged");
    } else {
      attackRollBonusKeys.add("bonuses.melee");
    }

    if (prototypeChain[0] === "CPRAttackRoll") {
      attackRollBonusKeys.add("bonuses.singleShot");
    } else if (prototypeChain.includes("CPRAimedAttackRoll")) {
      attackRollBonusKeys.add("bonuses.singleShot");
      attackRollBonusKeys.add("bonuses.aimedShot");
    } else if (prototypeChain.includes("CPRAutofireRoll")) {
      if (!filteredMods.some((m) => m.key === "bonuses.autofire")) {
        attackRollBonusKeys.add("bonuses.autofire");
      }
    } else if (prototypeChain.includes("CPRSuppressiveFireRoll")) {
      attackRollBonusKeys.add("bonuses.suppressive");
    }

    filteredMods = filteredMods.concat(
      allSituationalMods.filter((m) => attackRollBonusKeys.has(m.key)),
    );

    if (item && SystemUtils.hasMixin(item.type, "upgradable")) {
      filteredMods = filteredMods.concat(
        item.getAllUpgradeMods("attackmod").filter((m) => m.isSituational),
      );
    }

    for (const r of roles) {
      filteredMods = filteredMods.concat(
        r.getRoleMods("attack", true).filter((m) => m.isSituational),
      );
    }
  }

  // Damage mods.
  if (prototypeChain.includes("CPRDamageRoll")) {
    filteredMods = filteredMods.concat(
      allSituationalMods.filter((m) => m.key === "bonuses.universalDamage"),
    );

    if (item && SystemUtils.hasMixin(item.type, "upgradable")) {
      filteredMods = filteredMods.concat(
        item.getAllUpgradeMods("damage").filter((m) => m.isSituational),
      );
    }

    for (const r of roles) {
      filteredMods = filteredMods.concat(
        r.getRoleMods("damage", true).filter((m) => m.isSituational),
      );
    }
  }

  // Role mods.
  if (prototypeChain.includes("CPRRoleRoll")) {
    const roleKey = `bonuses.${SystemUtils.slugify(rollData.roleName ?? "")}`;
    filteredMods = filteredMods.concat(
      allSituationalMods.filter((m) => m.key === roleKey),
    );
  }

  // Netrunner interface mods.
  if (prototypeChain.includes("CPRInterfaceRoll")) {
    const netKeys = new Set([`bonuses.${rollData.ability}`]);
    if (rollData.ability === "zap") {
      netKeys.add("bonuses.attack");
      netKeys.add("bonuses.universalAttack");
    } else if (rollData.ability === "attack") {
      netKeys.add("bonuses.universalAttack");
    }
    filteredMods = filteredMods.concat(
      allSituationalMods.filter((m) => netKeys.has(m.key)),
    );
  }

  // Death Save mods.
  if (prototypeChain.includes("CPRDeathSaveRoll")) {
    filteredMods = filteredMods.concat(
      allSituationalMods.filter((m) => m.key === "bonuses.deathSavePenalty"),
    );
  }

  return filteredMods;
}
