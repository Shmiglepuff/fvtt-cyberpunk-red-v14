import {
  WARDROBE_ALL_SLOTS,
  WARDROBE_COLOR_PRESETS,
  applyColorToWardrobeState,
  buildHologramWardrobeData,
  getWardrobeItemById,
  readActorWardrobeState,
} from "../../actor/sheet/blocks/character/character-wardrobe-data.js";
import { CATALOG, LIFEPATH } from "./character-wizard-data.js";

/**
 * Character Creation Wizard clothing preset engine:
 * - Maps Wizard `CATALOG.fashion` selections to real Wardrobe 2077 slots & tints
 * - Persists reusable named clothing presets in Foundry client settings (with localStorage fallback)
 * - Builds atomic `wardrobe2077` actor flag updates when applying the Wizard to a character
 */

export const WIZARD_CLOTHING_PRESETS_SETTING = "wizardClothingPresets";
export const WIZARD_CLOTHING_PRESETS_STORAGE_KEY =
  "cpr-v14-wizard-clothing-presets";
export const MAX_SAVED_WIZARD_CLOTHING_PRESETS = 24;

/**
 * Verified Wardrobe 2077 catalog IDs mapped to each Wizard fashion catalog entry.
 */
export const WIZARD_FASHION_WARDROBE_MAP = Object.freeze({
  f_bag_set: {
    shortLabel: "Анти-фэшн",
    style: "bagLadyChic",
    isSet: true,
    slots: {
      outerTorso: "o_coat_01_old_02",
      innerTorso: "i_q000_streetkid_tshirt",
      legs: "l_pants_01_old_01",
      feet: "f_boots_01_old_01",
    },
  },
  f_gen_set: {
    shortLabel: "Generic Chic",
    style: "genericChic",
    isSet: true,
    slots: {
      outerTorso: "o_fixer_01_set_coat",
      innerTorso: "i_the_joker_of_night_city",
      legs: "l_cop_01_set_pants",
      feet: "f_boots_04_basic_02",
    },
  },
  f_leis_set: {
    shortLabel: "Спортивный",
    style: "leisurewear",
    isSet: true,
    slots: {
      outerTorso: "o_jacket_22_basic_03",
      innerTorso: "i_gog_dlc_tshirt",
      legs: "l_pants_07_basic_03",
      feet: "f_casualshoes_04_basic_01",
    },
  },
  f_nomad_set: {
    shortLabel: "Кожа Кочевников",
    style: "nomadLeathers",
    isSet: true,
    slots: {
      outerTorso: "o_jacket_01_basic_02",
      innerTorso: "i_nomad_01_set_tshirt",
      legs: "l_nomad_01_set_pants",
      feet: "f_boots_03_basic_01",
    },
  },
  f_biz_jacket: {
    shortLabel: "Деловой пиджак",
    style: "businesswear",
    isSet: false,
    slots: {
      outerTorso: "o_corporate_01_set_formaljacket",
    },
  },
  f_biz_shirt: {
    shortLabel: "Деловая рубашка",
    style: "businesswear",
    isSet: false,
    slots: {
      innerTorso: "i_corporate_01_set_formalshirt",
    },
  },
  f_mirror: {
    shortLabel: "Зеркальные очки",
    style: "urbanFlash",
    isSet: false,
    slots: {
      face: "f_corporate_01_set_glasses",
    },
  },
  f_contacts: {
    shortLabel: "Контактные линзы",
    style: "urbanFlash",
    isSet: false,
    slots: {
      face: "f_netrunner_01_set_visor",
    },
  },
  f_hat: {
    shortLabel: "Головной убор",
    style: "genericChic",
    isSet: false,
    slots: {
      head: "h_cap_01_old_03",
    },
  },
  f_jewelry: {
    shortLabel: "Аксессуары",
    style: "highFashion",
    isSet: false,
    slots: {},
  },
});

const VALID_FASHION_IDS = new Set((CATALOG.fashion || []).map((it) => it.id));
const VALID_PALETTE_IDS = new Set(WARDROBE_COLOR_PRESETS.map((p) => p.id));

/**
 * Create default fashion preset sub-state embedded inside `wizardState`.
 *
 * @returns {object}
 */
