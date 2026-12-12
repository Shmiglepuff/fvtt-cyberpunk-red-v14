/**
 * Stackable mixin for items with a numeric `system.amount` quantity.
 */
const Stackable = function Stackable() {
  /**
   * Set the amount field on this item. Understands "+X", "-X", or absolute values.
   *
   * @param {String|Number} value
   * @returns {Promise}
   */
  this.setItemAmount = function setItemAmount(value) {
    const strVal = String(value).trim();
    const parsed = Number.parseInt(strVal, 10);
    if (!Number.isFinite(parsed)) return Promise.resolve();

    let newValue;
    if (strVal.startsWith("+") || strVal.startsWith("-")) {
      newValue = (this.system.amount ?? 0) + parsed;
    } else {
      newValue = parsed;
    }
    return this.update({ "system.amount": Math.max(0, newValue) });
  };

  this.canStack = function canStack() {
    // Reserved for future stack merging/splitting predicates.
  };
};

export default Stackable;
