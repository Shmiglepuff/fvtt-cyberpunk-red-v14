import CPR from "../../../system/config.js";
import { sourceKind } from "../browser-formatting.js";
import { getActiveFilterDefs } from "./filter-state-defs.js";

/**
 * Predicate compiler and fast rank/collation sorting for CPRDocumentBrowser.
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

function armorDefenceValues(entry) {
  const get = (path) => foundry.utils.getProperty(entry, path);
  if (get("system.isShield")) {
    const hp = get("system.shieldHitPoints.max");
    return typeof hp === "number" ? [hp] : [];
  }
  const values = [];
  if (get("system.isBodyLocation")) {
    const sp = get("system.bodyLocation.sp");
    if (typeof sp === "number") values.push(sp);
  }
  if (get("system.isHeadLocation")) {
    const sp = get("system.headLocation.sp");
    if (typeof sp === "number") values.push(sp);
  }
  return values;
}

const RANGE_DERIVERS = {
  armorSp: armorDefenceValues,
};

function dieCount(damage) {
  const match = String(damage ?? "").match(/^\s*(\d+)\s*d/i);
  return match ? Number(match[1]) : 0;
}

function tristatePredicate(states, accessor) {
  if (!states) return null;
  const only = Object.keys(states).filter((v) => states[v] === "only");
  if (only.length) {
    const onlySet = new Set(only);
    return (entry) => {
      const raw = accessor(entry);
      return Array.isArray(raw)
        ? raw.some((v) => onlySet.has(v))
        : onlySet.has(raw);
    };
  }
  const excluded = Object.keys(states).filter((v) => states[v] === "exclude");
  if (excluded.length) {
    const excludedSet = new Set(excluded);
    return (entry) => {
      const raw = accessor(entry);
      return Array.isArray(raw)
        ? !raw.some((v) => excludedSet.has(v))
        : !excludedSet.has(raw);
    };
  }
  return null;
}

function rangePredicate(range, def) {
  if (!range || (range.min == null && range.max == null)) return null;
  const { min, max } = range;
  const fields = def.fields ?? [def.field];
  const inRange = (value) => {
    if (typeof value !== "number") return false;
    if (min != null && value < min) return false;
    if (max != null && value > max) return false;
    return true;
  };
  const derive = def.derive ? RANGE_DERIVERS[def.derive] : null;
  return (entry) => {
    if (derive) return derive(entry).some(inRange);
    return fields.some((field) => {
      const value = foundry.utils.getProperty(entry, field);
      return Array.isArray(value) ? value.some(inRange) : inRange(value);
    });
  };
}

function damagePredicate(range, def) {
  if (!range || (range.min == null && range.max == null)) return null;
  const { min, max } = range;
  return (entry) => {
    const dice = dieCount(foundry.utils.getProperty(entry, def.field));
    if (min != null && dice < min) return false;
    if (max != null && dice > max) return false;
    return true;
  };
}

function booleanPredicate(state, field) {
  if (!state || state === "include") return null;
  const want = state === "only";
  return (entry) => Boolean(foundry.utils.getProperty(entry, field)) === want;
}

function filterDefPredicate(filterState, type, def) {
  switch (def.type) {
    case "set":
      return tristatePredicate(filterState.sets[type]?.[def.id], (entry) =>
        foundry.utils.getProperty(entry, def.field),
      );
    case "range":
      return rangePredicate(filterState.ranges[type]?.[def.id], def);
    case "damage":
      return damagePredicate(filterState.ranges[type]?.[def.id], def);
    case "boolean":
      return booleanPredicate(filterState.booleans[type]?.[def.id], def.field);
    case "toggle": {
      const state = filterState.toggles[type]?.[def.id];
      if (!state || state === "include") return null;
      if (state === "exclude") {
        return (entry) => !foundry.utils.getProperty(entry, def.field);
      }
      const nested = (def.filters ?? [])
        .map((nestedDef) => filterDefPredicate(filterState, type, nestedDef))
        .filter(Boolean);
      return (entry) => {
        if (!foundry.utils.getProperty(entry, def.field)) return false;
        return nested.every((predicate) => predicate(entry));
      };
    }
    default:
      return null;
  }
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
