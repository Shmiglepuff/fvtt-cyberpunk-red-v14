import { citySettings } from "../../../../modules/night-city/registry.js";
import { layerOf, visibleRecord } from "./map-data.js";
/**
 * Lightweight World-Setting pin storage, normalization, permissions, and
 * starter Night City landmark seeding for the 3D Night City Map.
 */

import { MODULE_ID, SETTINGS_KEYS } from "../data/constants.js";
import { isValidCategory } from "../data/categories.js";
import { NIGHT_CITY_LOCATIONS, STARTER_PINS_VERSION } from "../data/locations.js";
import { clampPixel, detectDistrict } from "../engine/coords.js";

/**
 * Resolve active language (`"ru"` or `"en"`).
 *
 * @param {string} [lang]
 * @returns {"ru"|"en"}
 */
export function resolveLang(lang) {
  const code = String(lang ?? globalThis.game?.i18n?.lang ?? "en").toLowerCase();
  return code.startsWith("ru") ? "ru" : "en";
}

/**
 * Generate a collision-resistant marker id.
 *
 * @returns {string}
 */
export function generatePinId() {
  if (typeof globalThis.crypto?.randomUUID === "function") {
    return `pin-${globalThis.crypto.randomUUID().slice(0, 12)}`;
  }
  return `pin-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

/**
 * Normalize and sanitize a pin record cleanly.
 *
 * @param {object} raw
 * @param {{ userId?: string, userName?: string, isGM?: boolean }} [ctx]
 * @returns {object}
 */
export function normalizePin(raw = {}, ctx = {}) {
  const { x, y } = clampPixel(raw.x, raw.y);
  const category = isValidCategory(raw.category) ? raw.category : "note";
  const gmOnly = ctx.isGM === false ? false : Boolean(raw.gmOnly);
  const rawName = String(raw.name ?? "")
    .replace(/Пёсьего города/gi, "Дог-Тауна")
    .replace(/Пёсий город/gi, "Дог-Таун");
  const name = rawName.trim().slice(0, 120) || "Night City Marker";
  const rawDistrict =
    typeof raw.district === "string" && raw.district.trim()
      ? raw.district
          .replace(/Пёсьего города/gi, "Дог-Тауна")
          .replace(/Пёсий город/gi, "Дог-Таун")
          .trim()
          .slice(0, 60)
      : detectDistrict(x, y);

  return {
    id: typeof raw.id === "string" && raw.id.trim() ? raw.id.trim().slice(0, 64) : generatePinId(),
    name,
    x,
    y,
    category,
    district: rawDistrict,
    ...(Number.isFinite(raw.elevation) ? { elevation: Math.max(0, Math.min(32, raw.elevation)) } : {}),
    notes: String(raw.notes ?? "").slice(0, 4000),
    gmOnly,
    linkedUuid: String(raw.linkedUuid ?? "")
      .trim()
      .slice(0, 160),
    linkedName: String(raw.linkedName ?? "")
      .trim()
      .slice(0, 120),
    authorId:
      typeof raw.authorId === "string" && raw.authorId.trim()
        ? raw.authorId.trim()
        : (ctx.userId ?? "system"),
    authorName:
      typeof raw.authorName === "string" && raw.authorName.trim()
        ? raw.authorName.trim().slice(0, 80)
        : (ctx.userName ?? "Night City"),
    updatedAt: Date.now(),
  };
}

/**
 * Build localized starter pins from `NIGHT_CITY_LOCATIONS`.
 *
 * @param {"ru"|"en"} [lang]
 * @returns {Array<object>}
 */
export function buildStarterPins(lang = resolveLang()) {
  return NIGHT_CITY_LOCATIONS.map((loc) =>
    normalizePin(
      {
        id: loc.id,
        name: loc.name[lang] ?? loc.name.en,
        x: loc.x,
        y: loc.y,
        category: loc.category,
        district: loc.district[lang] ?? loc.district.en,
        notes: loc.notes[lang] ?? loc.notes.en,
        gmOnly: false,
        authorId: "system",
        authorName: "Night City 3D",
      },
      { isGM: true },
    ),
  );
}

/**
 * Check whether the user can place a new marker.
 */
export function canUserCreatePin(user, allowPlayers) {
  if (!user) return false;
  return Boolean(user.isGM || allowPlayers);
}

/**
 * Check whether the user can edit, move, or delete an existing marker.
 */
export function canUserModifyPin(user, pin, allowPlayers) {
  if (!user || !pin) return false;
  if (user.isGM) return true;
  if (pin.gmOnly) return false;
  return Boolean(allowPlayers && user.id && pin.authorId === user.id);
}

/**
 * Upsert a pin immutably into a list.
 */
export function upsertPinInList(list, pin) {
  const next = [...list];
  const idx = next.findIndex((p) => p.id === pin.id);
  if (idx >= 0) {
    next[idx] = {
      ...next[idx],
      ...pin,
      authorId: next[idx].authorId || pin.authorId,
      authorName: next[idx].authorName || pin.authorName,
    };
  } else {
    next.push(pin);
  }
  return next;
}

/**
 * Delete a pin immutably from a list.
 */
export function removePinFromList(list, pinId) {
  return list.filter((p) => p.id !== pinId);
}

/**
 * Read all stored pins from Foundry World Settings.
 */
export function getStoredPins() {
  const raw = citySettings.get(MODULE_ID, SETTINGS_KEYS.PINS);
  return Array.isArray(raw) ? raw : [];
}

/**
 * Read pins visible to the current user (hiding GM-only pins from players).
 */
export function getVisiblePins() {
  const isGM = Boolean(game.user?.isGM);
  const lang = resolveLang();
  const layers = citySettings.get(MODULE_ID, SETTINGS_KEYS.LAYERS) ?? {};
  return getStoredPins()
    .filter((pin) => isGM || (!pin.gmOnly && layers[layerOf(pin)] !== false))
    .map((pin) => visibleRecord(pin, lang));
}

/**
 * Persist all pins directly on the GM client.
 */
export async function saveAllPinsAsGM(pins) {
  await citySettings.set(MODULE_ID, SETTINGS_KEYS.PINS, pins);
  return pins;
}

/**
 * Non-destructively merge any missing canonical starter pins into a list
 * while preserving every existing custom pin and user modification.
 *
 * @param {Array<object>} existingPins
 * @param {"ru"|"en"} [lang]
 * @returns {{ pins: Array<object>, addedCount: number }}
 */
export function mergeMissingStarterPins(existingPins, lang = resolveLang()) {
  const existingIds = new Set(existingPins.map((p) => p.id));
  const starters = buildStarterPins(lang);
  const next = [...existingPins];
  let addedCount = 0;

  for (const starter of starters) {
    if (!existingIds.has(starter.id)) {
      next.push(starter);
      addedCount += 1;
    }
  }
  return { pins: next, addedCount };
}

/**
 * Seed starter Night City landmarks on first launch and seamlessly top up newly
 * added canonical landmarks whenever `STARTER_PINS_VERSION` increases.
 */
export async function ensureStarterPinsSeeded() {
  if (game.users.activeGM !== game.user) return;
  const currentSeedVersion = Number(citySettings.get(MODULE_ID, SETTINGS_KEYS.SEED_VERSION) || 0);
  if (currentSeedVersion >= STARTER_PINS_VERSION) return;

  const existing = getStoredPins();
  const { pins, addedCount } = mergeMissingStarterPins(existing, resolveLang());
  if (addedCount > 0 || existing.length === 0) {
    await saveAllPinsAsGM(pins);
  }
  await citySettings.set(MODULE_ID, SETTINGS_KEYS.PINS_SEEDED, true);
  await citySettings.set(MODULE_ID, SETTINGS_KEYS.SEED_VERSION, STARTER_PINS_VERSION);
}
