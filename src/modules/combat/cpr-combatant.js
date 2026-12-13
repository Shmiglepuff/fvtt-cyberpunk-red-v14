import SystemUtils from "../utils/cpr-systemUtils.js";
import * as CPRRolls from "../rolls/cpr-rolls.js";
import CPRMod from "../rolls/cpr-modifiers.js";
import CPRCombat from "./cpr-combat.js";

/**
 * Custom Combatant supporting tokenless actors, Role initiative bonuses,
 * and clean cancel handling on situational initiative prompts.
 *
 * @extends Combatant
 */
export default class CPRCombatant extends Combatant {
  /** @override */
  _getInitiativeFormula() {
    return CPRCombat._getInitiativeFormula(this);
  }

  /**
   * Create and evaluate a Cyberpunk RED initiative roll for this combatant.
   * Returns `null` if the user cancels the situational-modifiers roll dialog.
   *
   * @param {string} [formula]
   * @returns {Promise<CPRRolls.CPRInitiative|null>}
   */
  async getInitiativeRoll(formula) {
    const actor = this.token?.actor ?? this.actor;
    if (!actor) return null;
    const resolvedFormula = formula ?? this._getInitiativeFormula();

    let statName = "";
    let statValue = 0;
    switch (actor.type) {
      case "character":
      case "mook":
        statName = SystemUtils.Localize("CPR.global.stats.ref");
        statValue = actor.getStat("ref");
        break;
      case "demon":
        statName = SystemUtils.Localize(
          "CPR.global.role.netrunner.ability.interface",
        );
        statValue = actor.getStat("interface");
        break;
      case "blackIce":
        statName = SystemUtils.Localize("CPR.global.generic.speed");
        statValue = actor.getStat("spd");
        break;
      default:
        break;
    }

    const cprInitiative = CPRRolls.CPRInitiative.create(
      actor.name,
      resolvedFormula,
      statName,
      statValue,
    );

    if (actor.type !== "demon" && actor.type !== "blackIce") {
      const effects = Array.from(actor.allApplicableEffects());
      const allMods = CPRMod.getAllModifiers(effects);
      const initiativeMods = CPRMod.getRelevantMods(
        allMods.filter((m) => !m.isSituational || m.onByDefault),
        "initiative",
      );
      cprInitiative.addMod(initiativeMods);

      let allRoleMods = [];
      for (const r of actor.itemTypes?.role ?? []) {
        allRoleMods = allRoleMods.concat(r.getRoleMods("initiative", true));
      }
      cprInitiative.addMod(
        allRoleMods.filter((m) => !m.isSituational || m.onByDefault),
      );

      const hasSituational =
        allMods.some((m) => m.key === "bonuses.initiative" && m.isSituational) ||
        allRoleMods.some((m) => m.isSituational);

      if (hasSituational) {
        const keepRolling = await cprInitiative.handleRollDialog({}, actor);
        if (!keepRolling) return null;
      }
    }

    await cprInitiative.roll();
    return cprInitiative;
  }
}
