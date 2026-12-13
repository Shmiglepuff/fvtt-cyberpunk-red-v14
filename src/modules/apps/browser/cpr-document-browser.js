import CPR from "../../system/config.js";
import SystemUtils from "../../utils/cpr-systemUtils.js";
import CPRBrowserIndex from "./cpr-browser-index.js";
import CPRBrowserCompendiaSettings from "../settings/cpr-browser-compendia-settings.js";
import { formatMoney, isShopMode } from "./browser-formatting.js";
import {
  applyBrowserFilters,
  buildFilterContext,
  buildTypeBoxes,
  createEmptyFilterState,
} from "./browser-filters.js";
import {
  activateGlobalsListeners,
  activateSidebarListeners,
  clearSearchDebounce,
} from "./browser-sidebar-controls.js";
import {
  activateResultsListeners,
  cancelResultsRendering,
  toggleInstalledRow,
} from "./browser-results.js";
import {
  addItemToCart,
  adjustCartQuantity,
  executeCartPurchase,
  getOwnedCharacterActors,
  PURCHASE_LOG_WINDOW,
  removeCartLine,
  resolveCartActor,
} from "./browser-cart.js";

const { ApplicationV2, HandlebarsApplicationMixin } = foundry.applications.api;

/**
 * Document Browser (Items & GM-only Actors) with modular filter, sidebar,
 * scroll-paginated results, and player shopping-cart blocks.
 *
 * @extends {ApplicationV2}
 */
