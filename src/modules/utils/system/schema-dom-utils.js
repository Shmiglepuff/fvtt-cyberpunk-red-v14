import LOGGER from "../cpr-logger.js";

/**
 * WeakMap cache keyed by `CONFIG[docClass].dataModels` object reference so
 * hot-path mixin lookups are O(1) while automatically refreshing if a test
 * stubs or replaces `CONFIG`.
 *
 * @type {WeakMap<object, { size: number, byType: Map<string, Set<string>>, byMixin: Map<string, string[]> }>}
 */
const mixinIndexCache = new WeakMap();

function getMixinIndex(docClass = "Item") {
  const dataModels = CONFIG?.[docClass]?.dataModels;
  if (!dataModels) {
    return { byType: new Map(), byMixin: new Map() };
  }
  const entries = Object.entries(dataModels);
  const cached = mixinIndexCache.get(dataModels);
  if (cached && cached.size === entries.length) {
    return cached;
  }

  const byType = new Map();
  const byMixin = new Map();

  for (const [entityType, dataModel] of entries) {
    const rawMixins = Array.isArray(dataModel?.mixins) ? dataModel.mixins : [];
    const filtered = new Set();
    for (const mixin of rawMixins) {
      if (!byMixin.has(mixin)) byMixin.set(mixin, []);
      byMixin.get(mixin).push(entityType);
      if (mixin !== "common") filtered.add(mixin);
    }
    byType.set(entityType, filtered);
  }

  const index = { size: entries.length, byType, byMixin };
  mixinIndexCache.set(dataModels, index);
  return index;
}

export function getDocTypesFromMixin(mixinName, docClass = "Item") {
  const types = getMixinIndex(docClass).byMixin.get(mixinName);
  return types ? [...types] : [];
}

export function getMixins(docType, docClass = "Item") {
  const set = getMixinIndex(docClass).byType.get(docType);
  return set ? Array.from(set) : [];
}

export function hasMixin(docType, mixin, docClass = "Item") {
  return getMixinIndex(docClass).byType.get(docType)?.has(mixin) ?? false;
}

/**
 * Native DOM lookup for an attribute on `event.currentTarget` or its nearest
 * `.item` ancestor (replacing legacy jQuery traversal).
 *
 * @param {Event|{currentTarget?: HTMLElement}} event
 * @param {string} datum - Attribute name (e.g. "data-item-id")
 * @returns {string|undefined}
 */
export function GetEventDatum(event, datum) {
  const target = event?.currentTarget;
  if (!target) return undefined;

  let value =
    typeof target.getAttribute === "function"
      ? target.getAttribute(datum)
      : undefined;

  if (value === null || value === undefined) {
    const itemAncestor =
      typeof target.closest === "function"
        ? target.parentElement?.closest(".item")
        : null;
    value = itemAncestor?.getAttribute(datum) ?? undefined;
    if (value === undefined) {
      LOGGER.debug(`Could not find ${datum} in the event data!`);
    }
  }
  return value;
}

/**
 * Verify a value is a real finite number (or numeric string) rather than NaN,
 * null, undefined, or non-numeric garbage.
 *
 * @param {*} value
 * @returns {boolean}
 */
export function isNumeric(value) {
  const valid =
    (typeof value === "number" && Number.isFinite(value)) ||
    (typeof value === "string" &&
      value.trim() !== "" &&
      Number.isFinite(Number(value)));
  if (!valid) {
    LOGGER.error(`Expected a numeric, but received ${String(value)}`);
    return false;
  }
  return true;
}
