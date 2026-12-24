/**
 * Core pure utilities for the Cyberpunk RED / 2077 GM Console 2.0.
 * Zero imports so any layer can depend on this file without circular graphs.
 */

export const SYSTEM_ID = "cyberpunk-red-core";
export const SOCKET_NAME = `system.${SYSTEM_ID}`;
export const SOCKET_NAMESPACE = "gmConsole";
export const CSS_ROOT = "cpr-gmc";
export const CHAT_ACTION_ATTR = "gmcAct";
export const TEMPLATE_BASE = `systems/${SYSTEM_ID}/templates`;

export const renderTemplate = (path, data) =>
  foundry.applications.handlebars.renderTemplate(path, data);

const RU_COLLATOR = new Intl.Collator("ru");
export const compareRu = (a, b) => RU_COLLATOR.compare(a ?? "", b ?? "");

/** Escape text for safe HTML interpolation. */
export const esc = (s) => {
  if (typeof foundry?.utils?.escapeHTML === "function") {
    return foundry.utils.escapeHTML(String(s ?? ""));
  }
  return String(s ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
};

/** Sanitize user-authored rich HTML (handouts, descriptions, table rows). */
export const cleanHtml = (s) =>
  typeof foundry?.utils?.cleanHTML === "function"
    ? foundry.utils.cleanHTML(String(s ?? ""))
    : esc(s);

/** Normalize string for fuzzy search (lowercase, ё -> е, collapse whitespace). */
export const normName = (s) =>
  String(s ?? "")
    .trim()
    .toLowerCase()
    .replaceAll("ё", "е")
    .replace(/\s+/g, " ");

/**
 * Warn the user and ALWAYS return null (`ui.notifications.warn` returns a
 * notification handle, not null).
 */
export function refuse(message) {
  ui.notifications?.warn(message);
  return null;
}

/** Safely read a system setting before or after registration. */
export function setting(key, fallback) {
  try {
    return game.settings.get(SYSTEM_ID, key);
  } catch {
    return fallback;
  }
}

/** Validate an image URL against unsafe protocols / control chars. */
export function safeImg(raw, fallback = "") {
  const s = String(raw ?? "").trim();
  if (!s || s.length > 500) return fallback;
  // Block ASCII control characters (0x00..0x1f, 0x7f) without lint-unfriendly control regexes
  for (let i = 0; i < s.length; i += 1) {
    const code = s.charCodeAt(i);
    if (code <= 31 || code === 127) return fallback;
  }
  const lower = s.toLowerCase().replace(/\s+/g, "");
  if (
    lower.startsWith("javascript:") ||
    lower.startsWith("data:") ||
    lower.startsWith("vbscript:") ||
    lower.startsWith("blob:")
  ) {
    return fallback;
  }
  return s;
}

/**
 * Per-(owner, key) re-entrancy guard against double clicks / double triggers.
 */
const BUSY = new WeakMap();
export async function once(owner, key, fn) {
  let keys = BUSY.get(owner);
  if (!keys) {
    keys = new Set();
    BUSY.set(owner, keys);
  }
  if (keys.has(key)) return null;
  keys.add(key);
  try {
    return await fn();
  } finally {
    keys.delete(key);
  }
}

/**
 * Serialize async tasks by string key (e.g. `messageId` or `actor.uuid`) so
 * concurrent multiplayer clicks never overwrite each other's flag updates.
 */
export function serialByKey(map, key, fn) {
  const prev = map.get(key) ?? Promise.resolve();
  const run = prev.then(fn, fn);
  const tail = run.catch(() => {});
  map.set(key, tail);
  tail.then(() => {
    if (map.get(key) === tail) map.delete(key);
  });
  return run;
}

/**
 * Foundry v14 messageMode normalization: map empty / "ic" to "public", while
 * strictly preserving "gm", "blind", and "self".
 */
export function defaultMessageMode(mode = null) {
  const chosen = mode ?? game?.settings?.get?.("core", "messageMode");
  return !chosen || chosen === "ic" ? "public" : chosen;
}

/** Russian pluralization helper: plural(3, "раунд", "раунда", "раундов"). */
export function plural(n, one, few, many) {
  const a = Math.abs(n) % 10;
  const b = Math.abs(n) % 100;
  if (a === 1 && b !== 11) return one;
  if (a >= 2 && a <= 4 && (b < 12 || b > 14)) return few;
  return many;
}

/** Format Eurobucks cleanly (e.g. `1 250 eb`). */
export function formatEb(amount) {
  const n = Math.round(Number(amount) || 0);
  return `${n.toLocaleString("ru-RU")} eb`;
}

/** Whether the active Foundry locale is Russian (defaulting to RU for RU users). */
export function isRuLocale() {
  return String(game?.i18n?.lang || "ru")
    .toLowerCase()
    .startsWith("ru");
}

/** Localized dual-language label helper with optional i18n key fallback. */
export function t(ru, en) {
  return isRuLocale() ? ru : en;
}

/** Active player-owned party characters sorted alphabetically. */
export function partyActors() {
  const crew = setting("nexusParty", []) ?? [];
  const list = game?.actors?.filter
    ? game.actors.filter(
        (a) =>
          a.type === "character" && (a.hasPlayerOwner || crew.includes(a.id)),
      )
    : [];
  return list.sort((a, b) => compareRu(a.name, b.name));
}
