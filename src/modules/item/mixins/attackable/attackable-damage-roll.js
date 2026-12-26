import { text } from "../../../system/corgo/rules.js";
import { fireProfile, shotDamage, tune } from "../../../system/corgo/gear.js";
import * as CPRRolls from "../../../rolls/cpr-rolls.js";
import CPRMod from "../../../rolls/cpr-modifiers.js";
import SystemUtils from "../../../utils/cpr-systemUtils.js";
import {
  resolveWeaponTechType,
  WEAPON_TECH_RULES,
} from "../../../system/era-2077.js";

/**
 * Damage roll construction and weapon/unarmed/ammo-override damage calculation
 * for the Attackable mixin.
 */

export function computeWeaponDamage(item) {
  let { damage } = item.system;
  const { weaponType } = item.system;
  const actorBodyStat = item.actor?.system?.stats?.body?.value;

  if (
    (weaponType === "unarmed" || weaponType === "martialArts") &&
    item.system.unarmedAutomaticCalculation &&
    Number.isFinite(actorBodyStat)
  ) {
    if (actorBodyStat <= 4) {
      if (
        weaponType === "unarmed" &&
        (item.actor.itemTypes?.cyberware ?? []).some(
          (c) =>
            c.system.type === "cyberArm" &&
            c.system.isInstalled === true &&
            c.system.isFoundational === true,
        )
      ) {
        damage = "2d6";
      } else {
        damage = "1d6";
      }
    } else if (actorBodyStat <= 6) {
      damage = "2d6";
    } else if (actorBodyStat <= 10) {
      damage = "3d6";
    } else {
      damage = "4d6";
    }
  }

  const damageOverride = item._getLoadedAmmoProp("overrides")?.damage;
  if (damageOverride?.mode === "set") {
    damage = damageOverride.value;
  } else if (damageOverride?.mode === "modify") {
    const overrideVal = String(damageOverride.value ?? "");
    const overrideDiceMod = overrideVal.match(/([+-]?\d+)/);
    const overrideResultMod = overrideVal.match(/d6\s*([+-]\d+)/i);
    if (!overrideDiceMod) {
      SystemUtils.DisplayMessage(
        "warn",
        `This ammo's damage override has an invalid value (${damageOverride.value}). Check the ammo's settings.`,
      );
      return damage;
    }
    const currentDamageStr = String(damage ?? "");
    const currentDamageDie = currentDamageStr.match(/\d+/);
    if (!currentDamageDie) {
      return damage;
    }
    const currentDamageResultMod = currentDamageStr.match(/d6\s*([+-]\d+)/i);
    const newDamage =
      Number.parseInt(currentDamageDie[0], 10) +
      Number.parseInt(overrideDiceMod[0], 10);
    const minMatch = String(damageOverride.minimum ?? "").match(/\d+/);
    const minimumDamage = minMatch ? Number.parseInt(minMatch[0], 10) : 1;

    if (newDamage <= minimumDamage) {
      damage = damageOverride.minimum || `${minimumDamage}d6`;
    } else {
      damage = `${newDamage}d6`;
    }
    if (overrideResultMod) {
      damage += overrideResultMod[1];
    }
    if (currentDamageResultMod) {
      damage += currentDamageResultMod[1];
    }
  }

  return damage;
}

