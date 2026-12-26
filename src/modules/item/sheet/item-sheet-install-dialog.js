import { effectiveUsed } from "../../system/corgo/gear.js";
import CPR from "../../system/config.js";
import SystemUtils from "../../utils/cpr-systemUtils.js";
import { cprFormPrompt } from "../../dialog/cpr-dialog.js";
import { wouldCreateInstallCycle } from "../mixins/container/container-utils.js";

/**
 * Candidate filtering and selection dialog for installing items into a
 * container item via CPRItemSheet.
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
  const totalSlots = availableSlots + effectiveUsed(installTarget);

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
