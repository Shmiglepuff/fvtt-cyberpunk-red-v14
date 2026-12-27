/**
 * Pure utility helpers: strict XSS escaping, safe media URL validation,
 * 2077 clock formatting, Eurobucks formatting, and ID generation.
 */

export function escapeHtml(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

/**
 * Validate media/image URLs safely: allow http(s), relative Foundry module/system/world
 * asset paths, and data:image/* only — reject javascript:, vbscript:, data:text/html, etc.
 *
 * @param {string} raw
 * @returns {string}
 */
export function safeMediaUrl(raw) {
  const str = String(raw ?? "").trim();
  if (!str) return "";
  if (/^javascript:/i.test(str) || /^vbscript:/i.test(str)) return "";
  if (/^data:/i.test(str)) {
    return /^data:image\/(png|jpeg|jpg|webp|gif|avif);base64,/i.test(str) ? str : "";
  }
  if (/^https?:\/\//i.test(str)) return str;
  if (/^[a-zA-Z0-9_./%\-() ]+\.(png|jpg|jpeg|webp|gif|svg|avif)(\?[a-zA-Z0-9_=&.\-]+)?$/i.test(str)) {
    return str;
  }
  return "";
}

export function makeId(prefix = "id") {
  const rand = Math.random().toString(36).slice(2, 8);
  const ts = Date.now().toString(36);
  return `${prefix}-${ts}-${rand}`;
}

export function normalizeHandle(raw, fallback = "merc") {
  const base = String(raw ?? "")
    .trim()
    .replace(/^@+/, "")
    .toLowerCase()
    .replace(/[^a-z0-9а-яё_.-]+/gi, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 24);
  return `@${base || fallback}`;
}

export function formatEb(amount) {
  const num = Number(amount);
  const safe = Number.isFinite(num) ? Math.trunc(num) : 0;
  return `${safe.toLocaleString("ru-RU")} eb`;
}

export function formatShortTime(ts, lang = "ru") {
  const date = new Date(Number(ts) || Date.now());
  try {
    return date.toLocaleTimeString(lang === "ru" ? "ru-RU" : "en-US", {
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    });
  } catch {
    return "00:00";
  }
}

export function formatRelativeTime(ts, now = Date.now(), lang = "ru") {
  const diffSec = Math.max(0, Math.floor((now - (Number(ts) || now)) / 1000));
  if (diffSec < 45) return lang === "ru" ? "сейчас" : "now";
  const mins = Math.floor(diffSec / 60);
  if (mins < 60) return lang === "ru" ? `${mins} мин` : `${mins}m`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return lang === "ru" ? `${hrs} ч` : `${hrs}h`;
  const days = Math.floor(hrs / 24);
  return lang === "ru" ? `${days} д` : `${days}d`;
}

export function getNightCityClock(inWorldYear = 2077, lang = "ru", now = new Date()) {
  const daysRu = ["ВОСКРЕСЕНЬЕ", "ПОНЕДЕЛЬНИК", "ВТОРНИК", "СРЕДА", "ЧЕТВЕРГ", "ПЯТНИЦА", "СУББОТА"];
  const daysEn = ["SUNDAY", "MONDAY", "TUESDAY", "WEDNESDAY", "THURSDAY", "FRIDAY", "SATURDAY"];
  const monthsRu = ["ЯНВ", "ФЕВ", "МАР", "АПР", "МАЙ", "ИЮН", "ИЮЛ", "АВГ", "СЕН", "ОКТ", "НОЯ", "ДЕК"];
  const monthsEn = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"];
  const hh = String(now.getHours()).padStart(2, "0");
  const mm = String(now.getMinutes()).padStart(2, "0");
  const dd = String(now.getDate()).padStart(2, "0");
  const mIdx = now.getMonth();
  const dIdx = now.getDay();
  const greetingRu =
    now.getHours() < 6 ? "ГЛУБОКАЯ НОЧЬ // НАЙТ-СИТИ"
    : now.getHours() < 12 ? "ДОБРОЕ УТРО // НАЙТ-СИТИ"
    : now.getHours() < 18 ? "ДЕНЬ В МЕГАПОЛИСЕ // 2077"
    : "ДОБРОЙ НОЧИ // НАЙТ-СИТИ";
  const greetingEn =
    now.getHours() < 6 ? "DEAD OF NIGHT // NIGHT CITY"
    : now.getHours() < 12 ? "GOOD MORNING // NIGHT CITY"
    : now.getHours() < 18 ? "GOOD AFTERNOON // NIGHT CITY"
    : "GOOD EVENING // NIGHT CITY";

  return {
    dayName: lang === "ru" ? daysRu[dIdx] : daysEn[dIdx],
    time: `${hh}:${mm}`,
    dateLabel: `${dd} ${lang === "ru" ? monthsRu[mIdx] : monthsEn[mIdx]} ${inWorldYear}`,
    greeting: lang === "ru" ? greetingRu : greetingEn,
  };
}

export function extractHashtags(text) {
  const matches = String(text ?? "").match(/#[a-zA-Z0-9а-яА-ЯёЁ_]{2,28}/g) || [];
  return [...new Set(matches)].slice(0, 6);
}

export function cloneData(obj) {
  if (typeof structuredClone === "function") {
    try {
      return structuredClone(obj);
    } catch {
      // Fall back to JSON clone for Foundry proxy objects
    }
  }
  return JSON.parse(JSON.stringify(obj));
}

export function resolveLang(rawLang) {
  const code = String(rawLang ?? globalThis.game?.i18n?.lang ?? "ru").toLowerCase();
  return code.startsWith("ru") ? "ru" : "en";
}
