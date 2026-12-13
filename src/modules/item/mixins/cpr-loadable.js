import {
  bulletConsumption,
  getLoadedAmmoProp,
  getMagazineCapacity,
  getMagazineSpace,
  hasAmmo,
  setCompatibleAmmo,
  setRanged,
  setWeaponAmmo,
  syncMagazine,
} from "./loadable/loadable-magazine.js";
import {
  loadWeapon,
  reloadWeapon,
  setDvTable,
  unloadWeapon,
} from "./loadable/loadable-actions.js";

/**
 * Loadable item mixin facade delegating magazine math and load/reload/unload
 * actions to modular blocks under `src/modules/item/mixins/loadable/`.
 */
const Loadable = function Loadable() {
  this.setCompatibleAmmo = setCompatibleAmmo;
  this.setRanged = setRanged;
  this._setDvTable = setDvTable;
  this.unload = unloadWeapon;
  this.load = loadWeapon;
  this.reload = reloadWeapon;
  this.getMagazineCapacity = getMagazineCapacity;
  this.getMagazineSpace = getMagazineSpace;
  this.bulletConsumption = bulletConsumption;
  this.hasAmmo = hasAmmo;
  this.setWeaponAmmo = setWeaponAmmo;
  this._getLoadedAmmoProp = getLoadedAmmoProp;
  this.syncMagazine = syncMagazine;
};

export default Loadable;
