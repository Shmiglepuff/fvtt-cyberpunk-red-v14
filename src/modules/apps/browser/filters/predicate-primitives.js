/**
 * Low-level filter predicate constructors (tristate, numeric range, damage die
 * count, boolean, and recursive toggle filters) for CPRDocumentBrowser.
 */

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

export function tristatePredicate(states, accessor) {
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

export function rangePredicate(range, def) {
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

export function damagePredicate(range, def) {
  if (!range || (range.min == null && range.max == null)) return null;
  const { min, max } = range;
  return (entry) => {
    const dice = dieCount(foundry.utils.getProperty(entry, def.field));
    if (min != null && dice < min) return false;
    if (max != null && dice > max) return false;
    return true;
  };
}

export function booleanPredicate(state, field) {
  if (!state || state === "include") return null;
  const want = state === "only";
  return (entry) => Boolean(foundry.utils.getProperty(entry, field)) === want;
}

export function filterDefPredicate(filterState, type, def) {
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
