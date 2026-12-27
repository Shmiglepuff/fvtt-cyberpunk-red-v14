/**
 * Curated Cyberpunk RED map pin categories mapped directly to bespoke
 * dark-neon hexagonal SVG icons rendered natively on Foundry's WebGL canvas.
 */

import { MODULE_ID } from "./constants.js";

const iconPath = (name) => `systems/cyberpunk-red-core/night-city/${MODULE_ID}/assets/icons/${name}.svg`;

export const PIN_CATEGORIES = Object.freeze([
  {
    id: "fixer",
    icon: iconPath("fixer"),
    color: "#fcee0a",
    labelKey: "CPR_NCM.category.fixer",
  },
  {
    id: "gig",
    icon: iconPath("gig"),
    color: "#ff8a00",
    labelKey: "CPR_NCM.category.gig",
  },
  {
    id: "ripperdoc",
    icon: iconPath("ripperdoc"),
    color: "#00f0ff",
    labelKey: "CPR_NCM.category.ripperdoc",
  },
  {
    id: "club",
    icon: iconPath("club"),
    color: "#ff2a85",
    labelKey: "CPR_NCM.category.club",
  },
  {
    id: "corp",
    icon: iconPath("corp"),
    color: "#38bdf8",
    labelKey: "CPR_NCM.category.corp",
  },
  {
    id: "gang",
    icon: iconPath("gang"),
    color: "#ff2438",
    labelKey: "CPR_NCM.category.gang",
  },
  {
    id: "safehouse",
    icon: iconPath("safehouse"),
    color: "#10ff88",
    labelKey: "CPR_NCM.category.safehouse",
  },
  {
    id: "vendor",
    icon: iconPath("vendor"),
    color: "#c084fc",
    labelKey: "CPR_NCM.category.vendor",
  },
  {
    id: "transit",
    icon: iconPath("transit"),
    color: "#4d94ff",
    labelKey: "CPR_NCM.category.transit",
  },
  {
    id: "landmark",
    icon: iconPath("landmark"),
    color: "#f8fafc",
    labelKey: "CPR_NCM.category.landmark",
  },
  {
    id: "note",
    icon: iconPath("note"),
    color: "#a3e635",
    labelKey: "CPR_NCM.category.note",
  },
]);

const CATEGORY_MAP = new Map(PIN_CATEGORIES.map((cat) => [cat.id, cat]));

/**
 * Look up a category definition by id, falling back to `"note"`.
 *
 * @param {string} id
 * @returns {{ id: string, icon: string, color: string, labelKey: string }}
 */
export function getCategory(id) {
  return CATEGORY_MAP.get(id) ?? CATEGORY_MAP.get("note");
}

/**
 * Check whether a category identifier is valid.
 *
 * @param {string} id
 * @returns {boolean}
 */
export function isValidCategory(id) {
  return CATEGORY_MAP.has(id);
}
