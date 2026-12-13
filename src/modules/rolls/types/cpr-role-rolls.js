import { CPRRollDialog } from "../../dialog/cpr-roll-dialog.js";
import { CPRRoleRollDialog } from "../../dialog/cpr-role-roll-dialog.js";
import { CPRRoll } from "../cpr-base-roll.js";

/**
 * Role ability roll: Role + Skill + STAT + 1d10.
 */
export class CPRRoleRoll extends CPRRoll {
  static DIALOG_CLASS = CPRRoleRollDialog;

  static create(
    roleName,
    roleValue,
    skillName,
    skillValue,
    statName,
    statValue,
    skillList,
  ) {
    const { evalFormula, cprState } = CPRRoll.buildState("1d10", "red", {
      rollTitle: roleName,
      roleName,
      roleValue,
      skillName,
      skillValue,
      statName,
      statValue,
      skillList,
      rollPrompt: `systems/${game.system.id}/templates/dialog/rolls/cpr-verify-roll-roleAbility-prompt.hbs`,
      rollCard: `systems/${game.system.id}/templates/chat/cpr-role-rollcard.hbs`,
    });
    return new this(evalFormula, {}, { cprState });
  }

  _computeBase() {
    return (
      this._diceTotal() +
      this.totalMods() +
      this.roleValue +
      this.skillValue +
      this.statValue +
      (Number(this.luck) || 0)
    );
  }
}

/**
 * Netrunner interface roll.
 */
export class CPRInterfaceRoll extends CPRRoleRoll {
  static DIALOG_CLASS = CPRRollDialog;

  static create(
    rollType,
    roleName,
    roleValue,
    statName = null,
    statValue = null,
  ) {
    const roll = super.create(
      roleName,
      roleValue,
      null,
      0,
      statName,
      statValue ?? 0,
      [],
    );
    roll.rollType = rollType;
    roll.statName = statName;
    roll.statValue = statValue ?? 0;
    roll.rollPrompt = `systems/${game.system.id}/templates/dialog/rolls/cpr-verify-net-roll-prompt.hbs`;
    roll.rollCard = `systems/${game.system.id}/templates/chat/cpr-cyberdeck-rollcard.hbs`;
    return roll;
  }

  setProgramRollCard() {
    this.rollCard = `systems/${game.system.id}/templates/chat/cpr-program-attack-rollcard.hbs`;
  }

  _computeBase() {
    return (
      this._diceTotal() +
      this.totalMods() +
      this.roleValue +
      this.statValue +
      (Number(this.luck) || 0)
    );
  }
}
