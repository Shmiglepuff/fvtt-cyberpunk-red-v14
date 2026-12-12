import SystemUtils from "../../utils/cpr-systemUtils.js";
import { CPRRoll } from "../cpr-base-roll.js";

/**
 * Death save: 1d10 roll-under BODY with penalties; no criticals.
 */
export class CPRDeathSaveRoll extends CPRRoll {
  static create(penalty, basePenalty, bodyStat) {
    const { evalFormula, cprState } = CPRRoll.buildState("1d10", "", {
      rollTitle: SystemUtils.Localize("CPR.rolls.deathSave.title"),
      calculateCritical: false,
      penalty,
      basePenalty,
      bodyStat,
      saveResult: null,
      rollPrompt: `systems/${game.system.id}/templates/dialog/rolls/cpr-verify-roll-deathsave-prompt.hbs`,
      rollCard: `systems/${game.system.id}/templates/chat/cpr-deathsave-rollcard.hbs`,
    });
    return new CPRDeathSaveRoll(evalFormula, {}, { cprState });
  }

  _computeBase() {
    return (
      this._diceTotal() + this.basePenalty + this.penalty + this.totalMods()
    );
  }
}

/**
 * JonJon's optional Luck Roll: straight 1d10 roll-under LUCK target (natural 10 fails).
 */
export class CPRLuckRoll extends CPRRoll {
  static create(luckTarget, luckVariant) {
    const { evalFormula, cprState } = CPRRoll.buildState("1d10", "", {
      rollTitle: SystemUtils.Localize("CPR.rolls.luckRoll.title"),
      calculateCritical: false,
      luckTarget,
      luckVariant,
      saveResult: null,
      rollPrompt: `systems/${game.system.id}/templates/dialog/rolls/cpr-verify-roll-luck-prompt.hbs`,
      rollCard: `systems/${game.system.id}/templates/chat/cpr-luck-rollcard.hbs`,
    });
    return new CPRLuckRoll(evalFormula, {}, { cprState });
  }

  _computeBase() {
    return this._diceTotal() + this.totalMods();
  }

  computeSaveResult() {
    const success = SystemUtils.Localize("CPR.rolls.success");
    const failed = SystemUtils.Localize("CPR.rolls.failed");
    if (this.initialRoll === 10) return failed;
    return this.resultTotal < this.luckTarget ? success : failed;
  }
}