export function createDamageRoll(item, type, actor) {
  const cprWeaponData = item.system;
  const rollName = item.name;
  const { weaponType } = cprWeaponData;
  let damage = item.getWeaponDamage();

  let relevantUpgradeMods = [];
  if (SystemUtils.hasMixin(item.type, "upgradable")) {
    relevantUpgradeMods = item
      .getAllUpgradeMods("damage")
      .filter((m) => (m.isSituational && m.onByDefault) || !m.isSituational);
    const overrideMod = relevantUpgradeMods.find((m) => m.type === "override");
    if (overrideMod?.value) {
      damage = `${overrideMod.value}`;
    }
  }

  const weaponTechType = resolveWeaponTechType(cprWeaponData);
  const weaponCrit = cprWeaponData.damageCrit ?? {};
  const ammoCrit = item._getLoadedAmmoProp("overrides")?.crit;
  const critConfig =
    ammoCrit?.override === true
      ? {
          threshold: ammoCrit.threshold,
          count: ammoCrit.count,
          bonus: ammoCrit.bonus,
        }
      : {
          threshold: weaponCrit.threshold ?? 0,
          count: weaponCrit.count ?? 2,
          bonus: weaponCrit.bonus ?? 5,
        };
  // Official CEMK 2077 Power Weapon rule: +5 bonus damage on Critical Injuries
  // (skipped only if loaded ammo explicitly suppresses critical bonus to 0).
  const ammoZeroesCrit =
    ammoCrit?.override === true && Number(ammoCrit.bonus) === 0;
  if (
    weaponTechType === "power" &&
    (critConfig.count ?? 2) > 0 &&
    !ammoZeroesCrit
  ) {
    critConfig.bonus =
      (critConfig.bonus ?? 5) + WEAPON_TECH_RULES.power.critBonusDelta;
  }
  const profile = fireProfile(item);
  if (profile.noCrit) {
    critConfig.count = 0;
    critConfig.bonus = 0;
  }
  if (profile.crit && critConfig.count)
    critConfig.threshold = Math.min(critConfig.threshold || 6, profile.crit);
  if (profile.cb && critConfig.bonus > 0) critConfig.bonus += profile.cb;
  damage = shotDamage(damage, profile);
  Hooks.callAll("cprDamageCrit", { item, actor, config: critConfig });

  const cprRoll = CPRRolls.CPRDamageRoll.create(
    rollName,
    damage,
    weaponType,
    critConfig,
    item.getRollData(),
  );

  let autoFireMax = cprWeaponData.fireModes.autoFire;
  if (
    autoFireMax === 0 &&
    (cprWeaponData.weaponType === "smg" ||
      cprWeaponData.weaponType === "heavySmg" ||
      cprWeaponData.weaponType === "assaultRifle")
  ) {
    autoFireMax = cprWeaponData.weaponType === "assaultRifle" ? 4 : 3;
  }

  const autofireOverride = item._getLoadedAmmoProp("overrides")?.autofire;
  cprRoll.corgoAutoDie = profile.autoDie;
  cprRoll.corgoMinimum = profile.minAF ?? 1;
  cprRoll.configureAutofire(
    cprRoll.corgoMinimum,
    autoFireMax,
    autofireOverride,
  );

  switch (type) {
    case CPRRolls.rollTypes.AIMED:
      cprRoll.isAimed = true;
      cprRoll.location = "head";
      break;
    case CPRRolls.rollTypes.AUTOFIRE:
      cprRoll.setAutofire();
      break;
    default:
      break;
  }

  cprRoll.rollCardExtraArgs.ablationValue = 1;
  if (cprWeaponData.isRanged) {
    const ammoType = item._getLoadedAmmoProp("type");
    const ammoVariety = item._getLoadedAmmoProp("variety");
    const ablationValue = item._getLoadedAmmoProp("ablationValue");
    if (ammoType !== undefined) {
      cprRoll.rollCardExtraArgs.ammoType = ammoType;
    }
    if (ammoVariety !== undefined) {
      cprRoll.rollCardExtraArgs.ammoVariety = ammoVariety;
    }
    if (ablationValue !== undefined) {
      cprRoll.rollCardExtraArgs.ablationValue = ablationValue;
    }
  }

  let effectiveIgnoreArmorPercent = cprWeaponData.canIgnoreArmor
    ? Number(cprWeaponData.ignoreArmorPercent) || 0
    : 0;
  const effectiveIgnoreBelowSP = cprWeaponData.canIgnoreArmor
    ? Number(cprWeaponData.ignoreBelowSP) || 0
    : 0;
  // Official CEMK 2077 Tech Weapon Charged Shot: halves target personal armor SP & pierces thin cover.
  if (
    cprWeaponData.isRanged &&
    weaponTechType === "tech" &&
    type === CPRRolls.rollTypes.CHARGED
  ) {
    effectiveIgnoreArmorPercent = Math.max(
      effectiveIgnoreArmorPercent,
      WEAPON_TECH_RULES.tech.chargedIgnoreArmorPercent,
    );
    cprRoll.rollCardExtraArgs.cp2077Mode = "charged";
  }
  if (weaponTechType !== "standard") {
    cprRoll.rollCardExtraArgs.weaponTechType = weaponTechType;
  }

  cprRoll.rollCardExtraArgs.ignoreArmorPercent = effectiveIgnoreArmorPercent;
  cprRoll.rollCardExtraArgs.ignoreBelowSP = effectiveIgnoreBelowSP;

  let roleMods = [];
  for (const r of actor.itemTypes.role ?? []) {
    roleMods = roleMods.concat(r.getRoleMods("damage", true));
  }
  roleMods = roleMods.filter(
    (m) => !m.isSituational || (m.isSituational && m.onByDefault),
  );
  const tuning = tune(item);
  if (tuning.bonus)
    cprRoll.addMod([
      {
        value: tuning.bonus,
        source: text("tuning"),
        category: "combat",
        key: "bonuses.universalDamage",
      },
    ]);
  if (tuning.ablate) cprRoll.rollCardExtraArgs.ablationValue += tuning.ablate;
  cprRoll.addMod(roleMods);
  cprRoll.addMod(relevantUpgradeMods.filter((m) => m.type !== "override"));

  const effects = Array.from(actor.allApplicableEffects());
  const filteredMods = CPRMod.getAllModifiers(effects).filter(
    (m) => !m.isSituational || (m.isSituational && m.onByDefault),
  );
  cprRoll.addMod(CPRMod.getRelevantMods(filteredMods, "universalDamage"));
  return cprRoll;
}
