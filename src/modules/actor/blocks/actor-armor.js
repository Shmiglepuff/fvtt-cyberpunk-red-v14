import TextUtils from "../../utils/TextUtils.js";

/**
 * Armor SP/penalty lookup, tracked-armor sync, and armor ablation helpers
 * for CPRActor.
 */

export function getEquippedArmors(actor, location) {
  const equipped = (actor.itemTypes.armor ?? []).filter(
    (item) => item.system.equipped === "equipped",
  );

  if (location === "body") {
    return equipped.filter((item) => item.system.isBodyLocation);
  }
  if (location === "head") {
    return equipped.filter((item) => item.system.isHeadLocation);
  }
  if (location === "shield") {
    return equipped.filter((item) => item.system.isShield);
  }
  throw new Error(`Bad location given: ${location}`);
}

export function getArmorValue(actor, valueType, location) {
  const armors = getEquippedArmors(actor, location);
  let sps = [];

  if (location === "body") {
    sps = armors.map((a) => a.system.bodyLocation.sp);
  } else if (location === "head") {
    sps = armors.map((a) => a.system.headLocation.sp);
  } else if (location === "shield") {
    sps = armors.map((a) => a.system.shieldHitPoints?.value ?? 0);
  }

  const penalties = armors.map((a) => Math.abs(a.system.penalty ?? 0));
  penalties.push(0);
  sps.push(0);

  if (valueType === "sp") return Math.max(...sps);
  if (valueType === "penalty") return Math.max(...penalties);
  return 0;
}

export function getArmorPenaltyMods(actor, stat) {
  const penaltyStats = ["ref", "dex", "move"];
  const penaltyMods = [0];
  if (penaltyStats.includes(stat)) {
    for (const location of ["head", "body"]) {
      const penaltyValue = Number(getArmorValue(actor, "penalty", location));
      if (penaltyValue > 0) {
        penaltyMods.push(-penaltyValue);
      }
    }
  }
  return Math.min(...penaltyMods);
}

/**
 * Compute effective max SP / shield HP for an armor item factoring upgrades.
 *
 * @param {CPRItem} armor
 * @param {"head"|"body"|"shield"} location
 * @returns {number}
 */
export function getEffectiveArmorMax(armor, location) {
  if (!armor) return 0;
  const upgradeKey = location === "shield" ? "shieldHp" : `${location}Sp`;
  const baseMax =
    location === "shield"
      ? (armor.system.shieldHitPoints?.max ?? 0)
      : (armor.system[`${location}Location`]?.sp ?? 0);

  if (typeof armor.getTotalUpgradeValues === "function") {
    const upgradeData = armor.getTotalUpgradeValues(upgradeKey);
    if (upgradeData) {
      const effective =
        upgradeData.type === "override"
          ? upgradeData.value
          : baseMax + upgradeData.value;
      return Math.max(effective, 0);
    }
  }
  return Math.max(baseMax, 0);
}

/**
 * Compute current tracked value and max for a given armor item & location.
 *
 * @param {CPRItem|null} targetArmor
 * @param {"head"|"body"|"shield"} location
 * @returns {{ value: number, max: number }}
 */
export function getTrackedArmorMetrics(targetArmor, location) {
  if (!targetArmor) return { value: 0, max: 0 };
  const max = getEffectiveArmorMax(targetArmor, location);
  if (location === "shield") {
    const rawVal = targetArmor.system.shieldHitPoints?.value ?? 0;
    return { value: Math.max(0, Math.min(rawVal, max)), max };
  }
  const ablation = targetArmor.system[`${location}Location`]?.ablation ?? 0;
  return { value: Math.max(max - ablation, 0), max };
}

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