export default class CPRDocumentBrowser extends HandlebarsApplicationMixin(
  ApplicationV2,
) {
  /** Number of result rows rendered per scroll-triggered batch. */
  static BATCH_SIZE = 60;

  /** Base window width, and the delta added/removed when the cart column toggles. */
  static BASE_WIDTH = 1020;

  static CART_WIDTH = 260;

  static PURCHASE_LOG_WINDOW = PURCHASE_LOG_WINDOW;

  /**
   * @param {object} [options]
   * @param {"actor"|"item"} [options.mode]
   */
  constructor(options = {}) {
    super(options);
    this.mode = CPRDocumentBrowser.#sanitizeMode(options.mode ?? "item");
    this.filterState = createEmptyFilterState();

    this.cart = [];
    this.cartActorId = game.user.character?.id ?? null;
    this._hadCart = false;
    this._purchasing = false;

    this.expandedGroups = new Set();

    // Progressive / scroll-triggered render state.
    this._results = [];
    this._rendered = 0;
    this._loadHandle = null;
    this._scrollObserver = null;
    this._scrollSentinel = null;
    this._renderGeneration = 0;
    this._isLoadingBatch = false;
    this._searchTimer = null;
    this._collapsedGroups = new Set();
  }

  /** @returns {Actor|null} */
  get cartActor() {
    return resolveCartActor(this.cartActorId);
  }

  /** @inheritDoc */
  static DEFAULT_OPTIONS = {
    id: "cpr-document-browser",
    classes: ["cpr", "cpr-document-browser"],
    tag: "div",
    position: { width: 1020, height: 920 },
    window: {
      icon: "fa-solid fa-magnifying-glass",
      title: "CPR.browser.title",
      resizable: true,
    },
    actions: {
      clearFilters: CPRDocumentBrowser.clearFilters,
      refreshIndex: CPRDocumentBrowser.refreshIndex,
      openCompendiaSettings: CPRDocumentBrowser.openCompendiaSettings,
      openDocument: CPRDocumentBrowser.openDocument,
      toggleInstalled: CPRDocumentBrowser.toggleInstalled,
      addToCart: CPRDocumentBrowser.addToCart,
      adjustCartItem: CPRDocumentBrowser.adjustCartItem,
      removeFromCart: CPRDocumentBrowser.removeFromCart,
      purchaseCart: CPRDocumentBrowser.purchaseCart,
    },
  };

  /** @inheritDoc */
  static PARTS = {
    globals: {
      template: `systems/${CPR.systemId}/templates/apps/browser/cpr-browser-globals.hbs`,
    },
    sidebar: {
      template: `systems/${CPR.systemId}/templates/apps/browser/cpr-browser-sidebar.hbs`,
    },
    results: {
      template: `systems/${CPR.systemId}/templates/apps/browser/cpr-browser-results.hbs`,
      scrollable: [".cpr-browser-results-list"],
    },
    cart: {
      template: `systems/${CPR.systemId}/templates/apps/browser/cpr-browser-cart.hbs`,
      scrollable: [".cpr-browser-cart-list"],
    },
  };

  /** @override */
  get title() {
    return `${game.system.title}: ${SystemUtils.Localize(
      this.options.window.title,
    )}`;
  }

  static #sanitizeMode(mode) {
    if (mode === "actor" && !game.user.isGM) return "item";
    return ["actor", "item"].includes(mode) ? mode : "item";
  }

  #isItemContext() {
    return this.mode !== "actor";
  }

  async #getModeEntries() {
    if (this.mode === "actor") {
      return game.user.isGM ? CPRBrowserIndex.getEntries("Actor") : [];
    }
    return CPRBrowserIndex.getEntries("Item");
  }

  /** @inheritDoc */
  async _prepareContext(options) {
    const context = await super._prepareContext(options);
    const isItemContext = this.#isItemContext();
    context.isGM = game.user.isGM;
    context.mode = this.mode;
    context.name = this.filterState.name;
    context.isItemContext = isItemContext;
    context.priceMin = this.filterState.price.min;
    context.priceMax = this.filterState.price.max;
    context.priceCategoryOp = this.filterState.priceCategory.op;
    context.priceCategoryValue = this.filterState.priceCategory.value;
    context.priceCategoryOps = {
      any: "CPR.browser.compare.any",
      lte: "CPR.browser.compare.atMost",
      eq: "CPR.browser.compare.equals",
      gte: "CPR.browser.compare.atLeast",
    };
    context.priceCategories = CPR.itemPriceCategory;
    context.quality = this.filterState.quality;
    context.sourceScope = this.filterState.sourceScope;
    context.sourceScopeOptions = {
      any: "CPR.browser.compare.any",
      world: "CPR.browser.source.world",
      compendium: "CPR.browser.source.compendium",
    };
    context.itemQuality = CPR.itemQuality;

    context.isShop = isShopMode();
    context.cart = this.cart.map((item) => ({
      ...item,
      categoryLabel: CPR.itemPriceCategory[item.priceCategory] ?? "",
      lineTotalLabel: formatMoney(item.price * item.quantity),
    }));
    const cartTotal = this.cart.reduce(
      (sum, item) => sum + item.price * item.quantity,
      0,
    );
    context.cartTotalLabel = formatMoney(cartTotal);
    context.cartActors = getOwnedCharacterActors();
    context.hasCartActors = Object.keys(context.cartActors).length > 0;
    context.cartActorId = this.cartActor?.id ?? "";

    const parts = options.parts ?? Object.keys(CPRDocumentBrowser.PARTS);
    const needsEntries = parts.includes("sidebar") || parts.includes("results");
    const entries = needsEntries ? await this.#getModeEntries() : [];

    context.typeBoxes = parts.includes("sidebar")
      ? buildTypeBoxes(this.mode, this.filterState, this.expandedGroups)
      : [];

    if (parts.includes("sidebar")) {
      context.filters = buildFilterContext(
        isItemContext,
        this.filterState,
        this.expandedGroups,
        entries,
      );
    }
    if (parts.includes("results")) {
      const results = applyBrowserFilters(
        entries,
        this.filterState,
        isItemContext,
      );
      this._results = results;
      this._rendered = 0;
      context.resultTotal = results.length;
      context.shown = 0;
      context.loading = results.length > 0;
    }
    return context;
  }

  /** @inheritDoc */
  _onFirstRender(context, options) {
    super._onFirstRender(context, options);
    this.element.addEventListener("keydown", (event) => {
      if (event.key !== "Enter" && event.key !== " ") return;
      const tag = event.target?.tagName;
      if (tag === "INPUT" || tag === "SELECT" || tag === "TEXTAREA") return;
      const action = event.target.closest("[data-action]");
      if (!action || action.tagName === "BUTTON") return;
      event.preventDefault();
      action.click();
    });
  }

  /** @inheritDoc */
  _onRender(context, options) {
    super._onRender(context, options);

    // Adjust width by +/- CART_WIDTH only when the cart column actually toggles,
    // preserving any manual resize the user performed.
    const hasCart = this.cart.length > 0;
    this.element.classList.toggle("cpr-browser-has-cart", hasCart);
    if (hasCart !== this._hadCart) {
      this._hadCart = hasCart;
      const currentWidth = this.position.width ?? CPRDocumentBrowser.BASE_WIDTH;
      const nextWidth = hasCart
        ? currentWidth + CPRDocumentBrowser.CART_WIDTH
        : Math.max(
            CPRDocumentBrowser.BASE_WIDTH,
            currentWidth - CPRDocumentBrowser.CART_WIDTH,
          );
      this.setPosition({ width: nextWidth });
    }

    const parts = options.parts ?? Object.keys(CPRDocumentBrowser.PARTS);
    if (parts.includes("globals")) activateGlobalsListeners(this);
    if (parts.includes("sidebar")) activateSidebarListeners(this);
    if (parts.includes("results")) activateResultsListeners(this);
    if (parts.includes("cart")) {
      this.element
        .querySelector(".cpr-browser-cart-actor-select")
        ?.addEventListener("change", (event) => {
          this.cartActorId = event.target.value || null;
          this.render({ parts: ["cart"] });
        });
    }
  }

  /** @inheritDoc */
  _onClose(options) {
    clearSearchDebounce(this);
    cancelResultsRendering(this);
    super._onClose(options);
  }

  /** @this {CPRDocumentBrowser} */
  static clearFilters() {
    clearSearchDebounce(this);
    this.filterState = createEmptyFilterState();
    this.render({ parts: ["globals", "sidebar", "results"] });
  }

  /** @this {CPRDocumentBrowser} */
  static async refreshIndex() {
    await CPRBrowserIndex.rebuild();
    this.render({ parts: ["sidebar", "results"] });
  }

  /** @this {CPRDocumentBrowser} */
  static openCompendiaSettings() {
    new CPRBrowserCompendiaSettings().render({ force: true });
  }

  /** @this {CPRDocumentBrowser} */
  static async openDocument(event, target) {
    const row = target.closest("[data-uuid]");
    if (!row) return;
    const document = await fromUuid(row.dataset.uuid);
    document?.sheet?.render({ force: true });
  }

  /** @this {CPRDocumentBrowser} */
  static async toggleInstalled(event, target) {
    await toggleInstalledRow(this, target);
  }

  /** @this {CPRDocumentBrowser} */
  static addToCart(event, target) {
    addItemToCart(this, target);
  }

  /** @this {CPRDocumentBrowser} */
  static adjustCartItem(event, target) {
    adjustCartQuantity(this, target);
  }

  /** @this {CPRDocumentBrowser} */
  static removeFromCart(event, target) {
    removeCartLine(this, target);
  }

  /** @this {CPRDocumentBrowser} */
  static async purchaseCart() {
    await executeCartPurchase(this);
  }
}
