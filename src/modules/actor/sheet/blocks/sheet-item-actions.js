import CPRChat from "../../../chat/cpr-chat.js";
import SystemUtils from "../../../utils/cpr-systemUtils.js";
import { cprConfirm, cprFormPrompt } from "../../../dialog/cpr-dialog.js";
import { ContainerUtils } from "../../../item/mixins/cpr-container.js";
import { getItemIdFromEvent } from "./sheet-rolls.js";

/**
 * Owned item actions (delete, split, DV ruler, view/edit, install/uninstall,
 * create) for CPRActorSheet.
 */

export async function handleSetDvIconState(sheet, item) {
  if (!sheet.element || !sheet.token) return undefined;
  const dvGlyphs = sheet.element.querySelectorAll(".dv-glyph");
  const dvFlag = sheet.token.getFlag(game.system.id, "cprDvTable");
  const dvFlagSet = Boolean(dvFlag?.name);

  for (const glyphNode of dvGlyphs) {
    const weaponId = glyphNode.dataset.itemId;
    glyphNode.classList.toggle("dv-active", weaponId === item._id && dvFlagSet);
  }
  return sheet.render();
}

export async function handleItemAction(sheet, event) {
  const item = sheet.actor.getOwnedItem(getItemIdFromEvent(event));
  const actionType = SystemUtils.GetEventDatum(event, "data-action-type");
  if (!item) return;

  switch (actionType) {
    case "delete": {
      await sheet._deleteOwnedItem(item);
      break;
    }
    case "favorite": {
      await item.toggleFavorite();
      break;
    }
    case "manage-upgrades": {
      await item.sheet._manageInstalledItems("itemUpgrade");
      break;
    }
    case "manage-programs": {
      await item.sheet._manageInstalledItems("program");
      break;
    }
    case "split": {
      await sheet._splitItem(item);
      break;
    }
    case "snort": {
      await item.snort();
      break;
    }
    case "install-item": {
      await item.install();
      break;
    }
    case "uninstall-item": {
      await item.uninstall();
      break;
    }
    case "dv-ruler": {
      if (item.system?.dvTable) {
        await item.doAction(sheet.actor, event.currentTarget.attributes);
        if (sheet.token) {
          await handleSetDvIconState(sheet, item);
          const isTokenControlled = canvas.tokens?.controlled?.some(
            (t) => t.id === sheet.token.id,
          );
          const ownedActorTokens = (canvas.tokens?.ownedTokens ?? []).filter(
            (t) =>
              t?.actor?.type === "character" || t?.actor?.type === "mook",
          );
          if (!isTokenControlled && ownedActorTokens.length !== 1) {
            SystemUtils.DisplayMessage(
              "warn",
              SystemUtils.Localize("CPR.messages.warningTokenNotSelectedForDV"),
            );
          }
        }
      }
      break;
    }
    default: {
      await item.doAction(sheet.actor, event.currentTarget.attributes);
    }
  }
}

export function handleRenderItemCard(sheet, event, editable) {
  const itemId = getItemIdFromEvent(event);
  const item = sheet.actor.getOwnedItem(itemId);
  if (!item) return;
  if (event.ctrlKey || event.metaKey) {
    CPRChat.RenderItemCard(item);
    return;
  }
  if (!event.shiftKey && item.sheet) {
    item.sheet.render({ force: true, editable });
  }
}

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
  if (!Number.isFinite(splitAmount) || splitAmount <= 0 || splitAmount >= oldAmount) {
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
    { CPRsplitStack: true },
  );
}

export async function handleCreateInventoryItem(sheet, event) {
  const itemType = SystemUtils.GetEventDatum(event, "data-item-type");
  if (!itemType) return;
  const itemName = SystemUtils.Format("CPR.actorSheets.commonActions.new", {
    item: SystemUtils.Localize(`TYPES.Item.${itemType}`),
  });
  const itemImage = SystemUtils.GetDefaultImage("Item", itemType);
  await sheet.actor.createEmbeddedDocuments("Item", [
    { img: itemImage, name: itemName, type: itemType },
  ]);
}

export async function handleUninstallSingleItem(sheet, event) {
  const installedItemId = SystemUtils.GetEventDatum(event, "data-item-id");
  const installedItem = sheet.actor.getOwnedItem(installedItemId);
  if (!installedItem) return undefined;

  const containerId = SystemUtils.GetEventDatum(event, "data-direct-parent");
  const container = sheet.actor.getOwnedItem(containerId);

  return container
    ? installedItem.uninstall({ providedContainers: [container] })
    : installedItem.uninstall();
}
