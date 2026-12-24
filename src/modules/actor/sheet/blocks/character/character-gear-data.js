import CPR from "../../../../system/config.js";
import { resolveBodyVariant } from "./character-ripperdoc-data.js";
import {
  WARDROBE_BASE_MANNEQUINS,
  buildHologramWardrobeData,
} from "./character-wardrobe-data.js";

/**
 * Pure Cyberpunk 2077 Inventory / Gear Paper-Doll data builder for the Gear tab.
 * Foundry-free so every weapon holster, armor/clothing paper-doll slot, quick-access
 * slot, cyberdeck program dot matrix, synced gender/body showcase, layered CP2077
 * hologram wardrobe, and telemetry summary is unit-testable in Vitest.
 */

export const INVENTORY_HERO_VARIANTS = {
  female: WARDROBE_BASE_MANNEQUINS.female,
  male: WARDROBE_BASE_MANNEQUINS.male,
};

export const INVENTORY_DEFAULT_HERO = INVENTORY_HERO_VARIANTS.female;

export const GEAR_SLOT_META = {
  weapon: {
    itemTypes: ["weapon"],
    labelKey: "CPR.characterSheet.inventory.weaponsTitle",
    browserType: "weapon",
  },
  headArmor: {
    itemTypes: ["armor"],
    armorLocation: "head",
    labelKey: "CPR.characterSheet.inventory.slotHeadArmor",
    browserType: "armor",
  },
  headWear: {
    itemTypes: ["clothing"],
    clothingTypes: ["hats", "glasses", "mirrorshades", "contactLenses"],
    labelKey: "CPR.characterSheet.inventory.slotHeadWear",
    browserType: "clothing",
  },
  bodyArmor: {
    itemTypes: ["armor"],
    armorLocation: "body",
    labelKey: "CPR.characterSheet.inventory.slotBodyArmor",
    browserType: "armor",
  },
  upperWear: {
    itemTypes: ["clothing"],
    clothingTypes: ["jacket", "top"],
    labelKey: "CPR.characterSheet.inventory.slotUpperWear",
    browserType: "clothing",
  },
  lowerWear: {
    itemTypes: ["clothing"],
    clothingTypes: ["bottoms"],
    labelKey: "CPR.characterSheet.inventory.slotLowerWear",
    browserType: "clothing",
  },
  footwear: {
    itemTypes: ["clothing"],
    clothingTypes: ["footwear"],
    labelKey: "CPR.characterSheet.inventory.slotFootwear",
    browserType: "clothing",
  },
  special: {
    itemTypes: ["armor", "clothing", "vehicle"],
    armorLocation: "shield",
    clothingTypes: ["jewelry"],
    labelKey: "CPR.characterSheet.inventory.specialTitle",
    browserType: "armor",
  },
  quickAccess: {
    itemTypes: ["drug", "gear"],
    labelKey: "CPR.characterSheet.inventory.quickAccessTitle",
    browserType: "gear",
  },
  cyberdeck: {
    itemTypes: ["cyberdeck"],
    labelKey: "CPR.characterSheet.inventory.cyberdeckTitle",
    browserType: "cyberdeck",
  },
};

function getEffectiveUpgradeVal(item, key, baseVal) {
  const numBase = Number(baseVal) || 0;
  if (typeof item?.getTotalUpgradeValues === "function") {
    const upg = item.getTotalUpgradeValues(key);
    if (upg?.type === "override") return Number(upg.value) || 0;
    return numBase + (Number(upg?.value) || 0);
  }
  return numBase;
}

function getWeaponTier(weapon) {
  const quality = weapon?.system?.quality;
  if (quality === "excellent" || weapon?.system?.isUpgraded) return "gold";
  if (quality === "poor") return "crimson";
  return "cyan";
}

function getArmorTier(sp) {
  if (sp >= 13) return "crimson";
  if (sp >= 11) return "gold";
  return "cyan";
}

/**
 * Determine whether an owned item matches a given Paper-Doll slot key.
 *
 * @param {object} item
 * @param {string} slotKey
 * @returns {boolean}
 */
