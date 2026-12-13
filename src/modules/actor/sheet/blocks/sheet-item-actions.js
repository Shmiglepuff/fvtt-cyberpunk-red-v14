import CPRChat from "../../../chat/cpr-chat.js";
import SystemUtils from "../../../utils/cpr-systemUtils.js";
import { getItemIdFromEvent } from "./sheet-rolls.js";
import {
  handleDeleteOwnedItem,
  handleSplitItem,
} from "./sheet-item-lifecycle.js";

export { handleDeleteOwnedItem, handleSplitItem };

/**
 * Owned item actions (action dispatch, DV ruler, view/edit, create, and single
 * item uninstall) for CPRActorSheet.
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
