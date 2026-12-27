import { citySettings } from "../../../../modules/night-city/registry.js";
/**
 * Per-District 3D Color Palette Presets, Normalization & Foundry VTT Persistence.
 * Lets GMs and players customize the architectural 3D color of every Night City
 * district individually (with 4 one-click presets & live WebGL2 recoloring).
 */

import { MODULE_ID, SETTINGS_KEYS } from "../data/constants.js";

export const DISTRICT_PALETTE_ORDER = Object.freeze([
  { id: "city-center", en: "City Center", ru: "Центр города" },
  { id: "watson", en: "Watson", ru: "Уотсон" },
  { id: "westbrook", en: "Westbrook", ru: "Уэстбрук" },
  { id: "heywood", en: "Heywood", ru: "Хейвуд" },
  { id: "santo-domingo", en: "Santo Domingo", ru: "Санто-Доминго" },
  { id: "pacifica", en: "Pacifica", ru: "Пасифика" },
  { id: "dogtown", en: "Dogtown", ru: "Дог-Таун" },
  { id: "morro-rock", en: "Morro Rock", ru: "Морро-Рок" },
  { id: "badlands", en: "Badlands", ru: "Пустоши" },
]);

export const DEFAULT_DISTRICT_PALETTE = Object.freeze({
  "city-center": "#42f8e0",
  watson: "#3de8d2",
  westbrook: "#46f0d8",
  heywood: "#38e2cc",
  "santo-domingo": "#32d4c2",
  pacifica: "#3ce6d4",
  dogtown: "#3ef0d8",
  "morro-rock": "#52f7e4",
  badlands: "#335cc8",
});

export const DISTRICT_PALETTE_PRESETS = Object.freeze({
  cdpr: {
    id: "cdpr",
    en: "CP2077 Cyan",
    ru: "CP2077 Бирюза",
    colors: { ...DEFAULT_DISTRICT_PALETTE },
  },
  districts: {
    id: "districts",
    en: "By District",
    ru: "По районам",
    colors: {
      "city-center": "#42f8e0",
      watson: "#38bdf8",
      westbrook: "#f43f8e",
      heywood: "#f59e0b",
      "santo-domingo": "#a855f7",
      pacifica: "#22d3ee",
      dogtown: "#ff2844",
      "morro-rock": "#93c5fd",
      badlands: "#4668d8",
    },
  },
  crimson: {
    id: "crimson",
    en: "Cyberpunk RED",
    ru: "Алый RED",
    colors: {
      "city-center": "#ff3352",
      watson: "#ff6b4a",
      westbrook: "#f43f8e",
      heywood: "#f59e0b",
      "santo-domingo": "#e11d48",
      pacifica: "#38e8ff",
      dogtown: "#ff1a3c",
      "morro-rock": "#4ce6ff",
      badlands: "#b4432a",
    },
  },
  noir: {
    id: "noir",
    en: "Graphite Noir",
    ru: "Графит Нуар",
    colors: {
      "city-center": "#8898aa",
      watson: "#78889a",
      westbrook: "#8a8fa8",
      heywood: "#969086",
      "santo-domingo": "#7c8490",
      pacifica: "#6f8e98",
      dogtown: "#c84858",
      "morro-rock": "#9ab0c4",
      badlands: "#3b5078",
    },
  },
});

const HEX_RE = /^#[0-9a-fA-F]{6}$/;

/**
 * Validate and normalize a partial or stored district color palette object.
 *
 * @param {Record<string, string>|null|undefined} raw
 * @returns {Record<string, string>}
 */
export function normalizeDistrictPalette(raw) {
  const out = { ...DEFAULT_DISTRICT_PALETTE };
  if (!raw || typeof raw !== "object") return out;
  for (const { id } of DISTRICT_PALETTE_ORDER) {
    const val = String(raw[id] ?? "").trim();
    if (HEX_RE.test(val)) {
      out[id] = val.toLowerCase();
    }
  }
  return out;
}

/**
 * Derive balanced 3D architectural shader tones (facade base, bright sunlit
 * rooftop, luminous Fresnel rim) from a single chosen district hex color.
 *
 * @param {string} hex
 * @returns {{ baseHex: number, roofHex: number, rimHex: number }}
 */
export function deriveDistrictShaderColors(hex) {
  const clean = HEX_RE.test(String(hex || "")) ? hex : "#42f8e0";
  const r = parseInt(clean.slice(1, 3), 16) / 255;
  const g = parseInt(clean.slice(3, 5), 16) / 255;
  const b = parseInt(clean.slice(5, 7), 16) / 255;

  const pack = (cr, cg, cb) =>
    ((Math.round(Math.min(1, Math.max(0, cr)) * 255) & 0xff) << 16) |
    ((Math.round(Math.min(1, Math.max(0, cg)) * 255) & 0xff) << 8) |
    (Math.round(Math.min(1, Math.max(0, cb)) * 255) & 0xff);

  // Rich sculptural facade base (~64% value so dark shaded sides keep crisp depth)
  const baseHex = pack(r * 0.62, g * 0.64, b * 0.66);
  // Crisp bright lifted rooftop plane
  const roofHex = pack(r * 0.85 + 0.16, g * 0.85 + 0.16, b * 0.85 + 0.16);
  // Luminous pastel Fresnel rim edge
  const rimHex = pack(r * 0.65 + 0.35, g * 0.65 + 0.35, b * 0.65 + 0.35);

  return { baseHex, roofHex, rimHex };
}

/**
 * Read the saved district color palette from Foundry VTT world settings
 * (or return defaults outside Foundry).
 *
 * @returns {Record<string, string>}
 */
export function getStoredDistrictPalette() {
  try {
    const raw = citySettings.get(
      MODULE_ID,
      SETTINGS_KEYS.DISTRICT_PALETTE,
    );
    return normalizeDistrictPalette(raw);
  } catch {
    return { ...DEFAULT_DISTRICT_PALETTE };
  }
}

/**
 * Persist a customized district color palette in Foundry VTT world settings
 * (for GM, synced automatically to all connected players).
 *
 * @param {Record<string, string>} palette
 * @returns {Promise<Record<string, string>>}
 */
export async function saveDistrictPalette(palette) {
  const clean = normalizeDistrictPalette(palette);
  if (globalThis.game?.user?.isGM && globalThis.game?.settings?.set) {
    await citySettings.set(
      MODULE_ID,
      SETTINGS_KEYS.DISTRICT_PALETTE,
      clean,
    );
  }
  return clean;
}
