import SystemUtils from "../../utils/cpr-systemUtils.js";
import { CPRRoll } from "../cpr-base-roll.js";

const { Roll } = foundry.dice;

/**
 * Damage roll: Nd6 (or any die) with `dmg` critical-detection marker.
 */
export class CPRDamageRoll extends CPRRoll {
  static dmgModifier(critConfig, faces) {
    const count = critConfig?.count ?? 2;
    if (count === 0) return "dmg0";
    const threshold =
      critConfig?.threshold && critConfig.threshold > 0
        ? critConfig.threshold
        : faces;
    if (count === 2 && threshold === faces) return "dmg";
    return `dmg${count}>=${threshold}`;
  }

  static create(
    rollTitle,
    formula,
    weaponType,
    critConfig = {},
    rollData = {},
  ) {
    const resolvedFormula = Roll.replaceFormulaData(String(formula), rollData, {
      missing: "0",
      warn: false,
    });
    if (/[{}]/.test(resolvedFormula)) {
      globalThis.ui?.notifications?.warn(
        SystemUtils.Localize("CPR.rolls.modifiers.poolDamageUnsupported"),
      );
      throw new Error(
        `CPRDamageRoll: grouped pool formulas are not supported as damage ("${resolvedFormula}").`,
      );
    }

    const targetedTokens = SystemUtils.getUserTargetedOrSelected("targeted");
    if (
      targetedTokens.length === 0 &&
      game.settings.get(game.system.id, "warnAboutNoTargetsWhenRollingDamage")
    ) {
      SystemUtils.DisplayMessage(
        "warn",
        "CPR.chat.damageApplication.noTokenTargeted",
      );
    }

    const die = CPRRoll.dieOf(resolvedFormula);
    const faces = Number.parseInt(die.replace(/d/i, ""), 10) || 6;
    const cprState = {
      die,
      baseDamageFormula: resolvedFormula,
      critConfig: { ...critConfig },
      mods: [],
      rollTitle,
      weaponType,
      calculateCritical: false,
      bonusDamage: critConfig.bonus ?? 5,
      isAimed: false,
      location: "body",
      isAutofire: false,
      autofireMultiplier: 0,
      autofireMultiplierMax: 0,
      rollPrompt: `systems/${game.system.id}/templates/dialog/rolls/cpr-verify-roll-damage-prompt.hbs`,
      rollCard: `systems/${game.system.id}/templates/chat/cpr-damage-rollcard.hbs`,
    };
    const evalFormula = CPRRoll.appendDieModifier(
      resolvedFormula,
      CPRDamageRoll.dmgModifier(critConfig, faces),
    );
    CPRRoll.assertRedDmgExclusive(evalFormula);
    return new CPRDamageRoll(evalFormula, {}, { cprState });
  }

  get formula() {
    return super.formula;
  }

  /**
   * Allow selectable damage formulas (e.g. Anti-Program Attacker choosing
   * standard vs Black ICE damage in the verify prompt) to update the underlying
   * Foundry Roll terms & formula cleanly before evaluation.
   */
  set formula(value) {
    if (this._evaluated || typeof value !== "string") return;
    const trimmed = value.trim();
    if (!trimmed || trimmed === this._formula) return;

    const die = CPRRoll.dieOf(trimmed);
    const faces = Number.parseInt(die.replace(/d/i, ""), 10) || 6;
    const evalFormula = CPRRoll.appendDieModifier(
      trimmed,
      CPRDamageRoll.dmgModifier(this.critConfig ?? {}, faces),
    );
    CPRRoll.assertRedDmgExclusive(evalFormula);

    this.baseDamageFormula = trimmed;
    this.die = die;
    this.terms = this.constructor.parse(evalFormula, this.data);
    this._formula = this.constructor.getFormula(this.terms);
  }

  _computeBase() {
    this.autofireMultiplier = Math.min(
      this.autofireMultiplier,
      this.autofireMultiplierMax,
    );
    const base = this.isAutofire
      ? this.initialRoll * this.autofireMultiplier
      : this._diceTotal();
    return base + this.totalMods();
  }

  // eslint-disable-next-line class-methods-use-this
  wasCritFail() {
    return false;
  }

  wasCritSuccess() {
    const term = this.dice[0];
    return !!term && term.options.cprDamageIsCrit === true;
  }

  setAutofire() {
    this.isAutofire = true;
    const autofireFormula = CPRRoll.appendDieModifier(
      "2d6",
      CPRDamageRoll.dmgModifier(this.critConfig ?? {}, 6),
    );
    this.terms = this.constructor.parse(autofireFormula, this.data);
    this._formula = this.constructor.getFormula(this.terms);
    this.baseDamageFormula = "2d6";
    this.die = "d6";
    this._evaluated = false;
  }

  configureAutofire(
    autofireMultiplier,
    autofireMultiplierMax = 0,
    ammoOverride,
  ) {
    this.autofireMultiplier = autofireMultiplier;
    if (ammoOverride?.mode === "set") {
      this.autofireMultiplierMax = ammoOverride.value;
    } else if (ammoOverride?.mode === "modify") {
      this.autofireMultiplierMax = Math.max(
        autofireMultiplierMax + ammoOverride.value,
        ammoOverride.minimum,
      );
    } else if (autofireMultiplierMax > this.autofireMultiplierMax) {
      this.autofireMultiplierMax = autofireMultiplierMax;
    }
  }

  setNetCombat(rollTitle) {
    this.rollTitle = rollTitle;
    this.rollPrompt = `systems/${game.system.id}/templates/dialog/rolls/cpr-verify-program-damage-prompt.hbs`;
    this.rollCard = `systems/${game.system.id}/templates/chat/cpr-program-damage-rollcard.hbs`;
  }
}

export default CPRDamageRoll;
