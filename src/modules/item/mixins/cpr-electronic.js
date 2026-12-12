/**
 * Electronic mixin for items that can be EMP-affected or provide EMP hardening.
 */
const Electronic = function Electronic() {
  /**
   * Set whether this Item is electronic or not.
   *
   * @param {Boolean} val
   * @returns {Promise}
   */
  this.setElectronic = function setElectronic(val) {
    return this.update({ "system.isElectronic": Boolean(val) });
  };

  /**
   * Set whether this Item provides EMP Hardening.
   *
   * @param {Boolean} val
   * @returns {Promise}
   */
  this.setProvidesHardening = function setProvidesHardening(val) {
    return this.update({ "system.providesHardening": Boolean(val) });
  };
};

export default Electronic;
