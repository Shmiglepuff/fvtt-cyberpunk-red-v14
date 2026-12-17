import CPR from "../../../../system/config.js";

/**
 * Pure Cyberpunk 2077 2.0 Ripperdoc Body-Map data builder for the Cyberware tab.
 * Foundry-free so every zone mapping, slot calculation, floating ladder marker,
 * chrome progression state, and body silhouette variant is directly unit-testable.
 */

export const RIPPERDOC_BODY_VARIANTS = {
  female:
    "systems/cyberpunk-red-core/images/ripperdoc/ripperdoc-body-female.webp",
  male: "systems/cyberpunk-red-core/images/ripperdoc/ripperdoc-body.webp",
};

export const RIPPERDOC_ZONES = {
  left: [
    {
      type: "neuralWare",
      labelKey: "CPR.global.cyberwareType.neuralware",
      hotspot: "head",
      minEmptySlots: 2,
    },
    {
      type: "cyberArm",
      labelKey: "CPR.global.cyberwareType.cyberArm",
      hotspot: "arms",
      minEmptySlots: 2,
    },
    {
      type: "cyberwareInternal",
      labelKey: "CPR.global.cyberwareType.cyberwareInternal",
      hotspot: "torso",
      minEmptySlots: 2,
    },
    {
      type: "cyberwareExternal",
      labelKey: "CPR.global.cyberwareType.cyberwareExternal",
      hotspot: "skin",
      minEmptySlots: 2,
    },
    {
      type: "borgware",
      labelKey: "CPR.global.cyberwareType.borgware",
      hotspot: "frame",
      minEmptySlots: 1,
    },
  ],
  right: [
    {
      type: "cyberEye",
      labelKey: "CPR.global.cyberwareType.cyberEye",
      hotspot: "eyes",
      minEmptySlots: 2,
    },
    {
      type: "cyberAudioSuite",
      labelKey: "CPR.global.cyberwareType.cyberAudioSuite",
      hotspot: "audio",
      minEmptySlots: 2,
    },
    {
      type: "fashionware",
      labelKey: "CPR.global.cyberwareType.fashionware",
      hotspot: "style",
      minEmptySlots: 2,
    },
    {
      type: "cyberLeg",
      labelKey: "CPR.global.cyberwareType.cyberLeg",
      hotspot: "legs",
      minEmptySlots: 2,
    },
  ],
};

const LADDER_SEGMENTS = 22;

function getItemById(actor, id) {
  if (!id) return null;
  if (typeof actor?.getOwnedItem === "function") {
    return actor.getOwnedItem(id);
  }
  if (actor?.items && typeof actor.items.get === "function") {
    return actor.items.get(id);
  }
  return (actor?.itemTypes?.cyberware ?? []).find(
    (cw) => cw.id === id || cw._id === id,
  );
}

function getEffectiveMaxSlots(item) {
  const baseSlots = Number(item?.system?.installedItems?.slots) || 0;
  if (typeof item?.getTotalUpgradeValues === "function") {
    const upg = item.getTotalUpgradeValues("slots");
    if (upg?.type === "override") return Number(upg.value) || 0;
    return baseSlots + (Number(upg?.value) || 0);
  }
  return baseSlots;
}

/**
 * Convert a numeric value on `[0 .. scaleMax]` into a vertical CSS `top` percentage
 * along a bottom-up vertical ladder, safely clamped so floating callout flags never
 * clip past the top or bottom rails.
 *
 * @param {number} value
 * @param {number} scaleMax
 * @returns {number}
 */
export function valueToLadderTopPct(value, scaleMax) {
  const safeMax = Math.max(1, Number(scaleMax) || 1);
  const ratio = Math.max(0, Math.min(1, (Number(value) || 0) / safeMax));
  const rawTop = Math.round((1 - ratio) * 100);
  return Math.max(6, Math.min(90, rawTop));
}

/**
 * Resolve which 3D anatomical body silhouette (`female` | `male`)
 * should be displayed for this character.
 *
 * @param {object} actor
 * @param {string} [overrideVariant]
 * @returns {"female"|"male"}
 */
export function resolveBodyVariant(actor, overrideVariant = "") {
  const valid = Object.keys(RIPPERDOC_BODY_VARIANTS);
  if (valid.includes(overrideVariant)) return overrideVariant;

  const flagged =
    typeof actor?.getFlag === "function"
      ? actor.getFlag("cyberpunk-red-core", "ripperdocBody")
      : actor?.flags?.["cyberpunk-red-core"]?.ripperdocBody;

  if (valid.includes(flagged)) return flagged;
  return "female";
}