export function createDefaultFashionPresetState() {
  return {
    name: "",
    saveToWardrobe: true,
    wardrobeSlotIdx: 0,
    bodyGender: "female",
    paletteId: "",
    savedPresetId: "",
  };
}

/**
 * Clean positive integer quantities for valid Wizard fashion items only.
 *
 * @param {Record<string, number>} cartFashion
 * @returns {Record<string, number>}
 */
export function sanitizeCartFashion(cartFashion) {
  const clean = {};
  for (const [id, rawQty] of Object.entries(cartFashion || {})) {
    const qty = Math.floor(Number(rawQty) || 0);
    if (qty > 0 && VALID_FASHION_IDS.has(id)) {
      clean[id] = Math.min(99, qty);
    }
  }
  return clean;
}

/**
 * Check whether the user has selected at least one clothing item in the Wizard.
 *
 * @param {object} state
 * @returns {boolean}
 */
export function hasChosenWizardClothing(state) {
  const clean = sanitizeCartFashion(state?.cartFashion);
  return Object.keys(clean).length > 0;
}

/**
 * Infer a human-readable default preset name from chosen clothing & character handle.
 *
 * @param {object} state
 * @returns {string}
 */
export function suggestFashionPresetName(state) {
  const clean = sanitizeCartFashion(state?.cartFashion);
  const ids = Object.keys(clean);
  if (ids.length === 0) {
    const cleanName = String(state?.name || "").trim();
    return cleanName ? `Образ ${cleanName}` : "Стартовый образ";
  }

  const ordered = [
    ...ids.filter((id) => WIZARD_FASHION_WARDROBE_MAP[id]?.isSet),
    ...ids.filter((id) => !WIZARD_FASHION_WARDROBE_MAP[id]?.isSet),
  ];
  const labels = ordered
    .slice(0, 2)
    .map((id) => WIZARD_FASHION_WARDROBE_MAP[id]?.shortLabel)
    .filter(Boolean);
  const palette = WARDROBE_COLOR_PRESETS.find(
    (p) => p.id === state?.fashionPreset?.paletteId,
  );
  const base = labels.join(" + ") || "Стартовый образ";
  if (palette) {
    const palShort = palette.name.split("(")[0].trim();
    return `${base} · ${palShort}`;
  }
  return base;
}

/**
 * Infer a fallback Wardrobe outfit from Lifepath clothing text when the user only
 * chose accessories (e.g. jewelry) so Wardrobe 2077 always gets valid visual layers.
 *
 * @param {string} lifepathClothing
 * @returns {Record<string, string>}
 */
function inferFallbackSlotsFromLifepath(lifepathClothing = "") {
  const txt = String(lifepathClothing).toLowerCase();
  if (
    txt.includes("business") ||
    txt.includes("делов") ||
    txt.includes("милитар")
  ) {
    return {
      outerTorso: "o_corporate_01_set_formaljacket",
      innerTorso: "i_corporate_01_set_formalshirt",
      legs: "l_corporate_01_set_pants",
      feet: "f_formalshoes_03_basic_01",
    };
  }
  if (txt.includes("nomad") || txt.includes("кочев")) {
    return { ...WIZARD_FASHION_WARDROBE_MAP.f_nomad_set.slots };
  }
  if (txt.includes("энтропизм") || txt.includes("бомж")) {
    return { ...WIZARD_FASHION_WARDROBE_MAP.f_bag_set.slots };
  }
  return { ...WIZARD_FASHION_WARDROBE_MAP.f_gen_set.slots };
}

/**
 * Resolve the Wizard's chosen clothing (`cartFashion` + `fashionPreset`) into concrete
 * Wardrobe 2077 slots, tints, unlocked IDs, CPR style, cost, and holographic preview data.
 *
 * @param {object} state
 * @returns {object}
 */