export function itemMatchesGearSlot(item, slotKey) {
  const def = GEAR_SLOT_META[slotKey];
  if (!def || !item) return false;
  if (!def.itemTypes.includes(item.type)) return false;

  const sys = item.system ?? {};
  if (item.type === "armor") {
    if (def.armorLocation === "head") return Boolean(sys.isHeadLocation);
    if (def.armorLocation === "body") return Boolean(sys.isBodyLocation);
    if (def.armorLocation === "shield") return Boolean(sys.isShield);
  }
  if (item.type === "clothing" && Array.isArray(def.clothingTypes)) {
    return def.clothingTypes.includes(sys.type);
  }
  return true;
}

export function mapWeaponSlot(weapon, index) {
  if (!weapon) {
    return {
      index,
      slotKey: "weapon",
      filled: false,
    };
  }
  const sys = weapon.system ?? {};
  const isRanged = Boolean(sys.isRanged);
  const magVal = Number(sys.magazine?.value) || 0;
  const magMax = getEffectiveUpgradeVal(
    weapon,
    "magazine",
    sys.magazine?.max ?? 0,
  );
  const installedCount = Array.isArray(sys.installedItems?.list)
    ? sys.installedItems.list.length
    : 0;
  const modSlots = Math.max(
    installedCount,
    Math.min(4, Number(sys.installedItems?.slots) || 3),
  );
  const modDots = Array.from(
    { length: Math.min(4, Math.max(3, modSlots)) },
    (_, idx) => ({
      filled: idx < installedCount,
    }),
  );

  return {
    index,
    slotKey: "weapon",
    filled: true,
    id: weapon.id ?? weapon._id,
    name: weapon.name,
    img: weapon.img || "icons/svg/sword.svg",
    tier: getWeaponTier(weapon),
    weaponTypeKey:
      CPR.weaponTypes?.[sys.weaponType] ?? "CPR.global.itemTypes.weapon",
    damage: sys.damage || "1d6",
    rof: Number(sys.rof) || 1,
    isRanged,
    hasAmmoLoaded: isRanged && Boolean(sys.hasAmmoLoaded ?? magMax > 0),
    ammoValue: magVal,
    ammoMax: magMax,
    ammoDisplay: isRanged
      ? `${magVal}/${magMax}`
      : `ROF ${Number(sys.rof) || 1}`,
    isEmpty: isRanged && magMax > 0 && magVal <= 0,
    isUpgraded: Boolean(sys.isUpgraded),
    modDots,
  };
}

function mapArmorOrClothingTile(item, slotKey, fallbackIcon) {
  if (!item) {
    return {
      slotKey,
      filled: false,
      fallbackIcon,
    };
  }
  const sys = item.system ?? {};
  let badge = "";
  let tier = item.system?.isUpgraded ? "gold" : "cyan";
  let isAblated = false;

  if (item.type === "armor") {
    if (slotKey === "headArmor" && sys.isHeadLocation) {
      const maxSp = getEffectiveUpgradeVal(
        item,
        "headSp",
        sys.headLocation?.sp ?? 0,
      );
      const curSp = Math.max(
        0,
        maxSp - (Number(sys.headLocation?.ablation) || 0),
      );
      badge = `${curSp}/${maxSp}`;
      tier = getArmorTier(maxSp);
      isAblated = curSp < maxSp;
    } else if (slotKey === "bodyArmor" && sys.isBodyLocation) {
      const maxSp = getEffectiveUpgradeVal(
        item,
        "bodySp",
        sys.bodyLocation?.sp ?? 0,
      );
      const curSp = Math.max(
        0,
        maxSp - (Number(sys.bodyLocation?.ablation) || 0),
      );
      badge = `${curSp}/${maxSp}`;
      tier = getArmorTier(maxSp);
      isAblated = curSp < maxSp;
    } else if (sys.isShield) {
      const maxHp = getEffectiveUpgradeVal(
        item,
        "shieldHp",
        sys.shieldHitPoints?.max ?? 0,
      );
      const curHp = Math.max(0, Number(sys.shieldHitPoints?.value) || 0);
      badge = `${curHp}/${maxHp}`;
      tier = "crimson";
      isAblated = curHp < maxHp;
    }
  } else if (item.type === "clothing") {
    if (sys.style === "highFashion" || sys.style === "urbanFlash") {
      tier = "gold";
    }
    const amt = Number(sys.amount) || 1;
    if (amt > 1) badge = `x${amt}`;
  } else if (item.type === "vehicle") {
    tier = "crimson";
    badge = `SDP ${Number(sys.sdp) || 0}`;
  }

  return {
    slotKey,
    filled: true,
    id: item.id ?? item._id,
    name: item.name,
    img: item.img || "icons/svg/item-bag.svg",
    tier,
    badge,
    isAblated,
    isUpgraded: Boolean(sys.isUpgraded),
    fallbackIcon,
  };
}

