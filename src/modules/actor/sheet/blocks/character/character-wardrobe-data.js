import { titlesRu, effectsRu, setsRu, clothingRu } from "./wardrobe-ru.js";
import {
  CP2077_ICONIC_SETS,
  CP2077_RAW_ITEMS,
  CP2077_WARDROBE_ARCHETYPES,
  CP2077_WARDROBE_SLOTS,
  CP2077_WARDROBE_STYLES,
} from "./cp2077-wardrobe-catalog.js";

/**
 * Pure Cyberpunk 2077 Hologram Wardrobe engine for the Character Sheet.
 * - Hydrates all 1,600 CP2077 Wiki clothing items + 14 Iconic Sets
 * - Maps every item to pixel-aligned Female/Male WebP garment overlays + overlay tint
 * - Auto-syncs with equipped Foundry CPR clothing & armor (and exact spawned catalog items)
 * - Supports 6 saved Wardrobe outfit presets + per-slot custom tint override
 */

export const WARDROBE_ASSET_BASE =
  "systems/cyberpunk-red-core/images/inventory/wardrobe";

export const WARDROBE_BASE_MANNEQUINS = {
  female: `${WARDROBE_ASSET_BASE}/base-female.webp`,
  male: `${WARDROBE_ASSET_BASE}/base-male.webp`,
};

export const WARDROBE_SLOT_ORDER = [
  "innerTorso",
  "legs",
  "feet",
  "outerTorso",
  "face",
  "head",
];

export const WARDROBE_ALL_SLOTS = [
  "head",
  "face",
  "outerTorso",
  "innerTorso",
  "legs",
  "feet",
  "special",
];

export const WARDROBE_SLOT_META = {
  head: {
    key: "head",
    icon: "fa-helmet-safety",
    labelKey: "CPR.characterSheet.wardrobe.slotHead",
    cprClothingType: "hats",
  },
  face: {
    key: "face",
    icon: "fa-glasses",
    labelKey: "CPR.characterSheet.wardrobe.slotFace",
    cprClothingType: "mirrorshades",
  },
  outerTorso: {
    key: "outerTorso",
    icon: "fa-vest-patches",
    labelKey: "CPR.characterSheet.wardrobe.slotOuterTorso",
    cprClothingType: "jacket",
  },
  innerTorso: {
    key: "innerTorso",
    icon: "fa-shirt",
    labelKey: "CPR.characterSheet.wardrobe.slotInnerTorso",
    cprClothingType: "top",
  },
  legs: {
    key: "legs",
    icon: "fa-person-walking",
    labelKey: "CPR.characterSheet.wardrobe.slotLegs",
    cprClothingType: "bottoms",
  },
  feet: {
    key: "feet",
    icon: "fa-shoe-prints",
    labelKey: "CPR.characterSheet.wardrobe.slotFeet",
    cprClothingType: "footwear",
  },
  special: {
    key: "special",
    icon: "fa-user-astronaut",
    labelKey: "CPR.characterSheet.wardrobe.slotSpecial",
    cprClothingType: "jacket",
  },
};

const UNISEX_ARCHETYPES = new Set([
  "head-helmet",
  "head-motohelmet",
  "head-cap",
  "head-beanie",
  "head-hat",
  "head-ushanka",
  "head-bucket",
  "head-fedora",
  "head-scarf",
  "head-hijab",
  "head-balaclava",
  "face-tech",
  "face-bdwreath",
  "face-ocuset",
  "face-mask",
  "face-gasmask",
  "face-ballisticmask",
  "face-glasses",
  "face-squareglasses",
  "face-visor",
]);

export const WARDROBE_COLOR_PRESETS = [
  {
    id: "arasaka_obsidian",
    name: "Арасака (Карбон-алый)",
    primary: "#242830",
    secondary: "#9E1F32",
    accent: "#3A3F4B",
    bright: 0.94,
    slots: {
      head: "#242830",
      face: "#B82034",
      outerTorso: "#252932",
      innerTorso: "#8E1D2E",
      legs: "#22262E",
      feet: "#1E222A",
      special: "#282C36",
    },
  },
  {
    id: "samurai_crimson",
    name: "Самурай (Алый монохром)",
    primary: "#B82236",
    secondary: "#7A1928",
    accent: "#E03A4F",
    bright: 1.0,
    slots: {
      head: "#9E1E30",
      face: "#D92B44",
      outerTorso: "#B82236",
      innerTorso: "#591A24",
      legs: "#3D1B22",
      feet: "#2E171C",
      special: "#A82034",
    },
  },
  {
    id: "edgerunners_yellow",
    name: "Эджраннеры (Неон-жёлтый)",
    primary: "#EBD418",
    secondary: "#3A3E44",
    accent: "#FCEE0A",
    bright: 1.1,
    slots: {
      head: "#D9C11A",
      face: "#22B8CF",
      outerTorso: "#EBD418",
      innerTorso: "#353A42",
      legs: "#3E4540",
      feet: "#2B2F36",
      special: "#E2C818",
    },
  },
  {
    id: "maxtac_blue",
    name: "Макс-Так (Такт. синий)",
    primary: "#264673",
    secondary: "#1B3152",
    accent: "#29C5E6",
    bright: 0.98,
    slots: {
      head: "#24426B",
      face: "#1CC4E8",
      outerTorso: "#264673",
      innerTorso: "#1E324D",
      legs: "#203657",
      feet: "#1B2A42",
      special: "#254570",
    },
  },
  {
    id: "trauma_mint",
    name: "Травма Тим (Бело-мятный)",
    primary: "#5EC4B2",
    secondary: "#C8D8D4",
    accent: "#2EE6C5",
    bright: 1.08,
    slots: {
      head: "#C8DCD6",
      face: "#2ADBC0",
      outerTorso: "#5EC4B2",
      innerTorso: "#B8CECA",
      legs: "#48998B",
      feet: "#324A47",
      special: "#5EC4B2",
    },
  },
  {
    id: "mox_neon_pink",
    name: "Мокс (Неон-розовый)",
    primary: "#E0388E",
    secondary: "#8C2260",
    accent: "#FF52B4",
    bright: 1.06,
    slots: {
      head: "#C9327E",
      face: "#FF4AA8",
      outerTorso: "#E0388E",
      innerTorso: "#73204F",
      legs: "#4F1F3E",
      feet: "#D43C8A",
      special: "#D63688",
    },
  },
  {
    id: "tyger_violet",
    name: "Когти Тигра (Ультрафиолет)",
    primary: "#7D3FD6",
    secondary: "#4D268A",
    accent: "#B466FF",
    bright: 1.04,
    slots: {
      head: "#6C35BD",
      face: "#A855F7",
      outerTorso: "#7D3FD6",
      innerTorso: "#472578",
      legs: "#36215C",
      feet: "#2B1C47",
      special: "#743AC7",
    },
  },
  {
    id: "militech_olive",
    name: "Милитех (Такт. олива)",
    primary: "#4F6644",
    secondary: "#3A4A33",
    accent: "#728C5A",
    bright: 0.98,
    slots: {
      head: "#4A5E40",
      face: "#687D56",
      outerTorso: "#4F6644",
      innerTorso: "#3D4A37",
      legs: "#42543A",
      feet: "#2E362B",
      special: "#4D6342",
    },
  },
  {
    id: "nomad_leather",
    name: "Кочевники (Пустынная кожа)",
    primary: "#8A5B3A",
    secondary: "#613F29",
    accent: "#C28452",
    bright: 1.0,
    slots: {
      head: "#7D5234",
      face: "#B87A48",
      outerTorso: "#8A5B3A",
      innerTorso: "#5C402D",
      legs: "#6B4A33",
      feet: "#4D3424",
      special: "#825638",
    },
  },
  {
    id: "corpo_gold",
    name: "Корпо (Золото и графит)",
    primary: "#D4A331",
    secondary: "#363B45",
    accent: "#F2C94C",
    bright: 1.06,
    slots: {
      head: "#C7972C",
      face: "#E8B93C",
      outerTorso: "#343A45",
      innerTorso: "#D4A331",
      legs: "#2E333D",
      feet: "#8C6920",
      special: "#B88C28",
    },
  },
  {
    id: "netrunner_stealth",
    name: "Нетраннер (Матовый стелс)",
    primary: "#232833",
    secondary: "#1B202A",
    accent: "#00D4E6",
    bright: 0.88,
    slots: {
      head: "#212630",
      face: "#1FBED6",
      outerTorso: "#232833",
      innerTorso: "#1E232D",
      legs: "#1F242E",
      feet: "#1A1E26",
      special: "#222732",
    },
  },
  {
    id: "arctic_chrome",
    name: "Хром (Ледяной белый)",
    primary: "#D6DFEB",
    secondary: "#AEB9C9",
    accent: "#EEF5FF",
    bright: 1.12,
    slots: {
      head: "#D2DCE8",
      face: "#C0CCDC",
      outerTorso: "#D6DFEB",
      innerTorso: "#B8C4D4",
      legs: "#C5D0DE",
      feet: "#AEB9C7",
      special: "#D4DDEA",
    },
  },
];

