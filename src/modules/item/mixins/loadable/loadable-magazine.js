import { reserve } from "../../../automation/c93/ammo.js";
import { fireProfile, fireCost } from "../../../system/corgo/gear.js";
import * as CPRRolls from "../../../rolls/cpr-rolls.js";
import SystemUtils from "../../../utils/cpr-systemUtils.js";

/**
 * Magazine capacity, ammo consumption, clamping, and syncing helpers for the
 * Loadable item mixin.
 */

export async function setCompatibleAmmo(ammoList) {
  return this.update({ "system.ammoVariety": ammoList });
}

export function setRanged(val) {
  const updateData = { "system.isRanged": Boolean(val) };
  if (val) {
    updateData["system.installedItems.allowed"] = true;
    const allowedTypes = [...(this.system.installedItems?.allowedTypes ?? [])];
    if (!allowedTypes.includes("ammo")) {
      allowedTypes.push("ammo");
    }
    updateData["system.installedItems.allowedTypes"] = allowedTypes;
  }
  return this.update(updateData);
}

export function getMagazineCapacity() {
  const magazineData = this.system.magazine;
  if (!SystemUtils.hasMixin(this.type, "upgradable")) {
    return magazineData.max;
  }
  const upgradeData = this.getTotalUpgradeValues("magazine");
  return upgradeData.type === "override"
    ? upgradeData.value
    : magazineData.max + upgradeData.value;
}

export function getMagazineSpace() {
  return (
    this.getMagazineCapacity() - reserve(this) - this.system.magazine.value
  );
}

export function bulletConsumption(cprRoll) {
  let mode = "single";
  if (cprRoll instanceof CPRRolls.CPRAutofireRoll) mode = "auto";
  else if (cprRoll instanceof CPRRolls.CPRSuppressiveFireRoll)
    mode = "suppress";
  else if (cprRoll instanceof CPRRolls.CPRAimedAttackRoll) mode = "aim";
  return fireCost(fireProfile(this), mode);
}

export function hasAmmo(cprRoll) {
  return this.system.magazine.value - this.bulletConsumption(cprRoll) >= 0;
}

export function setWeaponAmmo(value, { fired = false } = {}) {
  if (!SystemUtils.hasMixin(this.type, "loadable")) {
    return Promise.resolve();
  }
  const maxAmmo = this.getMagazineCapacity() - reserve(this);
  const strValue = String(value).trim();
  const parsed = Number.parseInt(strValue, 10);
  if (!Number.isFinite(parsed)) return Promise.resolve();

  const newValue =
    strValue.startsWith("+") || strValue.startsWith("-")
      ? Math.clamp(this.system.magazine.value + parsed, 0, maxAmmo)
      : Math.clamp(parsed, 0, maxAmmo);
  const patch = { "system.magazine.value": newValue };
  const consumed = this.system.magazine.value - newValue;
  if (
    fired &&
    consumed > 0 &&
    globalThis.game?.combat?.started &&
    game.settings.get(game.system.id, "opsReports")
  ) {
    const last = this.getFlag(game.system.id, "opsRounds");
    const count = last?.combat === game.combat.id ? last.count : 0;
    patch["flags." + game.system.id + ".opsRounds"] = {
      combat: game.combat.id,
      count: count + consumed,
    };
  }
  return this.update(patch);
}

export function getLoadedAmmoProp(prop) {
  if (this.actor) {
    const [ammo] = this.getInstalledItems("ammo");
    if (ammo) {
      return foundry.utils.getProperty(ammo.system, prop);
    }
  }
  return undefined;
}

export async function syncMagazine() {
  const updateData = [];
  const { actor } = this;
  const magazineData = this.system.magazine;
  const effectiveCapacity = Math.max(0, this.getMagazineCapacity());
  const overage = magazineData.value - effectiveCapacity;

  if (overage > 0) {
    updateData.push({
      _id: this._id,
      "system.magazine.value": effectiveCapacity,
    });
    const ammoItem = this.system.loadedAmmo;
    if (ammoItem) {
      updateData.push({
        _id: ammoItem._id,
        "system.amount": ammoItem.system.amount + overage,
      });
    }
  }

  if (updateData.length === 0) return [];
  return actor
    ? actor.updateEmbeddedDocuments("Item", updateData)
    : Item.updateDocuments(updateData);
}
