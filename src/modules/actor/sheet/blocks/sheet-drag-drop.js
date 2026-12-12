import SystemUtils from "../../../utils/cpr-systemUtils.js";

const TextEditor = foundry.applications.ux.TextEditor.implementation;

/**
 * Drag-start packaging and cross-actor drop transfer helpers for CPRActorSheet.
 */

export function handleSheetDragStart(sheet, event) {
  const el = event.currentTarget;
  const { itemId } = el.dataset;
  const item = sheet.actor.getEmbeddedDocument("Item", itemId);
  if (!item) return;

  const tokenId = sheet.token ? sheet.token.id : null;
  const dragData = {
    type: "Item",
    uuid: item.uuid,
    system: {
      actorId: sheet.actor._id,
      tokenId,
      data: item,
      root: SystemUtils.GetEventDatum(event, "root"),
    },
  };

  const upgradableTypes = SystemUtils.getDocTypesFromMixin("upgradable");
  if (
    upgradableTypes.includes(item.type) &&
    item.system.installedItems?.list?.length > 0
  ) {
    const upgradeIds = item.system.installedItems.list;
    dragData.system.upgrades = upgradeIds
      .map((id) => {
        const upgrade = sheet.actor.getEmbeddedDocument("Item", id);
        return upgrade ? upgrade.toObject() : null;
      })
      .filter(Boolean);
  }

  event.dataTransfer.setData("text/plain", JSON.stringify(dragData));
}

export async function handleSheetDrop(sheet, event, superDrop) {
  const dragData = TextEditor.getDragEventData(event);
  if (dragData?.type !== "Item") return null;

  const sourceItem = await Item.implementation.fromDropData(dragData);
  if (!sourceItem) return null;

  if (sourceItem.type === "cyberware" && sourceItem.system?.isInstalled) {
    SystemUtils.DisplayMessage(
      "error",
      SystemUtils.Localize("CPR.messages.tradeDragInstalledCyberwareError"),
    );
    return null;
  }

  let sourceActor = null;
  const transferItem = Boolean(
    dragData.system && dragData.system.actorId !== undefined,
  );
  if (transferItem) {
    const { tokenId, actorId } = dragData.system;
    sourceActor =
      (tokenId && game.actors.tokens?.[tokenId]) ||
      (actorId && game.actors.get(actorId)) ||
      null;

    if (sourceActor) {
      if (sourceActor.type === "container" && !game.user.isGM) {
        SystemUtils.DisplayMessage(
          "warn",
          SystemUtils.Localize("CPR.messages.tradeDragOutWarn"),
        );
        return null;
      }

      // Compare UUIDs so dragging between two unlinked tokens of the same base
      // actor (which share `_id`) is allowed while dropping onto self is blocked.
      if (sourceActor.uuid === sheet.actor.uuid) {
        return null;
      }

      if (
        sourceItem.system.core === true ||
        (sourceItem.type === "cyberware" && sourceItem.system.isInstalled)
      ) {
        SystemUtils.DisplayMessage(
          "error",
          SystemUtils.Localize("CPR.messages.cannotDropInstalledCyberware"),
        );
        return null;
      }
    }
  }

  const deleteList = transferItem ? [sourceItem._id] : [];
  const containerTypes = SystemUtils.getDocTypesFromMixin("container");

  let newItem;
  if (!sheet.actor.isOwner || sheet.actor.uuid === sourceItem.parent?.uuid) {
    newItem = await superDrop(event);
  } else {
    const keepId = !sheet.actor.items.has(sourceItem.id);
    const created = await sheet.actor.createEmbeddedDocuments(
      "Item",
      [sourceItem.toObject()],
      { keepId },
    );
    newItem = created?.[0] ?? null;
  }

  if (
    newItem &&
    containerTypes.includes(sourceItem.type) &&
    sourceItem.isOwned &&
    sourceItem.system.hasInstalled
  ) {
    const deleteItemList = sourceItem.recursiveGetAllInstalledItems();
    for (const item of deleteItemList) {
      if (item.type !== "ammo") deleteList.push(item._id);
      if (item.type === "ammo" && item.system.amount === 0) {
        deleteList.push(item._id);
      }
    }
  }

  if (newItem && transferItem && sourceActor) {
    await sourceActor.deleteEmbeddedDocuments("Item", deleteList, {
      unloadAmmo: false,
      deleteInstalled: true,
    });
  }
  return newItem;
}