export function resolveWizardFashionToWardrobe(state) {
  const clean = sanitizeCartFashion(state?.cartFashion);
  const ids = Object.keys(clean);
  const fp = state?.fashionPreset || createDefaultFashionPresetState();
  const bodyGender = fp.bodyGender === "male" ? "male" : "female";
  const paletteId = VALID_PALETTE_IDS.has(fp.paletteId) ? fp.paletteId : "";

  const slots = {};
  let style = "genericChic";

  // 1. Apply full clothing sets first so individual garments can override specific slots.
  const setIds = ids.filter((id) => WIZARD_FASHION_WARDROBE_MAP[id]?.isSet);
  const singleIds = ids.filter((id) => !WIZARD_FASHION_WARDROBE_MAP[id]?.isSet);

  for (const id of setIds) {
    const entry = WIZARD_FASHION_WARDROBE_MAP[id];
    style = entry.style;
    for (const [slotKey, itemId] of Object.entries(entry.slots)) {
      if (getWardrobeItemById(itemId)) {
        slots[slotKey] = itemId;
      }
    }
  }

  // 2. Apply specific garments & accessories on top.
  for (const id of singleIds) {
    const entry = WIZARD_FASHION_WARDROBE_MAP[id];
    if (!entry) continue;
    if (setIds.length === 0) style = entry.style;
    for (const [slotKey, itemId] of Object.entries(entry.slots)) {
      // Mirrorshades take visual precedence over colored contacts on the face slot.
      if (id === "f_contacts" && slots.face) continue;
      let resolvedId = itemId;
      if (
        id === "f_hat" &&
        (clean.f_nomad_set ||
          /кочев|nomad/i.test(state?.lifepath?.clothing || ""))
      ) {
        resolvedId = "h_hat_02_basic_01";
      }
      if (getWardrobeItemById(resolvedId)) {
        slots[slotKey] = resolvedId;
      }
    }
  }

  // 3. If user picked only jewelry (no mannequin slot), seed base clothing from Lifepath style.
  if (ids.length > 0 && Object.keys(slots).length === 0) {
    Object.assign(
      slots,
      inferFallbackSlotsFromLifepath(state?.lifepath?.clothing),
    );
  }

  // 4. Optional curated Wardrobe color palette tinting across active slots.
  const activeStub = Object.fromEntries(
    Object.keys(slots).map((sk) => [sk, { id: slots[sk] }]),
  );
  const tints = paletteId
    ? applyColorToWardrobeState({ tints: {} }, activeStub, {
        presetId: paletteId,
        scope: "all",
      }).tints
    : {};

  const unlockedIds = Array.from(
    new Set(Object.values(slots).filter((id) => id && id !== "__NONE__")),
  );

  const items = ids
    .map((id) => {
      const catItem = (CATALOG.fashion || []).find((x) => x.id === id);
      if (!catItem) return null;
      return {
        id,
        name: catItem.name,
        shortLabel: WIZARD_FASHION_WARDROBE_MAP[id]?.shortLabel || catItem.name,
        qty: clean[id],
        cost: catItem.cost * clean[id],
      };
    })
    .filter(Boolean);

  const totalCost = items.reduce((sum, it) => sum + it.cost, 0);

  const preview = buildHologramWardrobeData(null, bodyGender, {
    slots,
    tints,
    syncEquipped: false,
  });

  return {
    cartFashion: clean,
    items,
    totalCost,
    style,
    bodyGender,
    paletteId,
    slots,
    tints,
    unlockedIds,
    preview,
  };
}

/**
 * Normalize a persisted Wizard clothing preset object.
 *
 * @param {object} raw
 * @returns {object|null}
 */
