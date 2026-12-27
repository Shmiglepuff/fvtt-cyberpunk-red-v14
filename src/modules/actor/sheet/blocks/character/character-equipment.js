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

/**
 * Set an item's equipped state (`"owned" | "carried" | "equipped"`) while
 * keeping tracked armor (head/body/shield), cyberdeck exclusivity, weapon hand
 * warnings, and installed container children synchronized.
 *
 * @param {CPRActor} actor
 * @param {CPRItem} item
 * @param {"owned"|"carried"|"equipped"} desiredState
 * @param {string} [prop="system.equipped"]
 * @returns {Promise<string>} Resolved equipped state written to the item.
 */
export async function setItemEquipState(
  actor,
  item,
  desiredState,
  prop = "system.equipped",
) {
  if (!actor || !item) return desiredState;
  const currentState = item.system?.equipped;
  let newValue = desiredState;

  if (newValue === "equipped" && currentState !== "equipped") {
    if (item.type === "weapon" && typeof actor.canHoldWeapon === "function") {
      Rules.lawyer(
        actor.canHoldWeapon(item),
        "CPR.messages.warningTooManyHands",
      );
    }
    if (
      item.type === "cyberdeck" &&
      typeof actor.hasItemTypeEquipped === "function" &&
      actor.hasItemTypeEquipped("cyberdeck")
    ) {
      Rules.lawyer(false, "CPR.messages.errorTooManyCyberdecks");
      newValue = currentState === "carried" ? "carried" : "owned";
    } else if (item.type === "armor") {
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
        await actor.update(trackPayload, { cprSkipArmorSync: true });
      }
    }
  } else if (newValue !== "equipped" && currentState === "equipped") {
    if (item.type === "armor") {
      const ext = actor.system?.externalData;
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
        await actor.update(clearPayload, { cprSkipArmorSync: true });
      }
    }
  }

  const updates = [{ _id: item.id, [prop]: newValue }];
  if (
    SystemUtils.hasMixin(item.type, "container") &&
    typeof item.recursiveGetAllInstalledItems === "function"
  ) {
    const equippableTypes = SystemUtils.getDocTypesFromMixin("equippable");
    for (const installedItem of item.recursiveGetAllInstalledItems()) {
      if (equippableTypes.includes(installedItem.type)) {
        updates.push({ _id: installedItem.id, [prop]: newValue });
      }
    }
  }
  await actor.updateEmbeddedDocuments("Item", updates);
  return newValue;
}

export async function cycleEquipState(sheet, event, getObjProp) {
  const item = sheet.actor.getOwnedItem(getItemIdFromEvent(event));
  if (!item) return;
  const prop = getObjProp(event);
  let nextState;

  switch (item.system.equipped) {
    case "owned":
      nextState = "carried";
      break;
    case "carried":
      nextState = "equipped";
      break;
    case "equipped":
      nextState = "owned";
      break;
    default:
      nextState = "carried";
      break;
  }

  // Cycling must still reach owned when a different deck occupies the slot.
  // An explicit equip request keeps its previous state on rejection.
  if (
    nextState === "equipped" &&
    item.type === "cyberdeck" &&
    sheet.actor.hasItemTypeEquipped("cyberdeck")
  ) {
    Rules.lawyer(false, "CPR.messages.errorTooManyCyberdecks");
    nextState = "owned";
  }
  await setItemEquipState(sheet.actor, item, nextState, prop);
}

export async function repairCharacterArmor(sheet, event) {
  const itemId = getItemIdFromEvent(event);
  const item = sheet.actor.getOwnedItem(itemId);
  if (!item) return;

  return restoreArmor(sheet.actor, item);
}

export async function restoreArmor(actor, item) {
  if (item?.type !== "armor" || item.parent !== actor) return;
  const itemId = item.id;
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
  const ext = actor.system.externalData;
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
    await actor.update(actorUpdates, { cprSkipArmorSync: true });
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
