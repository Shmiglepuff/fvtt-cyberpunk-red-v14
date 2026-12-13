import LOGGER from "../../utils/cpr-logger.js";
import SystemUtils from "../../utils/cpr-systemUtils.js";
import { ContainerUtils } from "../mixins/cpr-container.js";

/**
 * World-item lifecycle helpers for CPRItem: post-create installed tree
 * hydration, update payload normalization, world-container deletion prompts,
 * compendium serialization, and in-memory drop cloning.
 */

export async function processCreatedWorldItems(items, operation = {}) {
  if (operation.cprSkipInstalledProcessing) return;

  for (const item of items) {
    if (item.parent || item.pack) continue;

    const installTree = ContainerUtils.getInstallTreeFlag(item);
    if (installTree) {
      await item.importInstalledToWorld(true);
      continue;
    }
    if (!item.system.hasInstalled) continue;

    const installedItemList = item.system.installedItems.list
      .map((id) => game.items.get(id))
      .filter(Boolean);
    if (installedItemList.length === 0) {
      await item.update({
        "system.installedItems": { list: [], usedSlots: 0 },
      });
      continue;
    }

    // Reset slots before cloning so availableInstallSlots reflects full capacity,
    // and only proceed when the container can still accept the resolved items.
    await item.update({
      "system.installedItems": { list: [], usedSlots: 0 },
    });
    if (item.canInstallItems(installedItemList)) {
      await item.installItems(installedItemList);
    }
  }
}

export async function prepareItemUpdate(item, data = {}) {
  const cprData = data;
  const incomingType = data["system.type"] ?? data.system?.type;
  if (
    incomingType === "cyberwareInternal" ||
    incomingType === "cyberwareExternal" ||
    incomingType === "fashionware"
  ) {
    if (data.system && typeof data.system === "object") {
      cprData.system.isFoundational = false;
    } else {
      cprData["system.isFoundational"] = false;
    }
  }

  // Only normalize dvTable when explicitly included in the update payload.
  if (item.type === "weapon") {
    if (data["system.dvTable"] === null) {
      cprData["system.dvTable"] = "";
    } else if (data.system && data.system.dvTable === null) {
      cprData.system.dvTable = "";
    }
  }

  // Batch re-enabling disabled effects when switching away from toggled/snorted.
  const usage = data["system.usage"] ?? data.system?.usage;
  if (
    usage &&
    usage !== item.system.usage &&
    usage !== "toggled" &&
    usage !== "snorted"
  ) {
    const enableUpdates = [];
    for (const e of item.effects) {
      if (e.disabled) {
        enableUpdates.push({ _id: e.id, disabled: false });
      }
    }
    if (enableUpdates.length > 0) {
      await item.updateEmbeddedDocuments("ActiveEffect", enableUpdates);
    }
  }

  return cprData;
}

/**
 * Prompt before deleting a world-level container item that owns installed
 * children. Returns `false` if the user cancelled deletion, `true` otherwise.
 *
 * @param {CPRItem} item
 * @returns {Promise<boolean>}
 */
export async function confirmAndCleanWorldContainer(item) {
  const formData = await ContainerUtils.confirmContainerDelete(item);
  if (!formData) {
    LOGGER.debug("Form submission cancelled or dialog closed.");
    return false;
  }
  if (formData.deleteInstalled) {
    const deleteItems = item.recursiveGetAllInstalledItems().map((i) => i.id);
    if (deleteItems.length > 0) {
      await Item.deleteDocuments(deleteItems);
    }

    const showInstallFlag = { [`-=${item.id}`]: null };
    deleteItems.forEach((id) => {
      showInstallFlag[`-=${id}`] = null;
    });
    await game.user.setFlag(
      game.system.id,
      "showInstalledList",
      showInstallFlag,
    );
  }
  return true;
}

export function attachCompendiumInstallTree(item, data) {
  const containerTypes = SystemUtils.getDocTypesFromMixin("container");
  if (!containerTypes.includes(item.type)) {
    return data;
  }

  const cprInstallTree = item.createInstalledObjectData();
  if (cprInstallTree) {
    data.flags = foundry.utils.duplicate(data.flags ?? item.flags ?? {});
    ContainerUtils.setInstallTreeFlag(data, cprInstallTree);
  }
  return data;
}

export function cloneDropItemWithInstallTree(item) {
  if (!item) return item;
  const containerTypes = SystemUtils.getDocTypesFromMixin("container");
  if (
    !containerTypes.includes(item.type) ||
    !item.parent ||
    !item.system.hasInstalled
  ) {
    return item;
  }

  // Clone in-memory so we attach `cprInstallTree` without mutating the source document in DB.
  const cprInstallTree = item.createInstalledObjectData();
  if (cprInstallTree) {
    return item.clone(
      { [`flags.${game.system.id}.cprInstallTree`]: cprInstallTree },
      { keepId: true },
    );
  }
  return item;
}
