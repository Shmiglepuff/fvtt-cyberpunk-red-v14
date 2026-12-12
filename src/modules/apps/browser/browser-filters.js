import CPR from "../../system/config.js";
import SystemUtils from "../../utils/cpr-systemUtils.js";
import { sourceKind } from "./browser-formatting.js";

/**
 * Filter state factory, view-model builders, predicate compiler, and fast
 * sorting for CPRDocumentBrowser.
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

export function createEmptyFilterState() {
  return {
    name: "",
    price: { min: null, max: null },
    priceCategory: { op: "any", value: null },
    quality: "",
    sourceScope: "any",
    tristate: {},
    types: {},
    sets: {},
    ranges: {},
    booleans: {},
    toggles: {},
    autoPromoted: new Set(),
  };
}

export function getActiveFilterDefs(isItemContext) {
  if (!isItemContext) return [];
  return [
    ...CPR.browserCommonItemFilters,
    {
      id: "brand",
      type: "tristate",
      field: "system.brand",
      dynamic: true,
      label: "CPR.browser.filter.brand",
    },
    {
      id: "book",
      type: "tristate",
      field: "system.sources",
      dynamic: true,
      multi: true,
      valueKey: "book",
      label: "CPR.browser.filter.book",
    },
  ];
}

function renderFilterDef(filterState, type, def) {
  const base = { id: def.id, label: def.label };
  switch (def.type) {
    case "set": {
      const states = filterState.sets[type]?.[def.id] ?? {};
      const choices = Object.entries(CPR[def.choices] ?? {});
      return {
        ...base,
        isSet: true,
        options: choices.map(([value, label]) => ({
          value,
          label,
          state: states[value] ?? "include",
        })),
      };
    }
    case "range":
    case "damage": {
      const range = filterState.ranges[type]?.[def.id] ?? {};
      return {
        ...base,
        isRange: true,
        min: range.min ?? "",
        max: range.max ?? "",
      };
    }
    case "boolean":
      return {
        ...base,
        isBoolean: true,
        state: filterState.booleans[type]?.[def.id] ?? "include",
      };
    case "toggle": {
      const state = filterState.toggles[type]?.[def.id] ?? "include";
      return {
        ...base,
        isToggle: true,
        state,
        revealNested: state === "only",
        filters: (def.filters ?? []).map((nested) =>
          renderFilterDef(filterState, type, nested),
        ),
      };
    }
    default:
      return base;
  }
}

function buildTypeBox(filterState, expandedGroups, type, label, defs) {
  const filters = defs.map((def) => renderFilterDef(filterState, type, def));
  const kindOrder = (filter) => {
    if (filter.isRange) return 0;
    if (filter.isBoolean) return 1;
    if (filter.isToggle) return 2;
    return 3;
  };
  const ordered = [...filters].sort((a, b) => kindOrder(a) - kindOrder(b));
  return {
    type,
    label,
    state: filterState.types[type] ?? "include",
    expanded: expandedGroups.has(`box:${type}`),
    hasBody: ordered.length > 0,
    filters: ordered,
  };
}

export function buildTypeBoxes(mode, filterState, expandedGroups) {
  const boxes = [];
  if (mode === "actor") {
    if (game.user.isGM) {
      for (const type of Object.keys(CONFIG.Actor.dataModels)) {
        boxes.push(
          buildTypeBox(
            filterState,
            expandedGroups,
            type,
            `TYPES.Actor.${type}`,
            [],
          ),
        );
      }
    }
    return boxes;
  }
  for (const [type, label] of Object.entries(CPR.objectTypes)) {
    if (CPR.browserExcludedItemTypes.includes(type)) continue;
    boxes.push(
      buildTypeBox(
        filterState,
        expandedGroups,
        type,
        label,
        CPR.browserFilters[type] ?? [],
      ),
    );
  }
  return boxes;
}

export function collectDynamicChoices(
  field,
  entries,
  { multi = false, valueKey = null, labelField = null } = {},
) {
  const values = new Map();
  for (const entry of entries) {
    if (multi) {
      const list = foundry.utils.getProperty(entry, field) ?? [];
      for (const item of list) {
        const value = item?.[valueKey];
        if (value && !values.has(value)) values.set(value, value);
      }
    } else {
      const value = foundry.utils.getProperty(entry, field);
      if (!value || values.has(value)) continue;
      values.set(
        value,
        (labelField && foundry.utils.getProperty(entry, labelField)) || value,
      );
    }
  }

  // Pre-localize once per unique option before sorting (avoids O(k log k) localize calls).
  return Array.from(values.entries())
    .map(([value, rawLabel]) => ({
      value,
      rawLabel,
      sortKey: SystemUtils.Localize(rawLabel),
    }))
    .sort((a, b) => nameCollator.compare(a.sortKey, b.sortKey))
    .map(({ value, rawLabel }) => [value, rawLabel]);
}

export function buildFilterContext(
  isItemContext,
  filterState,
  expandedGroups,
  entries,
) {
  return getActiveFilterDefs(isItemContext).map((definition) => {
    const choices = definition.dynamic
      ? collectDynamicChoices(definition.field, entries, {
          multi: definition.multi,
          valueKey: definition.valueKey,
          labelField: definition.labelField,
        })
      : Object.entries(CPR[definition.choices] ?? {});
    const states = filterState.tristate[definition.id] ?? {};
    return {
      id: definition.id,
      type: "tristate",
      label: definition.label,
      collapsed: !expandedGroups.has(definition.id),
      options: choices.map(([value, label]) => ({
        value,
        label,
        state: states[value] ?? "include",
      })),
    };
  });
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
