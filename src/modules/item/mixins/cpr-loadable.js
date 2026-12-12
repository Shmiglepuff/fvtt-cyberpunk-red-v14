import { cprFormPrompt } from "../../dialog/cpr-dialog.js";
import * as CPRRolls from "../../rolls/cpr-rolls.js";
import CPR from "../../system/config.js";
import SystemUtils from "../../utils/cpr-systemUtils.js";

/**
 * The Loadable mixin handles ammo loading, unloading, reloading, and magazine
 * capacity syncing for ranged weapons, cyberweapons, and underbarrel upgrades.
 */
const Loadable = function Loadable() {
  /**
   * Set the list of ammo varieties this item can load.
   *
   * @async
   * @param {Array<string>} ammoList
   * @returns {Promise}
   */
  this.setCompatibleAmmo = async function setCompatibleAmmo(ammoList) {
    return this.update({ "system.ammoVariety": ammoList });
  };

  /**
   * Set whether this item is a ranged weapon (one-way enables ammo installable).
   *
   * @param {Boolean} val
   * @returns {Promise}
   */
  this.setRanged = function setRanged(val) {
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
  };

  /**
   * Set DV table that a TOKEN (from an actor) will use when measuring distance.
   *
   * @async
   * @param {CPRActor} actor
   * @param {String} dvTable
   */
  this._setDvTable = async function _setDvTable(actor, dvTable) {
    const flag = foundry.utils.getProperty(
      actor,
      `flags.${game.system.id}.firetype-${this._id}`,
    );
    const activeTable = flag === "autofire" ? `${dvTable} (Autofire)` : dvTable;
    const tokenObj = actor?.sheet?.token?.object;
    if (tokenObj) {
      return SystemUtils.SetDvTable(tokenObj, activeTable);
    }
    return Promise.resolve();
  };

  /**
   * Unload this weapon, returning loaded magazine rounds back to the ammo item.
   *
   * @async
   * @returns {Promise}
   */
  this.unload = async function unload() {
    const [currentAmmo] = this.getInstalledItems("ammo");
    if (!currentAmmo) {
      if (this.system.magazine.value !== 0) {
        return this.update({ "system.magazine.value": 0 });
      }
      return Promise.resolve();
    }
    const newAmount =
      (currentAmmo.system.amount ?? 0) + (this.system.magazine.value ?? 0);
    if (this.actor) {
      return this.actor.updateEmbeddedDocuments("Item", [
        { _id: this.id, "system.magazine.value": 0 },
        { _id: currentAmmo.id, "system.amount": newAmount },
      ]);
    }
    await this.update({ "system.magazine.value": 0 });
    return currentAmmo.update({ "system.amount": newAmount });
  };

  /**
   * Open a dialog to configure which ammo is loaded into this weapon.
   *
   * @async
   * @returns {Promise}
   */
  this.load = async function load() {
    if (!this.actor) return Promise.resolve();

    const [currentAmmo] = this.getInstalledItems("ammo");
    const ownedAmmo = this.actor.itemTypes.ammo ?? [];
    const validAmmo = ownedAmmo.filter((ammo) =>
      this.system.ammoVariety.includes(ammo.system.variety),
    );
    if (validAmmo.length === 0) {
      return SystemUtils.DisplayMessage(
        "warn",
        SystemUtils.Localize("CPR.messages.noValidAmmo"),
      );
    }

    const ammoSelectOptions = validAmmo.map((ammo) => {
      const ammoTypeSubstrings = [
        SystemUtils.Localize(CPR.ammoTypes[ammo.system.type]),
        ammo.system.type,
      ];
      const showAmmoType = !ammoTypeSubstrings.some(
        (substring) =>
          substring &&
          ammo.name.toLowerCase().includes(substring.toLowerCase()),
      );

      let label = ammo.name;
      if (showAmmoType) {
        label += ` (${ammoTypeSubstrings[0]})`;
      }
      label += ` [x${ammo.system.amount}]`;
      return {
        label,
        value: ammo.id,
      };
    });

    if (this.system.hasAmmoLoaded) {
      ammoSelectOptions.unshift({
        value: "",
        label: SystemUtils.Localize("CPR.dialog.loadAmmo.unload"),
      });
    }

    let dialogData = {
      weaponName: this.name,
      ammoList: ammoSelectOptions,
      selectedAmmo: currentAmmo?.id || validAmmo[0].id,
    };

    dialogData = await cprFormPrompt({
      data: dialogData,
      template: `systems/${game.system.id}/templates/dialog/cpr-load-ammo-prompt.hbs`,
      title: SystemUtils.Localize("CPR.dialog.selectAmmo.title"),
    });
    if (!dialogData) {
      return Promise.resolve();
    }

    const selectedAmmoId = dialogData.selectedAmmo;
    if (!selectedAmmoId) {
      return currentAmmo ? this.uninstallItems([currentAmmo]) : Promise.resolve();
    }

    const selectedAmmo = this.actor.getOwnedItem(selectedAmmoId);
    if (selectedAmmo && selectedAmmo.id !== currentAmmo?.id) {
      if (currentAmmo) {
        await this.uninstallItems([currentAmmo]);
      }
      const success = await this.installItems([selectedAmmo]);
      return success ? this.reload() : Promise.resolve();
    }
    return Promise.resolve();
  };

  /**
   * Reload this weapon from loaded ammo. If no ammo is loaded, open the load dialog.
   *
   * @async
   * @returns {Promise}
   */
  this.reload = async function reload() {
    const [loadedAmmo] = this.getInstalledItems("ammo");
    if (!loadedAmmo) {
      return this.load();
    }
    if (loadedAmmo.system.amount <= 0) {
      return SystemUtils.DisplayMessage(
        "warn",
        SystemUtils.Localize("CPR.messages.reloadOutOfAmmo"),
      );
    }
    const magazineSpace = this.getMagazineSpace();
    if (magazineSpace > 0) {
      const roundsToLoad = Math.min(loadedAmmo.system.amount, magazineSpace);
      const newMagValue = this.system.magazine.value + roundsToLoad;
      const newAmmoAmount = Math.max(0, loadedAmmo.system.amount - roundsToLoad);

      if (this.actor) {
        return this.actor.updateEmbeddedDocuments("Item", [
          { _id: this.id, "system.magazine.value": newMagValue },
          { _id: loadedAmmo.id, "system.amount": newAmmoAmount },
        ]);
      }
      await this.update({ "system.magazine.value": newMagValue });
      return loadedAmmo._ammoDecrement(roundsToLoad);
    }
    return Promise.resolve();
  };

  /**
   * Calculate this magazine's total capacity, including upgrades.
   *
   * @returns {Number}
   */
  this.getMagazineCapacity = function getMagazineCapacity() {
    const magazineData = this.system.magazine;
    if (!SystemUtils.hasMixin(this.type, "upgradable")) {
      return magazineData.max;
    }
    const upgradeData = this.getTotalUpgradeValues("magazine");
    return upgradeData.type === "override"
      ? upgradeData.value
      : magazineData.max + upgradeData.value;
  };

  /**
   * Calculate the amount of space in this magazine, including upgrades.
   *
   * @returns {Number}
   */
  this.getMagazineSpace = function getMagazineSpace() {
    return this.getMagazineCapacity() - this.system.magazine.value;
  };

  /**
   * Figure out how many bullets to consume given a roll.
   *
   * @param {CPRRoll} cprRoll
   * @returns {Number}
   */
  this.bulletConsumption = function bulletConsumption(cprRoll) {
    if (
      cprRoll instanceof CPRRolls.CPRAutofireRoll ||
      cprRoll instanceof CPRRolls.CPRSuppressiveFireRoll
    ) {
      return 10;
    }
    return 1;
  };

  /**
   * Does this item have enough ammo for the attack?
   * @returns {Boolean}
   */
  this.hasAmmo = function hasAmmo(cprRoll) {
    return this.system.magazine.value - this.bulletConsumption(cprRoll) >= 0;
  };

  /**
   * Set the amount of ammo in any loadable item (weapons, ranged cyberweapons,
   * underbarrel upgrades). Supports "+X", "-X", or absolute numbers.
   *
   * @param {String|Number} value
   * @returns {Promise}
   */
  this.setWeaponAmmo = function setWeaponAmmo(value) {
    if (!SystemUtils.hasMixin(this.type, "loadable")) {
      return Promise.resolve();
    }
    const maxAmmo = this.getMagazineCapacity();
    const strValue = String(value).trim();
    const parsed = Number.parseInt(strValue, 10);
    if (!Number.isFinite(parsed)) return Promise.resolve();

    let newValue;
    if (strValue.startsWith("+") || strValue.startsWith("-")) {
      newValue = Math.clamp(this.system.magazine.value + parsed, 0, maxAmmo);
    } else {
      newValue = Math.clamp(parsed, 0, maxAmmo);
    }
    return this.update({ "system.magazine.value": newValue });
  };

  /**
   * Get a property of the ammo currently loaded in this weapon.
   *
   * @param {String} prop
   * @returns {*}
   */
  this._getLoadedAmmoProp = function _getLoadedAmmoProp(prop) {
    if (this.actor) {
      const [ammo] = this.getInstalledItems("ammo");
      if (ammo) {
        return foundry.utils.getProperty(ammo.system, prop);
      }
    }
    return undefined;
  };

  /**
   * Clamp magazine value to the effective magazine capacity when a magazine
   * upgrade is removed, returning any excess bullets to the loaded ammo stack.
   *
   * @returns {Promise<Array>}
   */
  this.syncMagazine = async function syncMagazine() {
    const updateData = [];
    const { actor } = this;
    const magazineData = this.system.magazine;
    const effectiveCapacity = Math.max(0, this.getMagazineCapacity());

    // When called from uninstallItems, the uninstalled upgrade may still be in
    // installedItems.list until uninstallItems updates the list; clamp against
    // base max if current capacity still reflects the removed upgrade.
    const clampCap = Math.min(effectiveCapacity, magazineData.max);
    const overage = magazineData.value - clampCap;

    if (overage > 0) {
      updateData.push({
        _id: this._id,
        "system.magazine.value": clampCap,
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
  };
};

export default Loadable;
