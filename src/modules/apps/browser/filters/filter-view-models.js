import CPR from "../../../system/config.js";
import SystemUtils from "../../../utils/cpr-systemUtils.js";
import { getActiveFilterDefs } from "./filter-state-defs.js";

/**
 * Sidebar type-box and dynamic filter view-model builders for
 * CPRDocumentBrowser.
 */

const nameCollator = new Intl.Collator(undefined, { sensitivity: "base" });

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
