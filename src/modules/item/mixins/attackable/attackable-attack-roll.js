import { fireProfile, tune } from "../../../system/corgo/gear.js";
import { enabled, recovery, text } from "../../../system/corgo/rules.js";
import * as CPRRolls from "../../../rolls/cpr-rolls.js";
import Rules from "../../../utils/cpr-rules.js";
import CPRMod from "../../../rolls/cpr-modifiers.js";
import SystemUtils from "../../../utils/cpr-systemUtils.js";
import {
  resolveWeaponTechType,
  WEAPON_TECH_RULES,
} from "../../../system/era-2077.js";

/**
 * Attack roll construction (single shot, aimed, autofire, suppressive)
 * for the Attackable mixin.
 */

function findActorSkill(actor, skillName) {
  return (
    actor.itemTypes?.skill?.find((i) => i.name === skillName) ??
    actor.items.find((i) => i.type === "skill" && i.name === skillName) ??
    actor.items.find((i) => i.name === skillName)
  );
}

export function createAttackRoll(item, type, actor) {
  const cprWeaponData = item.system;
  const weaponName = item.name;
  const { weaponType } = cprWeaponData;
  let targetSkillName = cprWeaponData.weaponSkill;
  let skillItem = findActorSkill(actor, targetSkillName);

  if (
    type === CPRRolls.rollTypes.SUPPRESSIVE ||
    type === CPRRolls.rollTypes.AUTOFIRE
  ) {
    targetSkillName = "Autofire";
    skillItem =
      findActorSkill(actor, "Autofire") ??
      actor.itemTypes?.skill?.find((s) =>
        /^(автоогонь|автоматический огонь|очередь|autofire)$/iu.test(
          s.name.trim(),
        ),
      );
    const supportsMode =
      type === CPRRolls.rollTypes.AUTOFIRE
        ? (cprWeaponData.fireModes.autoFire ?? 0) > 0
        : Boolean(cprWeaponData.fireModes.suppressiveFire);
    if (!supportsMode) {
      if (
        cprWeaponData.weaponType !== "smg" &&
        cprWeaponData.weaponType !== "heavySmg" &&
        cprWeaponData.weaponType !== "assaultRifle"
      ) {
        Rules.lawyer(false, "CPR.messages.weaponDoesntSupportAltMode");
      }
    }
  }

  if (!skillItem) {
    SystemUtils.DisplayMessage(
      "warn",
      `${SystemUtils.Localize("CPR.noskillbythatname")}: ${targetSkillName}`,
    );
  }
  const skillName = skillItem?.name ?? targetSkillName ?? "";
  const skillValue = skillItem ? actor.getSkillLevel(skillName) : 0;

  const statName =
    cprWeaponData.isRanged && cprWeaponData.weaponType !== "thrownWeapon"
      ? "ref"
      : "dex";
  const niceStatName = SystemUtils.Localize(`CPR.global.stats.${statName}`);
  const statValue = actor.getStat(statName);

  let roleMods = [];
  for (const r of actor.itemTypes.role ?? []) {
    roleMods = roleMods.concat(r.getRoleMods(skillName));
    roleMods = roleMods.concat(r.getRoleMods("attack", true));
  }
  roleMods = roleMods.filter(
    (m) => !m.isSituational || (m.isSituational && m.onByDefault),
  );

  const fumbleRecovery = (actor.itemTypes.role ?? []).reduce((rr, role) => {
    return (
      rr ||
      role.getRoleMods("fumbleRecovery", true).reduce((rm, mod) => {
        return rm || mod.value >= 1;
      }, false)
    );
  }, false);

  const effects = Array.from(actor.allApplicableEffects());
  const filteredMods = CPRMod.getAllModifiers(effects).filter(
    (m) => !m.isSituational || (m.isSituational && m.onByDefault),
  );

  const skillSlug = SystemUtils.slugify(skillName);
  const skillMods = CPRMod.getRelevantMods(filteredMods, [
    skillSlug,
    `${skillSlug}Hearing`,
    `${skillSlug}Sight`,
  ]);

  const attackMods = CPRMod.getRelevantMods(filteredMods, "universalAttack");
  const aimedShotMods = CPRMod.getRelevantMods(filteredMods, "aimedShot");
  const rangedMods = CPRMod.getRelevantMods(filteredMods, "ranged");
  const meleeMods = CPRMod.getRelevantMods(filteredMods, "melee");
  const autofireMods = CPRMod.getRelevantMods(filteredMods, "autofire");
  const suppressiveMods = CPRMod.getRelevantMods(filteredMods, "suppressive");
  const singleShotMods = CPRMod.getRelevantMods(filteredMods, "singleShot");
  const allActionsMods = CPRMod.getRelevantMods(filteredMods, [
    "allActions",
    "allActionsSpeech",
    "allActionsHands",
  ]);

  const weaponTechType = resolveWeaponTechType(cprWeaponData);
  let effectiveType = type;
  if (
    effectiveType === CPRRolls.rollTypes.RICOCHET &&
    (!cprWeaponData.isRanged || weaponTechType !== "power")
  ) {
    effectiveType = CPRRolls.rollTypes.ATTACK;
  } else if (
    effectiveType === CPRRolls.rollTypes.CHARGED &&
    (!cprWeaponData.isRanged || weaponTechType !== "tech")
  ) {
    effectiveType = CPRRolls.rollTypes.ATTACK;
  }

  let cprRoll;
  switch (effectiveType) {
    case CPRRolls.rollTypes.AIMED: {
      cprRoll = CPRRolls.CPRAimedAttackRoll.create(
        weaponName,
        niceStatName,
        statValue,
        skillName,
        skillValue,
        weaponType,
      );
      cprRoll.addMod(aimedShotMods);
      if (cprWeaponData.isRanged) {
        cprRoll.addMod(singleShotMods);
        cprRoll.addMod(rangedMods);
      } else {
        cprRoll.addMod(meleeMods);
      }
      break;
    }
    case CPRRolls.rollTypes.AUTOFIRE: {
      cprRoll = CPRRolls.CPRAutofireRoll.create(
        weaponName,
        niceStatName,
        statValue,
        skillName,
        skillValue,
        weaponType,
      );
      // `skillMods` already carries `bonuses.autofire` when skillSlug === "autofire".
      if (skillSlug !== "autofire") {
        cprRoll.addMod(autofireMods);
      }
      cprRoll.addMod(rangedMods);
      break;
    }
    case CPRRolls.rollTypes.SUPPRESSIVE: {
      cprRoll = CPRRolls.CPRSuppressiveFireRoll.create(
        weaponName,
        niceStatName,
        statValue,
        skillName,
        skillValue,
        weaponType,
      );
      cprRoll.addMod(suppressiveMods);
      cprRoll.addMod(rangedMods);
      break;
    }
    case CPRRolls.rollTypes.RICOCHET: {
      cprRoll = CPRRolls.CPRAttackRoll.create(
        weaponName,
        niceStatName,
        statValue,
        skillName,
        skillValue,
        weaponType,
      );
      cprRoll.addMod([
        {
          value: WEAPON_TECH_RULES.power.ricochetPenalty,
          source: SystemUtils.Localize("CPR.cp2077.weaponMod.ricochet"),
        },
      ]);
      cprRoll.addMod(singleShotMods);
      cprRoll.addMod(rangedMods);
      cprRoll.rollCardExtraArgs.cp2077Mode = "ricochet";
      break;
    }
    case CPRRolls.rollTypes.CHARGED: {
      cprRoll = CPRRolls.CPRAttackRoll.create(
        weaponName,
        niceStatName,
        statValue,
        skillName,
        skillValue,
        weaponType,
      );
      cprRoll.addMod(singleShotMods);
      cprRoll.addMod(rangedMods);
      cprRoll.rollCardExtraArgs.cp2077Mode = "charged";
      break;
    }
    default: {
      cprRoll = CPRRolls.CPRAttackRoll.create(
        weaponName,
        niceStatName,
        statValue,
        skillName,
        skillValue,
        weaponType,
      );
      if (cprWeaponData.isRanged) {
        cprRoll.addMod(singleShotMods);
        cprRoll.addMod(rangedMods);
      } else {
        cprRoll.addMod(meleeMods);
      }
    }
  }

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
  cprRoll.addMod(skillMods);
  cprRoll.addMod(attackMods);
  cprRoll.addMod(roleMods);
  cprRoll.addMod(allActionsMods);

  let relevantUpgradeMods = [];
  if (SystemUtils.hasMixin(item.type, "upgradable")) {
    relevantUpgradeMods = item
      .getAllUpgradeMods("attackmod")
      .filter((m) => (m.isSituational && m.onByDefault) || !m.isSituational);
    cprRoll.addMod(relevantUpgradeMods);
  }

  // Only include base weapon attackmod when no active upgrade overrides it.
  if (!relevantUpgradeMods.some((m) => m.type === "override")) {
    cprRoll.addMod([
      {
        value: cprWeaponData.attackmod,
        source: item.name,
        category: "combat",
        key: "bonuses.universalAttack",
      },
    ]);
  }

  // Official CEMK 2077 Smart Weapon targeting bonus (+1 to Attack & Autofire checks).
  if (weaponTechType !== "standard") {
    cprRoll.rollCardExtraArgs.weaponTechType = weaponTechType;
  }
  const hasSmartRebuildAttackMod = relevantUpgradeMods.some(
    (m) =>
      m.type === "override" ||
      (Number(m.value) > 0 &&
        /smart\s*weapon\s*rebuild|переделка.*умн/i.test(
          String(m.source || ""),
        )),
  );
  if (weaponTechType === "smart" && !hasSmartRebuildAttackMod) {
    cprRoll.addMod([
      {
        value: WEAPON_TECH_RULES.smart.attackBonus,
        source: SystemUtils.Localize("CPR.cp2077.weaponMod.smartTargeting"),
        category: "combat",
      },
    ]);
  }

  if (enabled("recovery") && recovery(actor) >= 5) cprRoll.corgoRecovery = true;
  const tuning = tune(item);
  if (tuning.attack)
    cprRoll.addMod([
      {
        value: tuning.attack,
        source: text("tuning"),
        category: "combat",
        key: "bonuses.universalAttack",
      },
    ]);
  if (fumbleRecovery || fireProfile(item).noFumble) {
    cprRoll.ignoreCritFail = true;
  }

  if (cprRoll instanceof CPRRolls.CPRAttackRoll && cprWeaponData.isRanged) {
    Rules.lawyer(
      item.hasAmmo(cprRoll),
      "CPR.messages.weaponAttackOutOfBullets",
    );
  }
  return cprRoll;
}
