import CPR from "../../../../system/config.js";

/**
 * Pure Cyberpunk 2077 HUD telemetry calculations for CPRCharacterActorSheet.
 * Foundry-free so every calculation is directly unit-testable in Tier-1 Vitest.
 */

/**
 * Compute an integer percentage clamped safely to [0, 100].
 *
 * @param {number} value
 * @param {number} max
 * @returns {number}
 */
export function computePercent(value, max) {
  const numericValue = Number(value);
  const numericMax = Number(max);
  if (
    !Number.isFinite(numericValue) ||
    !Number.isFinite(numericMax) ||
    numericMax <= 0
  ) {
    return 0;
  }
  return Math.max(
    0,
    Math.min(100, Math.round((numericValue / numericMax) * 100)),
  );
}

/**
 * Map a Cyberpunk RED wound state & HP ratio to a semantic HUD severity token.
 *
 * @param {string} woundState
 * @param {number} percent
 * @returns {"healthy"|"light"|"serious"|"mortal"}
 */
export function classifyHpState(woundState, percent) {
  switch (woundState) {
    case "mortallyWounded":
    case "dead":
      return "mortal";
    case "seriouslyWounded":
      return "serious";
    case "lightlyWounded":
      return "light";
    case "notWounded":
      return "healthy";
    default:
      if (percent <= 0) return "mortal";
      if (percent < 50) return "serious";
      if (percent < 100) return "light";
      return "healthy";
  }
}

/**
 * Classify Humanity & current EMP into a Cyberpsychosis HUD state.
 *
 * @param {number} humanityValue
 * @param {number} humanityMax
 * @param {number} empValue
 * @returns {"stable"|"warning"|"critical"}
 */
export function classifyHumanityState(humanityValue, humanityMax, empValue) {
  const numericEmp = Number(empValue);
  const percent = computePercent(humanityValue, humanityMax);
  if (
    (Number.isFinite(numericEmp) && numericEmp <= 2) ||
    Number(humanityValue) <= 20 ||
    (Number(humanityMax) > 0 && percent <= 30)
  ) {
    return "critical";
  }
  if (Number(humanityMax) > 0 && percent <= 60) {
    return "warning";
  }
  return "stable";
}

/**
 * Extract live tracked armor SP (Head, Body, Shield) for at-a-glance HUD badges.
 *
 * @param {object} actor
 * @returns {{head: object, body: object, shield: object}}
 */
export function computeArmorSummary(actor) {
  const ext = actor?.system?.externalData ?? {};
  const formatSlot = (slot) => {
    const value = Math.max(0, Number(slot?.value) || 0);
    const max = Math.max(0, Number(slot?.max) || 0);
    const hasArmor = Boolean(slot?.id) || max > 0;
    return {
      value,
      max,
      hasArmor,
      ablated: hasArmor && max > 0 && value < max,
      broken: hasArmor && max > 0 && value === 0,
      percent: computePercent(value, max),
    };
  };

  return {
    head: formatSlot(ext.currentArmorHead),
    body: formatSlot(ext.currentArmorBody),
    shield: formatSlot(ext.currentArmorShield),
  };
}

/**
 * Summarize installed cyberware count and maximum Humanity reduction matching
 * Cyberpunk RED rules (2 per installed chrome with static HL > 0, 4 per borgware).
 *
 * @param {object} actor
 * @returns {{installedCount: number, borgwareCount: number, maxHumanityPenalty: number}}
 */
export function computeCyberwareSummary(actor) {
  const cyberwareItems = actor?.itemTypes?.cyberware ?? [];
  let installedCount = 0;
  let borgwareCount = 0;
  let maxHumanityPenalty = 0;

  for (const cw of cyberwareItems) {
    const sys = cw?.system;
    if (!sys) continue;
    const isInstalled = Boolean(sys.isInstalledInActor ?? sys.isInstalled);
    if (!isInstalled) continue;
    if (!sys.core) {
      installedCount += 1;
    }
    if (sys.type === "borgware") {
      borgwareCount += 1;
      maxHumanityPenalty += 4;
    } else if (Number.parseInt(sys.humanityLoss?.static, 10) > 0) {
      maxHumanityPenalty += 2;
    }
  }

  return { installedCount, borgwareCount, maxHumanityPenalty };
}

/**
 * Summarize owned/carried/equipped inventory counts and market valuation.
 *
 * @param {object} actor
 * @returns {{equippedCount: number, carriedCount: number, ownedCount: number, totalItems: number, totalValue: number}}
 */
export function computeInventorySummary(actor) {
  const categories = Object.keys(CPR.inventoryCategories ?? {});
  let equippedCount = 0;
  let carriedCount = 0;
  let ownedCount = 0;
  let totalItems = 0;
  let totalValue = 0;

  for (const cat of categories) {
    const items = actor?.itemTypes?.[cat] ?? [];
    for (const item of items) {
      totalItems += 1;
      const state = item?.system?.equipped;
      if (state === "equipped") equippedCount += 1;
      else if (state === "carried") carriedCount += 1;
      else if (state === "owned") ownedCount += 1;

      const marketPrice = Number(item?.system?.price?.market) || 0;
      const amount = Number(item?.system?.amount);
      const qty = Number.isFinite(amount) && amount > 0 ? amount : 1;
      if (marketPrice > 0) {
        totalValue += marketPrice * qty;
      }
    }
  }

  return {
    equippedCount,
    carriedCount,
    ownedCount,
    totalItems,
    totalValue,
  };
}

/**
 * Derive a deterministic 4-hex-digit Netrunner Port address from an actor id/name
 * so every character displays a unique breached port identifier (e.g. "0x4F9C").
 *
 * @param {object} actor
 * @returns {string}
 */
