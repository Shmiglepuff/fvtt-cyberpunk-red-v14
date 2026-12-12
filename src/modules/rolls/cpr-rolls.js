/**
 * Barrel re-exporting all modular Cyberpunk RED roll classes and constants.
 * Preserves 100% backwards compatibility with `import * as CPRRolls from "./cpr-rolls.js"`.
 */
export { CPRRoll } from "./cpr-base-roll.js";
export {
  CPRInitiative,
  CPRStatRoll,
  CPRProgramStatRoll,
  CPRSkillRoll,
  CPRFacedownRoll,
  CPRHumanityLossRoll,
} from "./types/cpr-check-rolls.js";
export {
  CPRAttackRoll,
  CPRAimedAttackRoll,
  CPRAutofireRoll,
  CPRSuppressiveFireRoll,
} from "./types/cpr-attack-rolls.js";
export { CPRRoleRoll, CPRInterfaceRoll } from "./types/cpr-role-rolls.js";
export { CPRDeathSaveRoll, CPRLuckRoll } from "./types/cpr-save-rolls.js";
export { CPRDamageRoll } from "./types/cpr-damage-roll.js";
export { CPRTableRoll } from "./types/cpr-table-roll.js";
export { rollTypes } from "./roll-types.js";
