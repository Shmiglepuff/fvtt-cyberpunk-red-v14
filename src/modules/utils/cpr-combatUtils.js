import LOGGER from "./cpr-logger.js";
import SystemUtils from "./cpr-systemUtils.js";

export default class CPRCombatUtils {
  /**
   * Find the highest rolled initiative in the given combat (or currently viewed combat).
   *
   * @param {Combat|null} [targetCombat]
   * @returns {number|null}
   */
  static GetBestInit(targetCombat = null) {
    const combat = targetCombat ?? game.combats?.viewed;
    if (!combat) {
      SystemUtils.DisplayMessage("error", "CPR.combatUtils.noCombatSelected");
      return null;
    }
    const { combatants } = combat;
    if (combatants.contents.length === 0) {
      SystemUtils.DisplayMessage("error", "CPR.combatUtils.noCombatantsFound");
      return null;
    }
    const definedInits = combatants
      .map((c) => c.initiative)
      .filter((i) => typeof i === "number" && Number.isFinite(i));
    LOGGER.debug(`definedInits: ${definedInits}`);
    if (definedInits.length === 0) {
      SystemUtils.DisplayMessage(
        "warn",
        "CPR.combatUtils.nobodyRolledInitiative",
      );
      return null;
    }
    return Math.max(...definedInits);
  }
}
