import SystemUtils from "../../utils/cpr-systemUtils.js";
import { planInstalledItemDeletion } from "../../item/installed-item-deletion.js";

/**
 * Shared deleteEmbeddedDocuments pipeline and mook drag auto-equip helper for
 * CPRActor and CPRContainerActor.
 */

export async function deleteEmbeddedItemsPipeline(
  actor,
  embeddedName,
  ids,
  options,
  superDelete,
) {
  const opts = options ?? {};
  if (opts.cprIsMigrating) {
    return superDelete(embeddedName, ids, opts);
  }

  const unloadAmmo = opts.unloadAmmo ?? true;
  const deleteInstalled = opts.deleteInstalled ?? false;

  let idsToDelete = ids;
  if (embeddedName === "Item") {
    idsToDelete = planInstalledItemDeletion(actor, ids);
  }

  if (embeddedName === "Item") {
    for (const itemId of idsToDelete) {
      const item = actor.getOwnedItem(itemId);
      if (!item) continue;

      if (item.system.isInstalled) {
        await item.uninstall({ skipDialog: true });
      }

      if (item.system.hasInstalled && !deleteInstalled) {
        const installedItemsList = item.system.installedItems.list
          .map((id) => actor.getOwnedItem(id))
          .filter(Boolean);
        if (installedItemsList.length > 0) {
          await item.uninstallItems(installedItemsList, { unloadAmmo });
        }
      }
    }
  }

  return superDelete(embeddedName, idsToDelete, opts);
}

export async function handleMookDraggedItem(actor, item) {
  if (item.type === "criticalInjury") {
    return item;
  }

  const allInstalled = SystemUtils.hasMixin(item.type, "container")
    ? item.recursiveGetAllInstalledItems()
    : [];

  if (item.type === "cyberware") {
    const installResult = await actor.installCyberware(item._id);
    if (!installResult) {
      const deleteInstalled = allInstalled.map((i) => i._id);
      return actor.deleteEmbeddedDocuments(
        "Item",
        [...deleteInstalled, item._id],
        { deleteInstalled: true },
      );
    }
  }

  const updateData = [];
  if (SystemUtils.hasMixin(item.type, "equippable")) {
    updateData.push({ _id: item._id, "system.equipped": "equipped" });
  }
  for (const installed of allInstalled) {
    if (SystemUtils.hasMixin(installed.type, "equippable")) {
      updateData.push({ _id: installed._id, "system.equipped": "equipped" });
    }
  }

  if (updateData.length === 0) return [];
  return actor.updateEmbeddedDocuments("Item", updateData);
}