/**
 * Build a 22-bar vertical Humanity / Cyberware Capacity ladder matching
 * Cyberpunk 2077's left Ripperdoc gauge (top = locked by chrome, middle =
 * recoverable loss, bottom = active remaining Humanity).
 *
 * @param {{current: number, max: number, baseMax: number, chromePenalty: number}} params
 * @returns {Array<{index: number, state: "locked"|"lost"|"active"|"danger"}>}
 */
export function buildHumanityLadder({ current, max, baseMax, chromePenalty }) {
  const safeMax = Math.max(0, Number(max) || 0);
  const safePenalty = Math.max(0, Number(chromePenalty) || 0);
  const scaleMax = Math.max(
    10,
    Number(baseMax) || 0,
    safeMax,
    safeMax + (safePenalty > 0 && Number(baseMax) <= safeMax ? safePenalty : 0),
  );
  const clampedCurrent = Math.max(0, Math.min(scaleMax, Number(current) || 0));
  const clampedMax = Math.max(0, Math.min(scaleMax, safeMax));
  const hasLockedCap = clampedMax < scaleMax;
  const isDangerZone = clampedCurrent <= 20;

  // Segments are rendered top-to-bottom (index LADDER_SEGMENTS-1 down to 0).
  const segments = [];
  for (let i = LADDER_SEGMENTS - 1; i >= 0; i -= 1) {
    const segBottom = (i / LADDER_SEGMENTS) * scaleMax;
    let state;
    if (hasLockedCap && segBottom >= clampedMax) {
      state = "locked";
    } else if (segBottom < clampedCurrent) {
      state = isDangerZone ? "danger" : "active";
    } else {
      state = "lost";
    }
    segments.push({ index: i, state });
  }
  return segments;
}

/**
 * Build a 22-bar vertical Cyan Armor / Chrome Integrity ladder matching
 * Cyberpunk 2077's right Ripperdoc gauge.
 *
 * @param {{value: number, max: number}} params
 * @returns {Array<{index: number, filled: boolean}>}
 */
export function buildCyanLadder({ value, max }) {
  const safeMax = Math.max(1, Number(max) || 1);
  const ratio = Math.max(0, Math.min(1, (Number(value) || 0) / safeMax));
  const filledCount = Math.round(ratio * LADDER_SEGMENTS);
  const segments = [];
  for (let i = LADDER_SEGMENTS - 1; i >= 0; i -= 1) {
    segments.push({ index: i, filled: i < filledCount });
  }
  return segments;
}

function collectZoneInstalledTiles(actor, zoneType, hasUninstalledUpgrades) {
  const installedRootIds = actor?.system?.installedItems?.list ?? [];
  const tiles = [];
  const visited = new Set();
  let usedSlotsTotal = 0;
  let maxSlotsTotal = 0;
  let openOptionSlots = 0;
  let totalHL = 0;

  const pushTile = (cw, parentId, depth) => {
    const id = cw.id ?? cw._id;
    if (!id || visited.has(id)) return;
    visited.add(id);

    const sys = cw.system ?? {};
    const isCore = Boolean(sys.core);
    const childIds = sys.installedItems?.list ?? [];

    if (!isCore) {
      const isFoundational = Boolean(sys.isFoundational);
      const isBorg = sys.type === "borgware";
      const tier = isBorg
        ? "borgware"
        : isFoundational
          ? "foundational"
          : "option";
      const hasSlots = Boolean(sys.installedItems?.allowed);
      const usedSlots = Number(sys.installedItems?.usedSlots) || 0;
      const maxSlots = hasSlots ? getEffectiveMaxSlots(cw) : 0;
      const staticHL = Number.parseInt(sys.humanityLoss?.static, 10) || 0;
      totalHL += staticHL;

      if (hasSlots && maxSlots > 0) {
        usedSlotsTotal += usedSlots;
        maxSlotsTotal += maxSlots;
        openOptionSlots += Math.max(0, maxSlots - usedSlots);
      }

      // Core placeholder containers already skip pushing themselves above, so
      // every rendered implant tile (including Fashionware, Internal, External)
      // can be uninstalled by the player.
      const canUninstall = !isCore;

      tiles.push({
        id,
        name: cw.name,
        img: cw.img || "icons/svg/item-bag.svg",
        type: sys.type,
        tier,
        isFoundational,
        isOption: depth > 0,
        parentId: parentId || sys.installedIn?.[0] || actor?.id || "",
        hasSlots: hasSlots && maxSlots > 0,
        usedSlots,
        maxSlots,
        isUpgraded: Boolean(sys.isUpgraded),
        staticHL,
        rollHL: sys.humanityLoss?.roll || "0",
        canUninstall,
        canUpgrade: Boolean(sys.isUpgraded) || hasUninstalledUpgrades,
      });
    }

    for (const childId of childIds) {
      const child = getItemById(actor, childId);
      if (child && child.type === "cyberware") {
        pushTile(child, id, isCore ? 0 : depth + 1);
      }
    }
  };

  for (const rootId of installedRootIds) {
    const rootItem = getItemById(actor, rootId);
    if (rootItem?.type === "cyberware" && rootItem.system?.type === zoneType) {
      pushTile(rootItem, actor?.id ?? "", 0);
    }
  }

  for (const cw of actor?.itemTypes?.cyberware ?? []) {
    const id = cw.id ?? cw._id;
    if (
      cw.system?.type === zoneType &&
      (cw.system?.isInstalledInActor || cw.system?.isInstalled) &&
      !cw.system?.core &&
      !visited.has(id)
    ) {
      pushTile(cw, cw.system?.installedIn?.[0] ?? actor?.id ?? "", 0);
    }
  }

  return { tiles, usedSlotsTotal, maxSlotsTotal, openOptionSlots, totalHL };
}

