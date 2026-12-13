import SystemUtils from "../../../utils/cpr-systemUtils.js";
import { cprConfirm, cprFormPrompt } from "../../../dialog/cpr-dialog.js";
import { ContainerUtils } from "../../../item/mixins/cpr-container.js";

/**
 * Owned item deletion (with tracked-armor cleanup, cyberdeck derez, and
 * container-contents confirmation) and safe stack splitting for CPRActorSheet.
 */

export async function handleDeleteOwnedItem(sheet, item, skipConfirm = false) {
  if (!item) return;
  const confirmSetting = game.settings.get(
    game.system.id,
    "deleteItemConfirmation",
  );

  if (item.system.isInstalled && !skipConfirm) {
    const installedInNames = (item.system.installedIn ?? [])
      .map((id) =>
        id === sheet.actor.id
          ? sheet.actor.name
          : sheet.actor.getOwnedItem(id)?.name,
      )
      .filter(Boolean);
    const installedInSlug = installedInNames.join(", ");
    const dialogMessage = `${SystemUtils.Localize(
      "CPR.dialog.deleteInstalledConfirmation.message",
    )} ${installedInSlug}`;

    const confirmDelete = await cprConfirm(dialogMessage, {
      title: SystemUtils.Localize(
        "CPR.dialog.deleteInstalledConfirmation.title",
      ),
    });
    if (!confirmDelete) return;
  } else if (confirmSetting && !skipConfirm) {
    const dialogMessage = `${SystemUtils.Localize(
      "CPR.dialog.deleteConfirmation.message",
    )} ${item.name}?`;

    const confirmDelete = await cprConfirm(dialogMessage, {
      title: SystemUtils.Localize("CPR.dialog.deleteConfirmation.title"),
    });
    if (!confirmDelete) return;
  }

  // Untrack ONLY the locations currently tracking this specific armor item,
  // batched into one actor update.
  if (
    item.type === "armor" &&
    sheet.actor.type !== "container" &&
    item.system.isTracked
  ) {
    const ext = sheet.actor.system.externalData;
    const clearPayload = {};
    if (ext?.currentArmorHead?.id === item.id) {
      clearPayload["system.externalData.currentArmorHead.id"] = null;
      clearPayload["system.externalData.currentArmorHead.value"] = 0;
      clearPayload["system.externalData.currentArmorHead.max"] = 0;
    }
    if (ext?.currentArmorBody?.id === item.id) {
      clearPayload["system.externalData.currentArmorBody.id"] = null;
      clearPayload["system.externalData.currentArmorBody.value"] = 0;
      clearPayload["system.externalData.currentArmorBody.max"] = 0;
    }
    if (ext?.currentArmorShield?.id === item.id) {
      clearPayload["system.externalData.currentArmorShield.id"] = null;
      clearPayload["system.externalData.currentArmorShield.value"] = 0;
      clearPayload["system.externalData.currentArmorShield.max"] = 0;
    }
    if (Object.keys(clearPayload).length > 0) {
      await sheet.actor.update(clearPayload, { cprSkipArmorSync: true });
    }
  }

  if (item.type === "cyberdeck") {
    const programs = item.system.installedPrograms ?? [];
    const updateList = [];
    for (const p of programs) {
      const program = sheet.actor.getOwnedItem(p.id);
      if (program) {
        updateList.push({ _id: program._id, "system.isRezzed": false });
      }
    }
    if (updateList.length > 0) {
      await sheet.actor.updateEmbeddedDocuments("Item", updateList);
    }
  }

  let deleteInstalled = false;
  let deleteList = [item.id];
  if (item.system.hasInstalled) {
    const formData = await ContainerUtils.confirmContainerDelete(item);
    if (!formData) return;
    deleteInstalled = formData.deleteInstalled;
    if (deleteInstalled) {
      const deleteItems = item
        .recursiveGetAllInstalledItems()
        .map((i) => i.id);
      deleteList = deleteList.concat(deleteItems);
    }
  }

  await sheet.actor.deleteEmbeddedDocuments("Item", deleteList, {
    deleteInstalled,
  });
}

export async function handleSplitItem(sheet, item) {
  if (!item) return;

  if (item.system.installedUpgrades?.length > 0) {
    SystemUtils.DisplayMessage(
      "warn",
      SystemUtils.Format("CPR.dialog.splitItem.warningUpgrade"),
    );
  }

  const formData = await cprFormPrompt({
    data: {
      header: SystemUtils.Format("CPR.dialog.splitItem.text", {
        amount: item.system.amount,
        itemName: item.name,
      }),
      splitAmount: Math.ceil(item.system.amount / 2),
    },
    title: SystemUtils.Localize("CPR.dialog.splitItem.title"),
    template: `systems/${game.system.id}/templates/dialog/cpr-split-item-prompt.hbs`,
  });
  if (!formData) return;

  const oldAmount = Number.parseInt(item.system.amount, 10);
  const splitAmount = Number.parseInt(formData.splitAmount, 10);
  if (
    !Number.isFinite(splitAmount) ||
    splitAmount <= 0 ||
    splitAmount >= oldAmount
  ) {
    SystemUtils.DisplayMessage(
      "warn",
      SystemUtils.Format("CPR.dialog.splitItem.warningAmount", {
        amountSplit: formData.splitAmount,
        amountOld: oldAmount,
        itemName: item.name,
      }),
    );
    return;
  }

  const newAmount = oldAmount - splitAmount;
  const cprNewItemData = foundry.utils.duplicate(item.system);
  cprNewItemData.amount = splitAmount;
  delete cprNewItemData._id;

  // Never duplicate container installed items or install pointers onto a split stack.
  if (cprNewItemData.installedItems) {
    cprNewItemData.installedItems.list = [];
    if ("usedSlots" in cprNewItemData.installedItems) {
      cprNewItemData.installedItems.usedSlots = 0;
    }
  }
  if ("isInstalled" in cprNewItemData) {
    cprNewItemData.isInstalled = false;
  }
  if ("installedIn" in cprNewItemData) {
    cprNewItemData.installedIn = [];
  }

  const cprNewItemEffects = item.effects.map((e) => {
    const obj = e.toObject();
    delete obj._id;
    return obj;
  });

  await sheet.actor.updateEmbeddedDocuments("Item", [
    { _id: item.id, "system.amount": newAmount },
  ]);
  await sheet.actor.createEmbeddedDocuments(
    "Item",
    [
      {
        name: item.name,
        type: item.type,
        img: item.img,
        system: cprNewItemData,
        effects: cprNewItemEffects,
      },
    ],
    { CPRsplitStack: true, createInstalled: false },
  );
}
