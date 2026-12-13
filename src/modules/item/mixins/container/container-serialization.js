import SystemUtils from "../../../utils/cpr-systemUtils.js";
import { ContainerUtils, lookupContainerItem } from "./container-utils.js";

/**
 * Install-tree serialization, import, and actor materialization helpers for
 * the Container mixin.
 */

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
  let usedSlots = 0;
  const installTree = ContainerUtils.getInstallTreeFlag(this);
  if (Array.isArray(installTree) && installTree.length > 0) {
    const newItems = await Item.createDocuments(installTree, {
      cprSkipInstalledProcessing: true,
    });
    for (const newItem of newItems) {
      newInstalledList.push(newItem.id);
      usedSlots += newItem.system?.size ?? 0;
      if (recursive && ContainerUtils.getInstallTreeFlag(newItem)) {
        await newItem.importInstalledToWorld(recursive);
      }
    }
  }

  if (ContainerUtils.getInstallTreeFlag(this)) {
    await this.unsetFlag(game.system.id, "cprInstallTree");
  }
  const updatePayload = { "system.installedItems.list": newInstalledList };
  if (this.documentName === "Item") {
    updatePayload["system.installedItems.usedSlots"] = usedSlots;
  }
  await this.update(updatePayload);
  ui.items?.render();
  return this;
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
