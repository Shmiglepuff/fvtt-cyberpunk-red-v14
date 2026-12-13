import LOGGER from "../../../utils/cpr-logger.js";
import SystemUtils from "../../../utils/cpr-systemUtils.js";
import {
  ContainerUtils,
  lookupContainerItem,
  resolveContainerActor,
} from "./container-utils.js";

/**
 * Mutating install/uninstall/reset/import/export operations for the Container mixin.
 */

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

export async function resetInstalled(all = false) {
  const actor = resolveContainerActor(this);
  const installedItems =
    this.documentName === "Actor" && all
      ? this.items
      : this.recursiveGetAllInstalledItems();
  const containerTypes = SystemUtils.getDocTypesFromMixin("container");
  const installableTypes = SystemUtils.getDocTypesFromMixin("installable");
  const relevantItems = installedItems.filter(
    (i) =>
      containerTypes.includes(i.type) || installableTypes.includes(i.type),
  );
  const keepInstalledList = [];
  const updateList = [];

  for (const item of relevantItems) {
    const updateData = { _id: item.id };

    if (item.system.installedItems?.list) {
      updateData["system.installedItems.list"] = [];
    }
    if (item.system.installedItems?.slots !== undefined) {
      updateData["system.installedItems.usedSlots"] = 0;
    }
    if (item.type === "program") {
      updateData["system.isRezzed"] = false;
    }
    if (item.system.core) {
      keepInstalledList.push(item.id);
    }
    updateList.push(updateData);
  }

  const resetPayload = { "system.installedItems.list": keepInstalledList };
  if (this.documentName === "Item") {
    resetPayload["system.installedItems.usedSlots"] = 0;
  }
  await this.update(resetPayload);
  if (updateList.length === 0) return [];
  if (actor) {
    return actor.updateEmbeddedDocuments("Item", updateList);
  }
  return Item.updateDocuments(updateList);
}

export async function createInstalledItemsOnActor(imported = false) {
  const actor = this.parent;
  const creationList = [];

  if (imported) {
    const installTree = ContainerUtils.getInstallTreeFlag(this) ?? [];
    for (const itemData of installTree) {
      if (itemData) creationList.push(itemData);
    }
  } else {
    for (const installedId of this.system.installedItems.list) {
      const installedItem = game.items.get(installedId);
      if (installedItem) {
        creationList.push(installedItem.toObject());
      }
    }
  }

  const newInstalledList = [];
  if (creationList.length > 0) {
    const createdItems = await actor.createEmbeddedDocuments(
      "Item",
      creationList,
      {
        createInstalled: false,
        cprSkipMookAutoInstall: true,
      },
    );

    for (const item of createdItems) {
      newInstalledList.push(item.id);
      if (item.system.hasInstalled) {
        await item.createInstalledItemsOnActor(
          !!ContainerUtils.getInstallTreeFlag(item),
        );
      }
    }
  }

  if (ContainerUtils.getInstallTreeFlag(this)) {
    await this.unsetFlag(game.system.id, "cprInstallTree");
  }

  return actor.updateEmbeddedDocuments("Item", [
    {
      _id: this._id,
      "system.installedItems.list": newInstalledList,
    },
  ]);
}

export async function importInstalledToWorld(recursive) {
  const newInstalledList = [];
  const installTree = ContainerUtils.getInstallTreeFlag(this);
  if (Array.isArray(installTree) && installTree.length > 0) {
    const newItems = await Item.createDocuments(installTree, {
      cprSkipInstalledProcessing: true,
    });
    for (const newItem of newItems) {
      newInstalledList.push(newItem.id);
      if (recursive && ContainerUtils.getInstallTreeFlag(newItem)) {
        await newItem.importInstalledToWorld(recursive);
      }
    }
  }

  if (ContainerUtils.getInstallTreeFlag(this)) {
    await this.unsetFlag(game.system.id, "cprInstallTree");
  }
  await this.update({ "system.installedItems.list": newInstalledList });
  ui.items?.render();
}

export function convertInstalledIdsToObjects(actor) {
  const installedIds = this.system.installedItems.list;
  const installedItemData = [];
  for (const id of installedIds) {
    const doc = lookupContainerItem(actor, id);
    if (!doc) continue;
    const itemObject = doc.toObject();
    if (itemObject.type === "ammo") {
      itemObject.system.amount = 0;
    }
    installedItemData.push(itemObject);
  }
  return installedItemData.length > 0 ? installedItemData : undefined;
}

export function createInstalledObjectData() {
  const containerTypes = SystemUtils.getDocTypesFromMixin("container");
  const visited = new Set();

  function nestItemObjects(parentItem) {
    if (!parentItem || visited.has(parentItem.id)) return undefined;
    visited.add(parentItem.id);

    const installedItems = parentItem.getInstalledItems();
    const cprInstallTree = parentItem.convertInstalledIdsToObjects(
      parentItem.actor,
    );
    if (!cprInstallTree) return undefined;

    for (const childItem of installedItems) {
      if (
        containerTypes.includes(childItem.type) &&
        childItem.system.hasInstalled &&
        !visited.has(childItem.id)
      ) {
        const childObject = cprInstallTree.find((o) => o._id === childItem._id);
        if (childObject) {
          ContainerUtils.setInstallTreeFlag(
            childObject,
            nestItemObjects(childItem),
          );
        }
      }
    }
    return cprInstallTree;
  }

  return nestItemObjects(this);
}

export function flattenInstallTree(tree) {
  const masterList = [];
  if (!Array.isArray(tree)) return masterList;

  for (const itemData of tree) {
    if (!itemData) continue;
    masterList.push(itemData);
    const childTree = ContainerUtils.getInstallTreeFlag(itemData);
    if (childTree?.length > 0) {
      masterList.push(...this.flattenInstallTree(childTree));
    }
  }
  return masterList;
}
