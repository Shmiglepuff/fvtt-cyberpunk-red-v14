/**
 * Pure utilities for Night City NPC Forge (`cpr-npc-forge`).
 */

export function escapeHtml(str) {
  return String(str ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

export function resolveLang() {
  const raw = String(globalThis.game?.i18n?.lang || "ru").toLowerCase();
  return raw.startsWith("en") ? "en" : "ru";
}

export function formatEb(amount) {
  const n = Math.max(0, Math.round(Number(amount) || 0));
  return `${n.toLocaleString("ru-RU").replaceAll("\u00a0", " ")} eb`;
}

export function clamp(val, min, max) {
  return Math.max(min, Math.min(max, Number(val) || 0));
}

/**
 * Deterministic mulberry32 PRNG when seed is provided, else Math.random().
 */
export function createRng(seed = null) {
  if (seed === null || seed === undefined) {
    return () => Math.random();
  }
  let a = (Number(seed) >>> 0) || 0x9e3779b9;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function pickOne(list, rng = Math.random) {
  if (!Array.isArray(list) || list.length === 0) return null;
  const idx = Math.floor(rng() * list.length);
  return list[Math.min(list.length - 1, Math.max(0, idx))];
}

export function randInt(min, max, rng = Math.random) {
  const lo = Math.ceil(min);
  const hi = Math.floor(max);
  return lo + Math.floor(rng() * (hi - lo + 1));
}

export function normalizeNameKey(str) {
  return String(str ?? "")
    .toLowerCase()
    .replaceAll("®", "")
    .replaceAll("™", "")
    .replaceAll("ё", "е")
    .replace(/[^a-z0-9а-я]+/gi, " ")
    .trim();
}

export function slugifyHandle(name) {
  const tr = {
    а: "a", б: "b", в: "v", г: "g", д: "d", е: "e", ё: "e", ж: "zh", з: "z",
    и: "i", й: "y", к: "k", л: "l", м: "m", н: "n", о: "o", п: "p", р: "r",
    с: "s", т: "t", у: "u", ф: "f", х: "h", ц: "ts", ч: "ch", ш: "sh", щ: "sch",
    ъ: "", ы: "y", ь: "", э: "e", ю: "yu", я: "ya",
  };
  const base = String(name || "npc")
    .toLowerCase()
    .split("")
    .map((ch) => (tr[ch] !== undefined ? tr[ch] : ch))
    .join("")
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 22);
  return `@${base || "nc_runner"}`;
}