export function computeBreachPortCode(actor) {
  const seed = String(actor?.id || actor?.name || "NETRUNNER");
  let hash = 0x5a3c;
  for (let i = 0; i < seed.length; i += 1) {
    hash = ((hash << 5) - hash + seed.charCodeAt(i)) & 0xffff;
  }
  return `0x${hash.toString(16).toUpperCase().padStart(4, "0")}`;
}

/**
 * Build the 5 Cyberpunk 2077 Breach Protocol hex daemon nodes whose visual
 * states reflect the character's live tactical status (Bio, Armor, Humanity,
 * Cyberdeck/Net, Critical Injuries/Hardened).
 *
 * @param {object} params
 * @returns {Array<{hex: string, state: string, key: string}>}
 */
export function buildBreachHexBuffer({
  hpState,
  armor,
  humanityState,
  hasCyberdeck,
  critCount,
  isHardened,
}) {
  const armorState =
    armor.head.broken || armor.body.broken
      ? "danger"
      : armor.head.ablated || armor.body.ablated
        ? "warn"
        : armor.head.hasArmor || armor.body.hasArmor
          ? "cyan"
          : "dim";

  const bioState =
    hpState === "mortal"
      ? "danger"
      : hpState === "serious"
        ? "warn"
        : hpState === "light"
          ? "yellow"
          : "success";

  const empState =
    humanityState === "critical"
      ? "danger"
      : humanityState === "warning"
        ? "warn"
        : "cyan";

  const netState = hasCyberdeck ? "cyan" : "dim";
  const iceState =
    critCount > 0 ? "danger" : isHardened ? "yellow" : "cyan";

  return [
    { hex: "1C", state: bioState, key: "bio" },
    { hex: "BD", state: armorState, key: "armor" },
    { hex: "E9", state: empState, key: "humanity" },
    { hex: "55", state: netState, key: "net" },
    { hex: "7A", state: iceState, key: "ice" },
  ];
}

/**
 * Build the complete HUD telemetry context object for CPRCharacterActorSheet.
 *
 * @param {object} actor
 * @param {{skillFilterMode?: string, gearFilterMode?: string, activeTheme?: string, fxDisabled?: boolean}} [uiState]
 * @returns {object}
 */
export function buildCharacterHudData(actor, uiState = {}) {
  const derived = actor?.system?.derivedStats ?? {};
  const stats = actor?.system?.stats ?? {};
  const hpVal = Number(derived.hp?.value) || 0;
  const hpMax = Number(derived.hp?.max) || 0;
  const hpPercent = computePercent(hpVal, hpMax);
  const woundState = derived.currentWoundState ?? "notWounded";
  const hpState = classifyHpState(woundState, hpPercent);

  const humVal = Number(derived.humanity?.value) || 0;
  const humMax = Number(derived.humanity?.max) || 0;
  const empVal = Number(stats.emp?.value) || 0;
  const empMax = Number(stats.emp?.max) || 0;
  const humPercent = computePercent(humVal, humMax);
  const humState = classifyHumanityState(humVal, humMax, empVal);

  const luckVal = Number(stats.luck?.value) || 0;
  const luckMax = Number(stats.luck?.max) || 0;

  const hasPainSuppression = (actor?.bonuses?.hasPainSuppression ?? 0) > 0;
  let woundPenalty = 0;
  if (woundState === "mortallyWounded") woundPenalty = -4;
  else if (woundState === "seriouslyWounded" && !hasPainSuppression) {
    woundPenalty = -2;
  }

  const armor = computeArmorSummary(actor);
  const cyberware = computeCyberwareSummary(actor);
  const inventory = computeInventorySummary(actor);
  const critCount = (actor?.itemTypes?.criticalInjury ?? []).length;
  const hasCyberdeck = Boolean(
    actor?.hasItemTypeEquipped?.("cyberdeck") ||
      (actor?.itemTypes?.cyberdeck ?? []).some(
        (d) => d?.system?.equipped === "equipped",
      ),
  );
  const isHardened = Boolean(derived.isHardened?.value);
  const alertLevel =
    hpState === "mortal" || humState === "critical" || critCount > 0
      ? "danger"
      : hpState === "serious"
        ? "warn"
        : "nominal";

  return {
    hp: {
      value: hpVal,
      max: hpMax,
      percent: hpPercent,
      state: hpState,
    },
    humanity: {
      value: humVal,
      max: humMax,
      percent: humPercent,
      state: humState,
    },
    luck: {
      value: luckVal,
      max: luckMax,
      percent: computePercent(luckVal, luckMax),
      canBurn: luckVal > 0,
      canRestore: luckVal < luckMax,
    },
    emp: {
      value: empVal,
      max: empMax,
      percent: computePercent(empVal, empMax),
    },
    movement: {
      walk: Number(derived.walk?.value) || 0,
      run: Number(derived.run?.value) || 0,
    },
    wound: {
      state: woundState,
      severity: hpState,
      penalty: woundPenalty,
      hasPenalty: woundPenalty < 0,
      hasPainSuppression:
        hasPainSuppression && woundState === "seriouslyWounded",
    },
    breach: {
      portCode: computeBreachPortCode(actor),
      alertLevel,
      hasCyberdeck,
      critCount,
      hexBuffer: buildBreachHexBuffer({
        hpState,
        armor,
        humanityState: humState,
        hasCyberdeck,
        critCount,
        isHardened,
      }),
    },
    armor,
    cyberware,
    inventory,
    skillFilterMode: uiState.skillFilterMode ?? "all",
    gearFilterMode: uiState.gearFilterMode ?? "all",
    activeTheme: uiState.activeTheme ?? "dark",
    fxDisabled: Boolean(uiState.fxDisabled),
  };
}
