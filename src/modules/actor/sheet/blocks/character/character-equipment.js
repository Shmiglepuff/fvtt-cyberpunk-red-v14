import Rules from "../../../../utils/cpr-rules.js";
import SystemUtils from "../../../../utils/cpr-systemUtils.js";
import { getTrackedArmorMetrics } from "../../../blocks/actor-armor.js";
import { getItemIdFromEvent } from "../sheet-rolls.js";

/**
 * Equipment cycling, armor repair, cyberware install/uninstall, and HP/humanity
 * recalculation helpers for CPRCharacterActorSheet.
 */

export function setCharacterMaxHp(sheet) {
  const maxHp = sheet.actor.calcMaxHp();
  const { hp } = sheet.actor.system.derivedStats;
  return sheet.actor.update({
    "system.derivedStats.hp.max": maxHp,
    "system.derivedStats.hp.value":
      hp.max === hp.value ? maxHp : Math.min(hp.value, maxHp),
  });
}

export async function cycleEquipState(sheet, event, getObjProp) {
  const item = sheet.actor.getOwnedItem(getItemIdFromEvent(event));
  if (!item) return;
  const prop = getObjProp(event);
  let newValue;

  switch (item.system.equipped) {
    case "owned": {
      newValue = "carried";
      break;
    }
    case "carried": {
      if (item.type === "weapon") {
        Rules.lawyer(
          sheet.actor.canHoldWeapon(item),
          "CPR.messages.warningTooManyHands",
        );
      }
      if (item.type === "armor") {
        // Batch all applicable tracked armor slots into a single actor update.
        const trackPayload = {};
        const addSlot = (loc, extKey) => {
          const { value, max } = getTrackedArmorMetrics(item, loc);
          const base = `system.externalData.${extKey}`;
          trackPayload[`${base}.id`] = item.id;
          trackPayload[`${base}.value`] = value;
          trackPayload[`${base}.max`] = max;
        };
        if (item.system.isHeadLocation) addSlot("head", "currentArmorHead");
        if (item.system.isBodyLocation) addSlot("body", "currentArmorBody");
        if (item.system.isShield) addSlot("shield", "currentArmorShield");
        if (Object.keys(trackPayload).length > 0) {
          await sheet.actor.update(trackPayload, { cprSkipArmorSync: true });
        }
      }
      newValue = "equipped";
      if (item.type === "cyberdeck" && sheet.actor.hasItemTypeEquipped(item.type)) {
        Rules.lawyer(false, "CPR.messages.errorTooManyCyberdecks");
        newValue = "owned";
      }
      break;
    }
    case "equipped": {
      // Untrack ONLY the slots actually tracking THIS armor item, batched into one write.
      if (item.type === "armor" && item.system.isTracked) {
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
      newValue = "owned";
      break;
    }
    default: {
      newValue = "carried";
      break;
    }
  }

  const updates = [{ _id: item.id, [prop]: newValue }];
  if (SystemUtils.hasMixin(item.type, "container")) {
    const equippableTypes = SystemUtils.getDocTypesFromMixin("equippable");
    for (const installedItem of item.recursiveGetAllInstalledItems()) {
      if (equippableTypes.includes(installedItem.type)) {
        updates.push({ _id: installedItem.id, [prop]: newValue });
      }
    }
  }
  await sheet.actor.updateEmbeddedDocuments("Item", updates);
}

export async function repairCharacterArmor(sheet, event) {
  const itemId = getItemIdFromEvent(event);
  const item = sheet.actor.getOwnedItem(itemId);
  if (!item) return;

  const resolveEffectiveSp = (baseSp, upgradeKey) => {
    const upg = item.getTotalUpgradeValues(upgradeKey);
    return upg.type === "override" ? upg.value : baseSp + upg.value;
  };

  const currentArmorBodyValue = resolveEffectiveSp(
    item.system.bodyLocation.sp,
    "bodySp",
  );
  const currentArmorHeadValue = resolveEffectiveSp(
    item.system.headLocation.sp,
    "headSp",
  );
  const currentArmorShieldValue = resolveEffectiveSp(
    item.system.shieldHitPoints.max,
    "shieldHp",
  );

  // Skip the updateItem armor-sync hook since we batch all tracked externalData updates below.
  await item.update(
    {
      "system.headLocation.ablation": 0,
      "system.bodyLocation.ablation": 0,
      "system.shieldHitPoints.value": currentArmorShieldValue,
    },
    { cprSkipArmorSync: true },
  );

  const actorUpdates = {};
  const ext = sheet.actor.system.externalData;
  if (itemId === ext?.currentArmorBody?.id) {
    actorUpdates["system.externalData.currentArmorBody.value"] =
      currentArmorBodyValue;
  }
  if (itemId === ext?.currentArmorHead?.id) {
    actorUpdates["system.externalData.currentArmorHead.value"] =
      currentArmorHeadValue;
  }
  if (itemId === ext?.currentArmorShield?.id) {
    actorUpdates["system.externalData.currentArmorShield.value"] =
      currentArmorShieldValue;
  }
  if (Object.keys(actorUpdates).length > 0) {
    await sheet.actor.update(actorUpdates, { cprSkipArmorSync: true });
  }
}

export async function installUninstallCyberwareAction(sheet, event) {
  const itemId = getItemIdFromEvent(event);
  const item = sheet.actor.getOwnedItem(itemId);
  if (!item) return;

  if (item.system.isInstalled) {
    const foundationalId = SystemUtils.GetEventDatum(
      event,
      "data-installation-id",
    );
    await sheet.actor.uninstallCyberware(itemId, foundationalId);
  } else {
    await sheet.actor.installCyberware(itemId);
  }
}
