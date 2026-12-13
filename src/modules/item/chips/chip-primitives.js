import SystemUtils from "../../utils/cpr-systemUtils.js";

/**
 * Pure chip formatting primitives and full localization key literals shared
 * by item stat chips and breadcrumb builders.
 */

export const CHIP = {
  ablation: "CPR.browser.chip.ablation",
  atk: "CPR.browser.chip.atk",
  attackMod: "CPR.browser.chip.attackMod",
  autofire: "CPR.browser.chip.autofire",
  bodySp: "CPR.browser.chip.bodySp",
  combatSpeed: "CPR.browser.chip.combatSpeed",
  concealable: "CPR.browser.chip.concealable",
  damage: "CPR.browser.chip.damage",
  deathSaveIncrease: "CPR.browser.chip.deathSaveIncrease",
  def: "CPR.browser.chip.def",
  electronic: "CPR.browser.chip.electronic",
  floors: "CPR.browser.chip.floors",
  foundational: "CPR.browser.chip.foundational",
  hands: "CPR.browser.chip.hands",
  headSp: "CPR.browser.chip.headSp",
  humanityLoss: "CPR.browser.chip.humanityLoss",
  install: "CPR.browser.chip.install",
  level: "CPR.browser.chip.level",
  magazine: "CPR.browser.chip.magazine",
  penalty: "CPR.browser.chip.penalty",
  per: "CPR.browser.chip.per",
  providingHardening: "CPR.browser.chip.providingHardening",
  quickFixDv: "CPR.browser.chip.quickFixDv",
  rank: "CPR.browser.chip.rank",
  rez: "CPR.browser.chip.rez",
  rof: "CPR.browser.chip.rof",
  sdp: "CPR.browser.chip.sdp",
  seats: "CPR.browser.chip.seats",
  shieldHp: "CPR.browser.chip.shieldHp",
  slots: "CPR.browser.chip.slots",
  spd: "CPR.browser.chip.spd",
  stat: "CPR.browser.chip.stat",
  suppressiveFire: "CPR.browser.chip.suppressiveFire",
  treatmentDv: "CPR.browser.chip.treatmentDv",
  upgradeSlots: "CPR.browser.chip.upgradeSlots",
};

export const valued = (key, value) => SystemUtils.Format(key, { value });

export const flag = (key, on) => (on ? SystemUtils.Localize(key) : null);

export const positive = (key, value) => (value > 0 ? valued(key, value) : null);

export const number = (key, value) =>
  typeof value === "number" ? valued(key, value) : null;

export const nonZero = (key, value) =>
  typeof value === "number" && value !== 0 ? valued(key, value) : null;

export const present = (key, value) => (value ? valued(key, value) : null);

export const ratio = (key, used, total) =>
  total > 0 ? valued(key, `${used ?? 0}/${total}`) : null;

export const enumLabel = (map, value) => {
  const key = map?.[value];
  return key ? SystemUtils.Localize(key) : value || null;
};

export const firstPositive = (...values) =>
  values.find((value) => typeof value === "number" && value > 0);
