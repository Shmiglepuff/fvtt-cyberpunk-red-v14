import TextUtils from "../../utils/TextUtils.js";
import {
  getArmorPenaltyMods,
  getArmorValue,
  getEffectiveArmorMax,
  getEquippedArmors,
  getTrackedArmorMetrics,
} from "./actor-armor-queries.js";

/**
 * Tracked-armor synchronization and armor/shield ablation helpers for CPRActor.
 * Read-only armor queries live in `actor-armor-queries.js`.
 */

export {
  getArmorPenaltyMods,
  getArmorValue,
  getEffectiveArmorMax,
  getEquippedArmors,
  getTrackedArmorMetrics,
};

export async function updateTrackedArmor(actor, location, id = null) {
  const targetArmor = id ? actor.getOwnedItem(id) : null;
  const armorLocation = TextUtils.toTitleCase(location);
  const currentArmor =
    actor.system.externalData[`currentArmor${armorLocation}`];
  const armorPath = `system.externalData.currentArmor${armorLocation}`;

  const { value, max } = getTrackedArmorMetrics(targetArmor, location);

  // Batch id, value, and max into one single actor update with loop guard.
  const updateData = {
    [`${armorPath}.value`]: value,
    [`${armorPath}.max`]: max,
  };
  if (currentArmor?.id !== id) {
    updateData[`${armorPath}.id`] = id;
  }

  await actor.update(updateData, { cprSkipArmorSync: true });
  return true;
}

export async function ablateArmor(
  actor,
  location,
  ablation,
  { targetArmorId = null } = {},
) {
  if (!ablation) return;
  let armorList = getEquippedArmors(actor, location);
  if (targetArmorId) {
    armorList = armorList.filter((a) => a.id === targetArmorId);
  }

  const config = {
    head: {
      path: "system.headLocation.ablation",
      externalKey: "currentArmorHead",
    },
    body: {
      path: "system.bodyLocation.ablation",
      externalKey: "currentArmorBody",
    },
    shield: {
      path: "system.shieldHitPoints.value",
      externalKey: "currentArmorShield",
    },
  };

  const cfg = config[location];
  if (!cfg) return;
  const change = location === "shield" ? -ablation : ablation;
  const updateList = [];
  const nextValueByArmorId = new Map();

  for (const armor of armorList) {
    const currentFieldVal =
      Number(foundry.utils.getProperty(armor, cfg.path)) || 0;
    const armorMax = getEffectiveArmorMax(armor, location);

    const nextFieldVal =
      change < 0
        ? Math.max(currentFieldVal + change, 0)
        : Math.min(currentFieldVal + change, armorMax);

    updateList.push({
      _id: armor.id,
      [cfg.path]: nextFieldVal,
    });
    nextValueByArmorId.set(
      armor.id,
      location === "shield"
        ? nextFieldVal
        : Math.max(armorMax - nextFieldVal, 0),
    );
  }

  if (updateList.length > 0) {
    await actor.updateEmbeddedDocuments("Item", updateList, {
      cprSkipArmorSync: true,
    });
  }

  // Sync external tracked armor directly from the tracked armor item so the
  // token bar never drifts out of sync or writes unnecessarily when untracked.
  const trackedEntry = actor.system.externalData?.[cfg.externalKey];
  const trackedId = trackedEntry?.id;
  if (!trackedId) return;

  const trackedArmor = actor.getOwnedItem(trackedId);
  if (!trackedArmor) return;

  const metrics = getTrackedArmorMetrics(trackedArmor, location);
  const syncedValue = nextValueByArmorId.has(trackedId)
    ? nextValueByArmorId.get(trackedId)
    : metrics.value;

  const extPath = `system.externalData.${cfg.externalKey}`;
  if (trackedEntry.value !== syncedValue || trackedEntry.max !== metrics.max) {
    await actor.update(
      {
        [`${extPath}.value`]: syncedValue,
        [`${extPath}.max`]: metrics.max,
      },
      { cprSkipArmorSync: true },
    );
  }
}
