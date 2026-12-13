import CPR from "../../../system/config.js";
import { sourceKind } from "../browser-formatting.js";
import { getActiveFilterDefs } from "./filter-state-defs.js";
import {
  filterDefPredicate,
  tristatePredicate,
} from "./predicate-primitives.js";

/**
 * Top-level predicate compiler and fast rank/collation sorting for
 * CPRDocumentBrowser. Low-level predicate primitives live in
 * `predicate-primitives.js`.
 */

const nameCollator = new Intl.Collator(undefined, { sensitivity: "base" });
let cachedTypeRank = null;
let cachedActorModelCount = -1;

function getTypeRankMap() {
  const actorTypes = Object.keys(CONFIG.Actor?.dataModels ?? {});
  if (cachedTypeRank && cachedActorModelCount === actorTypes.length) {
    return cachedTypeRank;
  }
  const map = new Map();
  let rank = 0;
  for (const type of Object.keys(CPR.objectTypes)) {
    map.set(`Item:${type}`, rank);
    rank += 1;
  }
  for (const type of actorTypes) {
    map.set(`Actor:${type}`, rank);
    rank += 1;
  }
  cachedTypeRank = map;
  cachedActorModelCount = actorTypes.length;
  return map;
}

export function buildPredicates(filterState, isItemContext) {
  const predicates = [];

  const typePredicate = tristatePredicate(
    filterState.types,
    (entry) => entry.type,
  );
  if (typePredicate) predicates.push(typePredicate);

  const name = filterState.name.trim().toLowerCase();
  if (name) {
    predicates.push((entry) => (entry.name ?? "").toLowerCase().includes(name));
  }

  const { min, max } = filterState.price;
  if (min !== null || max !== null) {
    predicates.push((entry) => {
      const market = foundry.utils.getProperty(entry, "system.price.market");
      if (typeof market !== "number") return false;
      if (min !== null && market < min) return false;
      if (max !== null && market > max) return false;
      return true;
    });
  }

  const category = filterState.priceCategory;
  if (category.op !== "any" && category.value) {
    const target = CPR.itemPriceCategoryMap[category.value];
    predicates.push((entry) => {
      if (category.op === "eq") return entry.priceCategory === category.value;
      const current = CPR.itemPriceCategoryMap[entry.priceCategory];
      if (typeof current !== "number") return false;
      return category.op === "lte" ? current <= target : current >= target;
    });
  }

  const { quality } = filterState;
  if (quality) {
    predicates.push(
      (entry) => foundry.utils.getProperty(entry, "system.quality") === quality,
    );
  }

  const { sourceScope } = filterState;
  if (sourceScope !== "any") {
    predicates.push((entry) =>
      sourceScope === "world"
        ? sourceKind(entry) === "world"
        : sourceKind(entry) === "compendium",
    );
  }

  for (const definition of getActiveFilterDefs(isItemContext)) {
    const state = filterState.tristate[definition.id];
    const accessor = definition.multi
      ? (entry) =>
          (foundry.utils.getProperty(entry, definition.field) ?? [])
            .map((e) => e?.[definition.valueKey])
            .filter(Boolean)
      : (entry) => foundry.utils.getProperty(entry, definition.field);
    const predicate = tristatePredicate(state, accessor);
    if (predicate) predicates.push(predicate);
  }

  for (const [type, defs] of Object.entries(CPR.browserFilters)) {
    for (const def of defs) {
      const predicate = filterDefPredicate(filterState, type, def);
      if (predicate) {
        predicates.push((entry) => entry.type !== type || predicate(entry));
      }
    }
  }

  return predicates;
}

export function applyBrowserFilters(entries, filterState, isItemContext) {
  const predicates = buildPredicates(filterState, isItemContext);
  const typeRank = getTypeRankMap();
  const fallbackRank = typeRank.size;

  const filtered =
    predicates.length === 0
      ? [...entries]
      : entries.filter((entry) =>
          predicates.every((predicate) => predicate(entry)),
        );

  return filtered.sort((a, b) => {
    const aRank = typeRank.get(`${a.docClass}:${a.type}`) ?? fallbackRank;
    const bRank = typeRank.get(`${b.docClass}:${b.type}`) ?? fallbackRank;
    if (aRank !== bRank) return aRank - bRank;

    if (a.type === "itemUpgrade" && b.type === "itemUpgrade") {
      const aUpgradeType = a.system?.type ?? "";
      const bUpgradeType = b.system?.type ?? "";
      const upgradeCmp = nameCollator.compare(aUpgradeType, bUpgradeType);
      if (upgradeCmp !== 0) return upgradeCmp;
    }
    return nameCollator.compare(a.name ?? "", b.name ?? "");
  });
}
