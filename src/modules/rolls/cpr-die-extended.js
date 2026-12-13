import { splitFusedModifierToken } from "./die/die-token-splitter.js";
import {
  applyRedModifier,
  runGroupedKeepDrop,
} from "./die/die-red-modifier.js";
import {
  applyAblationMarker,
  applyCritBonusMarker,
  applyDmgMarker,
} from "./die/die-damage-markers.js";

const { Die } = foundry.dice.terms;

/**
 * Extended Die that adds four Cyberpunk RED modifiers (`red`, `dmg`, `ab`, `cd`)
 * to Foundry's dice pipeline. Modifier logic is split into focused blocks under
 * `src/modules/rolls/die/`.
 *
 * @extends {Die}
 */
export default class CPRDie extends Die {
  /** @override */
  static MODIFIERS = {
    ...Die.MODIFIERS,
    red: "red",
    dmg: "dmg",
    ab: "ab",
    cd: "cd",
  };

  constructor(termData = {}) {
    super(termData);
    const joined = Array.isArray(this.modifiers) ? this.modifiers.join("") : "";
    this._cprHasRed = /red/i.test(joined);
    this._cprHasDmg = /dmg/i.test(joined);
  }

  /** @override */
  async _evaluateModifiers() {
    if (Array.isArray(this.modifiers)) {
      this.modifiers = this.modifiers.flatMap((m) => CPRDie._cprSplitFused(m));
    }
    return super._evaluateModifiers();
  }

  static _cprSplitFused(token) {
    return splitFusedModifierToken(token, CPRDie.MODIFIERS);
  }

  /** @override */
  async explode(modifier, options) {
    if (this._cprHasRed) {
      this._warnSuperseded(modifier);
      return undefined;
    }
    return super.explode(modifier, options);
  }

  /** @override */
  async explodeOnce(modifier) {
    if (this._cprHasRed) {
      this._warnSuperseded(modifier);
      return undefined;
    }
    return super.explodeOnce(modifier);
  }

  // eslint-disable-next-line class-methods-use-this
  _warnSuperseded(modifier) {
    globalThis.ui?.notifications?.warn(
      game.i18n.format("CPR.rolls.modifiers.redSupersedesExplode", {
        modifier,
      }),
    );
  }

  /**
   * `red`'s bonus/penalty dice are not themselves rerollable. Temporarily hide
   * them during `super.reroll()`, then only restore bonus/penalty dice whose
   * parent die is still active (if the parent was rerolled, discard its child).
   *
   * @override
   */
  async reroll(modifier, options) {
    const exempt = this.results.filter((r) => r.cprBonus && r.active);
    exempt.forEach((r) => {
      r.active = false;
    });
    try {
      return await super.reroll(modifier, options);
    } finally {
      exempt.forEach((r) => {
        const parent = Number.isInteger(r.cprParentIndex)
          ? this.results[r.cprParentIndex]
          : null;
        if (parent && !parent.active) {
          r.active = false;
          r.discarded = true;
        } else {
          r.active = true;
        }
      });
    }
  }

  /** @override */
  keep(modifier) {
    return runGroupedKeepDrop(this, () => super.keep(modifier));
  }

  /** @override */
  drop(modifier) {
    return runGroupedKeepDrop(this, () => super.drop(modifier));
  }

  async red(modifier) {
    return applyRedModifier(this, modifier);
  }

  dmg(modifier) {
    return applyDmgMarker(this, modifier);
  }

  ab(modifier) {
    return applyAblationMarker(this, modifier);
  }

  cd(modifier) {
    return applyCritBonusMarker(this, modifier);
  }

  /** @override */
  getResultLabel(result) {
    if (result.cprFailure) {
      return `<span class="cpr-crit-failure" title="Critical Failure!">${result.count}</span>`;
    }
    if (result.cprSuccess) {
      return `<span class="cpr-crit-success" title="Critical Success!">+${result.result}</span>`;
    }
    return super.getResultLabel(result);
  }
}