export function normalizeWizardClothingPreset(raw) {
  if (!raw || typeof raw !== "object") return null;
  const cartFashion = sanitizeCartFashion(raw.cartFashion);
  if (Object.keys(cartFashion).length === 0) return null;

  const name = String(raw.name ?? "").trim();
  if (!name) return null;

  const id =
    String(raw.id ?? "").trim() ||
    `cw_fashion_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
  const bodyGender = raw.bodyGender === "male" ? "male" : "female";
  const paletteId = VALID_PALETTE_IDS.has(raw.paletteId) ? raw.paletteId : "";
  const slotNum = Number(raw.wardrobeSlotIdx);
  const wardrobeSlotIdx =
    Number.isInteger(slotNum) && slotNum >= 0 && slotNum <= 5 ? slotNum : 0;
  const lifepathClothing = LIFEPATH.clothing.includes(raw.lifepathClothing)
    ? raw.lifepathClothing
    : "";

  const totalCost = Object.entries(cartFashion).reduce((sum, [fid, qty]) => {
    const it = (CATALOG.fashion || []).find((x) => x.id === fid);
    return sum + (it ? it.cost * qty : 0);
  }, 0);

  const itemCount = Object.values(cartFashion).reduce((sum, q) => sum + q, 0);

  return {
    id,
    name: name.slice(0, 64),
    cartFashion,
    lifepathClothing,
    bodyGender,
    paletteId,
    wardrobeSlotIdx,
    totalCost,
    itemCount,
    createdAt: Number(raw.createdAt) || Date.now(),
  };
}

function getSysId() {
  return globalThis.game?.system?.id || "cyberpunk-red-core";
}

function hasRegisteredFoundrySetting() {
  const sysId = getSysId();
  return Boolean(
    globalThis.game?.settings?.settings?.has?.(
      `${sysId}.${WIZARD_CLOTHING_PRESETS_SETTING}`,
    ),
  );
}

/**
 * Safely read all saved Wizard clothing presets from Foundry client settings
 * (falling back to localStorage when settings are unavailable).
 *
 * @returns {Array<object>}
 */
export function readSavedWizardClothingPresets() {
  try {
    if (hasRegisteredFoundrySetting()) {
      const raw = globalThis.game.settings.get(
        getSysId(),
        WIZARD_CLOTHING_PRESETS_SETTING,
      );
      if (Array.isArray(raw)) {
        return raw.map(normalizeWizardClothingPreset).filter(Boolean);
      }
    }
  } catch {
    // Fall through to localStorage fallback
  }

  try {
    const rawStr = globalThis.localStorage?.getItem?.(
      WIZARD_CLOTHING_PRESETS_STORAGE_KEY,
    );
    if (!rawStr) return [];
    const parsed = JSON.parse(rawStr);
    if (!Array.isArray(parsed)) return [];
    return parsed.map(normalizeWizardClothingPreset).filter(Boolean);
  } catch {
    return [];
  }
}

async function writeSavedWizardClothingPresets(list) {
  const cleaned = (Array.isArray(list) ? list : [])
    .map(normalizeWizardClothingPreset)
    .filter(Boolean)
    .slice(0, MAX_SAVED_WIZARD_CLOTHING_PRESETS);

  try {
    globalThis.localStorage?.setItem?.(
      WIZARD_CLOTHING_PRESETS_STORAGE_KEY,
      JSON.stringify(cleaned),
    );
  } catch {
    // Ignore restricted/private localStorage
  }

  try {
    if (hasRegisteredFoundrySetting()) {
      await globalThis.game.settings.set(
        getSysId(),
        WIZARD_CLOTHING_PRESETS_SETTING,
        cleaned,
      );
    }
  } catch {
    // Keep localStorage copy even if settings write fails
  }

  return cleaned;
}

/**
 * Save the currently chosen Wizard clothing as a reusable named preset.
 * Updates an existing preset with the same case-insensitive name instead of duplicating.
 *
 * @param {object} state
 * @param {string} [overrideName]
 * @returns {Promise<{preset: object|null, presets: Array<object>}>}
 */
export async function saveWizardClothingPreset(state, overrideName = "") {
  if (!hasChosenWizardClothing(state)) {
    return { preset: null, presets: readSavedWizardClothingPresets() };
  }

  const fp = state.fashionPreset || createDefaultFashionPresetState();
  const finalName =
    String(overrideName || fp.name || "").trim() ||
    suggestFashionPresetName(state);

  const existing = readSavedWizardClothingPresets();
  const matchIdx = existing.findIndex(
    (p) => p.name.toLowerCase() === finalName.toLowerCase(),
  );
  const presetId =
    matchIdx >= 0
      ? existing[matchIdx].id
      : `cw_fashion_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;

  const normalized = normalizeWizardClothingPreset({
    id: presetId,
    name: finalName,
    cartFashion: state.cartFashion,
    lifepathClothing: state.lifepath?.clothing || "",
    bodyGender: fp.bodyGender,
    paletteId: fp.paletteId,
    wardrobeSlotIdx: fp.wardrobeSlotIdx,
    createdAt: Date.now(),
  });

  if (!normalized) {
    return { preset: null, presets: existing };
  }

  const nextList = existing.filter((p) => p.id !== normalized.id);
  nextList.unshift(normalized);
  const savedList = await writeSavedWizardClothingPresets(nextList);

  state.fashionPreset = {
    ...fp,
    name: normalized.name,
    saveToWardrobe: true,
    wardrobeSlotIdx: normalized.wardrobeSlotIdx,
    bodyGender: normalized.bodyGender,
    paletteId: normalized.paletteId,
    savedPresetId: normalized.id,
  };

  return { preset: normalized, presets: savedList };
}