export function getWardrobeColorPresets() {
  return WARDROBE_COLOR_PRESETS;
}

/**
 * Convert HSV (h: 0..360, s: 0..1, v: 0..1) to `#RRGGBB` uppercase hex string.
 *
 * @param {number} h
 * @param {number} s
 * @param {number} v
 * @returns {string}
 */
export function hsvToHex(h, s, v) {
  const hue = ((Number(h) % 360) + 360) % 360;
  const sat = Math.max(0, Math.min(1, Number(s) || 0));
  const val = Math.max(0, Math.min(1, Number(v) || 0));
  const c = val * sat;
  const x = c * (1 - Math.abs(((hue / 60) % 2) - 1));
  const m = val - c;
  let r = 0;
  let g = 0;
  let b = 0;
  if (hue < 60) {
    r = c;
    g = x;
  } else if (hue < 120) {
    r = x;
    g = c;
  } else if (hue < 180) {
    g = c;
    b = x;
  } else if (hue < 240) {
    g = x;
    b = c;
  } else if (hue < 300) {
    r = x;
    b = c;
  } else {
    r = c;
    b = x;
  }
  const toHex = (n) =>
    Math.round((n + m) * 255)
      .toString(16)
      .padStart(2, "0")
      .toUpperCase();
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

/**
 * Convert `#RRGGBB` hex string to `{ h: 0..360, s: 0..1, v: 0..1 }`.
 *
 * @param {string} hex
 * @returns {{h: number, s: number, v: number}}
 */
export function hexToHsv(hex) {
  const clean = /^#[0-9a-f]{6}$/i.test(String(hex)) ? String(hex) : "#808080";
  const r = Number.parseInt(clean.slice(1, 3), 16) / 255;
  const g = Number.parseInt(clean.slice(3, 5), 16) / 255;
  const b = Number.parseInt(clean.slice(5, 7), 16) / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const d = max - min;
  let h = 0;
  if (d > 0) {
    if (max === r) h = 60 * (((g - b) / d) % 6);
    else if (max === g) h = 60 * ((b - r) / d + 2);
    else h = 60 * ((r - g) / d + 4);
  }
  if (h < 0) h += 360;
  const s = max === 0 ? 0 : d / max;
  return { h, s, v: max };
}

/** Store colors by wardrobe ID. Slot overrides keep existing outfits and presets compatible. */
export function applyColorToWardrobeState(
  state,
  activeBySlot,
  {
    presetId = "",
    hex = "",
    scope = "all",
    targetSlot = "outerTorso",
    item = null,
    reset = false,
  } = {},
) {
  const preset = WARDROBE_COLOR_PRESETS.find((p) => p.id === presetId);
  if (!reset && !preset && !/^#[0-9a-f]{6}$/i.test(hex)) return state;
  const tints = { ...state.tints };
  const itemTints = { ...state.itemTints };
  const slots = item
    ? [item.slot]
    : scope === "slot"
      ? [targetSlot]
      : Object.keys(activeBySlot ?? {});
  const base =
    !item && scope === "all" && slots.length > 1 && !preset && !reset
      ? hexToHsv(hex)
      : null;
  const scale = {
    head: 0.96,
    face: 1.06,
    innerTorso: 0.84,
    legs: 0.78,
    feet: 0.68,
  };
  for (const slot of slots) {
    const worn = activeBySlot?.[slot];
    const garment = item ?? worn;
    if (
      !garment?.id ||
      !WARDROBE_ALL_SLOTS.includes(slot) ||
      (garment.tintable === false && !reset)
    )
      continue;
    const value = preset
      ? preset.slots[slot] || preset.primary
      : base
        ? hsvToHex(
            base.h,
            base.s,
            Math.max(0.12, Math.min(1, base.v * (scale[slot] ?? 1))),
          )
        : hex.toUpperCase();
    if (reset) delete itemTints[garment.id];
    else itemTints[garment.id] = value;
    if (worn?.id !== garment.id) continue;
    if (reset || worn.source === "equipped") delete tints[slot];
    else tints[slot] = value;
  }
  return { ...state, tints, itemTints };
}

const TINT_FILTER_CACHE = new Map();

/**
 * Build a zero-CORS, GPU-accelerated inline SVG `<feComponentTransfer>` CSS filter
 * implementing exact piecewise-linear Overlay / Hard-Light luminance-preserving tinting:
 *   L ∈ [0, 0.5] -> 2 * L * C
 *   L ∈ [0.5, 1] -> 1 - 2 * (1 - L) * (1 - C)
 * Memoized in `TINT_FILTER_CACHE` to prevent SVG re-serialization stutters.
 *
 * @param {string} hexColor
 * @param {number} [bright]
 * @returns {string}
 */
export function buildWardrobeTintFilter(hexColor = "#808080", bright = 1) {
  const clean = /^#[0-9a-f]{6}$/i.test(String(hexColor))
    ? String(hexColor).toUpperCase()
    : "#808080";
  const bVal = Number(bright) || 1;
  const bKey = bVal.toFixed(2);
  const cacheKey = `${clean}|${bKey}`;
  const cached = TINT_FILTER_CACHE.get(cacheKey);
  if (cached) return cached;

  const r = (Number.parseInt(clean.slice(1, 3), 16) / 255).toFixed(3);
  const g = (Number.parseInt(clean.slice(3, 5), 16) / 255).toFixed(3);
  const b = (Number.parseInt(clean.slice(5, 7), 16) / 255).toFixed(3);
  const svg =
    `<svg xmlns='http://www.w3.org/2000/svg'><filter id='t' color-interpolation-filters='sRGB'>` +
    `<feComponentTransfer>` +
    `<feFuncR type='table' tableValues='0 ${r} 1'/>` +
    `<feFuncG type='table' tableValues='0 ${g} 1'/>` +
    `<feFuncB type='table' tableValues='0 ${b} 1'/>` +
    `</feComponentTransfer></filter></svg>`;
  const encoded = encodeURIComponent(svg);
  const bPrefix = Math.abs(bVal - 1) > 0.01 ? `brightness(${bKey}) ` : "";
  const result = `${bPrefix}url("data:image/svg+xml,${encoded}#t")`;
  // Bound cache size cleanly so scrubbing an RGB wheel never leaks memory
  if (TINT_FILTER_CACHE.size > 512) {
    TINT_FILTER_CACHE.clear();
  }
  TINT_FILTER_CACHE.set(cacheKey, result);
  return result;
}

/**
 * Resolve the exact transparent WebP overlay URL for an archetype + body gender.
 *
 * @param {string} archetype
 * @param {"female"|"male"} gender
 * @returns {string}
 */
export function resolveGarmentAssetPath(archetype, gender = "female") {
  const safeGender = gender === "male" ? "male" : "female";
  if (UNISEX_ARCHETYPES.has(archetype)) {
    return `${WARDROBE_ASSET_BASE}/${archetype}.webp`;
  }
  if (archetype === "special-netrunner") {
    return `${WARDROBE_ASSET_BASE}/inner-netrunner-${safeGender}.webp`;
  }
  if (safeGender === "male") {
    if (archetype === "outer-dress") {
      return `${WARDROBE_ASSET_BASE}/outer-coat-male.webp`;
    }
    if (archetype === "outer-longdress") {
      return `${WARDROBE_ASSET_BASE}/outer-kimono-male.webp`;
    }
    if (archetype === "legs-skirt") {
      return `${WARDROBE_ASSET_BASE}/legs-shorts-male.webp`;
    }
    if (archetype === "legs-kneeskirt") {
      return `${WARDROBE_ASSET_BASE}/legs-formal-male.webp`;
    }
  }
  return `${WARDROBE_ASSET_BASE}/${archetype}-${safeGender}.webp`;
}

export function wardrobeUsesRussian() {
  return /^ru(?:$|[-_])/i.test(globalThis.game?.i18n?.lang ?? "");
}

// Localize the prepared label only. Preserve the document source, player
// names and custom templates. The map uses the original title to assign stock.
export function wardrobeInventoryName(name, id) {
  if (!id)
    return wardrobeUsesRussian() && Object.hasOwn(clothingRu, name)
      ? clothingRu[name]
      : name;
  const entry = getWardrobeItemById(id);
  if (!entry || (name !== entry.catalogTitle && name !== titlesRu[id]))
    return name;
  return entry.title;
}

// Older generated descriptions include an English header, effect and asset code.
// Leave any user-edited descriptions alone.
export function wardrobeLegacyDescription(description, id) {
  if (
    !wardrobeUsesRussian() ||
    !id ||
    typeof description !== "string" ||
    !description.startsWith("<p><strong>Cyberpunk 2077 Wardrobe</strong>")
  )
    return description;
  const entry = getWardrobeItemById(id);
  if (!entry) return description;
  const header =
    /^<p><strong>Cyberpunk 2077 Wardrobe<\/strong> · [^<>]+<\/p>/.exec(
      description,
    )?.[0];
  if (!header) return description;
  const original =
    header +
    (entry.catalogEffect
      ? "<p><em>CP2077 Intrinsic:</em> " + entry.catalogEffect + "</p>"
      : "") +
    (entry.baseId ? "<p><code>" + entry.baseId + "</code></p>" : "");
  if (description !== original) return description;
  const heading = header
    .replace("Cyberpunk 2077 Wardrobe", "Гардероб 2077")
    .replace(
      / · (?:Head|Face|Outer Torso|Inner Torso|Inner|Legs|Feet|Special) \(/,
      () =>
        " · " +
        game.i18n.localize(WARDROBE_SLOT_META[entry.slot].labelKey) +
        " (",
    )
    .replace("VR-визор", "Визор виртуальной реальности")
    .replace("Венец BD", "Венок для брейнданса")
    .replace("HUD-визор", "Инфовизор")
    .replace("Форма NCPD", "Полицейская форма");
  return (
    heading +
    (entry.intrinsic
      ? "<p><em>Свойство</em> · " + entry.intrinsic + "</p>"
      : "")
  );
}
let cachedRussian;
let cachedItems = null;
let cachedItemMap = null;
let cachedBySlot = null;
let cachedDiverseBySlot = null;
let cachedDiverseAll = null;
let cachedArchCountsBySlot = null;

function interleaveByKey(items, keyFn) {
  const buckets = new Map();
  for (let i = 0; i < items.length; i += 1) {
    const it = items[i];
    const k = keyFn(it);
    let arr = buckets.get(k);
    if (!arr) {
      arr = [];
      buckets.set(k, arr);
    }
    arr.push(it);
  }
  const lists = Array.from(buckets.values());
  const out = [];
  let maxLen = 0;
  for (let i = 0; i < lists.length; i += 1) {
    if (lists[i].length > maxLen) maxLen = lists[i].length;
  }
  for (let row = 0; row < maxLen; row += 1) {
    for (let b = 0; b < lists.length; b += 1) {
      if (row < lists[b].length) out.push(lists[b][row]);
    }
  }
  return out;
}

function hydrateCatalog() {
  const russian = wardrobeUsesRussian();
  if (cachedItems && cachedRussian === russian) return;
  cachedRussian = russian;
  cachedItems = [];
  cachedItemMap = new Map();
  cachedBySlot = Object.fromEntries(WARDROBE_ALL_SLOTS.map((s) => [s, []]));
  cachedArchCountsBySlot = Object.fromEntries(
    WARDROBE_ALL_SLOTS.map((s) => [s, {}]),
  );

  for (let i = 0; i < CP2077_RAW_ITEMS.length; i += 1) {
    const r = CP2077_RAW_ITEMS[i];
    const slot = CP2077_WARDROBE_SLOTS[r[2]];
    const archetype = CP2077_WARDROBE_ARCHETYPES[r[3]];
    const style = CP2077_WARDROBE_STYLES[r[7]] ?? "genericChic";
    const title = russian ? (titlesRu[r[0]] ?? r[1]) : r[1];
    const aliases = russian ? [title, title.replaceAll("ё", "е")] : [];
    const item = {
      id: r[0],
      title,
      catalogTitle: r[1],
      catalogEffect: r[8] || "",
      slot,
      archetype,
      color: r[4],
      glow: r[5] || "",
      bright: (Number(r[6]) || 100) / 100,
      style,
      intrinsic: (russian ? effectsRu[r[8]] : "") || r[8] || "",
      baseId: r[9] || "",
      searchText: [...new Set(aliases), r[1], r[9], r[8], archetype]
        .join(" ")
        .toLowerCase(),
    };
    cachedItems.push(item);
    cachedItemMap.set(item.id, item);
    if (cachedBySlot[slot]) {
      cachedBySlot[slot].push(item);
      cachedArchCountsBySlot[slot][archetype] =
        (cachedArchCountsBySlot[slot][archetype] || 0) + 1;
    }
  }

  cachedDiverseBySlot = Object.fromEntries(
    WARDROBE_ALL_SLOTS.map((s) => [
      s,
      interleaveByKey(cachedBySlot[s], (it) => it.archetype),
    ]),
  );
  cachedDiverseAll = interleaveByKey(
    WARDROBE_ALL_SLOTS.flatMap((s) => cachedDiverseBySlot[s]),
    (it) => it.slot,
  );
}

export function getAllWardrobeItems() {
  hydrateCatalog();
  return cachedItems;
}

export function getWardrobeItemById(id) {
  if (!id) return null;
  hydrateCatalog();
  return cachedItemMap.get(id) ?? null;
}

export function getWardrobeItemsBySlot(slot) {
  hydrateCatalog();
  return cachedBySlot[slot] ?? [];
}

export function getWardrobeSlotCounts() {
  hydrateCatalog();
  return Object.fromEntries(
    WARDROBE_ALL_SLOTS.map((s) => [s, cachedBySlot[s].length]),
  );
}

export function getWardrobeArchetypeCounts(slot) {
  hydrateCatalog();
  return { ...(cachedArchCountsBySlot[slot] ?? {}) };
}

export function getWardrobeIconicSets() {
  if (!wardrobeUsesRussian()) return CP2077_ICONIC_SETS;
  return CP2077_ICONIC_SETS.map((set) =>
    setsRu[set.id] ? { ...set, ...setsRu[set.id] } : set,
  );
}

const DEFAULT_SLOT_ARCHETYPE = {
  head: "head-helmet",
  face: "face-glasses",
  outerTorso: "outer-jacket",
  innerTorso: "inner-tshirt",
  legs: "legs-cargo",
  feet: "feet-boots",
  special: "special-netrunner",
};

/**
 * Normalize a user-authored Custom Wardrobe Template (world-wide or actor-personal)
 * so it merges cleanly with the 1,600 built-in CP2077 wiki entries.
 *
 * @param {object} raw
 * @param {"world"|"actor"} [fallbackScope="world"]
 * @returns {object|null}
 */
export function normalizeCustomWardrobeTemplate(raw, fallbackScope = "world") {
  if (!raw || typeof raw !== "object") return null;
  const slot = WARDROBE_ALL_SLOTS.includes(raw.slot) ? raw.slot : "outerTorso";
  const id = String(raw.id ?? "").trim();
  const title = String(raw.title ?? "").trim();
  if (!id || !title) return null;
  const customImage = String(raw.customImage ?? "").trim();
  const customImageMale = String(raw.customImageMale ?? "").trim();
  const archetype =
    String(raw.archetype ?? "").trim() || DEFAULT_SLOT_ARCHETYPE[slot];
  const color = /^#[0-9a-f]{6}$/i.test(String(raw.color ?? ""))
    ? String(raw.color).toUpperCase()
    : "#94A3B8";
  const bright = Number.isFinite(Number(raw.bright))
    ? Math.max(0.5, Math.min(1.5, Number(raw.bright)))
    : 1;
  const price = Number.isFinite(Number(raw.price))
    ? Math.max(0, Math.round(Number(raw.price)))
    : 100;
  const offsetX = Number.isFinite(Number(raw.offsetX))
    ? Math.max(-45, Math.min(45, Number(raw.offsetX)))
    : 0;
  const offsetY = Number.isFinite(Number(raw.offsetY))
    ? Math.max(-45, Math.min(45, Number(raw.offsetY)))
    : 0;
  const scale = Number.isFinite(Number(raw.scale))
    ? Math.max(40, Math.min(200, Number(raw.scale)))
    : 100;
  const tintable =
    typeof raw.tintable === "boolean" ? raw.tintable : !customImage;
  const intrinsic = String(raw.intrinsic ?? "").trim();
  const style = String(raw.style ?? "genericChic").trim() || "genericChic";
  const scope =
    raw.scope === "actor" || raw.scope === "world" ? raw.scope : fallbackScope;

  return {
    id,
    title,
    slot,
    archetype,
    customImage,
    customImageMale,
    tintable,
    color,
    glow: "",
    bright,
    price,
    style,
    intrinsic,
    offsetX,
    offsetY,
    scale,
    scope,
    isCustom: true,
    baseId: id,
    searchText:
      `${title} ${intrinsic} ${archetype} custom шаблон`.toLowerCase(),
  };
}

/**
 * Safely read GM world-wide custom wardrobe templates from Foundry settings.
 *
 * @returns {Array<object>}
 */
export function readWorldCustomTemplates() {
  try {
    const sysId = globalThis.game?.system?.id || "cyberpunk-red-core";
    const raw = globalThis.game?.settings?.get?.(
      sysId,
      "customWardrobeTemplates",
    );
    if (!Array.isArray(raw)) return [];
    return raw
      .map((item) => normalizeCustomWardrobeTemplate(item, "world"))
      .filter(Boolean);
  } catch {
    return [];
  }
}

/**
 * Safely read actor-personal custom wardrobe templates from actor flags.
 *
 * @param {object} actor
 * @param {object} [overrideState]
 * @returns {Array<object>}
 */
export function readActorCustomTemplates(actor, overrideState = null) {
  const raw =
    overrideState?.customTemplates ??
    (typeof actor?.getFlag === "function"
      ? actor.getFlag("cyberpunk-red-core", "wardrobe2077")?.customTemplates
      : actor?.flags?.["cyberpunk-red-core"]?.wardrobe2077?.customTemplates);
  if (!Array.isArray(raw)) return [];
  return raw
    .map((item) => normalizeCustomWardrobeTemplate(item, "actor"))
    .filter(Boolean);
}

/**
 * Merge world custom templates + actor custom templates (deduplicated by ID).
 *
 * @param {object} actor
 * @param {object} [overrideState]
 * @param {Array<object>} [extraTemplates]
 * @returns {Array<object>}
 */
export function getAllCustomWardrobeTemplates(
  actor = null,
  overrideState = null,
  extraTemplates = null,
) {
  const map = new Map();
  for (const t of readWorldCustomTemplates()) {
    map.set(t.id, t);
  }
  for (const t of readActorCustomTemplates(actor, overrideState)) {
    map.set(t.id, t);
  }
  if (Array.isArray(extraTemplates)) {
    for (const raw of extraTemplates) {
      const norm = normalizeCustomWardrobeTemplate(raw, raw?.scope || "world");
      if (norm) map.set(norm.id, norm);
    }
  }
  return Array.from(map.values());
}

/**
 * Look up any wardrobe entry (built-in 1,600 catalog OR custom template).
 *
 * @param {string} id
 * @param {Array<object>} [customTemplates]
 * @returns {object|null}
 */
export function resolveWardrobeEntryById(id, customTemplates = []) {
  if (!id) return null;
  if (Array.isArray(customTemplates)) {
    const found = customTemplates.find((t) => t.id === id);
    if (found) return found;
  }
  return getWardrobeItemById(id);
}

/**
 * Resolve final WebP / custom PNG asset path for any catalog or custom entry.
 *
 * @param {object} entry
 * @param {"female"|"male"} gender
 * @returns {string}
 */
export function resolveEntryAssetPath(entry, gender = "female") {
  const safeGender = gender === "male" ? "male" : "female";
  if (entry?.customImage) {
    if (safeGender === "male" && entry.customImageMale) {
      return entry.customImageMale;
    }
    return entry.customImage;
  }
  return resolveGarmentAssetPath(entry?.archetype, safeGender);
}

/**
 * Build CSS transform for custom-uploaded overlay positioning & scale.
 *
 * @param {object} entry
 * @returns {string}
 */
export function buildEntryTransformCss(entry) {
  if (!entry?.customImage) return "";
  const ox = Number(entry.offsetX) || 0;
  const oy = Number(entry.offsetY) || 0;
  const sc = Number(entry.scale) || 100;
  if (ox === 0 && oy === 0 && sc === 100) return "";
  return `translate(${ox}%, ${oy}%) scale(${(sc / 100).toFixed(3)})`;
}

/**
 * Deterministic Cyberpunk RED Eurobucks price for any clothing item or custom template.
 *
 * @param {object} entry
 * @returns {number}
 */
export function getWardrobeItemPrice(entry) {
  if (!entry) return 100;
  if (Number.isFinite(Number(entry.price)) && Number(entry.price) >= 0) {
    return Math.round(Number(entry.price));
  }
  if (entry.slot === "special") {
    return /prison|hospital|diving/i.test(String(entry.archetype ?? ""))
      ? 500
      : 1000;
  }
  if (
    entry.intrinsic ||
    entry.style === "highFashion" ||
    entry.style === "businesswear"
  ) {
    return 500;
  }
  if (
    entry.slot === "outerTorso" ||
    entry.style === "urbanFlash" ||
    entry.style === "gangColors" ||
    entry.style === "nomadLeathers"
  ) {
    return 100;
  }
  return 50;
}

/**
 * Collect the complete set of Wardrobe catalog & custom template IDs owned/purchased
 * by a character (from permanent `unlockedIds`, inventory `cp2077WardrobeId` items,
 * and actor-personal custom templates).
 *
 * @param {object} actor
 * @param {object} [overrideState]
 * @returns {Set<string>}
 */
export function getActorUnlockedWardrobeIds(actor, overrideState = null) {
  const unlocked = new Set();
  const state = readActorWardrobeState(actor, overrideState);
  for (const id of state.unlockedIds) {
    if (id) unlocked.add(String(id));
  }
  for (const tpl of state.customTemplates) {
    if (tpl?.id) unlocked.add(String(tpl.id));
  }
  const ownedItems = [
    ...(actor?.itemTypes?.clothing ?? []),
    ...(actor?.itemTypes?.armor ?? []),
  ];
  if (ownedItems.length === 0 && actor?.items) {
    for (const it of actor.items) {
      if (it?.type === "clothing" || it?.type === "armor") ownedItems.push(it);
    }
  }
  for (const it of ownedItems) {
    const linkedId =
      typeof it?.getFlag === "function"
        ? it.getFlag("cyberpunk-red-core", "cp2077WardrobeId")
        : it?.flags?.["cyberpunk-red-core"]?.cp2077WardrobeId;
    if (linkedId) unlocked.add(String(linkedId));
  }
  return unlocked;
}

/**
 * Check whether an actor is allowed to equip a wardrobe entry in the current user role.
 * GMs can freely equip any item; Players can only equip purchased/owned items.
 *
 * @param {object|string} entryOrId
 * @param {Set<string>} unlockedIds
 * @param {boolean} [isGM=false]
 * @returns {boolean}
 */
export function canActorEquipWardrobeItem(
  entryOrId,
  unlockedIds,
  isGM = false,
) {
  if (isGM) return true;
  const id = typeof entryOrId === "string" ? entryOrId : entryOrId?.id;
  if (!id || id === "__NONE__") return true;
  return Boolean(unlockedIds?.has?.(String(id)));
}

/**
 * Evaluate how many pieces of an Iconic Set the character owns and missing cost.
 *
 * @param {object} setDef
 * @param {Set<string>} unlockedIds
 * @param {boolean} [isGM=false]
 * @returns {{total: number, owned: number, missingIds: string[], unlocked: boolean, missingPrice: number}}
 */
export function getIconicSetOwnership(setDef, unlockedIds, isGM = false) {
  const ids = Object.values(setDef?.slots ?? {}).filter(Boolean);
  const missingIds = ids.filter((id) => !unlockedIds?.has?.(id));
  const missingPrice = missingIds.reduce(
    (sum, id) => sum + getWardrobeItemPrice(getWardrobeItemById(id)),
    0,
  );
  return {
    total: ids.length,
    owned: ids.length - missingIds.length,
    missingIds,
    unlocked: Boolean(isGM || missingIds.length === 0),
    missingPrice,
  };
}

/**
 * Filter saved outfit preset slots for Players so unowned items cannot be equipped via presets.
 *
 * @param {Record<string, string>} presetSlots
 * @param {Set<string>} unlockedIds
 * @param {boolean} [isGM=false]
 * @returns {Record<string, string>}
 */
export function filterPresetSlotsForActor(
  presetSlots,
  unlockedIds,
  isGM = false,
) {
  const out = {};
  for (const [slot, val] of Object.entries(presetSlots ?? {})) {
    if (isGM || val === "__NONE__" || !val || unlockedIds?.has?.(val)) {
      out[slot] = val;
    }
  }
  return out;
}

/**
 * Snapshot currently worn Wardrobe 2077 outfit (explicit slots + auto-synced slots + tints)
 * into a named preset slot (0..5), returning a new immutable wardrobe state.
 *
 * @param {object} state
 * @param {Record<string, object>} activeBySlot
 * @param {number} slotIdx
 * @param {string} [customName=""]
 * @param {string} [fallbackPrefix="Образ"]
 * @returns {{state: object, preset: object, slotIdx: number}|null}
 */
export function saveWardrobeOutfitPreset(
  state,
  activeBySlot,
  slotIdx,
  customName = "",
  fallbackPrefix = "Образ",
) {
  const safeIdx = Math.max(0, Math.min(5, Math.floor(Number(slotIdx) || 0)));
  const active = activeBySlot ?? {};
  const snapshotSlots = { ...(state?.slots ?? {}) };
  for (const sk of WARDROBE_ALL_SLOTS) {
    if (!snapshotSlots[sk] && active[sk]?.id) {
      snapshotSlots[sk] = active[sk].id;
    }
  }
  const wornCount = WARDROBE_ALL_SLOTS.filter(
    (sk) => snapshotSlots[sk] && snapshotSlots[sk] !== "__NONE__",
  ).length;
  if (wornCount === 0) return null;

  const existingPresets = Array.isArray(state?.presets) ? state.presets : [];
  const presets = Array.from(
    { length: 6 },
    (_, i) => existingPresets[i] ?? null,
  );
  const existingName = String(presets[safeIdx]?.name ?? "").trim();
  const finalName =
    String(customName ?? "")
      .trim()
      .slice(0, 48) ||
    existingName ||
    `${fallbackPrefix} ${safeIdx + 1}`;

  const tints = { ...state.tints };
  for (const [slot, entry] of Object.entries(active)) {
    const color = state.itemTints?.[entry?.id];
    if (color && !tints[slot]) tints[slot] = color;
  }
  const preset = {
    name: finalName,
    slots: snapshotSlots,
    tints,
  };
  presets[safeIdx] = preset;

  return {
    state: {
      ...state,
      presets,
    },
    preset,
    slotIdx: safeIdx,
  };
}

/**
 * Clear a saved Wardrobe 2077 outfit preset slot (0..5), returning a new state.
 *
 * @param {object} state
 * @param {number} slotIdx
 * @returns {object}
 */
export function deleteWardrobeOutfitPreset(state, slotIdx) {
  const safeIdx = Math.max(0, Math.min(5, Math.floor(Number(slotIdx) || 0)));
  const existingPresets = Array.isArray(state?.presets) ? state.presets : [];
  const presets = Array.from(
    { length: 6 },
    (_, i) => existingPresets[i] ?? null,
  );
  presets[safeIdx] = null;
  return {
    ...state,
    presets,
  };
}

/**
 * Search and filter the 1,600-item catalog + custom templates by slot, text query,
 * archetype, and optional player ownership filter.
 *
 * @param {{slot?: string, query?: string, archetype?: string, limit?: number, customTemplates?: Array<object>, onlyOwned?: boolean, unlockedIds?: Set<string>}} [opts]
 * @returns {Array<object>}
 */
export function queryWardrobeCatalog({
  slot = "all",
  query = "",
  archetype = "",
  limit = 1600,
  customTemplates = [],
  onlyOwned = false,
  unlockedIds = null,
} = {}) {
  hydrateCatalog();
  const q = String(query ?? "")
    .trim()
    .toLowerCase();
  const useDiverse = !archetype && !q;
  const basePool =
    slot && slot !== "all"
      ? ((useDiverse ? cachedDiverseBySlot[slot] : cachedBySlot[slot]) ?? [])
      : useDiverse
        ? cachedDiverseAll
        : cachedItems;
  const customPool = Array.isArray(customTemplates)
    ? customTemplates.filter((t) => !slot || slot === "all" || t.slot === slot)
    : [];
  const pool = customPool.length > 0 ? [...customPool, ...basePool] : basePool;
  const tokens = q ? q.split(/\s+/).filter(Boolean) : [];
  const results = [];

  for (let i = 0; i < pool.length; i += 1) {
    const it = pool[i];
    if (onlyOwned && unlockedIds && !unlockedIds.has(it.id)) continue;
    if (archetype && it.archetype !== archetype) continue;
    if (
      tokens.length > 0 &&
      !tokens.every((tk) => it.searchText.includes(tk))
    ) {
      continue;
    }
    results.push(it);
    if (results.length >= limit) break;
  }
  return results;
}

const STYLE_DEFAULT_COLORS = {
  businesswear: { color: "#2D3648", glow: "", bright: 0.94 },
  highFashion: { color: "#B82638", glow: "#FF2A4B", bright: 1.02 },
  urbanFlash: { color: "#19B6C9", glow: "#00F0FF", bright: 1.05 },
  nomadLeathers: { color: "#6E4B35", glow: "", bright: 0.96 },
  gangColors: { color: "#DF3A8C", glow: "#FF42A8", bright: 1.05 },
  leisurewear: { color: "#4D5C70", glow: "", bright: 0.98 },
  bagLadyChic: { color: "#4F534A", glow: "", bright: 0.92 },
  genericChic: { color: "#3B4250", glow: "", bright: 0.96 },
};

const NAME_COLOR_HINTS = [
  {
    re: /gold|золот|желт|жёлт|yellow|martinez|мартинес/i,
    color: "#E6CC1C",
    glow: "#FCEE0A",
    bright: 1.1,
  },
  {
    re: /red|crimson|красн|алый|samurai|самурай|arasaka|арасак/i,
    color: "#B82638",
    glow: "#FF2A4B",
    bright: 1.0,
  },
  {
    re: /pink|розов|mox|мокс|magenta/i,
    color: "#DF3A8C",
    glow: "#FF42A8",
    bright: 1.06,
  },
  {
    re: /purple|фиолет|violet|tyger|тигр/i,
    color: "#7B3FD1",
    glow: "#B45EFF",
    bright: 1.02,
  },
  {
    re: /cyan|бирюз|неон|neon|netrun|нетран|holo|голо|trauma|травм/i,
    color: "#19B6C9",
    glow: "#00F0FF",
    bright: 1.05,
  },
  {
    re: /green|зелен|зелён|olive|олив|camo|камуф|militech|милитех/i,
    color: "#4B6244",
    glow: "",
    bright: 0.98,
  },
  {
    re: /blue|синий|син|ncpd|полиц|maxtac|макс/i,
    color: "#2B5698",
    glow: "#38BDF8",
    bright: 0.98,
  },
  {
    re: /white|бел|silver|серебр|chrome|хром/i,
    color: "#D2DAE6",
    glow: "",
    bright: 1.08,
  },
  {
    re: /brown|корич|leather|кож|nomad|кочев|номад/i,
    color: "#744E36",
    glow: "",
    bright: 0.98,
  },
  {
    re: /black|черн|чёрн|dark|темн|тёмн|carbon|карбон/i,
    color: "#282D37",
    glow: "",
    bright: 0.88,
  },
];

function inferColorFromCprItem(item, fallbackStyle = "genericChic") {
  const name = String(item?.name ?? "");
  for (const h of NAME_COLOR_HINTS) {
    if (h.re.test(name))
      return { color: h.color, glow: h.glow, bright: h.bright };
  }
  if (item?.type === "armor") {
    const sp = Math.max(
      Number(item.system?.bodyLocation?.sp) || 0,
      Number(item.system?.headLocation?.sp) || 0,
    );
    if (sp >= 15) return { color: "#253445", glow: "#00F0FF", bright: 0.96 };
    if (sp >= 11) return { color: "#343D4B", glow: "", bright: 0.95 };
    return { color: "#4D443B", glow: "", bright: 0.96 };
  }
  return (
    STYLE_DEFAULT_COLORS[item?.system?.style] ??
    STYLE_DEFAULT_COLORS[fallbackStyle]
  );
}

/**
 * Automatically derive holographic wardrobe layers from an actor's currently
 * equipped Foundry CPR armor and clothing items.
 *
 * @param {object} actor
 * @returns {Record<string, object>}
 */
export function deriveAutoWardrobeFromActor(actor, customTemplates = []) {
  hydrateCatalog();
  const autoSlots = {};
  const isEq = (it) => it?.system?.equipped === "equipped";
  const armor = (actor?.itemTypes?.armor ?? []).filter(isEq);
  const clothing = (actor?.itemTypes?.clothing ?? []).filter(isEq);

  // 1. Exact catalog-spawned clothing items take top priority per slot
  for (const it of clothing) {
    const linkedId =
      typeof it.getFlag === "function"
        ? it.getFlag("cyberpunk-red-core", "cp2077WardrobeId")
        : it.flags?.["cyberpunk-red-core"]?.cp2077WardrobeId;
    if (linkedId) {
      const catItem = resolveWardrobeEntryById(linkedId, customTemplates);
      if (catItem && !autoSlots[catItem.slot]) {
        const customTint =
          typeof it.getFlag === "function"
            ? it.getFlag("cyberpunk-red-core", "cp2077WardrobeTint")
            : it.flags?.["cyberpunk-red-core"]?.cp2077WardrobeTint;
        autoSlots[catItem.slot] = {
          ...catItem,
          color: customTint || catItem.color,
          source: "equipped",
          sourceItemId: it.id ?? it._id,
        };
      }
    }
  }

  // 2. Generic CPR clothing items mapped to matching silhouette & style palette
  for (const it of clothing) {
    const cType = it.system?.type;
    const lower = String(it.name ?? "").toLowerCase();
    const pal = inferColorFromCprItem(it);
    const makeAuto = (slot, archetype) => ({
      id: `auto_${it.id ?? it._id}_${slot}`,
      title: it.name,
      slot,
      archetype,
      color: pal.color,
      glow: pal.glow,
      bright: pal.bright,
      source: "equipped",
      sourceItemId: it.id ?? it._id,
    });

    if (cType === "hats" && !autoSlots.head) {
      const arch = /balaclava|балаклав/.test(lower)
        ? "head-balaclava"
        : /bandana|scarf|бандан|повяз/.test(lower)
          ? "head-scarf"
          : /helmet|шлем|каск/.test(lower)
            ? "head-helmet"
            : /cap|кепк|бейн|шапк/.test(lower)
              ? "head-cap"
              : "head-hat";
      autoSlots.head = makeAuto("head", arch);
    } else if (
      ["glasses", "mirrorshades", "contactLenses"].includes(cType) &&
      !autoSlots.face
    ) {
      const arch = /mask|маск|респир/.test(lower)
        ? "face-mask"
        : /visor|визор/.test(lower)
          ? "face-visor"
          : /goggle|tech|тех|брейн/.test(lower)
            ? "face-tech"
            : "face-glasses";
      const faceEntry = makeAuto("face", arch);
      // Avoid cyan-on-cyan camouflage when default urbanFlash style is applied to eyewear
      if (faceEntry.color === "#19B6C9") {
        faceEntry.color = "#283042";
        faceEntry.bright = 0.96;
      }
      autoSlots.face = faceEntry;
    } else if (cType === "jacket" && !autoSlots.outerTorso) {
      const arch = /coat|плащ|пальт/.test(lower)
        ? "outer-coat"
        : /vest|жилет|разгруз/.test(lower)
          ? "outer-vest"
          : /dress|плать/.test(lower)
            ? "outer-dress"
            : /blazer|пиджак|блейзер/.test(lower) ||
                it.system?.style === "businesswear"
              ? "outer-blazer"
              : "outer-jacket";
      autoSlots.outerTorso = makeAuto("outerTorso", arch);
    } else if (cType === "top" && !autoSlots.innerTorso) {
      const arch = /netrun|нетран|комбин/.test(lower)
        ? "inner-netrunner"
        : /tank|майк|топ/.test(lower)
          ? "inner-tank"
          : /shirt|рубаш|водолаз/.test(lower) ||
              it.system?.style === "businesswear"
            ? "inner-shirt"
            : "inner-tshirt";
      autoSlots.innerTorso = makeAuto("innerTorso", arch);
    } else if (cType === "bottoms" && !autoSlots.legs) {
      const arch = /skirt|юбк/.test(lower)
        ? "legs-skirt"
        : /short|шорт/.test(lower)
          ? "legs-shorts"
          : /slack|брюк|делов/.test(lower) ||
              it.system?.style === "businesswear"
            ? "legs-formal"
            : "legs-cargo";
      autoSlots.legs = makeAuto("legs", arch);
    } else if (cType === "footwear" && !autoSlots.feet) {
      const arch =
        /sneaker|кросс|кед|kicks/.test(lower) ||
        it.system?.style === "leisurewear"
          ? "feet-sneakers"
          : /heel|туфл|лофер|formal/.test(lower) ||
              it.system?.style === "businesswear"
            ? "feet-formal"
            : "feet-boots";
      autoSlots.feet = makeAuto("feet", arch);
    }
  }

  // 3. Equipped Armor (Head Helmet + Body Vest/Armorjack) when slot isn't already covered
  for (const arm of armor) {
    if (arm.system?.isShield) continue;
    const pal = inferColorFromCprItem(arm);
    const lower = String(arm.name ?? "").toLowerCase();
    if (arm.system?.isHeadLocation && !autoSlots.head) {
      autoSlots.head = {
        id: `auto_${arm.id ?? arm._id}_head`,
        title: arm.name,
        slot: "head",
        archetype: "head-helmet",
        color: pal.color,
        glow: pal.glow,
        bright: pal.bright,
        source: "equipped",
        sourceItemId: arm.id ?? arm._id,
      };
    }
    if (arm.system?.isBodyLocation && !autoSlots.outerTorso) {
      const arch = /jacket|куртк|кожан|leather|armorjack|бронекурт/.test(lower)
        ? "outer-jacket"
        : "outer-vest";
      autoSlots.outerTorso = {
        id: `auto_${arm.id ?? arm._id}_outer`,
        title: arm.name,
        slot: "outerTorso",
        archetype: arch,
        color: pal.color,
        glow: pal.glow,
        bright: pal.bright,
        source: "equipped",
        sourceItemId: arm.id ?? arm._id,
      };
    }
  }

  return autoSlots;
}

/**
 * Read saved Wardrobe 2077 state from actor flags (or options override).
 *
 * @param {object} actor
 * @param {object} [overrideState]
 * @returns {{slots: Record<string, string>, tints: Record<string, string>, itemTints: Record<string, string>, syncEquipped: boolean, presets: Array<object>}}
 */
export function readActorWardrobeState(actor, overrideState = null) {
  const raw =
    overrideState ??
    (typeof actor?.getFlag === "function"
      ? actor.getFlag("cyberpunk-red-core", "wardrobe2077")
      : actor?.flags?.["cyberpunk-red-core"]?.wardrobe2077) ??
    {};

  const itemTints = Object.fromEntries(
    Object.entries(raw.itemTints ?? {}).filter(
      ([id, color]) =>
        id &&
        !Object.hasOwn(Object.prototype, id) &&
        typeof color === "string" &&
        /^#[0-9a-f]{6}$/i.test(color),
    ),
  );
  // Preserve the currently worn colors of pre-existing wardrobes when changing outfits.
  if (!raw.itemTints) {
    for (const [slot, id] of Object.entries(raw.slots ?? {})) {
      const color = raw.tints?.[slot];
      if (
        id &&
        id !== "__NONE__" &&
        !Object.hasOwn(Object.prototype, id) &&
        /^#[0-9a-f]{6}$/i.test(color)
      )
        itemTints[id] = color;
    }
  }
  return {
    itemTints,
    slots: { ...(raw.slots ?? {}) },
    tints: { ...(raw.tints ?? {}) },
    syncEquipped: raw.syncEquipped !== false,
    presets: Array.isArray(raw.presets) ? raw.presets : [],
    unlockedIds: Array.isArray(raw.unlockedIds)
      ? Array.from(
          new Set(raw.unlockedIds.map((v) => String(v)).filter(Boolean)),
        )
      : [],
    customTemplates: Array.isArray(raw.customTemplates)
      ? raw.customTemplates
          .map((t) => normalizeCustomWardrobeTemplate(t, "actor"))
          .filter(Boolean)
      : [],
  };
}

/**
 * Build the complete ordered list of visual clothing overlay layers for the
 * Inventory holographic mannequin (`female` or `male`).
 *
 * @param {object} actor
 * @param {"female"|"male"} gender
 * @param {object} [overrideWardrobe]
 * @param {Array<object>} [extraCustomTemplates]
 * @returns {object}
 */
export function buildHologramWardrobeData(
  actor,
  gender = "female",
  overrideWardrobe = null,
  extraCustomTemplates = null,
) {
  const safeGender = gender === "male" ? "male" : "female";
  const state = readActorWardrobeState(actor, overrideWardrobe);
  const customTemplates = getAllCustomWardrobeTemplates(
    actor,
    state,
    extraCustomTemplates,
  );
  const autoSlots = state.syncEquipped
    ? deriveAutoWardrobeFromActor(actor, customTemplates)
    : {};

  // Resolve active item per slot: explicit Wardrobe pick overrides auto-synced equipped item.
  const activeBySlot = {};
  for (const slot of WARDROBE_ALL_SLOTS) {
    const manualId = state.slots[slot];
    if (manualId === "__NONE__") {
      // Explicitly hidden/removed in Wardrobe
      continue;
    }
    if (manualId) {
      const catItem = resolveWardrobeEntryById(manualId, customTemplates);
      if (catItem) {
        const customTint = state.tints[slot] || state.itemTints[manualId];
        activeBySlot[slot] = {
          ...catItem,
          color: customTint || catItem.color,
          hasExplicitTint: Boolean(customTint),
          source: "wardrobe",
        };
        continue;
      }
    }
    if (autoSlots[slot]) {
      const customTint =
        state.tints[slot] || state.itemTints[autoSlots[slot].id];
      activeBySlot[slot] = {
        ...autoSlots[slot],
        color: customTint || autoSlots[slot].color,
        hasExplicitTint: Boolean(customTint),
      };
    }
  }

  const buildLayer = (slot, item, zIndex) => {
    const asset = resolveEntryAssetPath(item, safeGender);
    const bright = item.bright ?? 1;
    const useTint = item.tintable !== false || Boolean(item.hasExplicitTint);
    return {
      slot,
      id: item.id,
      title: item.title,
      archetype: item.archetype,
      asset,
      color: item.color,
      glow: item.glow || "",
      bright,
      tintFilter: useTint
        ? buildWardrobeTintFilter(item.color, bright)
        : "none",
      transformCss: buildEntryTransformCss(item),
      zIndex,
      source: item.source,
    };
  };

  const layers = [];
  const special = activeBySlot.special;
  if (special) {
    layers.push(buildLayer("special", special, 8));
  } else {
    const headUnderFace =
      activeBySlot.head?.archetype === "head-balaclava" ||
      activeBySlot.head?.archetype === "head-scarf" ||
      activeBySlot.head?.archetype === "head-hijab";
    const orderedSlots = headUnderFace
      ? ["innerTorso", "legs", "feet", "outerTorso", "head", "face"]
      : WARDROBE_SLOT_ORDER;
    orderedSlots.forEach((slot, idx) => {
      const item = activeBySlot[slot];
      if (!item) return;
      layers.push(buildLayer(slot, item, idx + 2));
    });
  }

  return {
    gender: safeGender,
    baseMannequinImg: WARDROBE_BASE_MANNEQUINS[safeGender],
    layers,
    activeBySlot,
    equippedLayerCount: layers.length,
    hasSpecialOverride: Boolean(special),
    syncEquipped: state.syncEquipped,
    presets: state.presets,
    itemTints: state.itemTints,
    unlockedIds: Array.from(getActorUnlockedWardrobeIds(actor, state)),
    customTemplates,
    catalogTotal: CP2077_RAW_ITEMS.length + customTemplates.length,
    slotCounts: getWardrobeSlotCounts(),
  };
}

/** Keep revoked pieces out of the sheet without restricting boutique or wizard previews. */
export function readSheetWardrobeState(actor, isGM = false) {
  const state = readActorWardrobeState(actor);
  if (!isGM)
    state.slots = filterPresetSlotsForActor(
      state.slots,
      getActorUnlockedWardrobeIds(actor, state),
    );
  return state;
}

/** Restrict every part of the player wardrobe, including filters and set previews, to owned items.
 * The map and character creator can still use the full catalog for previews.
 */
export function getOwnedWardrobeCollection(actor, state = null) {
  const unlocked = getActorUnlockedWardrobeIds(actor, state);
  const customTemplates = getAllCustomWardrobeTemplates(actor, state).filter(
    (entry) => unlocked.has(entry.id),
  );
  const counts = Object.fromEntries(
    WARDROBE_ALL_SLOTS.map((slot) => [slot, 0]),
  );
  const archetypes = Object.fromEntries(
    WARDROBE_ALL_SLOTS.map((slot) => [slot, {}]),
  );
  const items = queryWardrobeCatalog({
    customTemplates,
    onlyOwned: true,
    unlockedIds: unlocked,
    limit: Infinity,
  });
  for (const { slot, archetype } of items) {
    counts[slot] += 1;
    const group = archetypes[slot];
    group[archetype] = (group[archetype] ?? 0) + 1;
  }
  const sets = getWardrobeIconicSets().filter(
    (set) => getIconicSetOwnership(set, unlocked).unlocked,
  );
  return { unlocked, customTemplates, counts, archetypes, sets };
}
