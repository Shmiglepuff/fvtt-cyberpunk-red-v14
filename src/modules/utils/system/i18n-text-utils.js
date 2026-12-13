import LOGGER from "../cpr-logger.js";

const OR_CASE_SKILLS = new Set([
  "Conceal/Reveal Object",
  "Paint/Draw/Sculpt",
  "Resist Torture/Drugs",
]);

const SLUG_CACHE_LIMIT = 2000;
/** @type {Map<string, string>} */
const slugCache = new Map();

export function Localize(string) {
  return game.i18n.localize(string);
}

export function Format(string, object) {
  return game.i18n.format(string, object);
}

export async function DisplayMessage(msgType, msg) {
  const localizedMessage = Localize(msg);
  switch (msgType) {
    case "warn":
      ui.notifications.warn(localizedMessage);
      LOGGER.warn(localizedMessage);
      break;
    case "error":
      ui.notifications.error(localizedMessage);
      LOGGER.error(localizedMessage);
      break;
    case "notify":
      ui.notifications.notify(localizedMessage);
      LOGGER.log(localizedMessage);
      break;
    default:
  }
}

export function FormatSourceList(sources) {
  return (sources ?? [])
    .filter(({ book } = {}) => !!book)
    .map(({ book, page }) =>
      page > 0 ? Format("CPR.browser.entry.source", { book, page }) : book,
    );
}

export function FormatSources(sources) {
  return FormatSourceList(sources).join(", ");
}

function escapeHtml(str) {
  if (typeof foundry?.utils?.escapeHTML === "function") {
    return foundry.utils.escapeHTML(String(str ?? ""));
  }
  return String(str ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

export function FormatSourceDisplay(sources) {
  const [source = "", ...rest] = FormatSourceList(sources);
  return {
    source,
    sourceTooltip: rest.map((entry) => escapeHtml(entry)).join("<br>"),
  };
}

/**
 * Convert a skill/role name into its camelCase slug identifier.
 *
 * Translation string examples preserved for unused-string CI checks:
 *  "CPR.global.itemType.skill.languageStreetslang"               "CPR.global.itemType.skill.athleticsAndContortionist"
 *  "CPR.global.itemType.skill.basicTechAndWeaponstech"           "CPR.global.itemType.skill.compositionAndEducation"
 *  "CPR.global.itemType.skill.enduranceAndResistTortureAndDrugs" "CPR.global.itemType.skill.persuasionAndTrading"
 *  "CPR.global.itemType.skill.evasionAndDance"                   "CPR.global.itemType.skill.pickLockAndPickPocket"
 *  "CPR.global.itemType.skill.firstAidAndParamedicAndSurgery"
 *
 * @param {string} name
 * @returns {string}
 */
export function slugify(name) {
  if (typeof name !== "string" || name.length === 0) return "";
  const cached = slugCache.get(name);
  if (cached !== undefined) return cached;

  const noSpaces = name.replaceAll(" ", "");
  let transformed;
  if (OR_CASE_SKILLS.has(name)) {
    transformed = noSpaces.replaceAll("/", "Or");
  } else if (name === "Language (Streetslang)") {
    transformed = noSpaces.replaceAll("(", "").replaceAll(")", "");
  } else {
    transformed = noSpaces.replaceAll("/", "And").replaceAll("&", "And");
  }

  const result = transformed.charAt(0).toLowerCase() + transformed.slice(1);
  if (slugCache.size >= SLUG_CACHE_LIMIT) {
    slugCache.clear();
  }
  slugCache.set(name, result);
  return result;
}

/**
 * Sort an array of items by their localized display name in O(n log n) without
 * mutating the input array.
 *
 * @param {Array<object>} itemList
 * @returns {Array<object>}
 */
export function SortItemListByName(itemList) {
  if (!Array.isArray(itemList) || itemList.length <= 1) {
    return Array.isArray(itemList) ? [...itemList] : [];
  }
  const lang = game.i18n?.lang;
  return itemList
    .map((item) => {
      const key = `CPR.global.itemType.${item.type}.${slugify(item.name)}`;
      const localized = Localize(key);
      return {
        item,
        sortKey: localized !== key ? localized : (item.name ?? ""),
      };
    })
    .sort((a, b) => a.sortKey.localeCompare(b.sortKey, lang))
    .map((entry) => entry.item);
}
