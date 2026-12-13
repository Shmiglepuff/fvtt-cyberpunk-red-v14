import CPR from "../system/config.js";
import SystemUtils from "../utils/cpr-systemUtils.js";

const CHANGE_TYPE_TO_MODE = {
  custom: 0,
  multiply: 1,
  add: 2,
  subtract: "subtract",
  downgrade: 3,
  upgrade: 4,
  override: 5,
};

const MODE_TO_CHANGE_TYPE = {
  0: "custom",
  1: "multiply",
  2: "add",
  3: "downgrade",
  4: "upgrade",
  5: "override",
};

const GLOBAL_ACTION_KEYS = new Set([
  "bonuses.allActions",
  "bonuses.allActionsSpeech",
  "bonuses.allActionsHands",
]);

export default class CPRMod {
  /**
   * @param {ActiveEffect} effect - Active Effect from an actor or embedded item.
   * @param {object} change - Individual change on the Active Effect.
   * @param {number} [changeIndex] - Optional known index to avoid O(C) indexOf scan.
   */
  constructor(effect, change, changeIndex) {
    const effectChanges = effect.system?.changes ?? effect.changes ?? [];
    const index =
      changeIndex !== undefined ? changeIndex : effectChanges.indexOf(change);
    const changeFlags = effect.flags?.[game.system.id]?.changes;
    this.category = changeFlags?.cats?.[index] ?? "custom";
    this.isSituational = Boolean(
      changeFlags?.situational?.[index]?.isSituational,
    );
    this.onByDefault = Boolean(changeFlags?.situational?.[index]?.onByDefault);
    this.id = `${change.key}-${effect.id}-${index}`;
    this.source = effect.name;
    const parsedVal = Number.parseInt(change.value, 10);
    this.value = Number.isFinite(parsedVal) ? parsedVal : 0;
    this.key = change.key;
    const changeType = change.type ?? MODE_TO_CHANGE_TYPE[change.mode];
    this.changeType = changeType;
    this.changeMode = CHANGE_TYPE_TO_MODE[changeType];
  }

  /**
   * Convert each change on each active (non-suppressed, non-disabled) Effect
   * into a CPRMod.
   *
   * @param {Array<ActiveEffect>} effects
   * @param {boolean} [getDisabled=false]
   * @returns {Array<CPRMod>}
   */
  static getAllModifiers(effects, getDisabled = false) {
    const allModifiers = [];
    for (const effect of effects ?? []) {
      const isSuppressed = Boolean(
        effect.isSuppressed || effect.system?.isSuppressed,
      );
      if ((!isSuppressed && !effect.disabled) || getDisabled) {
        const effectChanges = effect.system?.changes ?? effect.changes ?? [];
        for (let index = 0; index < effectChanges.length; index += 1) {
          allModifiers.push(new CPRMod(effect, effectChanges[index], index));
        }
      }
    }
    return allModifiers;
  }

  /**
   * Filter modifiers matching a bonus key (or list of bonus keys).
   *
   * @param {Array<CPRMod>} modifiers
   * @param {string|string[]} key
   * @returns {Array<CPRMod>}
   */
  static getRelevantMods(modifiers, key) {
    if (Array.isArray(key)) {
      const keySet = new Set(key);
      return modifiers.filter((m) => {
        const stripped = m.key.startsWith("bonuses.")
          ? m.key.slice("bonuses.".length)
          : m.key;
        return keySet.has(stripped);
      });
    }
    const targetKey = `bonuses.${key}`;
    return modifiers.filter((m) => m.key === targetKey);
  }

  /**
   * Gather situational modifiers applicable to the given roll.
   *
   * @param {CPRRoll} rollData
   * @param {Array<ActiveEffect>} effects
   * @param {CPRItem|null} item
   * @param {CPRActor|null} actor
   * @returns {Array<CPRMod>}
   */
  static getSituationalRollMods(rollData, effects, item, actor) {
    const prototypeChain = SystemUtils.getPrototypeChain(rollData);
    const allSituationalMods = CPRMod.getAllModifiers(effects).filter(
      (m) => m.isSituational,
    );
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

      // Always include effect-based attack mods, even for non-upgradable items.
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
      // Always include universalDamage mods (weapons, programs, Black ICE, etc.).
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

  static getDefaultSituationalMods() {
    return Object.values(CPR.defaultSituationalMods);
  }
}