function mapQuickSlot(item, index) {
  if (!item) {
    return {
      index,
      slotKey: "quickAccess",
      filled: false,
    };
  }
  const sys = item.system ?? {};
  const amount = Number(sys.amount) || 1;
  return {
    index,
    slotKey: "quickAccess",
    filled: true,
    id: item.id ?? item._id,
    name: item.name,
    img: item.img || "icons/svg/item-bag.svg",
    amount,
    showAmount: amount > 1 || item.type === "drug",
    isDrug: item.type === "drug",
    isEquipped: sys.equipped === "equipped",
  };
}

/**
 * Resolve whether the Inventory center showcase displays the built-in transparent
 * full-body Cyberpunk Edgerunner (`merc`) or the actor's own portrait (`portrait`).
 *
 * @param {object} actor
 * @param {string} [overrideMode]
 * @returns {"merc"|"portrait"}
 */
export function resolveInventoryHeroMode(actor, overrideMode = "") {
  if (overrideMode === "merc" || overrideMode === "portrait") {
    return overrideMode;
  }
  const flagged =
    typeof actor?.getFlag === "function"
      ? actor.getFlag("cyberpunk-red-core", "inventoryHeroMode")
      : actor?.flags?.["cyberpunk-red-core"]?.inventoryHeroMode;
  if (flagged === "merc" || flagged === "portrait") return flagged;
  return "merc";
}

/**
 * Build the complete Cyberpunk 2077 Inventory Paper-Doll context for `cpr-gear.hbs`.
 *
 * @param {object} actor
 * @param {{heroMode?: string, bodyVariant?: string}} [options]
 * @returns {object}
 */
