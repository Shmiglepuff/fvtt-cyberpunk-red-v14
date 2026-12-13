import {
  copyEffect,
  createEffect,
  deleteEffect,
  editEffect,
  getEffect,
  getEffectByName,
  getEffectNames,
  manageEffects,
  toggleEffect,
} from "./effects/effects-crud.js";
import {
  areEffectsSuppressed,
  getAllowedUsage,
  setEffectUsage,
} from "./effects/effects-suppression.js";

/**
 * Effects item mixin facade delegating CRUD and suppression rules to modular
 * blocks under `src/modules/item/mixins/effects/`.
 */
const Effects = function Effects() {
  this.manageEffects = manageEffects;
  this.createEffect = createEffect;
  this.copyEffect = copyEffect;
  this.deleteEffect = deleteEffect;
  this.editEffect = editEffect;
  this.getEffect = getEffect;
  this.getEffectByName = getEffectByName;
  this.getEffectNames = getEffectNames;
  this.toggleEffect = toggleEffect;
  this.getAllowedUsage = getAllowedUsage;
  this.areEffectsSuppressed = areEffectsSuppressed;
  this._setUsage = setEffectUsage;
};

export default Effects;
