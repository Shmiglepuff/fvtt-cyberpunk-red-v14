import CPR from "../../../system/config.js";

/**
 * Filter state factory and active common-filter definitions for
 * CPRDocumentBrowser.
 */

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
