import SystemUtils from "../../../../utils/cpr-systemUtils.js";
import { cprConfirm, cprFormPrompt } from "../../../../dialog/cpr-dialog.js";
import { ContainerUtils } from "../../../../item/mixins/cpr-container.js";
import { getItemQuantity, getUnitMarketCost } from "./container-pricing.js";

/**
 * Vendor sell-to-container workflow and sell-to configuration dialog for
 * CPRContainerActorSheet.
 */

export async function sellItemToContainer(sheet, tradePartnerId, item) {
  if (!sheet.actor.isOwner) {
    SystemUtils.DisplayMessage(
      "warn",
      SystemUtils.Localize("CPR.messages.insufficientPermissions"),
    );
    return;
  }

  // Prefer `item.parent` so selling from an unlinked token never targets the base World Actor.
  const tradePartnerActor =
    (item.parent?.documentName === "Actor" ? item.parent : null) ??
    game.actors.get(tradePartnerId);
  if (!tradePartnerActor || tradePartnerActor.uuid === sheet.actor.uuid) {
    return;
  }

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

  const loadableTypes = SystemUtils.getDocTypesFromMixin("loadable");
  if (loadableTypes.includes(item.type) && item.system.hasAmmoLoaded) {
    await item.unload();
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

  // Clear tracked armor references on the seller before deleting sold armor.
  if (
    item.type === "armor" &&
    tradePartnerActor.type !== "container" &&
    item.system?.isTracked
  ) {
    const ext = tradePartnerActor.system.externalData;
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
      await tradePartnerActor.update(clearPayload, { cprSkipArmorSync: true });
    }
  }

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

export async function configureVendorSellTo(sheet) {
  const cprActorData = foundry.utils.duplicate(sheet.actor.system);
  const promptData = {
    itemTypes: SystemUtils.getDocTypesFromMixin("physical"),
    currentConfig: cprActorData.vendor,
  };

  promptData.itemTypes.forEach((itemType) => {
    if (typeof promptData.currentConfig.itemTypes[itemType] === "undefined") {
      promptData.currentConfig.itemTypes[itemType] = {
        isPurchasing: true,
        purchasePercentage: 100,
      };
    }
  });

  const formData = await cprFormPrompt({
    data: promptData,
    title: SystemUtils.Localize("CPR.dialog.container.vendor.sellToTitle"),
    template: `systems/${game.system.id}/templates/dialog/cpr-container-configure-sell-to-prompt.hbs`,
  });

  if (formData) {
    const newConfig = foundry.utils.mergeObject(
      promptData.currentConfig,
      formData.currentConfig,
      { recursive: true },
    );
    await sheet.actor.update({ "system.vendor": newConfig });
  }
}
