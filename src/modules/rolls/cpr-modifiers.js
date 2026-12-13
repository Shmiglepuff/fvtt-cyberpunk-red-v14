import CPR from "../system/config.js";
import { resolveSituationalRollMods } from "./situational-roll-mods.js";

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
    const allSituationalMods = CPRMod.getAllModifiers(effects).filter(
      (m) => m.isSituational,
    );
    return resolveSituationalRollMods(allSituationalMods, rollData, item, actor);
  }

  static getDefaultSituationalMods() {
    return Object.values(CPR.defaultSituationalMods);
  }
}
