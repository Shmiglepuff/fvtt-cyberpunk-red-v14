import LOGGER from "../../utils/cpr-logger.js";

/**
 * Handlebars helpers for comparisons, type/emptiness checks, numeric
 * formatting, math operations, and string matching.
 */

const NUMBER_FORMAT_RE_INT = /\d(?=(\d{3})+$)/g;
const NUMBER_FORMAT_RE_DEC = /\d(?=(\d{3})+\D)/g;

export default function registerComparisonMathHelpers() {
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

  Handlebars.registerHelper("cprGeneratePartial", (arg1, arg2) =>
    String(arg1 ?? "").replace("VAR", arg2),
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

  Handlebars.registerHelper("cprPercent", (value, max) => {
    const numVal = Number(value);
    const numMax = Number(max);
    if (!Number.isFinite(numVal) || !Number.isFinite(numMax) || numMax <= 0) {
      return 0;
    }
    return Math.max(0, Math.min(100, Math.round((numVal / numMax) * 100)));
  });

  Handlebars.registerHelper(
    "cprSheetContentFilter",
    (filterValue, applyToText) => {
      if (
        filterValue === undefined ||
        filterValue === null ||
        filterValue === ""
      ) {
        return true;
      }
      return String(applyToText ?? "")
        .toLowerCase()
        .includes(String(filterValue).toLowerCase());
    },
  );
}
