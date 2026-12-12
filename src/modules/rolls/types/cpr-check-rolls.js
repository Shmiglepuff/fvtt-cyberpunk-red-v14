import SystemUtils from "../../utils/cpr-systemUtils.js";
import { CPRRoll } from "../cpr-base-roll.js";

/**
 * Initiative roll: REF (or substitute stat) + 1d10, or static value for Black ICE & Demons.
 */
export class CPRInitiative extends CPRRoll {
  static create(combatant, formula, statName, statValue) {
    const hasDice = /d[0-9]+/i.test(String(formula));
    const calculateCritical =
      hasDice && Boolean(game.settings.get(game.system.id, "criticalInitiative"));
    const { evalFormula, cprState } = CPRRoll.buildState(
      hasDice ? formula : String(Number(formula) || 0),
      calculateCritical ? "red" : "",
      {
        rollTitle: SystemUtils.Localize("CPR.chat.initiative"),
        combatant,
        statName,
        statValue,
        rollCard: `systems/${game.system.id}/templates/chat/cpr-initiative-rollcard.hbs`,
        calculateCritical,
      },
    );
    if (!hasDice) cprState.staticFormula = formula;
    return new CPRInitiative(evalFormula, {}, { cprState });
  }

  _computeBase() {
    if (this.staticFormula !== undefined) {
      return (Number(this.staticFormula) || 0) + this.totalMods();
    }
    return (
      this._diceTotal() +
      this.totalMods() +
      this.statValue +
      (Number(this.luck) || 0)
    );
  }
}

/**
 * Stat roll: STAT + 1d10.
 */
export class CPRStatRoll extends CPRRoll {
  static create(name, value) {
    const { evalFormula, cprState } = CPRRoll.buildState("1d10", "red", {
      rollTitle: name,
      statName: name,
      statValue: value,
      rollCard: `systems/${game.system.id}/templates/chat/cpr-stat-rollcard.hbs`,
    });
    return new this(evalFormula, {}, { cprState });
  }

  _computeBase() {
    return (
      this._diceTotal() +
      this.totalMods() +
      this.statValue +
      (Number(this.luck) || 0)
    );
  }
}

/**
 * Program stat roll (net combat prompt and card).
 */
export class CPRProgramStatRoll extends CPRStatRoll {
  static create(name, value) {
    const roll = super.create(name, value);
    roll.rollPrompt = `systems/${game.system.id}/templates/dialog/rolls/cpr-verify-net-roll-prompt.hbs`;
    roll.rollCard = `systems/${game.system.id}/templates/chat/cpr-program-stat-rollcard.hbs`;
    return roll;
  }

  setNetCombat(rollTitle) {
    this.rollTitle = rollTitle;
    this.rollCard = `systems/${game.system.id}/templates/chat/cpr-program-stat-rollcard.hbs`;
  }
}

/**
 * Skill roll: STAT + Skill + 1d10.
 */
export class CPRSkillRoll extends CPRStatRoll {
  static create(statName, statValue, skillName, skillValue) {
    const roll = super.create(skillName, statValue);
    roll.statName = statName;
    roll.skillName = skillName;
    roll.skillValue = skillValue;
    const key = `CPR.global.itemType.skill.${SystemUtils.slugify(skillName)}`;
    const localized = SystemUtils.Localize(key);
    roll.rollTitle = localized === key ? skillName : localized;
    roll.rollCard = `systems/${game.system.id}/templates/chat/cpr-skill-rollcard.hbs`;
    return roll;
  }

  _computeBase() {
    return (
      this._diceTotal() +
      this.totalMods() +
      this.statValue +
      this.skillValue +
      (Number(this.luck) || 0)
    );
  }
}

/**
 * Facedown roll: COOL + Reputation + 1d10.
 */
export class CPRFacedownRoll extends CPRStatRoll {
  static create(statName, statValue, repValue) {
    const roll = super.create(statName, statValue);
    roll.repValue = repValue;
    roll.rollTitle = SystemUtils.Localize("CPR.dialog.facedown.title");
    roll.rollPrompt = `systems/${game.system.id}/templates/dialog/rolls/cpr-verify-roll-facedown-prompt.hbs`;
    roll.rollCard = `systems/${game.system.id}/templates/chat/cpr-facedown-rollcard.hbs`;
    return roll;
  }

  _computeBase() {
    const rep = Number.parseInt(this.repValue, 10);
    return super._computeBase() + (Number.isFinite(rep) ? rep : 0);
  }
}

/**
 * Humanity loss roll: Nd6 (or static), no criticals.
 */
export class CPRHumanityLossRoll extends CPRRoll {
  static create(name, humanityLoss) {
    const { evalFormula, cprState } = CPRRoll.buildState(humanityLoss, "", {
      rollTitle: SystemUtils.Localize(
        "CPR.dialog.installCyberware.humanityLoss",
      ),
      calculateCritical: false,
      cyberwareName: name,
      rollCard: `systems/${game.system.id}/templates/chat/cpr-humanity-loss-rollcard.hbs`,
    });
    return new CPRHumanityLossRoll(evalFormula, {}, { cprState });
  }
}
