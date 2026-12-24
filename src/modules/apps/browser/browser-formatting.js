import CPR from "../../system/config.js";
import SystemUtils from "../../utils/cpr-systemUtils.js";
import browserStatChips from "./cpr-browser-chips.js";
import { buildItemBreadcrumb } from "../../item/item-chips.js";

/**
 * Shared formatting and row-mapping helpers for CPRDocumentBrowser.
 */

export function isShopMode() {
  return !game.user.isGM;
}

export function formatBrowserNumber(value) {
  return Handlebars.helpers.cprNumberFormat(value, { hash: {} });
}

export function formatMoney(value) {
  return SystemUtils.Format("CPR.browser.price.amount", {
    amount: formatBrowserNumber(value),
  });
}

export function qtySuffix(quantity) {
  return quantity > 1 ? ` ×${quantity}` : "";
}

export function sourceKind(entry) {
  return entry.source === "world" ? "world" : "compendium";
}

export function sourceKindLabel(entry) {
  return SystemUtils.Localize(
    sourceKind(entry) === "world"
      ? "CPR.browser.source.world"
      : "CPR.browser.source.compendium",
  );
}

export function sourceDisplay(entry) {
  const sources = foundry.utils.getProperty(entry, "system.sources");
  const { source, sourceTooltip } = SystemUtils.FormatSourceDisplay(sources);
  const originLabel = sourceKindLabel(entry);
  return {
    source: source ? `${originLabel} / ${source}` : originLabel,
    sourceTooltip,
  };
}

export function entryTypeLabel(entry) {
  if (entry.docClass === "Actor") {
    return SystemUtils.Localize(`TYPES.Actor.${entry.type}`);
  }
  return SystemUtils.Localize(
    CPR.objectTypes[entry.type] ?? `TYPES.Item.${entry.type}`,
  );
}

/**
 * Map a normalized index entry to the lightweight view-model consumed by
 * `cpr-browser-entry.hbs`.
 *
 * @param {object} entry
 * @returns {object}
 */
export function toResultRow(entry) {
  const market = foundry.utils.getProperty(entry, "system.price.market");
  const isItem = entry.docClass === "Item";
  const hasInstalled =
    foundry.utils.getProperty(entry, "system.installedItems.list")?.length > 0;
  const shop = isShopMode();
  return {
    uuid: entry.uuid,
    name: entry.name,
    img: entry.img,
    docClass: entry.docClass,
    type: entry.type,
    typeLabel: entryTypeLabel(entry),
    sourceLabel: sourceKindLabel(entry),
    breadcrumb: isItem
      ? buildItemBreadcrumb(entry, { includeType: true }).map(
          (label, index) => ({
            label,
            opacity: Math.max(0, 1 - 0.15 * index),
          }),
        )
      : [],
    wikiType: null,
    editImg: false,
    statusUpgraded: hasInstalled,
    statusInstalled: false,
    chips: isItem ? browserStatChips(entry) : [],
    ...sourceDisplay(entry),
    hasInstalled,
    draggable: !shop,
    hasPrice: typeof market === "number",
    priceLabel: typeof market === "number" ? formatMoney(market) : "",
    priceCategoryLabel: entry.priceCategory
      ? (CPR.itemPriceCategory[entry.priceCategory] ?? "")
      : "",
    canBuy:
      shop && isItem && entry.type !== "clothing" && typeof market === "number",
  };
}
