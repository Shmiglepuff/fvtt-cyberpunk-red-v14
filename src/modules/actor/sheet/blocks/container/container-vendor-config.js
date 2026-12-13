import SystemUtils from "../../../../utils/cpr-systemUtils.js";
import { cprFormPrompt } from "../../../../dialog/cpr-dialog.js";

/**
 * Vendor sell-to configuration dialog and sold-armor tracked-slot cleanup
 * helpers for CPRContainerActorSheet.
 */

export async function clearTrackedArmorForSoldItem(sellerActor, item) {
  if (
    item.type !== "armor" ||
    sellerActor.type === "container" ||
    !item.system?.isTracked
  ) {
    return;
  }

  const ext = sellerActor.system.externalData;
  const clearPayload = {};
  for (const key of [
    "currentArmorHead",
    "currentArmorBody",
    "currentArmorShield",
  ]) {
    if (ext?.[key]?.id === item.id) {
      clearPayload[`system.externalData.${key}.id`] = null;
      clearPayload[`system.externalData.${key}.value`] = 0;
      clearPayload[`system.externalData.${key}.max`] = 0;
    }
  }
  if (Object.keys(clearPayload).length > 0) {
    await sellerActor.update(clearPayload, { cprSkipArmorSync: true });
  }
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