/**
 * Build the complete Ripperdoc Anatomical Body-Map context for `cpr-cyberware.hbs`.
 *
 * @param {object} actor
 * @param {{bodyVariant?: string, manifestCollapsed?: boolean}} [options]
 * @returns {object}
 */
export function buildRipperdocData(actor, options = {}) {
  const allCyberware = actor?.itemTypes?.cyberware ?? [];
  const uninstalledUpgrades = (actor?.itemTypes?.itemUpgrade ?? []).filter(
    (u) => u?.system?.type === "cyberware" && !u?.system?.isInstalled,
  );
  const hasUninstalledUpgrades = uninstalledUpgrades.length > 0;

  let totalInstalledCount = 0;
  let totalUsedSlots = 0;
  let totalMaxSlots = 0;
  let chromePenalty = 0;

  for (const cw of allCyberware) {
    const sys = cw?.system;
    if (!sys) continue;
    const isInstalled = Boolean(sys.isInstalledInActor ?? sys.isInstalled);
    if (!isInstalled) continue;
    if (sys.type === "borgware") {
      chromePenalty += 4;
    } else if (Number.parseInt(sys.humanityLoss?.static, 10) > 0) {
      chromePenalty += 2;
    }
  }

  const buildZone = (zoneDef) => {
    const { tiles, usedSlotsTotal, maxSlotsTotal, openOptionSlots, totalHL } =
      collectZoneInstalledTiles(actor, zoneDef.type, hasUninstalledUpgrades);

    const ownedUninstalled = allCyberware.filter(
      (cw) =>
        cw?.system?.type === zoneDef.type &&
        !cw?.system?.isInstalled &&
        !cw?.system?.core,
    );

    totalInstalledCount += tiles.length;
    totalUsedSlots += usedSlotsTotal;
    totalMaxSlots += maxSlotsTotal;

    const rowBudget = Math.max(1, 4 - tiles.length);
    const desiredEmpty =
      openOptionSlots > 0
        ? Math.min(rowBudget, openOptionSlots)
        : Math.max(1, Math.min(zoneDef.minEmptySlots, rowBudget));

    const emptySlots = Array.from({ length: desiredEmpty }, (_, idx) => ({
      index: idx,
      isOptionSlot: idx < openOptionSlots,
    }));

    const hasZoneBorg = tiles.some((t) => t.tier === "borgware");
    let hotspotLevel = "empty";
    if (hasZoneBorg || tiles.length >= 3) {
      hotspotLevel = "overload";
    } else if (tiles.length > 0) {
      hotspotLevel = "active";
    }

    return {
      ...zoneDef,
      tiles,
      emptySlots,
      installedCount: tiles.length,
      hasInstalled: tiles.length > 0,
      ownedUninstalledCount: ownedUninstalled.length,
      hasOwnedUninstalled: ownedUninstalled.length > 0,
      usedSlotsTotal,
      maxSlotsTotal,
      hasSlotSummary: maxSlotsTotal > 0,
      totalHL,
      hotspotLevel,
    };
  };

  const leftZones = RIPPERDOC_ZONES.left.map(buildZone);
  const rightZones = RIPPERDOC_ZONES.right.map(buildZone);
  const allZones = [...leftZones, ...rightZones];

  const hotspots = allZones.map((zone) => ({
    id: zone.hotspot,
    zoneType: zone.type,
    labelKey: zone.labelKey,
    level: zone.hotspotLevel,
    installedCount: zone.installedCount,
    usedSlots: zone.usedSlotsTotal,
    maxSlots: zone.maxSlotsTotal,
    hasSlotSummary: zone.hasSlotSummary,
    totalHL: zone.totalHL,
  }));

  const derived = actor?.system?.derivedStats ?? {};
  const stats = actor?.system?.stats ?? {};
  const humCurrent = Number(derived.humanity?.value) || 0;
  const humMax = Number(derived.humanity?.max) || 0;
  const empMax = Number(stats.emp?.max) || 0;
  const empCurrent = Number(stats.emp?.value) || 0;
  const baseMaxHum = Math.max(empMax * 10, humMax, 10);
  const scaleMaxHum = Math.max(
    10,
    baseMaxHum,
    humMax,
    humMax + (chromePenalty > 0 && baseMaxHum <= humMax ? chromePenalty : 0),
  );
  const recoverableHum = Math.max(0, humMax - humCurrent);
  const isCritical =
    empCurrent <= 2 ||
    humCurrent <= 20 ||
    (humMax > 0 && humCurrent / humMax <= 0.3);

  // Floating vertical callout positions on the left Humanity ladder (collision-avoided).
  let maxMarkerPct = valueToLadderTopPct(humMax, scaleMaxHum);
  let currentMarkerPct = valueToLadderTopPct(humCurrent, scaleMaxHum);
  if (Math.abs(currentMarkerPct - maxMarkerPct) < 15) {
    maxMarkerPct = Math.max(4, Math.min(76, maxMarkerPct - 7));
    currentMarkerPct = Math.min(92, maxMarkerPct + 15);
  }

  const ext = actor?.system?.externalData ?? {};
  const headSp = Math.max(0, Number(ext.currentArmorHead?.value) || 0);
  const headSpMax = Math.max(0, Number(ext.currentArmorHead?.max) || 0);
  const bodySp = Math.max(0, Number(ext.currentArmorBody?.value) || 0);
  const bodySpMax = Math.max(0, Number(ext.currentArmorBody?.max) || 0);
  const armorCurrentTotal = headSp + bodySp;
  const armorScaleMax = Math.max(22, headSpMax + bodySpMax);
  const armorLadderVal =
    armorCurrentTotal > 0 ? armorCurrentTotal : totalInstalledCount * 2;
  const armorLadderMax =
    armorCurrentTotal > 0
      ? armorScaleMax
      : Math.max(12, totalInstalledCount * 2 + 4);
  const armorMarkerPct = valueToLadderTopPct(armorLadderVal, armorLadderMax);

  const bodyVariant = resolveBodyVariant(actor, options.bodyVariant);

  return {
    leftZones,
    rightZones,
    hotspots,
    allZoneTypes: Object.keys(CPR.cyberwareTypes ?? {}),
    manifestCollapsed: Boolean(options.manifestCollapsed),
    body: {
      variant: bodyVariant,
      img: RIPPERDOC_BODY_VARIANTS[bodyVariant],
      isFemale: bodyVariant === "female",
      isMale: bodyVariant === "male",
    },
    summary: {
      installedCount: totalInstalledCount,
      usedSlots: totalUsedSlots,
      maxSlots: totalMaxSlots,
      openSlots: Math.max(0, totalMaxSlots - totalUsedSlots),
      chromePenalty,
    },
    humanity: {
      current: humCurrent,
      max: humMax,
      baseMax: baseMaxHum,
      chromePenalty,
      recoverable: recoverableHum,
      empCurrent,
      empMax,
      empLoss: Math.max(0, empMax - empCurrent),
      isCritical,
      canTherapy: recoverableHum > 0,
      maxMarkerPct,
      currentMarkerPct,
      ladder: buildHumanityLadder({
        current: humCurrent,
        max: humMax,
        baseMax: baseMaxHum,
        chromePenalty,
      }),
    },
    armor: {
      headSp,
      headSpMax,
      bodySp,
      bodySpMax,
      total: armorCurrentTotal,
      max: headSpMax + bodySpMax,
      markerPct: armorMarkerPct,
      ladder: buildCyanLadder({
        value: armorLadderVal,
        max: armorLadderMax,
      }),
    },
  };
}
