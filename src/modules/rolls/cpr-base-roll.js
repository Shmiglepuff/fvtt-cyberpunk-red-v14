import LOGGER from "../utils/cpr-logger.js";
import * as CPRRollDialogs from "../dialog/cpr-roll-dialog.js";
import {
  appendDieModifierToFormula,
  assertRedDmgExclusive,
  extractDieDenomination,
  stripRedModifiersFromDice,
} from "./roll-formula-utils.js";

const { Roll } = foundry.dice;

/**
 * Base Cyberpunk RED Roll extending Foundry's native Roll.
 * Formula utilities live in `src/modules/rolls/roll-formula-utils.js`.
 *
 * Subclasses override `static DIALOG_CLASS` if they require a specialized roll
 * verification dialog (eliminating circular imports with CPRRoleRoll).
 */
export class CPRRoll extends Roll {
  static DIALOG_CLASS = CPRRollDialogs.CPRRollDialog;

  constructor(formula = "1d10", data = {}, options = {}) {
    super(formula, data, options);

    this.rollTitle = this.constructor.name;
    this.die = CPRRoll.dieOf(formula);
    this.mods = [];
    this.additionalMods = [];
    this.faces = [];
    this.initialRoll = 0;
    this.criticalRoll = 0;
    this.resultTotal = 0;
    this.luck = 0;
    this.calculateCritical = true;
    this.rollPrompt = `systems/${game.system.id}/templates/dialog/rolls/cpr-base-verify-roll-prompt.hbs`;
    this.rollCard = `systems/${game.system.id}/templates/chat/cpr-base-rollcard.hbs`;
    this.rollCardExtraArgs = {};

    if (options.cprState) Object.assign(this, options.cprState);
  }

  get formula() {
    return super.formula;
  }

  // eslint-disable-next-line class-methods-use-this
  set formula(_value) {
    // Base roll formula is fixed at construction; subclasses with selectable
    // formulas (e.g. CPRDamageRoll) override this setter.
  }

  static dieOf(formula) {
    return extractDieDenomination(formula);
  }

  static appendDieModifier(formula, modifier) {
    return appendDieModifierToFormula(formula, modifier);
  }

  static assertRedDmgExclusive(formula) {
    return assertRedDmgExclusive(formula);
  }

  static buildState(formula, modifier, state = {}) {
    const evalFormula = CPRRoll.appendDieModifier(formula, modifier);
    CPRRoll.assertRedDmgExclusive(evalFormula);
    const cprState = {
      die: CPRRoll.dieOf(evalFormula),
      mods: [],
      ...state,
    };
    return { evalFormula, cprState };
  }

  static create(rollTitle, formula) {
    const { evalFormula, cprState } = CPRRoll.buildState(formula, "", {
      rollTitle,
    });
    return new CPRRoll(evalFormula, {}, { cprState });
  }

  /** @override */
  toJSON() {
    const json = super.toJSON();
    if (json.options && "cprState" in json.options) {
      const rest = { ...json.options };
      delete rest.cprState;
      json.options = rest;
    }
    return json;
  }

  addMod(modArray) {
    if (!Array.isArray(modArray)) {
      LOGGER.error("addMod expects an Array of CPRMod-like objects:", modArray);
      return;
    }
    for (const m of modArray) {
      if (!m || !Number.isFinite(Number(m.value)) || Number(m.value) === 0) {
        continue;
      }
      if (m.id && this.mods.some((mod) => mod.id === m.id)) {
        LOGGER.warn("Mod already exists on the roll. Skipping:", m);
        continue;
      }
      this.mods.push(m);
    }
  }

  removeMod(id) {
    const modIndex = this.mods.findIndex((m) => m.id === id);
    if (modIndex !== -1) this.mods.splice(modIndex, 1);
  }

  totalMods() {
    let modTotal = 0;
    for (const mod of this.mods) {
      const val = Number(mod?.value);
      if (!Number.isFinite(val)) continue;
      modTotal += mod.changeType === "subtract" ? -val : val;
    }
    for (const value of this.additionalMods) {
      if (value === "" || value === null || value === undefined) continue;
      const parsed = Number.parseInt(value, 10);
      if (Number.isFinite(parsed)) modTotal += parsed;
    }
    return this.mods.length > 0 || this.additionalMods.length > 0
      ? modTotal
      : 0;
  }

  /**
   * Evaluate the roll natively. If the user unchecked "Roll Criticals"
   * (`calculateCritical === false`) in the roll dialog, strip `red` from die
   * terms before evaluation so dice do not explode or implode.
   */
  async roll() {
    if (!this._evaluated) {
      if (this.ignoreCritFail) {
        for (const term of this.dice) {
          term.options ??= {};
          term.options.cprIgnoreCritFail = true;
          if (this.corgoRecovery) term.options.corgoRecovery = true;
        }
      }
      if (!this.calculateCritical && stripRedModifiersFromDice(this.dice)) {
        this._formula = this.constructor.getFormula(this.terms);
      }
      await this.evaluate();
    }
    this._readDiceResults();
    this._computeResult();
    return this;
  }

  _readDiceResults() {
    const term = this.dice[0];
    if (!term) {
      this.faces = [];
      this.initialRoll = 0;
      this.criticalRoll = 0;
      return;
    }
    const base = term.results.filter((r) => r.active && !r.cprBonus);
    const bonus = term.results.filter((r) => r.active && r.cprBonus);
    this.faces = base.map((r) => r.result);
    this.initialRoll = base.reduce((t, r) => t + (r.count ?? r.result), 0);
    this.criticalRoll = bonus.reduce((t, r) => t + (r.count ?? r.result), 0);
  }

  _computeBase() {
    return this._diceTotal() + this.totalMods() + (Number(this.luck) || 0);
  }

  _diceTotal() {
    return this._evaluated ? this.total : 0;
  }

  _computeResult() {
    this.resultTotal = this._computeBase();
  }

  wasCritSuccess() {
    return this.dice.some((term) => term.results.some((r) => r.cprSuccess));
  }

  wasCritFail() {
    if (this.ignoreCritFail) return false;
    return this.dice.some((term) => term.results.some((r) => r.cprFailure));
  }

  wasCritical() {
    return this.wasCritFail() || this.wasCritSuccess();
  }

  async handleRollDialog(event, actor, item) {
    let skipDialog = Boolean(event?.ctrlKey || event?.metaKey);
    if (event?.type === "click") {
      const ctrlSetting = game.settings.get(
        game.system.id,
        "invertRollCtrlFunction",
      );
      skipDialog = ctrlSetting ? !skipDialog : skipDialog;
    }

    if (!skipDialog) {
      const DialogClass =
        this.constructor.DIALOG_CLASS ?? CPRRollDialogs.CPRRollDialog;
      const dialogData = await DialogClass.showDialog(this, actor, item).catch(
        (err) => {
          LOGGER.error("Error in roll verification dialog:", err);
          return undefined;
        },
      );
      if (dialogData === undefined) return false;
    }
    return true;
  }
}

export default CPRRoll;
