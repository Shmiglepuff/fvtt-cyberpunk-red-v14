/**
 * Barrel re-exporting modular armor and damage blocks for CPRActor.
 */
export {
  ablateArmor,
  getArmorPenaltyMods,
  getArmorValue,
  getEffectiveArmorMax,
  getEquippedArmors,
  getTrackedArmorMetrics,
  updateTrackedArmor,
} from "./actor-armor.js";
export {
  applyActorDamage,
  resolveClampedHp,
  reverseActorDamage,
} from "./actor-damage.js";