export function buildGearLoadoutData(actor, options = {}) {
  const itemTypes = actor?.itemTypes ?? {};
  const allWeapons = itemTypes.weapon ?? [];
  const allArmor = itemTypes.armor ?? [];
  const allClothing = itemTypes.clothing ?? [];
  const allDrugs = itemTypes.drug ?? [];
  const allGear = itemTypes.gear ?? [];
  const allCyberdecks = itemTypes.cyberdeck ?? [];
  const allVehicles = itemTypes.vehicle ?? [];

  const isEquipped = (item) => item?.system?.equipped === "equipped";
  const isCarried = (item) => item?.system?.equipped === "carried";

  // 1. Weapons (3 wide horizontal holsters by default, expanding if 4+ equipped)
  const equippedWeapons = allWeapons.filter(isEquipped);
  const unequippedWeaponsCount = allWeapons.filter(
    (w) => !isEquipped(w),
  ).length;
  const weaponSlotCount = Math.max(3, Math.min(5, equippedWeapons.length));
  const weaponSlots = Array.from({ length: weaponSlotCount }, (_, idx) =>
    mapWeaponSlot(equippedWeapons[idx] ?? null, idx),
  );

  // 2. Paper-Doll Armor & Clothing (HEAD, UPPER BODY, LOWER BODY, SPECIAL)
  const equippedArmor = allArmor.filter(isEquipped);
  const equippedClothing = allClothing.filter(isEquipped);

  const headArmorItem =
    equippedArmor.find(
      (a) => a.system?.isHeadLocation && a.system?.isTracked,
    ) ??
    equippedArmor.find((a) => a.system?.isHeadLocation) ??
    null;
  const bodyArmorItem =
    equippedArmor.find(
      (a) => a.system?.isBodyLocation && a.system?.isTracked,
    ) ??
    equippedArmor.find((a) => a.system?.isBodyLocation) ??
    null;
  const shieldItem =
    equippedArmor.find((a) => a.system?.isShield && a.system?.isTracked) ??
    equippedArmor.find((a) => a.system?.isShield) ??
    null;

  const findClothing = (types) =>
    equippedClothing.find((c) => types.includes(c.system?.type)) ?? null;

  const headWearItem = findClothing([
    "hats",
    "glasses",
    "mirrorshades",
    "contactLenses",
  ]);
  const upperWearItem = findClothing(["jacket", "top"]);
  const lowerWearItem = findClothing(["bottoms"]);
  const footwearItem = findClothing(["footwear"]);
  const specialItem =
    shieldItem ??
    findClothing(["jewelry"]) ??
    allVehicles.find(isEquipped) ??
    equippedArmor.find((a) => a !== headArmorItem && a !== bodyArmorItem) ??
    null;

  const countAvailableForSlot = (slotKey, activeId) => {
    const pool = [
      ...allWeapons,
      ...allArmor,
      ...allClothing,
      ...allDrugs,
      ...allGear,
      ...allCyberdecks,
      ...allVehicles,
    ];
    return pool.filter(
      (it) =>
        (it.id ?? it._id) !== activeId &&
        !isEquipped(it) &&
        itemMatchesGearSlot(it, slotKey),
    ).length;
  };

  const attachAvail = (tile) => ({
    ...tile,
    availableCount: countAvailableForSlot(tile.slotKey, tile.id),
  });

  const paperDoll = {
    head: [
      attachAvail(
        mapArmorOrClothingTile(headArmorItem, "headArmor", "fa-helmet-safety"),
      ),
      attachAvail(
        mapArmorOrClothingTile(headWearItem, "headWear", "fa-glasses"),
      ),
    ],
    upperBody: [
      attachAvail(
        mapArmorOrClothingTile(bodyArmorItem, "bodyArmor", "fa-vest"),
      ),
      attachAvail(
        mapArmorOrClothingTile(upperWearItem, "upperWear", "fa-shirt"),
      ),
    ],
    lowerBody: [
      attachAvail(
        mapArmorOrClothingTile(lowerWearItem, "lowerWear", "fa-socks"),
      ),
      attachAvail(
        mapArmorOrClothingTile(footwearItem, "footwear", "fa-shoe-prints"),
      ),
    ],
    special: attachAvail(
      mapArmorOrClothingTile(specialItem, "special", "fa-shield-halved"),
    ),
  };

  // 3. Quick Access (2 slots: equipped/carried drugs + equipped gear)
  const quickPool = [
    ...allDrugs.filter(isEquipped),
    ...allGear.filter(isEquipped),
    ...allDrugs.filter(isCarried),
  ];
  const uniqueQuick = [];
  const seenQuick = new Set();
  for (const q of quickPool) {
    const qid = q.id ?? q._id;
    if (!qid || seenQuick.has(qid)) continue;
    seenQuick.add(qid);
    uniqueQuick.push(q);
    if (uniqueQuick.length >= 2) break;
  }
  const quickAccess = [
    mapQuickSlot(uniqueQuick[0] ?? null, 0),
    mapQuickSlot(uniqueQuick[1] ?? null, 1),
  ];

  // 4. Cyberdeck + 6 vertical program slot dots
  const activeDeck =
    allCyberdecks.find((d) => isEquipped(d) || d.system?.isInstalled) ??
    allCyberdecks.find(isCarried) ??
    null;
  const deckUsed = Number(activeDeck?.system?.installedItems?.usedSlots) || 0;
  const deckMax = activeDeck
    ? getEffectiveUpgradeVal(
        activeDeck,
        "slots",
        activeDeck.system?.installedItems?.slots ?? 7,
      )
    : 0;
  const deckDots = Array.from({ length: 6 }, (_, idx) => ({
    filled: Boolean(activeDeck) && idx < deckUsed,
    open: Boolean(activeDeck) && idx >= deckUsed && idx < deckMax,
  }));

  const cyberdeck = activeDeck
    ? {
        filled: true,
        slotKey: "cyberdeck",
        id: activeDeck.id ?? activeDeck._id,
        name: activeDeck.name,
        img: activeDeck.img || "icons/svg/net.svg",
        usedSlots: deckUsed,
        maxSlots: deckMax,
        dots: deckDots,
        availableCount: countAvailableForSlot(
          "cyberdeck",
          activeDeck.id ?? activeDeck._id,
        ),
      }
    : {
        filled: false,
        slotKey: "cyberdeck",
        usedSlots: 0,
        maxSlots: 0,
        dots: deckDots,
        availableCount: allCyberdecks.length,
      };

  // 5. Left Telemetry Stats Summary
  const derived = actor?.system?.derivedStats ?? {};
  const stats = actor?.system?.stats ?? {};
  const ext = actor?.system?.externalData ?? {};
  const headSp = Math.max(0, Number(ext.currentArmorHead?.value) || 0);
  const headSpMax = Math.max(0, Number(ext.currentArmorHead?.max) || 0);
  const bodySp = Math.max(0, Number(ext.currentArmorBody?.value) || 0);
  const bodySpMax = Math.max(0, Number(ext.currentArmorBody?.max) || 0);

  const inventoryItems = Object.keys(CPR.inventoryCategories ?? {}).flatMap(
    (cat) => itemTypes[cat] ?? [],
  );
  const equippedTotal = inventoryItems.filter(isEquipped).length;
  const carriedTotal = inventoryItems.filter(
    (it) => isEquipped(it) || isCarried(it),
  ).length;
  const totalValue = inventoryItems.reduce((sum, it) => {
    const price = Number(it.system?.price?.market) || 0;
    const amount = Number(it.system?.amount) || 1;
    return sum + price * amount;
  }, 0);

  const bodyVariant = resolveBodyVariant(actor, options.bodyVariant);
  const heroMode = resolveInventoryHeroMode(actor, options.heroMode);
  const actorPortrait = actor?.img || "icons/svg/mystery-man.svg";
  const syncedHeroImg =
    INVENTORY_HERO_VARIANTS[bodyVariant] ?? INVENTORY_DEFAULT_HERO;
  const heroImg = heroMode === "portrait" ? actorPortrait : syncedHeroImg;
  const wardrobe = buildHologramWardrobeData(
    actor,
    bodyVariant,
    options.wardrobe ?? null,
  );

  return {
    characterImg: heroImg,
    actorPortraitImg: actorPortrait,
    defaultHeroImg: syncedHeroImg,
    bodyVariant,
    heroMode,
    wardrobe,
    isHeroMerc: heroMode === "merc",
    isHeroFemale: heroMode === "merc" && bodyVariant === "female",
    isHeroMale: heroMode === "merc" && bodyVariant === "male",
    isHeroPortrait: heroMode === "portrait",
    characterName: actor?.name || "",
    weapons: weaponSlots,
    weaponsEquippedCount: equippedWeapons.length,
    unequippedWeaponsCount,
    paperDoll,
    quickAccess,
    cyberdeck,
    stats: {
      armorTotal: headSp + bodySp,
      headSp,
      headSpMax,
      bodySp,
      bodySpMax,
      hpCurrent: Number(derived.hp?.value) || 0,
      hpMax: Number(derived.hp?.max) || 0,
      humanityCurrent: Number(derived.humanity?.value) || 0,
      humanityMax: Number(derived.humanity?.max) || 0,
      moveMeters:
        Number(derived.walk?.value) || (Number(stats.move?.value) || 0) * 2,
      eurobucks: Number(actor?.system?.wealth?.value) || 0,
      equippedTotal,
      carriedTotal,
      itemsTotal: inventoryItems.length,
      totalValue,
    },
  };
}
