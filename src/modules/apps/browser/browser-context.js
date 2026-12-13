import CPR from "../../system/config.js";
import { formatMoney, isShopMode } from "./browser-formatting.js";
import {
  applyBrowserFilters,
  buildFilterContext,
  buildTypeBoxes,
} from "./browser-filters.js";
import { getOwnedCharacterActors } from "./browser-cart.js";

/**
 * View-model context preparation for CPRDocumentBrowser._prepareContext.
 */

const PRICE_CATEGORY_OPS = Object.freeze({
  any: "CPR.browser.compare.any",
  lte: "CPR.browser.compare.atMost",
  eq: "CPR.browser.compare.equals",
  gte: "CPR.browser.compare.atLeast",
});

const SOURCE_SCOPE_OPTIONS = Object.freeze({
  any: "CPR.browser.compare.any",
  world: "CPR.browser.source.world",
  compendium: "CPR.browser.source.compendium",
});

export async function prepareBrowserContext(
  browser,
  context,
  { parts, isItemContext, getEntries },
) {
  context.isGM = game.user.isGM;
  context.mode = browser.mode;
  context.name = browser.filterState.name;
  context.isItemContext = isItemContext;
  context.priceMin = browser.filterState.price.min;
  context.priceMax = browser.filterState.price.max;
  context.priceCategoryOp = browser.filterState.priceCategory.op;
  context.priceCategoryValue = browser.filterState.priceCategory.value;
  context.priceCategoryOps = PRICE_CATEGORY_OPS;
  context.priceCategories = CPR.itemPriceCategory;
  context.quality = browser.filterState.quality;
  context.sourceScope = browser.filterState.sourceScope;
  context.sourceScopeOptions = SOURCE_SCOPE_OPTIONS;
  context.itemQuality = CPR.itemQuality;

  context.isShop = isShopMode();
  context.cart = browser.cart.map((item) => ({
    ...item,
    categoryLabel: CPR.itemPriceCategory[item.priceCategory] ?? "",
    lineTotalLabel: formatMoney(item.price * item.quantity),
  }));
  const cartTotal = browser.cart.reduce(
    (sum, item) => sum + item.price * item.quantity,
    0,
  );
  context.cartTotalLabel = formatMoney(cartTotal);
  context.cartActors = getOwnedCharacterActors();
  context.hasCartActors = Object.keys(context.cartActors).length > 0;
  context.cartActorId = browser.cartActor?.id ?? "";

  const needsEntries = parts.includes("sidebar") || parts.includes("results");
  const entries = needsEntries ? await getEntries() : [];

  context.typeBoxes = parts.includes("sidebar")
    ? buildTypeBoxes(browser.mode, browser.filterState, browser.expandedGroups)
    : [];

  if (parts.includes("sidebar")) {
    context.filters = buildFilterContext(
      isItemContext,
      browser.filterState,
      browser.expandedGroups,
      entries,
    );
  }
  if (parts.includes("results")) {
    const results = applyBrowserFilters(
      entries,
      browser.filterState,
      isItemContext,
    );
    browser._results = results;
    browser._rendered = 0;
    context.resultTotal = results.length;
    context.shown = 0;
    context.loading = results.length > 0;
  }

  return context;
}
