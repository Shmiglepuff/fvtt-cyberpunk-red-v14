const UUID_REGEX = /@UUID\[[^\]]+\]{([^}]+)}/g;
const STRIP_CACHE_LIMIT = 1000;
/** @type {Map<string, string>} */
const plainTextCache = new Map();

/** @type {DOMParser|null} */
let sharedParser = null;

function htmlToPlainText(html) {
  if (typeof html !== "string" || html.length === 0) return "";
  const cached = plainTextCache.get(html);
  if (cached !== undefined) return cached;

  let text;
  if (typeof DOMParser !== "undefined") {
    // Inert parsing: never executes <script> or triggers <img>/<iframe/> network loads.
    sharedParser ??= new DOMParser();
    const doc = sharedParser.parseFromString(html, "text/html");
    text = doc.body?.textContent ?? "";
  } else {
    // Bare-Node fallback for unit tests without DOMParser.
    text = html.replace(/<[^>]*>/g, "");
  }

  if (plainTextCache.size >= STRIP_CACHE_LIMIT) {
    plainTextCache.clear();
  }
  plainTextCache.set(html, text);
  return text;
}

/**
 * CPR-C utilities for safe text sanitization and formatting.
 */
export default class CPRTextUtils {
  /**
   * Strip HTML markup from a string safely without executing scripts or
   * triggering media loads.
   *
   * @param {string} html - HTML string to convert into plain text
   * @returns {Handlebars.SafeString|string}
   */
  static stripHTML(html) {
    const plain = htmlToPlainText(html);
    // `DOMParser#textContent` decodes HTML entities (e.g. `&lt;img ...&gt;` -> `<img ...>`).
    // Escape before wrapping in SafeString so stripped text can never inject raw HTML.
    if (typeof Handlebars !== "undefined") {
      const escaped =
        typeof Handlebars.escapeExpression === "function"
          ? Handlebars.escapeExpression(plain)
          : plain
              .replaceAll("&", "&amp;")
              .replaceAll("<", "&lt;")
              .replaceAll(">", "&gt;")
              .replaceAll('"', "&quot;")
              .replaceAll("'", "&#39;");
      return new Handlebars.SafeString(escaped);
    }
    return plain;
  }

  /**
   * Strip HTML tags and replace @UUID[...]{Label} references with their label.
   *
   * @param {string} str
   * @returns {string}
   */
  static sanitizeEnrichedText(str) {
    if (typeof str !== "string" || str.length === 0) {
      return "";
    }
    const strippedUuids = str.replace(UUID_REGEX, (_match, label) => label);
    return htmlToPlainText(strippedUuids);
  }

  /**
   * Convert a string value to Title Case.
   *
   * @param {string} str
   * @returns {string}
   */
  static toTitleCase(str) {
    if (typeof str !== "string" || str.length === 0) return "";
    return str.toLowerCase().replace(/\b\w/g, (s) => s.toUpperCase());
  }
}
