import { armorBonus, shieldReady } from "../../automation/rules.js";
import { packPenalty, weightPenalty } from "../../system/corgo/gear.js";
/**
 * Read-only armor lookup, SP/penalty calculation, and upgrade-aware max/tracked
 * armor metric helpers for CPRActor.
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
    return equipped.filter(
      (item) => item.system.isShield && shieldReady(actor, item),
    );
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
  return (
    Math.min(...penaltyMods) +
    packPenalty(actor, stat) +
    weightPenalty(actor, stat)
  );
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
  const boost = armorBonus(armor, location);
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
      return Math.max(effective + boost, 0);
    }
  }
  return Math.max(baseMax + boost, 0);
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
