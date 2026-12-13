import {
  dischargeWeapon,
  getWeaponAttackMod,
  handleWeaponAction,
} from "./attackable/attackable-actions.js";
import { createAttackRoll } from "./attackable/attackable-attack-roll.js";
import {
  computeWeaponDamage,
  createDamageRoll,
} from "./attackable/attackable-damage-roll.js";

/**
 * The Attackable mixin is for items that can be attacked with (weapons,
 * cyberweapons, secondary-weapon upgrades). Implementation is modularized
 * under `src/modules/item/mixins/attackable/`.
 */
const Attackable = function Attackable() {
  this._weaponAction = function _weaponAction(actor, actionAttributes) {
    return handleWeaponAction(this, actor, actionAttributes);
  };

  this.dischargeItem = function dischargeItem(cprRoll) {
    return dischargeWeapon(this, cprRoll);
  };

  this._createAttackRoll = function _createAttackRoll(type, actor) {
    return createAttackRoll(this, type, actor);
  };

  this._createDamageRoll = function _createDamageRoll(type, actor) {
    return createDamageRoll(this, type, actor);
  };

  this.getWeaponDamage = function _getWeaponDamage() {
    return computeWeaponDamage(this);
  };

  this._getAttackMod = function _getAttackMod() {
    return getWeaponAttackMod(this);
  };
};

export default Attackable;
