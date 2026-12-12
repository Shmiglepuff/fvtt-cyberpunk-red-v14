import * as CPRRolls from "../../rolls/cpr-rolls.js";
import Rules from "../../utils/cpr-rules.js";
import CPRMod from "../../rolls/cpr-modifiers.js";
import SystemUtils from "../../utils/cpr-systemUtils.js";

/**
 * The Attackable mixin is for items that can be attacked with (weapons,
 * cyberweapons, secondary-weapon upgrades).
 */
const Attackable = function Attackable() {
  /**
   * Dispatcher for interacting with the attackable item.
   *
   * @async
   * @param {CPRActor} actor
   * @param {*} actionAttributes
   */
  this._weaponAction = async function _weaponAction(actor, actionAttributes) {
    const actionData = actionAttributes?.["data-action"]?.nodeValue;
    switch (actionData) {
      case "select-ammo":
        return this.load();
      case "reload-ammo":
        return this.reload();
      case "measure-dv":
        return this._setDvTable(actor, this.system.dvTable);
      default:
        return Promise.resolve();
    }
  };

  /**
   * Reduce the ammo count for this item after firing it.
   *
   * @param {CPRRoll} cprRoll
   */
  this.dischargeItem = function dischargeItem(cprRoll) {
    const discharged = this.bulletConsumption(cprRoll);
    this.setWeaponAmmo(`${-discharged}`);
  };

  /**
   * Create a CPRAttackRoll object for the item.
   *
   * @param {String} type
   * @param {CPRActor} actor
   * @returns {CPRAttackRoll}
   */
  this._createAttackRoll = function _createAttackRoll(type, actor) {
    const cprWeaponData = this.system;
    const weaponName = this.name;
    const { weaponType } = cprWeaponData;
    let targetSkillName = cprWeaponData.weaponSkill;
    let skillItem = actor.items.find((i) => i.name === targetSkillName);

    if (
      type === CPRRolls.rollTypes.SUPPRESSIVE ||
      type === CPRRolls.rollTypes.AUTOFIRE
    ) {
      targetSkillName = "Autofire";
      skillItem = actor.items.find((i) => i.name === "Autofire");
      if (!cprWeaponData.fireModes.suppressiveFire) {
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

    let statName;
    if (cprWeaponData.isRanged && cprWeaponData.weaponType !== "thrownWeapon") {
      statName = "ref";
    } else {
      statName = "dex";
    }
    const niceStatName = SystemUtils.Localize(`CPR.global.stats.${statName}`);
    const statValue = actor.getStat(statName);

    let roleMods = [];
    actor.itemTypes.role.forEach((r) => {
      roleMods = roleMods.concat(r.getRoleMods(skillName));
      roleMods = roleMods.concat(r.getRoleMods("attack", true));
    });
    roleMods = roleMods.filter(
      (m) => !m.isSituational || (m.isSituational && m.onByDefault),
    );

    const fumbleRecovery = actor.itemTypes.role.reduce((rr, role) => {
      return (
        rr ||
        role.getRoleMods("fumbleRecovery", true).reduce((rm, mod) => {
          return rm || mod.value >= 1;
        }, false)
      );
    }, false);

    const effects = Array.from(actor.allApplicableEffects());
    const allMods = CPRMod.getAllModifiers(effects);
    const filteredMods = allMods.filter(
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

    let cprRoll;
    switch (type) {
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
        cprRoll.addMod(cprWeaponData.isRanged ? rangedMods : meleeMods);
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
        cprRoll.addMod(autofireMods);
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
      default:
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
    if (SystemUtils.hasMixin(this.type, "upgradable")) {
      relevantUpgradeMods = this.getAllUpgradeMods("attackmod").filter(
        (m) => (m.isSituational && m.onByDefault) || !m.isSituational,
      );
      cprRoll.addMod(relevantUpgradeMods);
    }

    if (
      relevantUpgradeMods.length === 0 ||
      relevantUpgradeMods.some((m) => m.type !== "override")
    ) {
      cprRoll.addMod([
        {
          value: cprWeaponData.attackmod,
          source: this.name,
          category: "combat",
          key: "bonuses.universalAttack",
        },
      ]);
    }

    if (fumbleRecovery >= 1) {
      cprRoll.wasCritical = cprRoll.wasCritSuccess;
    }

    if (cprRoll instanceof CPRRolls.CPRAttackRoll && cprWeaponData.isRanged) {
      Rules.lawyer(
        this.hasAmmo(cprRoll),
        "CPR.messages.weaponAttackOutOfBullets",
      );
    }
    return cprRoll;
  };

  /**
   * Create a CPRDamageRoll object for the item.
   *
   * @param {String} type
   * @param {CPRActor} actor
   * @returns {CPRDamageRoll}
   */
  this._createDamageRoll = function _createDamageRoll(type, actor) {
    const cprWeaponData = this.system;
    const rollName = this.name;
    const { weaponType } = cprWeaponData;
    let damage = this.getWeaponDamage();

    let relevantUpgradeMods = [];
    if (SystemUtils.hasMixin(this.type, "upgradable")) {
      relevantUpgradeMods = this.getAllUpgradeMods("damage").filter(
        (m) => (m.isSituational && m.onByDefault) || !m.isSituational,
      );
      const overrideMod = relevantUpgradeMods.find(
        (m) => m.type === "override",
      );
      if (overrideMod?.value) {
        damage = `${overrideMod.value}`;
      }
    }

    const weaponCrit = cprWeaponData.damageCrit ?? {};
    const ammoCrit = this._getLoadedAmmoProp("overrides")?.crit;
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
    Hooks.callAll("cprDamageCrit", { item: this, actor, config: critConfig });

    const cprRoll = CPRRolls.CPRDamageRoll.create(
      rollName,
      damage,
      weaponType,
      critConfig,
      this.getRollData(),
    );

    // Derive fallback autofire cap locally without mutating live weapon system data.
    let autoFireMax = cprWeaponData.fireModes.autoFire;
    if (
      autoFireMax === 0 &&
      (cprWeaponData.weaponType === "smg" ||
        cprWeaponData.weaponType === "heavySmg" ||
        cprWeaponData.weaponType === "assaultRifle")
    ) {
      autoFireMax = cprWeaponData.weaponType === "assaultRifle" ? 4 : 3;
    }

    const autofireOverride = this._getLoadedAmmoProp("overrides")?.autofire;
    cprRoll.configureAutofire(1, autoFireMax, autofireOverride);

    switch (type) {
      case CPRRolls.rollTypes.AIMED: {
        cprRoll.isAimed = true;
        cprRoll.location = "head";
        break;
      }
      case CPRRolls.rollTypes.AUTOFIRE: {
        cprRoll.setAutofire();
        break;
      }
      default:
    }

    cprRoll.rollCardExtraArgs.ablationValue = 1;

    if (cprWeaponData.isRanged) {
      const ammoType = this._getLoadedAmmoProp("type");
      const ammoVariety = this._getLoadedAmmoProp("variety");
      const ablationValue = this._getLoadedAmmoProp("ablationValue");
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

    cprRoll.rollCardExtraArgs.ignoreArmorPercent =
      cprWeaponData.ignoreArmorPercent;
    cprRoll.rollCardExtraArgs.ignoreBelowSP = cprWeaponData.ignoreBelowSP;

    let roleMods = [];
    actor.itemTypes.role.forEach((r) => {
      roleMods = roleMods.concat(r.getRoleMods("damage", true));
    });
    roleMods = roleMods.filter(
      (m) => !m.isSituational || (m.isSituational && m.onByDefault),
    );
    cprRoll.addMod(roleMods);

    cprRoll.addMod(relevantUpgradeMods.filter((m) => m.type !== "override"));

    const effects = Array.from(actor.allApplicableEffects());
    const allMods = CPRMod.getAllModifiers(effects);
    const filteredMods = allMods.filter(
      (m) => !m.isSituational || (m.isSituational && m.onByDefault),
    );

    const damageMods = CPRMod.getRelevantMods(filteredMods, "universalDamage");
    cprRoll.addMod(damageMods);
    return cprRoll;
  };

  /**
   * Calculate weapon damage, factoring unarmed/martial arts BODY scaling and
   * loaded ammo overrides.
   *
   * @returns {String}
   */
  this.getWeaponDamage = function _getWeaponDamage() {
    let { damage } = this.system;
    const { weaponType } = this.system;
    if (
      (weaponType === "unarmed" || weaponType === "martialArts") &&
      this.system.unarmedAutomaticCalculation &&
      this.actor
    ) {
      const actorBodyStat = this.actor.system.stats.body.value;
      if (actorBodyStat <= 4) {
        if (
          weaponType === "unarmed" &&
          this.actor.itemTypes.cyberware.some(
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

    const damageOverride = this._getLoadedAmmoProp("overrides")?.damage;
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
  };

  /**
   * Get mods to the attack roll from upgrades.
   *
   * @returns {Number}
   */
  this._getAttackMod = function _getAttackMod() {
    const cprWeaponData = this.system;
    let returnValue =
      typeof cprWeaponData.attackmod !== "undefined"
        ? cprWeaponData.attackmod
        : 0;
    const upgradeData = this.getTotalUpgradeValues("attackmod");
    returnValue =
      upgradeData.type === "override"
        ? upgradeData.value
        : returnValue + upgradeData.value;
    return returnValue;
  };
};

export default Attackable;