/**
 * Delete a saved Wizard clothing preset by ID.
 *
 * @param {string} presetId
 * @param {object|null} [state]
 * @returns {Promise<Array<object>>}
 */
export async function deleteWizardClothingPreset(presetId, state = null) {
  const next = readSavedWizardClothingPresets().filter(
    (p) => p.id !== presetId,
  );
  const savedList = await writeSavedWizardClothingPresets(next);
  if (state?.fashionPreset?.savedPresetId === presetId) {
    state.fashionPreset.savedPresetId = "";
  }
  return savedList;
}

/**
 * Load a previously saved clothing preset into the active Wizard state.
 *
 * @param {object} state
 * @param {object} preset
 * @returns {boolean}
 */
export function applySavedClothingPresetToWizardState(state, preset) {
  const norm = normalizeWizardClothingPreset(preset);
  if (!norm || !state) return false;
  state.cartFashion = { ...norm.cartFashion };
  if (norm.lifepathClothing && state.lifepath) {
    state.lifepath.clothing = norm.lifepathClothing;
  }
  state.fashionPreset = {
    ...(state.fashionPreset || createDefaultFashionPresetState()),
    name: norm.name,
    saveToWardrobe: true,
    wardrobeSlotIdx: norm.wardrobeSlotIdx,
    bodyGender: norm.bodyGender,
    paletteId: norm.paletteId,
    savedPresetId: norm.id,
  };
  return true;
}

/**
 * Build the atomic `wardrobe2077` flag update payload when applying the Wizard
 * to a Foundry `CPRActor`, equipping the chosen outfit, unlocking its Wardrobe IDs,
 * and saving it into the selected Wardrobe 2077 preset slot (0..5).
 *
 * @param {object} actor
 * @param {object} state
 * @returns {{wardrobeState: object, presetName: string, slotIdx: number, bodyGender: string}|null}
 */
export function buildActorWardrobeUpdateFromWizard(actor, state) {
  if (!hasChosenWizardClothing(state)) return null;
  const fp = state?.fashionPreset || createDefaultFashionPresetState();
  if (fp.saveToWardrobe === false) return null;

  const resolved = resolveWizardFashionToWardrobe(state);
  if (Object.keys(resolved.slots).length === 0) return null;

  const existing = readActorWardrobeState(actor);
  const slotIdx =
    Number.isInteger(Number(fp.wardrobeSlotIdx)) &&
    Number(fp.wardrobeSlotIdx) >= 0 &&
    Number(fp.wardrobeSlotIdx) <= 5
      ? Number(fp.wardrobeSlotIdx)
      : 0;
  const presetName =
    String(fp.name || "").trim() || suggestFashionPresetName(state);

  const presets = Array.from(
    { length: 6 },
    (_, i) => existing.presets[i] ?? null,
  );
  const cleanSlots = {};
  for (const sk of WARDROBE_ALL_SLOTS) {
    if (resolved.slots[sk]) cleanSlots[sk] = resolved.slots[sk];
  }

  presets[slotIdx] = {
    name: presetName.slice(0, 64),
    slots: { ...cleanSlots },
    tints: { ...resolved.tints },
  };

  const mergedUnlocked = Array.from(
    new Set([...(existing.unlockedIds || []), ...resolved.unlockedIds]),
  );

  const wardrobeState = {
    slots: { ...cleanSlots },
    tints: { ...resolved.tints },
    syncEquipped: existing.syncEquipped !== false,
    presets,
    unlockedIds: mergedUnlocked,
    customTemplates: existing.customTemplates || [],
  };

  return {
    wardrobeState,
    presetName: presetName.slice(0, 64),
    slotIdx,
    bodyGender: resolved.bodyGender,
  };
}
