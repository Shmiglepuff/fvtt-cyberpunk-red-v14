import SystemUtils from "../../../utils/cpr-systemUtils.js";

/**
 * Weapon sheet action dispatch, ammo discharge, and upgrade attack-mod helpers
 * for the Attackable mixin.
 */

export async function handleWeaponAction(item, actor, actionAttributes) {
  const actionData = actionAttributes?.["data-action"]?.nodeValue;
  switch (actionData) {
    case "select-ammo":
      return item.load();
    case "reload-ammo":
      return item.reload();
    case "measure-dv":
      return item._setDvTable(actor, item.system.dvTable);
    default:
      return Promise.resolve();
  }
}

export function dischargeWeapon(item, cprRoll) {
  const discharged = item.bulletConsumption(cprRoll);
  return item.setWeaponAmmo(`${-discharged}`, { fired: true });
}

export function getWeaponAttackMod(item) {
  const cprWeaponData = item.system;
  let returnValue =
    typeof cprWeaponData.attackmod !== "undefined"
      ? cprWeaponData.attackmod
      : 0;
  if (!SystemUtils.hasMixin(item.type, "upgradable")) {
    return returnValue;
  }
  const upgradeData = item.getTotalUpgradeValues("attackmod");
  returnValue =
    upgradeData.type === "override"
      ? upgradeData.value
      : returnValue + upgradeData.value;
  return returnValue;
}
