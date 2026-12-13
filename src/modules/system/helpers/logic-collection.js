import registerComparisonMathHelpers from "./comparison-math-helpers.js";
import registerCollectionHelpers from "./collection-helpers.js";

/**
 * Registers logic, math, formatting, and collection Handlebars helpers.
 * Implementations are split into `comparison-math-helpers.js` and
 * `collection-helpers.js`.
 */
export default function registerLogicCollectionHelpers() {
  registerComparisonMathHelpers();
  registerCollectionHelpers();
}
