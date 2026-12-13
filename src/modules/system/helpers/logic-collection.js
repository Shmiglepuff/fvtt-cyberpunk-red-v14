import LOGGER from "../../utils/cpr-logger.js";

const NUMBER_FORMAT_RE_INT = /\d(?=(\d{3})+$)/g;
const NUMBER_FORMAT_RE_DEC = /\d(?=(\d{3})+\D)/g;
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

export default function registerLogicCollectionHelpers() {
  Handlebars.registerHelper("cprCompare", (v1, operator, v2) => {
    switch (operator) {
      case "==":
        return v1 == v2;
      case "===":
        return v1 === v2;
      case "!==":
        return v1 !== v2;
      case "<":
        return v1 < v2;
      case "<=":
        return v1 <= v2;
      case ">":
        return v1 > v2;
      case ">=":
        return v1 >= v2;
      case "&&":
        return v1 && v2;
      case "||":
        return v1 || v2;
      default:
        return false;
    }
  });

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

  Handlebars.registerHelper("cprIsDefined", (object) => object !== undefined);

  Handlebars.registerHelper("cprIsEmpty", (object) => {
    if (object === null || object === undefined) return true;
    if (typeof object === "object") {
      if (Array.isArray(object)) return object.length === 0;
      if (object instanceof Set || object instanceof Map)
        return object.size === 0;
      return Object.keys(object).length === 0;
    }
    return false;
  });

  Handlebars.registerHelper("cprSizeOf", (object) => {
    if (object === null || object === undefined) return 0;
    switch (typeof object) {
      case "object": {
        if (Array.isArray(object)) return object.length;
        if (typeof object.size === "number") return object.size;
        return Object.keys(object).length;
      }
      case "string":
        return object.length;
      case "number":
        return object;
      default:
        return 0;
    }
  });

  Handlebars.registerHelper("cprIsNumber", (value) => {
    if (typeof value === "number") return Number.isFinite(value);
    if (typeof value === "string") {
      const trimmed = value.trim();
      return trimmed !== "" && Number.isFinite(Number(trimmed));
    }
    return false;
  });

  Handlebars.registerHelper("cprNumberFormat", (value, options) => {
    const hash = options?.hash ?? {};
    const dl = hash.decimalLength || 0;
    const ts = hash.thousandsSep || ",";
    const ds = hash.decimalSep || ".";
    const val = Number.parseFloat(value);
    if (!Number.isFinite(val)) return String(value ?? "");
    const num = val.toFixed(Math.max(0, Math.floor(dl)));
    const formatted = ds ? num.replace(".", ds) : num;
    return formatted.replace(
      dl > 0 ? NUMBER_FORMAT_RE_DEC : NUMBER_FORMAT_RE_INT,
      `$&${ts}`,
    );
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

  Handlebars.registerHelper("cprGeneratePartial", (arg1, arg2) =>
    String(arg1 ?? "").replace("VAR", arg2),
  );

  Handlebars.registerHelper("cprSort", (arr, property) => {
    if (!arr || typeof arr !== "object") return [];
    const array = Array.isArray(arr) ? [...arr] : Object.values(arr);
    const hasProp = typeof property === "string" && property.length > 0;
    const isDotted = hasProp && property.includes(".");
    const readVal = (obj) => {
      if (!hasProp) return obj;
      return isDotted ? foundry.utils.getProperty(obj, property) : obj?.[property];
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

  Handlebars.registerHelper("cprMath", (...args) => {
    const mathFunction = args[0];
    let mathArgs = args.slice(1, -1);
    if (Array.isArray(mathArgs[0])) {
      [mathArgs] = mathArgs;
    }
    mathArgs = mathArgs.map(Number);

    if (typeof Math[mathFunction] === "function") {
      return Math[mathFunction](...mathArgs);
    }
    switch (mathFunction) {
      case "sum":
        return mathArgs.reduce((a, b) => a + b, 0);
      case "subtract": {
        const [minuend = 0, ...rest] = mathArgs;
        return minuend - rest.reduce((a, b) => a + b, 0);
      }
      case "product":
        return mathArgs.reduce((a, b) => a * b, 1);
      default:
        LOGGER.error(`!ERR: Not a Math function: ${mathFunction}`);
        return "null";
    }
  });

  Handlebars.registerHelper("cprToArray", (string, delimiter) =>
    typeof string === "string" ? string.split(delimiter) : [],
  );

  Handlebars.registerHelper("cprArrayToSelectOptions", (array) =>
    Array.isArray(array) ? array.map((dv) => ({ value: dv, label: dv })) : [],
  );

  Handlebars.registerHelper(
    "cprSheetContentFilter",
    (filterValue, applyToText) => {
      if (filterValue === undefined || filterValue === null || filterValue === "") {
        return true;
      }
      return String(applyToText ?? "")
        .toLowerCase()
        .includes(String(filterValue).toLowerCase());
    },
  );
}
