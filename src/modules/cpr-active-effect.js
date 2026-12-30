import { suppressed } from "./automation/c93/profiles.js";
import { fixed, helmet } from "./automation/rules.js";
import { jammed } from "./combat/npc-field.js";
/**
 * Extend the base ActiveEffect class to implement system-specific suppression logic.
 * @extends {ActiveEffect}
 */
export default class CPRActiveEffect extends ActiveEffect {
  constructor(object = {}, options = {}) {
    super(object, options);
    if (!this.system) {
      this.system = {
        isSuppressed: false,
      };
    }
  }

  /**
   * Native Foundry v14 getter checked by Actor#applyActiveEffects and UI.
   *
   * @override
   * @returns {boolean}
   */
  get isSuppressed() {
    return Boolean(this.system?.isSuppressed);
  }

  /**
   * Convenience getter for retrieving how an effect is "used" on its parent Item.
   */
  get usage() {
    const item = this.parent;
    if (!item) return null;
    return item.system?.usage ?? null;
  }

  /**
   * Set the key category for a mod.
   *
   * @param {Number} num
   * @param {String} category
   */
  async setModKeyCategory(num, category) {
    await this.setFlag(game.system.id, `changes.cats.${num}`, category);
  }

  /**
   * Check if this effect is suppressed before applying it.
   *
   * @override
   */
  apply(actor, change) {
    if (this.isSuppressed) return null;
    return super.apply(actor, change);
  }

  /**
   * Determine if this effect is suppressed because of item usage state
   * (e.g. unequipped, uninstalled, not rezzed). Actor-owned effects are never
   * suppressed regardless of Actor subclass (Character, Mook, BlackICE, Demon, Container).
   */
  determineSuppression() {
    if (!this.system) this.system = {};
    this.system.isSuppressed = false;
    if (this.disabled) return;
    const doc = this.parent;
    if (!doc) return;
    if (doc.documentName === "Actor") return;
    if (suppressed(doc) || fixed(doc) || !helmet(doc) || jammed(doc)) {
      this.system.isSuppressed = true;
      return;
    }
    if (typeof doc.areEffectsSuppressed !== "function") return;
    this.system.isSuppressed = Boolean(doc.areEffectsSuppressed());
  }
}
