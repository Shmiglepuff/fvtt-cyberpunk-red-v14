import CPR from "../../system/config.js";
import SystemUtils from "../../utils/cpr-systemUtils.js";
import { cprFormPrompt } from "../../dialog/cpr-dialog.js";
import { ContainerUtils } from "../mixins/cpr-container.js";
import { wouldCreateInstallCycle } from "../mixins/container/container-utils.js";

/**
 * Installed-items management, installable-types configuration, and read-only
 * installed item preview helpers for CPRItemSheet.
 */

export async function selectInstallableItems(sheet, itemType = false) {
  const installTarget = sheet.item;
  const actor = installTarget.isOwned ? installTarget.actor : false;

  const installableItems = installTarget
    .getInstallableItems(itemType)
    .filter((i) => {
      if (wouldCreateInstallCycle(installTarget, i)) return false;

      if (
        i.system.isInstalled &&
        !i.system.installedIn.includes(installTarget.id)
      ) {
        return false;
      }

      switch (i.type) {
        case "ammo":
          if (installTarget.system.loadedAmmo?.id !== i.id) return false;
          break;
        case "cyberware":
          if (
            installTarget.system.type !== i.system.type ||
            i.system.isFoundational
          ) {
            return false;
          }
          break;
        default:
          break;
      }

      return true;
    });

  const installedItems = installTarget.getInstalledItems(itemType);
  const installedIdSet = new Set(installedItems.map((i) => i.id));
  const availableSlots = installTarget.availableInstallSlots();
  const totalSlots =
    availableSlots + installTarget.system.installedItems.usedSlots;

  const typeList = [];
  for (const item of installableItems) {
    if (!typeList.includes(item.type)) typeList.push(item.type);
  }

  const dialogItemType = itemType
    ? SystemUtils.Localize(CPR.objectTypes[itemType])
    : SystemUtils.Localize("CPR.global.generic.item");

  const dialogPromptTitle = `${SystemUtils.Format(
    "CPR.dialog.selectInstallableItems.title",
    { type: dialogItemType },
  )} | ${SystemUtils.Localize("CPR.global.generic.item")} ${SystemUtils.Localize(
    "CPR.global.generic.slots",
  )}: ${totalSlots}`;

  const dialogPromptText =
    installableItems.length > 0
      ? SystemUtils.Format("CPR.dialog.selectInstallableItems.text", {
          type: dialogItemType,
          target: installTarget.name,
        })
      : `${SystemUtils.Format("CPR.dialog.selectInstallableItems.noOptions", {
          target: installTarget.name,
        })}`;

  const formData = await cprFormPrompt({
    data: {
      target: installTarget,
      header: dialogPromptText,
      typeList,
      itemsList: installableItems,
      selectedItems: [...installedIdSet],
      itemType: dialogItemType,
    },
    title: dialogPromptTitle,
    template: `systems/${game.system.id}/templates/dialog/cpr-select-install-items-prompt.hbs`,
  });
  if (!formData) return {};

  let filteredSelectedItems = [];
  if (typeof formData.selectedItems === "string") {
    filteredSelectedItems = [formData.selectedItems];
  } else if (Array.isArray(formData.selectedItems)) {
    filteredSelectedItems = formData.selectedItems.filter(Boolean);
  }
  const selectedIdSet = new Set(filteredSelectedItems);

  const uninstallItemList = installedItems.filter(
    (item) => !selectedIdSet.has(item.id),
  );

  const installItemList = [];
  for (const itemId of filteredSelectedItems) {
    if (!installedIdSet.has(itemId)) {
      const installedItem = actor
        ? actor.getOwnedItem(itemId)
        : game.items.get(itemId);
      if (installedItem) installItemList.push(installedItem);
    }
  }

  return { uninstallItemList, installItemList };
}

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
    ? (actor ? actor.getOwnedItem(directParentId) : game.items.get(directParentId))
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
  if (hasOrphanedType || (allowedTypes.length === 0 && sheet.item.system.hasInstalled)) {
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
