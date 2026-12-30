import {
  compatibleAmmo,
  unloadMixed,
  mixed,
  feed,
  bins,
} from "../../../automation/c93/ammo.js";
import { card as profileCard, applies } from "../../../automation/rules.js";
import { text } from "../../../system/corgo/rules.js";
import { reloadExtra } from "../../../system/corgo/gear.js";
import { cprFormPrompt } from "../../../dialog/cpr-dialog.js";
import CPR from "../../../system/config.js";
import SystemUtils from "../../../utils/cpr-systemUtils.js";

/**
 * Interactive load, unload, reload, and DV ruler actions for the Loadable mixin.
 */

export async function setDvTable(actor, dvTable) {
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
}

export async function unloadWeapon() {
  if (bins(this).length) return unloadMixed(this);
  if (profileCard(this) === 13 && applies(13))
    return ui.notifications.warn("Несменный магазин • перезарядка невозможна");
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
}

export async function loadWeapon() {
  if (profileCard(this) === 13 && applies(13))
    return ui.notifications.warn("Несменный магазин • перезарядка невозможна");
  if (!this.actor) return Promise.resolve();

  const [currentAmmo] = this.getInstalledItems("ammo");
  const ownedAmmo = this.actor.itemTypes.ammo ?? [];
  const validAmmo = ownedAmmo.filter((ammo) => compatibleAmmo(this, ammo));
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
        substring && ammo.name.toLowerCase().includes(substring.toLowerCase()),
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
    if (mixed(this)) return unloadMixed(this);
    return currentAmmo ? this.uninstallItems([currentAmmo]) : Promise.resolve();
  }

  const selectedAmmo = this.actor.getOwnedItem(selectedAmmoId);
  if (selectedAmmo && mixed(this))
    return feed(
      this,
      selectedAmmo,
      !bins(this).some((b) => b.id === selectedAmmo.id),
    );
  if (selectedAmmo && selectedAmmo.id !== currentAmmo?.id) {
    if (currentAmmo) {
      await this.uninstallItems([currentAmmo]);
    }
    const success = await this.installItems([selectedAmmo]);
    return success ? this.reload() : Promise.resolve();
  }
  return Promise.resolve();
}

export async function reloadWeapon() {
  if (profileCard(this) === 13 && applies(13))
    return ui.notifications.warn("Несменный магазин • перезарядка невозможна");
  const [loadedAmmo] = this.getInstalledItems("ammo");
  if (!loadedAmmo) {
    return this.load();
  }

  // Check magazine space BEFORE warning about 0 spare ammo so reloading an
  // already-full magazine never displays a spurious "Out of ammo" warning.
  const magazineSpace = this.getMagazineSpace();
  if (magazineSpace <= 0) {
    return Promise.resolve();
  }

  if (loadedAmmo.system.amount <= 0) {
    return SystemUtils.DisplayMessage(
      "warn",
      SystemUtils.Localize("CPR.messages.reloadOutOfAmmo"),
    );
  }

  if (
    [26, 33, 38].includes(profileCard(this)) &&
    applies(profileCard(this)) &&
    game.combat?.started &&
    this.actor
  ) {
    const { reloadStep } = await import("../../../automation/equipment.js");
    if (!(await reloadStep(this))) return;
  }
  const extra = reloadExtra(this);
  if (extra) ui.notifications.info(text("reload") + " · " + extra);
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
