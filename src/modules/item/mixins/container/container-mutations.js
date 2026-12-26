import { original } from "../../../system/corgo/gear.js";
import { enabled, text } from "../../../system/corgo/rules.js";
import LOGGER from "../../../utils/cpr-logger.js";
import SystemUtils from "../../../utils/cpr-systemUtils.js";
import { lookupContainerItem } from "./container-utils.js";
import { resetInstalled } from "./container-reset.js";

/**
 * Runtime install and uninstall mutation helpers for the Container mixin.
 * Full reset logic lives in `container-reset.js`.
 */

export { resetInstalled };

export async function installItems(itemList) {
  if (!Array.isArray(itemList)) {
    LOGGER.error(`CPRItem.installItems argument is not an array: ${itemList}`);
    return false;
  }

  const validItems = itemList.filter(Boolean);
  if (!this.canInstallItems(validItems)) {
    SystemUtils.DisplayMessage("warn", "CPR.messages.installableNotConfigured");
    return false;
  }

  const updateList = [];
  const actor = this.isOwned ? this.actor : false;
  const installedItems = foundry.utils.duplicate(this.system.installedItems);
  const equippableTypes = SystemUtils.getDocTypesFromMixin("equippable");

  for (const item of validItems) {
    if (installedItems.list.includes(item.id)) continue;
    installedItems.list.push(item.id);
    installedItems.usedSlots += item.system.size;

    const itemData = { _id: item.id };
    if (equippableTypes.includes(item.type)) {
      itemData["system.equipped"] = equippableTypes.includes(this.type)
        ? this.system.equipped
        : "equipped";
    }
    updateList.push(itemData);
  }
  updateList.push({ _id: this.id, "system.installedItems": installedItems });

  if (actor) {
    return actor
      .updateEmbeddedDocuments("Item", updateList)
      .then((list) => list.length > 0);
  }

  const update =
    this.documentName === "Actor"
      ? !!(await this.update({ "system.installedItems": installedItems }))
      : !!(await this.installWorldItems(validItems, installedItems));

  if (!this.isEmbedded) ui.items?.render();
  return update;
}

export async function installWorldItems(itemList, installedItems) {
  const validItems = itemList.filter(Boolean);
  const newItems =
    validItems.length > 0
      ? await Item.createDocuments(validItems, {
          cprSkipInstalledProcessing: true,
        })
      : [];
  const newItemIDs = newItems.map((i) => i.id);

  const oldItemIDs = new Set(validItems.map((i) => i.id));
  const difference = installedItems.list.filter((id) => !oldItemIDs.has(id));
  installedItems.list = [...difference, ...newItemIDs];

  for (const item of newItems) {
    if (!item.system.hasInstalled) continue;
    const reinstallList = item.system.installedItems.list
      .map((id) => game.items.get(id))
      .filter(Boolean);
    const childInstalled = foundry.utils.duplicate(item.system.installedItems);
    await item.installWorldItems(reinstallList, childInstalled);
  }

  return this.update({ "system.installedItems": installedItems });
}

export async function uninstallItems(
  uninstallList,
  options = { recursive: false, unloadAmmo: true },
) {
  if (!Array.isArray(uninstallList)) {
    return Promise.reject(
      new Error(
        `Container.uninstallItems argument is not an array: ${uninstallList}`,
      ),
    );
  }

  const validList = uninstallList.filter(Boolean);
  if (
    this.type === "weapon" &&
    enabled("tuning") &&
    validList.some(
      (i) =>
        this.system.installedItems.list.includes(i.id) &&
        original(i) === "Weapon Tuning",
    )
  ) {
    ui.notifications.warn(text("error.permanent"));
    return [];
  }
  const containerTypes = SystemUtils.getDocTypesFromMixin("container");
  const actor = this.isOwned ? this.actor : false;
  const installedIds = foundry.utils.duplicate(this.system.installedItems.list);

  const uninstallPromises = [];
  for (const item of validList) {
    const index = installedIds.indexOf(item.id);
    if (index !== -1) {
      installedIds.splice(index, 1);
    }

    if (options.recursive && containerTypes.includes(item.type)) {
      const recursiveUninstalled = item.getInstalledItems();
      if (recursiveUninstalled.length > 0) {
        uninstallPromises.push(
          item.uninstallItems(recursiveUninstalled, {
            recursive: true,
            unloadAmmo: options.unloadAmmo ?? true,
          }),
        );
      }
    }
  }
  await Promise.all(uninstallPromises);

  const uninstalledPrograms = validList.filter((i) => i.type === "program");
  if (uninstalledPrograms.length > 0 && this.type === "cyberdeck") {
    await this.uninstallPrograms(uninstalledPrograms);
  }

  const loadableTypes = SystemUtils.getDocTypesFromMixin("loadable");
  const uninstalledMagUpgrade = validList.find(
    (i) => i.type === "itemUpgrade" && i.system.modifiers?.magazine?.value,
  );

  const uninstalledAmmo = validList.filter((i) => i.type === "ammo");
  if (
    (options.unloadAmmo ?? true) &&
    uninstalledAmmo.length > 0 &&
    loadableTypes.includes(this.type)
  ) {
    await this.unload();
  }

  let usedSlots = 0;
  if (this.documentName === "Item") {
    for (const id of installedIds) {
      const item = lookupContainerItem(actor, id);
      if (item) {
        usedSlots += item.system.size ?? 0;
      }
    }
  }

  const updates = await this.update({
    "system.installedItems.list": installedIds,
    "system.installedItems.usedSlots": usedSlots,
  });

  // Sync magazine AFTER installedItems.list is updated so getMagazineCapacity()
  // reflects only remaining magazine upgrades.
  if (loadableTypes.includes(this.type) && uninstalledMagUpgrade) {
    await this.syncMagazine();
  }

  if (!this.isEmbedded) ui.items?.render();
  return updates;
}
