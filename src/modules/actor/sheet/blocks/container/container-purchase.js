import { enabled, text } from "../../../../system/corgo/rules.js";
import { iconic } from "../../../../system/corgo/gear.js";
import CPRItem from "../../../../item/cpr-item.js";
import SystemUtils from "../../../../utils/cpr-systemUtils.js";
import { cprFormPrompt } from "../../../../dialog/cpr-dialog.js";
import { ContainerUtils } from "../../../../item/mixins/cpr-container.js";
import { getItemQuantity, getUnitMarketCost } from "./container-pricing.js";

/**
 * Item purchase workflow (full stack & fractional stack) for
 * CPRContainerActorSheet.
 */

export async function purchaseContainerItem(sheet, item, all) {
  if (enabled("iconic") && iconic(item))
    return ui.notifications.warn(text("error.iconic"));
  if (SystemUtils.hasMixin(item.type, "stackable") && item.system.amount < 1) {
    return;
  }

  let tradePartnerId = sheet.tradePartnerId ?? game.user.character?.id ?? "";
  if (!tradePartnerId) {
    SystemUtils.DisplayMessage(
      "warn",
      SystemUtils.Localize("CPR.messages.tradeWithWarn"),
    );
    return;
  }

  if (!sheet.actor.isOwner) {
    SystemUtils.DisplayMessage(
      "warn",
      SystemUtils.Localize("CPR.messages.insufficientPermissions"),
    );
    return;
  }

  const containerTypes = SystemUtils.getDocTypesFromMixin("container");
  const unitCost = getUnitMarketCost(item);
  const inventoryAmount = getItemQuantity(item);

  let cost;
  let purchaseAmount;
  if (!all) {
    const formData = await cprFormPrompt({
      data: {
        header: SystemUtils.Format("CPR.dialog.purchasePart.text", {
          itemName: item.name,
        }),
        purchaseAmount: Math.ceil(item.system.amount / 2),
      },
      title: SystemUtils.Localize("CPR.dialog.purchasePart.title"),
      template: `systems/${game.system.id}/templates/dialog/cpr-purchase-part-prompt.hbs`,
    });
    if (!formData) return;

    purchaseAmount = Number.parseInt(formData.purchaseAmount, 10);
    if (
      !Number.isInteger(purchaseAmount) ||
      purchaseAmount < 1 ||
      purchaseAmount >= inventoryAmount
    ) {
      SystemUtils.DisplayMessage(
        "warn",
        SystemUtils.Localize("CPR.dialog.purchasePart.wrongAmountWarning"),
      );
      return;
    }
    cost = Math.round(unitCost * purchaseAmount);
  } else {
    cost = Math.round(unitCost * inventoryAmount);
  }

  const tradePartnerActor = game.actors.get(tradePartnerId);
  if (!tradePartnerActor) {
    SystemUtils.DisplayMessage(
      "warn",
      SystemUtils.Localize("CPR.messages.tradeWithWarn"),
    );
    return;
  }

  const itemsFree = Boolean(
    foundry.utils.getProperty(
      sheet.actor,
      `flags.${game.system.id}.items-free`,
    ),
  );
  if (!itemsFree && !game.user.isGM && item.type === "clothing") {
    SystemUtils.DisplayMessage(
      "warn",
      SystemUtils.Localize("CPR.characterSheet.wardrobe.mapOnly"),
    );
    return;
  }
  if (!itemsFree && tradePartnerActor.system.wealth.value < cost) {
    SystemUtils.DisplayMessage(
      "warn",
      SystemUtils.Localize("CPR.messages.tradePriceWarn"),
    );
    return;
  }

  const infiniteStock = Boolean(
    foundry.utils.getProperty(
      sheet.actor,
      `flags.${game.system.id}.infinite-stock`,
    ),
  );
  if (all && !infiniteStock && item.system.isInstalled) {
    await item.uninstall({ skipDialog: true });
  }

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
  if (!all) {
    transferredItemData.system.amount = purchaseAmount;
  }

  if (SystemUtils.hasMixin(item.type, "container")) {
    const cprInstallTree = item.createInstalledObjectData();
    ContainerUtils.setInstallTreeFlag(transferredItemData, cprInstallTree);
  }

  if (!itemsFree) {
    const amount = transferredItemData.system.amount ?? 1;
    const username = game.user.name;
    const reason =
      amount > 1
        ? `${SystemUtils.Format(
            "CPR.containerSheet.tradeLog.multiplePurchased",
            { amount, name: item.name, price: cost },
          )} - ${username}`
        : `${SystemUtils.Format("CPR.containerSheet.tradeLog.singlePurchased", {
            name: item.name,
            price: cost,
          })} - ${username}`;
    const vendorReason = `${SystemUtils.Format(
      "CPR.containerSheet.tradeLog.vendorSold",
      {
        name: item.name,
        quantity: amount,
        purchaser: tradePartnerActor.name,
        price: cost,
      },
    )} - ${username}`;
    await tradePartnerActor.deltaLedgerProperty("wealth", -1 * cost, reason);
    await sheet.actor.recordTransaction(cost, vendorReason, sheet.actor);
  }

  const stacked = await tradePartnerActor.automaticallyStackItems(
    new CPRItem(transferredItemData),
  );
  if (!stacked || stacked.length === 0) {
    await tradePartnerActor.createEmbeddedDocuments("Item", [
      transferredItemData,
    ]);
  }

  if (!infiniteStock) {
    if (all) {
      const deleteList = [item._id];
      if (
        containerTypes.includes(item.type) &&
        item.isOwned === true &&
        item.system.hasInstalled
      ) {
        for (const installedItem of item.recursiveGetAllInstalledItems()) {
          deleteList.push(installedItem._id);
        }
      }
      await sheet.actor.deleteEmbeddedDocuments("Item", deleteList, {
        unloadAmmo: false,
        deleteInstalled: true,
      });
    } else {
      const keepAmount = item.system.amount - transferredItemData.system.amount;
      await sheet.actor.updateEmbeddedDocuments("Item", [
        { _id: item.id, "system.amount": keepAmount },
      ]);
    }
  }
}
