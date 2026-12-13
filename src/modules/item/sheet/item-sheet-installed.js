import SystemUtils from "../../utils/cpr-systemUtils.js";
import { cprFormPrompt } from "../../dialog/cpr-dialog.js";
import { ContainerUtils } from "../mixins/cpr-container.js";
import { selectInstallableItems } from "./item-sheet-install-dialog.js";

/**
 * Installed-items management, uninstallation, installable-types configuration,
 * and read-only preview helpers for CPRItemSheet. Candidate selection dialog
 * lives in `item-sheet-install-dialog.js`.
 */

export { selectInstallableItems };

export async function manageInstalledItems(sheet, itemType) {
  const { item } = sheet;
  const promptResult = await selectInstallableItems(sheet, itemType);
  if (Object.keys(promptResult).length === 0) return;

  if (promptResult.uninstallItemList.length > 0) {
    await item.uninstallItems(promptResult.uninstallItemList);
  }
  if (promptResult.installItemList.length > 0) {
    await item.installItems(promptResult.installItemList);
  }
}

export async function uninstallSingleItem(sheet, event) {
  if (sheet.item.pack) {
    return SystemUtils.DisplayMessage(
      "warn",
      SystemUtils.Localize("CPR.messages.warningCannotModifyInstalledInPack"),
    );
  }
  const installedItemId = SystemUtils.GetEventDatum(event, "data-item-id");
  const actor = sheet.item.isEmbedded ? sheet.item.actor : null;
  const installedItem = actor
    ? actor.getOwnedItem(installedItemId)
    : game.items.get(installedItemId);
  if (!installedItem) return undefined;

  const directParentId = SystemUtils.GetEventDatum(event, "data-direct-parent");
  const container = directParentId
    ? actor
      ? actor.getOwnedItem(directParentId)
      : game.items.get(directParentId)
    : sheet.item;
  return container
    ? installedItem.uninstall({ providedContainers: [container] })
    : installedItem.uninstall();
}

export function renderReadOnlyItemCard(sheet, event) {
  const itemId = SystemUtils.GetEventDatum(event, "data-item-id");
  if (!itemId) return;

  let item;
  if (sheet.item.pack) {
    const flattenedTree = sheet.item.flattenInstallTree(
      ContainerUtils.getInstallTreeFlag(sheet.item),
    );
    const itemData = flattenedTree.find((i) => i._id === itemId);
    if (!itemData) return;
    item = new CONFIG.Item.documentClass(itemData);
  } else {
    item = sheet.item.isEmbedded
      ? sheet.actor?.items.get(itemId)
      : game.items.get(itemId);
  }

  if (!item?.sheet) return;
  item.sheet.render({ force: true, editable: false });
}

export async function manageInstallableTypes(sheet) {
  const formData = await cprFormPrompt({
    data: { selectedTypes: sheet.item.system.installedItems.allowedTypes },
    title: SystemUtils.Localize("CPR.dialog.manageItemTypes.title"),
    template: `systems/${game.system.id}/templates/dialog/cpr-manage-installable-types-prompt.hbs`,
  });
  if (!formData) return;

  const rawSelected = formData.selectedTypes;
  const allowedTypes = Array.isArray(rawSelected)
    ? rawSelected.filter(Boolean)
    : typeof rawSelected === "string" && rawSelected
      ? [rawSelected]
      : [];

  // Block removing any type that currently has items installed in this container.
  const installedItems = sheet.item.getInstalledItems();
  const hasOrphanedType = installedItems.some(
    (installed) => !allowedTypes.includes(installed.type),
  );
  if (
    hasOrphanedType ||
    (allowedTypes.length === 0 && sheet.item.system.hasInstalled)
  ) {
    SystemUtils.DisplayMessage(
      "error",
      "CPR.messages.hasInstalledItemsOfRemovedType",
    );
    return;
  }

  await sheet.item.update({
    "system.installedItems.allowedTypes": allowedTypes,
  });
}
