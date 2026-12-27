import { enabled, rank, text } from "../../../../system/corgo/rules.js";
import { iconic } from "../../../../system/corgo/gear.js";
import SystemUtils from "../../../../utils/cpr-systemUtils.js";
import { cprConfirm } from "../../../../dialog/cpr-dialog.js";
import { ContainerUtils } from "../../../../item/mixins/cpr-container.js";
import { getItemQuantity, getUnitMarketCost } from "./container-pricing.js";
import {
  clearTrackedArmorForSoldItem,
  configureVendorSellTo,
} from "./container-vendor-config.js";

/**
 * Vendor sell-to-container transaction workflow for CPRContainerActorSheet.
 * Vendor configuration dialog and tracked-armor cleanup live in
 * `container-vendor-config.js`.
 */

export { configureVendorSellTo };

export async function sellItemToContainer(sheet, tradePartnerId, droppedItem) {
  if (!sheet.actor.isOwner) {
    SystemUtils.DisplayMessage(
      "warn",
      SystemUtils.Localize("CPR.messages.insufficientPermissions"),
    );
    return;
  }

  // Prefer `item.parent` so selling from an unlinked token never targets the base World Actor.
  const tradePartnerActor =
    (droppedItem.parent?.documentName === "Actor"
      ? droppedItem.parent
      : null) ?? game.actors.get(tradePartnerId);
  if (!tradePartnerActor || tradePartnerActor.uuid === sheet.actor.uuid) {
    return;
  }

  // A drag payload can hold a snapshot. Read the owned item before pricing
  // and again after unloading so the shop never receives the old magazine.
  let item = tradePartnerActor.items.get(droppedItem.id);
  if (!item || !tradePartnerActor.isOwner) return;

  if (enabled("iconic") && iconic(item) && rank(tradePartnerActor, "fixer") < 9)
    return ui.notifications.warn(text("error.fixer"));
  if (item.system?.core) {
    SystemUtils.DisplayMessage(
      "warn",
      SystemUtils.Localize("CPR.messages.dontAddCoreItems"),
    );
    return;
  }
  if (item.type === "cyberware" && item.system?.isInstalled) {
    SystemUtils.DisplayMessage(
      "warn",
      SystemUtils.Localize("CPR.messages.cannotDropInstalledCyberware"),
    );
    return;
  }

  const cprItemData = item.system;
  let cprItemName = item.name;
  const amount = getItemQuantity(item);
  const vendorData = sheet.actor.system;
  const vendorConfig = vendorData.vendor;
  const username = game.user.name;

  const unitCost = getUnitMarketCost(item);
  const percent =
    Number.parseInt(
      vendorConfig.itemTypes?.[item.type]?.purchasePercentage,
      10,
    ) || 0;
  const containerTypes = SystemUtils.getDocTypesFromMixin("container");

  // Multiply fractional unit cost (e.g. ammo sold per 10) BEFORE truncating,
  // and clamp offer >= 0 so negative vendor wealth never charges the seller.
  let vendorOffer = Math.trunc((amount * unitCost * percent) / 100);
  vendorOffer = Math.max(0, Math.min(vendorOffer, vendorData.wealth.value));

  if (cprItemData.isUpgraded) {
    cprItemName = `${SystemUtils.Localize(
      "CPR.global.generic.upgraded",
    )} ${cprItemName}`;
  }

  const dialogMessage = `${SystemUtils.Format(
    "CPR.dialog.container.vendor.offerToBuy",
    {
      vendorName: sheet.actor.name,
      vendorOffer,
      itemName: cprItemName,
      percent,
    },
  )}`;

  const confirmed = await cprConfirm(dialogMessage, {
    title: SystemUtils.Localize(
      "CPR.dialog.container.vendor.purchaseOrderTitle",
    ),
  });
  if (!confirmed) return;
  item = tradePartnerActor.items.get(droppedItem.id);
  if (!item) return;

  const loadableTypes = SystemUtils.getDocTypesFromMixin("loadable");
  if (loadableTypes.includes(item.type) && item.system.hasAmmoLoaded) {
    await item.unload();
    item = tradePartnerActor.items.get(droppedItem.id);
    if (!item || item.system.magazine.value !== 0) return;
  }

  let createItems = [];
  const deleteItems = [item._id];

  const transferredItemData = item.toObject();
  delete transferredItemData._id;
  if (SystemUtils.hasMixin(item.type, "equippable")) {
    transferredItemData.system.equipped = "owned";
  }
  if ("isInstalled" in (transferredItemData.system ?? {})) {
    transferredItemData.system.isInstalled = false;
  }
  if ("installedIn" in (transferredItemData.system ?? {})) {
    transferredItemData.system.installedIn = [];
  }
  if (SystemUtils.hasMixin(item.type, "container")) {
    const cprInstallTree = item.createInstalledObjectData();
    ContainerUtils.setInstallTreeFlag(transferredItemData, cprInstallTree);
  }
  createItems.push(transferredItemData);

  if (containerTypes.includes(item.type) && item.system.hasInstalled) {
    for (const installedItem of item.recursiveGetAllInstalledItems()) {
      // The install tree carries an empty ammo reference, never the reserve.
      if (installedItem.type === "ammo" && installedItem.system.amount > 0)
        continue;
      deleteItems.push(installedItem._id);
    }
  }

  const infiniteStock = Boolean(
    foundry.utils.getProperty(
      sheet.actor,
      `flags.${game.system.id}.infinite-stock`,
    ),
  );
  if (infiniteStock) {
    createItems = createItems.filter(
      (infiniteItem) =>
        !sheet.actor.items.some((i) => i.name === infiniteItem.name),
    );
  }

  let saleSucceeded = true;
  if (createItems.length > 0) {
    const creationSuccess = await sheet.actor.createEmbeddedDocuments(
      "Item",
      createItems,
    );
    saleSucceeded = creationSuccess.length > 0;
  }

  if (!saleSucceeded) return;

  await clearTrackedArmorForSoldItem(tradePartnerActor, item);

  await tradePartnerActor.deleteEmbeddedDocuments("Item", deleteItems, {
    deleteInstalled: true,
  });

  const reason =
    amount > 1
      ? `${SystemUtils.Format("CPR.containerSheet.tradeLog.multipleSold", {
          amount,
          name: item.name,
          price: vendorOffer,
          vendor: sheet.actor.name,
        })} - ${username}`
      : `${SystemUtils.Format("CPR.containerSheet.tradeLog.singleSold", {
          name: item.name,
          price: vendorOffer,
          vendor: sheet.actor.name,
        })} - ${username}`;

  const vendorReason = `${SystemUtils.Format(
    "CPR.containerSheet.tradeLog.vendorPurchased",
    {
      name: item.name,
      quantity: amount,
      seller: tradePartnerActor.name,
      price: vendorOffer,
    },
  )} - ${username}`;

  await tradePartnerActor.deltaLedgerProperty("wealth", vendorOffer, reason);
  await sheet.actor.recordTransaction(
    vendorOffer,
    vendorReason,
    tradePartnerActor,
  );
}
