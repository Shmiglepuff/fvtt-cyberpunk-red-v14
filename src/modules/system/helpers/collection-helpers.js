import LOGGER from "../../utils/cpr-logger.js";

/**
 * Handlebars helpers for object property lookups, filtering, containment,
 * sorting, reversing, and array-to-option transformations.
 */

/** @type {Map<string, string[]>} */
const splitListCache = new Map();

function splitCommaList(str) {
  let cached = splitListCache.get(str);
  if (!cached) {
    cached = str.split(",");
    if (splitListCache.size > 500) splitListCache.clear();
    splitListCache.set(str, cached);
  }
  return cached;
}

export default function registerCollectionHelpers() {
  Handlebars.registerHelper("cprGetProp", (object, property) => {
    if (object === null || object === undefined) return "";
    if (!Array.isArray(object)) {
      return foundry.utils.getProperty(object, property);
    }
    if (object.length > 0) {
      return object.map((obj) => foundry.utils.getProperty(obj, property));
    }
    return "";
  });

  Handlebars.registerHelper("cprMergeForPartialArg", (...args) => {
    // Drop trailing Handlebars options object so missing values never leak it.
    const rawValues = args.slice(1, -1);
    const partialKeys = String(args[0] ?? "")
      .replace(/\s/g, "")
      .split(",");
    const mergedObject = {};
    for (let i = 0; i < partialKeys.length; i += 1) {
      mergedObject[partialKeys[i]] = rawValues[i];
    }
    return mergedObject;
  });

  Handlebars.registerHelper("cprFilter", (objList, key, value) => {
    if (!Array.isArray(objList)) {
      LOGGER.warn(
        `Improper use of the filter helper. Expected array, received: objList = ${objList}, key = ${key}, value = ${value}`,
      );
      return [];
    }
    const propDepth = String(key ?? "").split(".");
    return objList.filter((obj) => {
      let current = obj;
      for (const propName of propDepth) {
        if (current === null || current === undefined) return false;
        current = current[propName];
      }
      return current === value;
    });
  });

  Handlebars.registerHelper("cprListContains", (list, val) => {
    if (!list) return false;
    if (typeof list === "string") {
      return splitCommaList(list).includes(val);
    }
    if (Array.isArray(list)) {
      return list.includes(val);
    }
    if (typeof list === "object") {
      return Object.hasOwn(list, val);
    }
    return false;
  });

  Handlebars.registerHelper("cprObjectListContains", (objectList, data, val) => {
    if (!Array.isArray(objectList)) return false;
    return objectList.some((o) => o?.[data] === val);
  });

  Handlebars.registerHelper(
    "cprArrayLikeObjectByIndex",
    (arrayLikeObject, index, val) => {
      if (!arrayLikeObject || typeof arrayLikeObject !== "object") return false;
      const array = Array.isArray(arrayLikeObject)
        ? arrayLikeObject
        : Object.values(arrayLikeObject);
      const entry = array[index];
      return entry && typeof entry === "object" ? entry[val] : false;
    },
  );

  Handlebars.registerHelper("cprSort", (arr, property) => {
    if (!arr || typeof arr !== "object") return [];
    const array = Array.isArray(arr) ? [...arr] : Object.values(arr);
    const hasProp = typeof property === "string" && property.length > 0;
    const isDotted = hasProp && property.includes(".");
    const readVal = (obj) => {
      if (!hasProp) return obj;
      return isDotted
        ? foundry.utils.getProperty(obj, property)
        : obj?.[property];
    };
    const lang = game.i18n?.lang;
    return array.sort((a, b) => {
      const av = readVal(a);
      const bv = readVal(b);
      if (typeof av === "string" && typeof bv === "string") {
        return av.localeCompare(bv, lang);
      }
      if (av > bv) return 1;
      if (bv > av) return -1;
      return 0;
    });
  });

  Handlebars.registerHelper("cprReverse", (arr) =>
    Array.isArray(arr) ? [...arr].reverse() : [],
  );

  Handlebars.registerHelper("cprToArray", (string, delimiter) =>
    typeof string === "string" ? string.split(delimiter) : [],
  );

  Handlebars.registerHelper("cprArrayToSelectOptions", (array) =>
    Array.isArray(array) ? array.map((dv) => ({ value: dv, label: dv })) : [],
  );
}
