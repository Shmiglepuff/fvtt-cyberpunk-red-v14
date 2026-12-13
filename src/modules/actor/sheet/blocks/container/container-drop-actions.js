import SystemUtils from "../../../../utils/cpr-systemUtils.js";

const TextEditor = foundry.applications.ux.TextEditor.implementation;

/**
 * Item action routing and drag-drop / vendor-sell handling for
 * CPRContainerActorSheet.
 */

export async function handleContainerItemAction(sheet, event) {
  const itemId = SystemUtils.GetEventDatum(event, "data-item-id");
  const item = sheet.actor.getOwnedItem(itemId);
  const actionType = SystemUtils.GetEventDatum(event, "data-action-type");
  if (!item) return;

  switch (actionType) {
    case "delete": {
      const playersCanDelete = Boolean(
        foundry.utils.getProperty(
          sheet.actor,
          `flags.${game.system.id}.players-delete`,
        ),
      );
      if (!game.user.isGM && !playersCanDelete) {
        SystemUtils.DisplayMessage(
          "warn",
          SystemUtils.Localize("CPR.messages.insufficientPermissions"),
        );
        return;
      }
      await sheet._deleteOwnedItem(item);
      break;
    }
    case "purchase":
      await sheet._purchaseItem(item, true);
      break;
    case "purchaseFraction":
      await sheet._purchaseItem(item, false);
      break;
    default:
      await item.doAction(sheet.actor, event.currentTarget.attributes);
  }
}

export async function handleContainerDrop(sheet, event, superDrop) {
  const dragData = TextEditor.getDragEventData(event);
  // Block self-drop for both world containers and unlinked synthetic token containers.
  if (
    dragData?.type === "Item" &&
    dragData.system?.actorId === sheet.actor.id &&
    (dragData.system?.tokenId ?? null) === (sheet.token?.id ?? null)
  ) {
    return undefined;
  }

  const containerType = foundry.utils.getProperty(
    sheet.actor,
    `flags.${game.system.id}.container-type`,
  );
  if (!containerType && game.user.isGM) {
    await sheet.actor.setContainerType("shop");
  }

  const playersCanCreate = foundry.utils.getProperty(
    sheet.actor,
    `flags.${game.system.id}.players-create`,
  );
  const playersCanSell = foundry.utils.getProperty(
    sheet.actor,
    `flags.${game.system.id}.players-sell`,
  );

  if (game.user.isGM || playersCanCreate || playersCanSell) {
    if (!game.user.isGM && !playersCanCreate) {
      const tradePartnerId = dragData?.system?.actorId;
      if (!tradePartnerId) {
        SystemUtils.DisplayMessage(
          "warn",
          SystemUtils.Localize("CPR.messages.tradeDragInWarn"),
        );
        return undefined;
      }
      const vendorData = sheet.actor.system.vendor;
      if (dragData.type === "Item") {
        const item = await Item.implementation.fromDropData(dragData);
        if (!item) return undefined;
        if (item.system?.core) {
          SystemUtils.DisplayMessage(
            "warn",
            SystemUtils.Localize("CPR.messages.dontAddCoreItems"),
          );
          return undefined;
        }
        if (item.type === "cyberware" && item.system?.isInstalled) {
          SystemUtils.DisplayMessage(
            "warn",
            SystemUtils.Localize("CPR.messages.cannotDropInstalledCyberware"),
          );
          return undefined;
        }
        if (vendorData.itemTypes?.[item.type]?.isPurchasing) {
          await sheet._sellItemTo(tradePartnerId, item);
          return undefined;
        }
        SystemUtils.DisplayMessage(
          "warn",
          SystemUtils.Localize("CPR.messages.tradeDragNotBuying"),
        );
        return undefined;
      }
    }
    return superDrop(event);
  }

  SystemUtils.DisplayMessage(
    "warn",
    SystemUtils.Localize("CPR.messages.tradeDragInWarn"),
  );
  return undefined;
}
