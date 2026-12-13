import CPR from "../../system/config.js";
import SystemUtils from "../../utils/cpr-systemUtils.js";
import {
  CHIP,
  enumLabel,
  firstPositive,
  flag,
  nonZero,
  number,
  positive,
  present,
  ratio,
  valued,
} from "./chip-primitives.js";

/**
 * Mixin-driven and per-type headline stat chip builders.
 */

const isActualWeapon = (type, s) => {
  if (type === "weapon") return true;
  if (type === "cyberware") return Boolean(s.isWeapon);
  if (type === "itemUpgrade")
    return Boolean(s.modifiers?.secondaryWeapon?.configured);
  return false;
};

const attackableChips = (s) => [
  present(CHIP.damage, s.damage),
  positive(CHIP.rof, s.rof),
  positive(CHIP.autofire, s.fireModes?.autoFire),
  flag(CHIP.suppressiveFire, s.fireModes?.suppressiveFire),
  nonZero(CHIP.attackMod, s.attackmod),
];

const mixinChips = (type, mixins, s) => {
  const chips = [];
  if (mixins.includes("attackable") && isActualWeapon(type, s)) {
    chips.push(...attackableChips(s));
  }
  if (mixins.includes("loadable")) {
    chips.push(positive(CHIP.magazine, s.magazine?.max));
  }
  if (mixins.includes("physical")) {
    chips.push(flag(CHIP.concealable, s.concealable?.concealable));
  }
  if (mixins.includes("electronic")) {
    chips.push(
      flag(CHIP.electronic, s.isElectronic),
      flag(CHIP.providingHardening, s.providesHardening),
    );
  }
  if (
    type !== "cyberware" &&
    (mixins.includes("upgradable") || mixins.includes("container"))
  ) {
    chips.push(
      ratio(
        CHIP.upgradeSlots,
        s.installedItems?.usedSlots,
        s.installedItems?.slots,
      ),
    );
  }
  return chips;
};

const ammoDamageChip = (s) => {
  const mode = s.overrides?.damage?.mode;
  return mode && mode !== "none"
    ? valued(CHIP.damage, s.overrides.damage.value)
    : null;
};

const locationSpChip = (key, location) => {
  if (typeof location?.sp !== "number") return null;
  const ablation = location.ablation ?? 0;
  return valued(key, `${location.sp - ablation}/${location.sp}`);
};

const shieldHpChip = (shieldHitPoints) => {
  if (typeof shieldHitPoints?.max !== "number") return null;
  const value = shieldHitPoints.value ?? shieldHitPoints.max;
  return valued(CHIP.shieldHp, `${value}/${shieldHitPoints.max}`);
};

const humanityLossChip = (s) => {
  const roll = s.humanityLoss?.roll;
  const value = roll && roll !== "0" ? roll : s.humanityLoss?.static;
  return present(CHIP.humanityLoss, value);
};

const OWN_CHIP_BUILDERS = {
  weapon: (s) => [positive(CHIP.hands, s.handsReq)],

  armor: (s) => [
    s.isHeadLocation ? locationSpChip(CHIP.headSp, s.headLocation) : null,
    s.isBodyLocation ? locationSpChip(CHIP.bodySp, s.bodyLocation) : null,
    s.isShield ? shieldHpChip(s.shieldHitPoints) : null,
    present(CHIP.penalty, s.penalty),
  ],

  ammo: (s) => [ammoDamageChip(s), positive(CHIP.ablation, s.ablationValue)],

  cyberware: (s) => [
    humanityLossChip(s),
    flag(CHIP.foundational, s.isFoundational),
    present(
      CHIP.install,
      enumLabel(CPR.cyberwareInstallList, s.installLocation),
    ),
    ratio(CHIP.slots, s.installedItems?.usedSlots, s.installedItems?.slots),
  ],

  criticalInjury: (s) => [
    flag(CHIP.deathSaveIncrease, s.deathSaveIncrease),
    positive(
      CHIP.quickFixDv,
      firstPositive(s.quickFix?.dvFirstAid, s.quickFix?.dvParamedic),
    ),
    positive(
      CHIP.treatmentDv,
      firstPositive(s.treatment?.dvParamedic, s.treatment?.dvSurgery),
    ),
  ],

  program: (s) => {
    const isBlackIce = s.class === "blackice";
    return [
      number(CHIP.atk, s.atk),
      number(CHIP.def, s.def),
      number(CHIP.rez, s.rez?.max),
      isBlackIce ? positive(CHIP.per, s.per) : null,
      isBlackIce ? positive(CHIP.spd, s.spd) : null,
      isBlackIce ? present(CHIP.damage, s.damage?.blackIce) : null,
    ];
  },

  role: (s) => [positive(CHIP.rank, s.rank)],

  skill: (s) => [
    positive(CHIP.level, s.level),
    present(CHIP.stat, enumLabel(CPR.statList, s.stat)),
  ],

  vehicle: (s) => [
    positive(CHIP.seats, s.seats),
    positive(CHIP.sdp, s.sdp),
    positive(CHIP.combatSpeed, s.speedCombat),
  ],

  netarch: (s) => [positive(CHIP.floors, s.floors?.length)],
};

export function buildItemChips(source) {
  const { type } = source;
  const s = source.system ?? {};
  const mixins = SystemUtils.getMixins(type);
  const ownBuilder = OWN_CHIP_BUILDERS[type];
  return [
    ...mixinChips(type, mixins, s),
    ...(ownBuilder ? ownBuilder(s) : []),
  ].filter(Boolean);
}
