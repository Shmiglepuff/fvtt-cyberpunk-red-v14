import { citySettings } from "../../../../modules/night-city/registry.js";
import { DETAIL_VIEWS, DISTRICT_VIEWS, STREET_VIEWS } from "../data/views.js";
import { MapHud, tr } from "./map-hud.js";
import { BLOCK_VIEWS, FOOT_VIEWS } from "../data/views.js";
import { toolsHTML, toggleLayer, syncButtons, updateMood, moods } from "./guide.js";
import {Atlas} from "./atlas-ui.js";
import { Operation } from "./operation.js";
import { boutiqueAt, tagline } from "../data/boutiques.js";
import { matchesPlace } from "../state/map-data.js";
import { MODES, modePalette } from "../engine/presentation.js";
/**
 * Full-screen frameless WebGL2 3D Night City overlay.
 * 98% pure interactive 3D cityscape with ultra-minimal translucent corner HUD
 * controls, guaranteed CSS loading, capture-phase Escape close, and fail-safe cleanup.
 */

import {
  DEFAULT_MAP_IMAGE,
  OVERVIEW_IMAGE,
  MAP_ASSET_VERSION,
  MODULE_ID,
  SETTINGS_KEYS,
  TACTICAL_MAP_IMAGE,
} from "../data/constants.js";
import { getCategory, PIN_CATEGORIES } from "../data/categories.js";
import { NightCity3DEngine } from "../engine/night-city-3d-engine.js";
import { getCp2077CategoryStyle, getPinLodTier, resolveCp2077IconColor } from "../engine/pins-3d.js";
import {
  canUserCreatePin,
  canUserModifyPin,
  getStoredPins,
  getVisiblePins,
  mergeMissingStarterPins,
  resolveLang,
  saveAllPinsAsGM,
} from "../state/pin-store.js";
import {
  DEFAULT_DISTRICT_PALETTE,
  DISTRICT_PALETTE_ORDER,
  DISTRICT_PALETTE_PRESETS,
  getStoredDistrictPalette,
  normalizeDistrictPalette,
  saveDistrictPalette,
} from "../state/district-palettes.js";
import { broadcastPing, deletePin, onMapPing, savePin } from "../state/socket-sync.js";
import { confirmDeletePin, openLinkedDocument, showPinDialog } from "./pin-dialogs.js";

/**
 * Ensure the module stylesheet is present in `<head>` even if Foundry cached an
 * older `module.json` manifest across a hot reload without a server restart.
 */
function ensureStylesheetLoaded() {
  const id = "cpr-ncm-runtime-css";
  if (document.getElementById(id)) return;
  const href = `systems/cyberpunk-red-core/night-city/${MODULE_ID}/styles/night-city-map.css?v=${MAP_ASSET_VERSION}`;
  const alreadyLinked = [...document.styleSheets].some((sheet) => sheet.href?.includes("night-city-map.css"));
  if (alreadyLinked) return;
  const link = document.createElement("link");
  link.id = id;
  link.rel = "stylesheet";
  link.href = href;
  document.head.appendChild(link);
}

/**
 * Check whether an open Foundry DialogV2 modal is currently rendered above the map.
 */
function hasOpenDialog() {
  if (document.querySelector("dialog[open]")) return true;
  const instances = globalThis.foundry?.applications?.instances;
  if (!instances) return false;
  for (const app of instances.values()) {
    if (app?.rendered && app.element?.classList?.contains("dialog")) {
      return true;
    }
  }
  return false;
}

/**
 * Render a miniature 1:1 SVG matching the exact 3D map icon silhouette for a category.
 *
 * @param {string} categoryId
 * @returns {string}
 */
function renderCategoryGlyphSvg(categoryId) {
  const paths = {
    ripperdoc: '<path d="M12 4v16M4 12h16" stroke="currentColor" stroke-width="3.2" stroke-linecap="round"/>',
    fixer:
      '<polygon points="12,2.5 14.8,9.2 21.5,12 14.8,14.8 12,21.5 9.2,14.8 2.5,12 9.2,9.2" fill="currentColor"/>',
    gig: '<polygon points="10.2,4.5 13.8,4.5 13.1,14 10.9,14" fill="currentColor"/><circle cx="12" cy="18.2" r="2" fill="currentColor"/>',
    club: '<path d="M4.5 5.5h15L12 13zM12 13v6.5M8 19.5h8" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linejoin="round" stroke-linecap="round"/><path d="M14 8.5l4-5" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>',
    corp: '<path d="M8 20.5V8.5L12 4l4 4.5v12zM4.5 20.5v-8L8 10.5M19.5 20.5v-8L16 10.5M12 5v15.5" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round"/>',
    gang: '<path d="M6.5 13.5a5.8 5.8 0 1 1 11 0l-1.5 2.5v3.5h-8V16z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/><circle cx="9.8" cy="11.2" r="1.4" fill="currentColor"/><circle cx="14.2" cy="11.2" r="1.4" fill="currentColor"/>',
    safehouse:
      '<path d="M4 11.5L12 4.5l8 7M6.5 10v9.5h11V10" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linejoin="round" stroke-linecap="round"/><rect x="10.2" y="13.5" width="3.6" height="6" fill="currentColor"/>',
    vendor:
      '<polygon points="12,3.5 19.5,7.8 19.5,16.2 12,20.5 4.5,16.2 4.5,7.8" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/><path d="M4.5 7.8L12 12l7.5-4.2M12 12v8.5" fill="none" stroke="currentColor" stroke-width="1.8"/>',
    transit:
      '<path d="M6 11.5l6-6 6 6M6 16.5l6-6 6 6M7 20h10" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>',
    landmark:
      '<polygon points="12,3 15,9 21,12 15,15 12,21 9,15 3,12 9,9" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round"/><circle cx="12" cy="12" r="1.6" fill="currentColor"/>',
    note: '<circle cx="12" cy="12" r="5.5" fill="none" stroke="currentColor" stroke-width="2.1"/><circle cx="12" cy="12" r="1.8" fill="currentColor"/>',
  };
  return `<svg class="ncm3d-glyph-svg" viewBox="0 0 24 24" aria-hidden="true">${paths[categoryId] ?? paths.note}</svg>`;
}

/**
 * Singleton full-screen 3D Night City overlay controller.
 */
class NightCity3DOverlay {
  constructor() {
    this.isOpen = false;
    this.rootEl = null;
    this.engine = null;
    this.selectedPinId = null;
    this.movingPinId = null;
    this.isTopView = false;
    this.mapStyle = "diorama";
    this.sidebarOpen = false;
    this.locked = false;
    this.showIcons = true;
    this.operation = new Operation(this);
    this.paletteOpen = false;
    this.districtPalette = { ...DEFAULT_DISTRICT_PALETTE };
    this.searchQuery = "";
    this.enabledCategories = new Set(PIN_CATEGORIES.map((c) => c.id));
    this.onlyKeyPins = false;
    this._pingUnsub = null;
    this._keyHandler = null;
  }

  /**
   * Open the 3D Night City Map overlay (or focus a specific pin).
   *
   * @param {{ focusPinId?: string }} [options]
   */
  showDay(day) {
    if(!this.isOpen||!this.atlas)return;
    if(this.atlas.schedule.editor||this.atlas.draft){
      ui.notifications.info(resolveLang()==="ru"?"Сначала завершите редактирование":"Finish editing first");
      return;
    }
    this.operation.open=false;
    this.operation.refresh();
    this.paletteOpen=false;
    this.#renderPalettePopover();
    if(this.atlas.tab!=="date")this.engine?.setPlaceMode(false);
    this.atlas.tab="date";
    this.atlas.schedule.focus(day);
    this.atlas.render();
  }

  open(options = {}) {
    if (this.isOpen && this.rootEl?.isConnected) {
      if (options.focusPinId) this.focusPin(options.focusPinId);
      return;
    }

    // Clean any stale DOM from a prior abnormal termination
    this.close();
    ensureStylesheetLoaded();

    this.isOpen = true;
    this.activeDistrict = null;
    this.selectedPinId = null;
    this.movingPinId = null;
    this.isTopView = false;

    // Register Escape in capture phase BEFORE mounting WebGL so nothing can trap the user
    this._keyHandler = (event) => {
      if (
        event.code === "Slash" &&
        !event.target?.closest?.("input,textarea,select,dialog") &&
        !hasOpenDialog()
      ) {
        event.preventDefault();
        this.sidebarOpen = true;
        this.#renderSidebar(true);
        return;
      }
      if (event.key !== "Escape") return;
      if (hasOpenDialog()) return;

      event.preventDefault();
      event.stopPropagation();
      event.stopImmediatePropagation();

      if (this.atlas?.busy || this.atlas?.escape()) return;
      if (this.operation.tool) {
        this.operation.stop();
        return;
      }
      if (this.operation.open && this.mode === "agent") {
        this.operation.open = false;
        this.operation.refresh();
        return;
      }
      if (this.hud?.trip || this.hud?.metro || this.movingPinId || this.engine?.placeMode) {
        this.#clearPlacementModes();
        return;
      }
      if (this.paletteOpen) {
        this.paletteOpen = false;
        this.#renderPalettePopover();
        return;
      }
      if (document.activeElement?.matches?.("[data-ncm-search-input]") && this.searchQuery) {
        this.searchQuery = "";
        document.activeElement.value = "";
        this.refreshPins();
        return;
      }
      if (this.sidebarOpen) {
        this.sidebarOpen = false;
        this.#renderSidebar();
        return;
      }
      if (this.selectedPinId) {
        this.selectedPinId = null;
        this.#renderSelectedCard();
        this.refreshPins();
        return;
      }
      this.close();
    };
    window.addEventListener("keydown", this._keyHandler, { capture: true });

    try {
      this.districtPalette = getStoredDistrictPalette();
      const saved = citySettings.get(MODULE_ID, SETTINGS_KEYS.MODE);
      this.mode = MODES.includes(saved) ? saved : "agent";
      this.enabledCategories = new Set(PIN_CATEGORIES.map((c) => c.id));
      this.onlyKeyPins = false;
      this.mapStyle = "diorama";
      this.sidebarOpen = false;
      this.paletteOpen = false;
      this.showIcons = true;
      this.searchQuery = "";
      this.operation.tool = null;
      this.operation.open = false;
      if (!game.user.isGM) this.operation.draft = null;
      this.#mountDom();
      this.hud = new MapHud(this.rootEl, resolveLang());
      this.#mountEngine();
      this.atlas=new Atlas(this,()=>this.#clearPlacementModes());
      this.#syncMode();
      this.refreshPlan();
      document.fonts.ready.then(() => this.engine?.wake());
      this.refreshPins();
    } catch (error) {
      console.error("[cpr-night-city-map] Failed to initialize 3D map:", error);
      ui.notifications?.error(`Night City 3D Map error: ${error?.message ?? error}`);
      this.close();
      return;
    }

    this._pingUnsub = onMapPing((ping) => {
      this.engine?.spawnPing(ping);
      if (ping.focus) {
        this.engine?.flyToPixel(ping.x, ping.y, 44);
      }
    });

    if (options.focusPinId) {
      this.focusPin(options.focusPinId);
    }

    Hooks.callAll("cprNcmSyncTopBar");
  }

  /**
   * Detach the UI. Keep one paused scene briefly for fast map toggles.
   */
  close() {
    this.isOpen = false;
    this.rootEl?.querySelector("dialog.ncm-shop")?.close();
    this.selectedPinId = null;
    this.movingPinId = null;

    if (this._keyHandler) {
      window.removeEventListener("keydown", this._keyHandler, { capture: true });
      this._keyHandler = null;
    }

    try {
      this._pingUnsub?.();
    } catch {
      // ignore
    }
    this._pingUnsub = null;

    try {
      const engine = this.engine;
      if (engine?.suspend()) {
        this.#discardWarmScene();
        this._warm = { engine, key: this._sceneKey, expires: performance.now() + 45000 };
        this._expiry = window.setTimeout(() => this.#discardWarmScene(), 45000);
      } else engine?.dispose();
    } catch (error) {
      console.warn("[cpr-night-city-map] WebGL dispose warning:", error);
    }
    this.engine = null;

    this.atlas?.dispose();this.atlas=null;
    this.hud = null;
    this.rootEl?.remove();
    this.rootEl = null;

    // Belt-and-suspenders: remove any orphaned overlay element
    for (const orphan of document.querySelectorAll(".ncm3d-overlay")) {
      orphan.remove();
    }

    try {
      Hooks.callAll("cprNcmSyncTopBar");
    } catch {
      // ignore outside Foundry
    }
  }

  toggle() {
    if (this.isOpen && this.rootEl?.isConnected) {
      this.close();
    } else {
      this.open();
    }
  }

  /**
   * Fly camera smoothly down into 3D close-up on a specific pin.
   *
   * @param {string} pinId
   */
  focusPin(pinId) {
    const pin = getVisiblePins().find((p) => p.id === pinId);
    if (!pin) return;
    this.activeDistrict = null;
    this.selectedPinId = pin.id;
    this.sidebarOpen = false;
    this.showIcons = true;
    this.#clearPlacementModes();
    this.engine?.frame(pin);
    this.#syncMode();
    this.refreshPins();
  }

  /**
   * Return visible pins matching the active category checkboxes, key-only toggle & search query.
   */
  #getFilteredPins(visible = getVisiblePins()) {
    const query = this.searchQuery.trim().toLowerCase();
    return visible.filter((pin) => {
      if (!this.enabledCategories.has(pin.category)) {
        return false;
      }
      if (this.onlyKeyPins && getPinLodTier(pin) !== 1) {
        return false;
      }
      if (!query) return true;
      return matchesPlace(pin, query);
    });
  }

  /**
   * Live-sync district colors when Foundry world settings update (e.g. GM changes palette).
   */
  refreshDistrictPalette() {
    this.districtPalette = getStoredDistrictPalette();
    this.engine?.setDistrictPalette?.(this.districtPalette);
    if (this.paletteOpen) this.#renderPalettePopover();
  }

  /**
   * Sync 3D beacons, active card & left filter sidebar whenever filters or settings change.
   */
  refreshPins() {
    if (!this.isOpen || !this.engine) return;
    const allVisible = getVisiblePins();
    const filtered = this.#getFilteredPins(allVisible);
    const store = this.rootEl?.querySelector("dialog.ncm-shop");
    if (store && !allVisible.some(p=>p.id===store.dataset.shop && boutiqueAt(p))) store.close();
    if (this.selectedPinId && !allVisible.some((p) => p.id === this.selectedPinId)) {
      this.selectedPinId = null;
    }
    const allCategoriesEnabled = this.enabledCategories.size === PIN_CATEGORIES.length;
    const hasActiveFilter = !allCategoriesEnabled || this.onlyKeyPins || Boolean(this.searchQuery.trim());
    const selected = allVisible.find((p) => p.id === this.selectedPinId);
    this.hud?.setPins(filtered, selected);
    this.engine.setPins(
      selected && !filtered.some((p) => p.id === selected.id) ? [...filtered, selected] : filtered,
      this.selectedPinId,
      hasActiveFilter,
    );
    this.#quick(allVisible);
    this.#renderSelectedCard();
    this.#renderSidebar();
    const badge = this.rootEl?.querySelector("[data-ncm-pin-count]");
    if (badge) badge.textContent = String(filtered.length);
  }

  refreshMood() {
    updateMood(this);
  }
  refreshPlan() {
    if (this.isOpen && this.hud) this.operation.refresh();
  }
  #quick(visible) {
    const el = this.rootEl?.querySelector("[data-quick]");
    if (!el) return;
    const esc = (v) => foundry.utils.escapeHTML(v);
    const lang = resolveLang(),
      ru = lang === "ru";
    const name = ru ? "Районы" : "Districts";
    const label = (d) => esc(d[lang] ?? d.en);
    const options = (list) => list.map((d) => `<option value="${d.id}">${label(d)}</option>`).join("");
    const current = [...DISTRICT_PALETTE_ORDER, ...DETAIL_VIEWS, ...STREET_VIEWS].find(
      (d) => d.id === this.activeDistrict,
    );
    // Reset the select to its caption after each trip so a second choice
    // of the same view will reframe it after a manual orbit.
    el.innerHTML =
      `<select data-ncm-tours aria-label="${name}" title="${name}">
         <option disabled selected value="">${current ? label(current) : name}</option>
         <optgroup label="${name}">${options(DISTRICT_PALETTE_ORDER)}</optgroup>
         <optgroup label="${ru ? "На уровне улицы" : "At street level"}">${options(FOOT_VIEWS)}</optgroup>
         <optgroup label="${ru ? "Улицы и фасады" : "Street views"}">${options(STREET_VIEWS)}</optgroup>
         <optgroup label="${ru ? "Дома и дворы" : "Buildings and yards"}">${options(BLOCK_VIEWS)}</optgroup>
         <optgroup label="${ru ? "Крупным планом" : "Close-ups"}">${options(DETAIL_VIEWS.filter((v) => !v.id.startsWith("block-") && !v.id.startsWith("foot-")))}</optgroup>
       </select>` +
      toolsHTML(ru, game.user.isGM) +
      `<button type="button" data-ncm-act="reset">${esc(tr("city"))}</button>` +
      ["nc-afterlife", "nc-arasaka-tower", "nc-dogtown-stadium"]
        .map((id) => {
          const pin = visible.find((p) => p.id === id);
          return pin
            ? `<button type="button" data-ncm-act="flyPin" data-pin-id="${id}" aria-pressed="${this.selectedPinId === id}">${esc(pin.name.split(" (")[0].split(" — ")[0].replace("EBM Petrochem Stadium Market", "EBM Stadium"))}</button>`
            : "";
        })
        .join("");
    syncButtons(this);
    this.refreshMood();
  }
  #syncMode() {
    const e = this.engine,
      root = this.rootEl;
    if (!e || !root) return;
    root.dataset.mode = this.mode;
    e.pinsLayer.showIcons = this.showIcons;
    for (const b of root.querySelectorAll("[data-view]"))
      b.setAttribute("aria-pressed", b.dataset.view === this.mode);
    for (const [key, state] of [
      ["lock", this.locked],
      ["tags", this.showIcons],
    ]) {
      const b = root.querySelector('[data-ncm-act="' + key + '"]');
      b.setAttribute("aria-pressed", state);
      if (key === "lock")
        b.querySelector("i").className = state ? "fa-solid fa-lock" : "fa-solid fa-lock-open";
    }
    this.isTopView = e.cameraRig.polar < 0.1;
    root.querySelector("[data-ncm-angle-label]").textContent = this.isTopView ? "3D" : "2D";
    this.refreshPlan();
    e.wake();
  }
  #mountDom() {
    const esc = (k) => foundry.utils.escapeHTML(game.i18n.localize(k));
    const allowPlayers = Boolean(citySettings.get(MODULE_ID, SETTINGS_KEYS.ALLOW_PLAYER_PINS));
    const canCreate = canUserCreatePin(game.user, allowPlayers);

    const root = document.createElement("div");
    root.className = "ncm3d-overlay";
    // Critical inline fallback layout guarantees overlay & close button work even before stylesheet loads
    root.style.position = "fixed";
    root.style.inset = "0";
    root.style.zIndex = "95";
    root.style.background = "#04070e";
    root.style.overflow = "hidden";
    root.setAttribute("role", "dialog");
    root.setAttribute("aria-label", game.i18n.localize("CPR_NCM.controls.openMap"));

    root.innerHTML = `
      <div class="ncm3d-viewport" data-ncm3d-viewport style="position:absolute;inset:0;"></div>

      <canvas class="ncm-ink" data-ncm-ink aria-hidden="true"></canvas>
      <nav class="ncm-modes" aria-label="${esc("CPR_NCM.controls.openMap")}">
        ${["agent", "night", "classic"].map((v) => `<button type="button" data-ncm-act="mode" data-view="${v}">${esc("CPR_NCM.map." + v)}</button>`).join("")}
      </nav>
      <div class="ncm-quick" data-quick></div>
      <section data-operation hidden></section>
      <div class="ncm3d-hud-top-left" style="position:absolute;top:14px;left:16px;z-index:10;display:flex;align-items:center;gap:6px;">
        <span class="ncm-brand"><svg viewBox="0 0 65 40" fill="currentColor"><path d="M1 34 8 6h7l9 15 4-15h8l-7 28h-7L13 19 9 34zm32 0 7-28h24l-2 7H46l-4 14h16l-2 7zM48 17h15l-1 6H46z"/></svg><span>NIGHT CITY<small>2077</small></span></span>
        <button type="button" class="ncm3d-pill ncm3d-pill-icon ncm3d-sidebar-toggle ${this.sidebarOpen ? "is-active" : ""}" data-ncm-act="toggleSidebar" aria-expanded="${this.sidebarOpen ? "true" : "false"}" aria-controls="ncm3d-left-sidebar" aria-label="${esc("CPR_NCM.controls.sidebarHint")}" title="${esc("CPR_NCM.controls.sidebarHint")}">
          <i class="fa-solid fa-sliders" aria-hidden="true"></i>
        </button>
      </div>

      <aside id="ncm3d-left-sidebar" class="ncm3d-left-sidebar" data-ncm-sidebar aria-label="${esc("CPR_NCM.controls.sidebarTitle")}" ${this.sidebarOpen ? "" : "hidden"}>
        <div class="ncm3d-sidebar-search">
          <label for="ncm3d-search-input" class="ncm3d-sr-only">${esc("CPR_NCM.controls.searchHint")}</label>
          <input id="ncm3d-search-input" type="search" class="ncm3d-search-input" data-ncm-search-input value="${foundry.utils.escapeHTML(this.searchQuery)}" placeholder="${esc("CPR_NCM.controls.searchPlaceholder")}" autocomplete="off" />
        </div>
        <div class="ncm3d-sidebar-body" data-ncm-sidebar-body></div>
      </aside>

      <div class="ncm3d-hud-top-right" role="toolbar" aria-label="${esc("CPR_NCM.controls.openMap")}" style="position:absolute;top:14px;right:16px;z-index:10;display:flex;gap:6px;align-items:center;">
        <button type="button" class="ncm3d-pill ${this.sidebarOpen ? "is-active" : ""}" data-ncm-act="toggleSearch" title="${esc("CPR_NCM.controls.searchHint")}">
          <i class="fa-solid fa-magnifying-glass" aria-hidden="true"></i>
          <span data-ncm-pin-count>0</span>
        </button>
        <button type="button" class="ncm3d-pill nc-fashion" data-ncm-act="fashion" title="${esc("CPR_NCM.map.fashion")}" aria-label="${esc("CPR_NCM.map.fashion")}">
         <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round" width="18" height="18" aria-hidden="true"><path d="M8 3Q12 9 16 3L22 6L20 12L17 11V21H7V11L4 12L2 6Z"/></svg>
         <span>${esc("CPR_NCM.map.fashion")}</span>
        </button>
        ${
          canCreate
            ? `<button type="button" class="ncm3d-pill ncm3d-pill-accent" data-ncm-act="place">
                 <i class="fa-solid fa-location-dot" aria-hidden="true"></i>
                 <span>${esc("CPR_NCM.controls.addPin")}</span>
               </button>`
            : ""
        }
        <button type="button" class="ncm3d-pill ncm3d-pill-close" data-ncm-act="close" title="${esc("CPR_NCM.controls.closeHint")}">
          <i class="fa-solid fa-xmark" aria-hidden="true"></i><span>${esc("CPR_NCM.controls.close")}</span>
        </button>
      </div>
      <div class="ncm-tools">
        ${game.user.isGM ? `<button type="button" class="ncm3d-pill ncm3d-pill-icon" data-ncm-act="plan" data-step="plan" title="${esc("CPR_NCM.map.plan")}" aria-label="${esc("CPR_NCM.map.plan")}"><i class="fa-solid fa-pen" aria-hidden="true"></i></button>` : ""}
        ${[
          ["tags", "map-pin"],
          ["lock", "lock-open"],
        ]
          .map(
            ([a, i]) =>
              `<button type="button" class="ncm3d-pill ncm3d-pill-icon" data-ncm-act="${a}" title="${esc("CPR_NCM.map." + a)}" aria-label="${esc("CPR_NCM.map." + a)}"><i class="fa-solid fa-${i}"></i></button>`,
          )
          .join("")}
        <button type="button" class="ncm3d-pill ncm3d-pill-icon" data-ncm-act="togglePalette" title="${esc("CPR_NCM.controls.paletteHint")}">
          <i class="fa-solid fa-palette" aria-hidden="true"></i>
        </button>
        <button type="button" class="ncm3d-pill ncm3d-pill-icon" data-ncm-act="toggleMapStyle" title="${esc("CPR_NCM.controls.mapStyleHint")}">
          <i class="fa-solid fa-layer-group" aria-hidden="true"></i>
        </button>
        <button type="button" class="ncm3d-pill" data-ncm-act="toggleAngle" title="${esc("CPR_NCM.controls.angleHint")}">
          <i class="fa-solid fa-cube" aria-hidden="true"></i>
          <span data-ncm-angle-label>3D</span>
        </button>
        <button type="button" class="ncm3d-pill ncm3d-pill-icon" data-ncm-act="zoomIn" aria-label="${esc("CPR_NCM.controls.zoomIn")}" title="${esc("CPR_NCM.controls.zoomIn")}">
          <i class="fa-solid fa-plus" aria-hidden="true"></i>
        </button>
        <button type="button" class="ncm3d-pill ncm3d-pill-icon" data-ncm-act="zoomOut" aria-label="${esc("CPR_NCM.controls.zoomOut")}" title="${esc("CPR_NCM.controls.zoomOut")}">
          <i class="fa-solid fa-minus" aria-hidden="true"></i>
        </button>
        <button type="button" class="ncm3d-pill ncm3d-pill-icon" data-ncm-act="reset" aria-label="${esc("CPR_NCM.controls.reset")}" title="${esc("CPR_NCM.controls.reset")}">
          <i class="fa-solid fa-compass" aria-hidden="true"></i>
        </button>

      </div>

      <div class="ncm3d-palette-popover" data-ncm-palette-pop hidden></div>
      <div class="ncm3d-mode-banner" data-ncm-banner hidden></div>
      <div class="ncm3d-pin-card" data-ncm-card hidden></div>

      <div class="ncm3d-hud-hint">${esc("CPR_NCM.map.overviewHint")}</div>
    `;

    // Prevent canvas pointer capture from interfering with HUD buttons, sidebar or popovers
    const prepare = (event) => {
      if (event.target.closest("[data-ncm-tours], [data-view='night'], [data-ncm-act='zoomIn']"))
        this.engine?.prepareStreets();
    };
    root.addEventListener("pointerover", prepare);
    root.addEventListener("focusin", prepare);
    root.addEventListener("pointerdown", (event) => {
      if (
        event.target.closest(
          "[data-mood], [data-ncm-tours], [data-ncm-act], [data-ncm-sidebar], [data-ncm-palette-pop], [data-ncm-card]",
        )
      ) {
        event.stopPropagation();
      }
    });

    root.addEventListener("wheel", (event) => {
      if (event.target.closest("[data-ncm-sidebar], [data-ncm-palette-pop], [data-ncm-card]")) {
        event.stopPropagation();
      }
    });

    root.addEventListener("change", (event) => {
      if (event.target.matches("[data-mood]") && game.user.isGM && moods.includes(event.target.value)) {
        game.settings
          .set(MODULE_ID, SETTINGS_KEYS.MOOD, event.target.value)
          .catch(() => ui.notifications.warn(tr("failed")))
          .finally(() => this.refreshMood());
        return;
      }
      const field = event.target.closest("[data-ncm-tours]");
      if (!field || !Object.hasOwn(DISTRICT_VIEWS, field.value)) return;
      this.#clearPlacementModes();
      this.selectedPinId = null;
      this.sidebarOpen = false;
      this.activeDistrict = field.value;
      this.engine.frameDistrict(this.activeDistrict);
      this.#syncMode();
      this.refreshPins();
    });

    root.addEventListener("click", (event) => {
      const btn = event.target.closest("[data-ncm-act]");
      if (!btn) return;
      event.preventDefault();
      event.stopPropagation();
      this.#handleAction(btn.dataset.ncmAct, btn).catch((error) => {
        console.error(error);
        ui.notifications?.warn(tr("failed"));
      });
    });

    const searchInput = root.querySelector("[data-ncm-search-input]");
    if (searchInput) {
      searchInput.addEventListener("keydown", (ev) => {
        if (ev.key === "Enter") root.querySelector(".ncm3d-search-row")?.click();
      });
      searchInput.addEventListener("input", (event) => {
        this.searchQuery = event.currentTarget.value;
        this.refreshPins();
      });
    }

    const sidebar = root.querySelector("[data-ncm-sidebar]");
    if (sidebar) {
      sidebar.addEventListener("change", (event) => {
        const box = event.target.closest("[data-ncm-cat-check]");
        if (!box) return;
        const catId = box.dataset.ncmCatCheck;
        if (box.checked) {
          this.enabledCategories.add(catId);
        } else {
          this.enabledCategories.delete(catId);
        }
        this.refreshPins();
      });

      sidebar.addEventListener("dblclick", (event) => {
        const row = event.target.closest("[data-ncm-cat-row]");
        if (!row) return;
        event.preventDefault();
        this.#soloCategory(row.dataset.ncmCatRow);
      });
    }

    document.body.appendChild(root);
    this.rootEl = root;
  }

  #discardWarmScene() {
    window.clearTimeout(this._expiry);
    this._warm?.engine.dispose();
    this._warm = null;
  }

  #mountEngine() {
    const container = this.rootEl.querySelector("[data-ncm3d-viewport]");
    const customImg = String(citySettings.get(MODULE_ID, SETTINGS_KEYS.CUSTOM_MAP_IMAGE) || "").trim();

    const baseImg = customImg || DEFAULT_MAP_IMAGE;
    this.baseImg = baseImg;
    const sep = baseImg.includes("?") ? "&" : "?";
    const mapImageUrl = `${baseImg}${sep}v=${MAP_ASSET_VERSION}`;

    const economy = !!citySettings.get(MODULE_ID, SETTINGS_KEYS.ECONOMY);
    const lang = resolveLang();
    this._sceneKey = JSON.stringify([
      game.world?.id,
      game.user.id,
      game.user.isGM,
      lang,
      mapImageUrl,
      economy,
    ]);
    const warm = this._warm;
    if (
      warm &&
      warm.key === this._sceneKey &&
      warm.expires > performance.now() &&
      !warm.engine.renderer.getContext().isContextLost() &&
      warm.engine.economy === economy
    ) {
      window.clearTimeout(this._expiry);
      this._warm = null;
      this.engine = warm.engine;
      this.engine.resume(container, this.mode, this.districtPalette);
      return;
    }
    this.#discardWarmScene();
    container.dataset.loading = lang === "ru" ? "Загрузка города…" : "Loading city…";
    this.engine = new NightCity3DEngine({
      onReady: () => {
        if (this.engine?.container) delete this.engine.container.dataset.loading;
      },
      container,
      mapImageUrl,
      mode: this.mode,
      economy,
      onDetailError: () =>
        ui.notifications?.warn(
          lang === "ru"
            ? "Детали улиц не загрузились. Карта доступна. Когда связь восстановится, обновите страницу."
            : "Street details unavailable. The map is still usable. Reload the page when the connection returns.",
        ),
      previewUrl: customImg ? null : OVERVIEW_IMAGE + "?v=" + MAP_ASSET_VERSION,
      onFrame: (e) => this.hud?.draw(e),
      onReset: () => this.#resetSelection(),
      lang,
      districtPalette: this.districtPalette,
      onSelectPin: (pinId) => {
        this.focusPin(pinId);
      },
      onGroundClick: async (coords, event) => {
        if (event.altKey) {
          broadcastPing({
            x: coords.x,
            y: coords.y,
            label: coords.district,
            color: "#00f0ff",
          });
          return;
        }

        if(this.atlas?.place(coords))return;
        if (this.operation.tool) {
          this.operation.add(coords);
          return;
        }
        if (this.movingPinId) {
          const pin = getVisiblePins().find((p) => p.id === this.movingPinId);
          this.#clearPlacementModes();
          if (!pin) return;
          const res = await savePin({
            ...pin,
            x: coords.x,
            y: coords.y,
            district: coords.district,
            elevation: coords.elevation,
          });
          if (!res.ok) this.#warnError(res.reason);
          else this.refreshPins();
          return;
        }

        if (this.engine?.placeMode || event.shiftKey) {
          this.#clearPlacementModes();
          const created = await showPinDialog({ ...coords }, false);
          if (!created) return;
          const res = await savePin(created);
          if (!res.ok) {
            this.#warnError(res.reason);
            return;
          }
          this.activeDistrict = null;
          this.selectedPinId = res.pin.id;
          this.refreshPins();
          this.engine?.flyToPixel(res.pin.x, res.pin.y, 34);
          return;
        }

        if (this.selectedPinId) {
          this.selectedPinId = null;
          this.#renderSelectedCard();
          this.refreshPins();
        }
      },
    });
  }

  async #handleAction(action, target = null) {
    const engine = this.engine;
    engine?.wake();
    if(action==="drive"){if(this.hud.trip)this.#clearPlacementModes();else this.atlas.openTrip();return}
    if (["metro", "guide"].includes(action)) {
      const was = action === "drive" ? !!this.hud.trip : action === "metro" && this.hud.metro;
      this.#clearPlacementModes();
      if (!was) toggleLayer(this, action, resolveLang() === "ru");
      return;
    }
    if (action === "mode") {
      const next = target.dataset.view;
      if (!MODES.includes(next) || next === this.mode) return;
      this.operation.open = false;
      this.#clearPlacementModes();
      this.mode = next;
      const pin = getVisiblePins().find((p) => p.id === this.selectedPinId);
      engine.setMode(next, pin, this.locked || !!this.activeDistrict);
      this.#syncMode();
      this.#renderPalettePopover();
      await citySettings.set(MODULE_ID, SETTINGS_KEYS.MODE, next);
      return;
    }
    if (action === "plan") {
      if (this.movingPinId || !this.operation.tool) this.#clearPlacementModes();
      await this.operation.action(target.dataset.step);
      return;
    }
    if (action === "lock" || action === "tags") {
      if (action === "lock") this.locked = !this.locked;
      else this.showIcons = !this.showIcons;
      this.#syncMode();
      return;
    }
    if (action === "layer" && game.user.isGM) {
      const key = target.dataset.layer;
      if (!["story", "archive"].includes(key)) return;
      const layers = citySettings.get(MODULE_ID, SETTINGS_KEYS.LAYERS) ?? {};
      await citySettings.set(MODULE_ID, SETTINGS_KEYS.LAYERS, {
        ...layers,
        [key]: layers[key] === false,
      });
      this.refreshPins();
      return;
    }
    if (action === "stations" || action === "fashion") {
      const clothes = action === "fashion";
      if(clothes && this.sidebarOpen && this.searchQuery === tr("fashion")){
        this.sidebarOpen = false;
        return this.#handleAction("filterAll");
      }
      this.sidebarOpen = true;
      if (clothes) {
        this.#clearPlacementModes();
        this.selectedPinId = null;
        this.showIcons = true;
        this.#syncMode();
      }
      this.searchQuery = clothes ? tr("fashion") : "NCART";
      this.onlyKeyPins = false;
      this.enabledCategories = new Set(PIN_CATEGORIES.map((c) => c.id));
      this.rootEl.querySelector("[data-ncm-search-input]").value = this.searchQuery;
      this.refreshPins();
      return;
    }
    if (action === "close") {
      this.close();
      return;
    }
    if (action === "toggleSidebar") {
      this.sidebarOpen = !this.sidebarOpen;
      this.#renderSidebar();
      return;
    }
    if (action === "toggleSearch") {
      this.sidebarOpen = !this.sidebarOpen;
      this.#renderSidebar(this.sidebarOpen);
      return;
    }
    if (action === "togglePalette") {
      this.paletteOpen = !this.paletteOpen;
      this.#renderPalettePopover();
      return;
    }
    if (action === "applyPreset") {
      const presetId = target?.dataset?.preset;
      const preset = DISTRICT_PALETTE_PRESETS[presetId];
      if (!preset) return;
      this.districtPalette = normalizeDistrictPalette(preset.colors);
      this.engine?.setDistrictPalette?.(this.districtPalette);
      await saveDistrictPalette(this.districtPalette);
      this.#renderPalettePopover();
      return;
    }
    if (action === "resetPalette") {
      this.districtPalette = { ...DEFAULT_DISTRICT_PALETTE };
      this.engine?.setDistrictPalette?.(this.districtPalette);
      await saveDistrictPalette(this.districtPalette);
      this.#renderPalettePopover();
      return;
    }
    if (action === "filterAll") {
      this.searchQuery = "";
      this.rootEl.querySelector("[data-ncm-search-input]").value = "";
      this.enabledCategories = new Set(PIN_CATEGORIES.map((c) => c.id));
      this.onlyKeyPins = false;
      this.refreshPins();
      return;
    }
    if (action === "filterKeyOnly") {
      this.onlyKeyPins = !this.onlyKeyPins;
      if (this.onlyKeyPins && this.enabledCategories.size === 0) {
        this.enabledCategories = new Set(PIN_CATEGORIES.map((c) => c.id));
      }
      this.refreshPins();
      return;
    }
    if (action === "filterNone") {
      this.enabledCategories.clear();
      this.onlyKeyPins = false;
      this.refreshPins();
      return;
    }
    if (action === "soloCat") {
      const cat = target?.dataset?.cat;
      if (cat) this.#soloCategory(cat);
      return;
    }
    if (action === "flyPin") {
      const pinId = target?.dataset?.pinId;
      if (pinId) this.focusPin(pinId);
      return;
    }
    if (action === "restoreStarters") {
      if (!game.user?.isGM) return;
      const { pins, addedCount } = mergeMissingStarterPins(getStoredPins(), resolveLang());
      if (addedCount > 0) {
        await saveAllPinsAsGM(pins);
      }
      ui.notifications?.info(game.i18n.format("CPR_NCM.toast.restoredCount", { count: addedCount }));
      this.refreshPins();
      return;
    }
    if (action === "reset") {
      this.#clearPlacementModes();
      engine.frame();
      this.#resetSelection();
      return;
    }
    if (action === "zoomIn") {
      this.engine?.cameraRig.zoomBy(0.75);
      return;
    }
    if (action === "zoomOut") {
      this.engine?.cameraRig.zoomBy(1.32);
      return;
    }
    if (action === "toggleMapStyle") {
      this.mapStyle =
        this.mapStyle === "diorama" ? "satellite" : this.mapStyle === "satellite" ? "tactical" : "diorama";
      const nextImg = this.mapStyle === "tactical" ? TACTICAL_MAP_IMAGE : this.baseImg;
      this.engine?.setMapImage(
        `${nextImg}${nextImg.includes("?") ? "&" : "?"}v=${MAP_ASSET_VERSION}`,
        this.mapStyle === "diorama",
      );
      target.title = tr(this.mapStyle);
      this.rootEl
        ?.querySelector('[data-ncm-act="toggleMapStyle"]')
        ?.classList.toggle("is-active", this.mapStyle !== "diorama");
      return;
    }
    if (action === "toggleAngle") {
      this.isTopView = !this.isTopView;
      this.engine?.setViewPreset(this.isTopView ? "top" : "3d");
      const lbl = this.rootEl?.querySelector("[data-ncm-angle-label]");
      if (lbl) lbl.textContent = this.isTopView ? "3D" : "2D";
      return;
    }
    if (action === "place") {
      const next = !this.engine?.placeMode;
      this.#clearPlacementModes();
      if (next) {
        this.engine?.setPlaceMode(true);
        this.#setBanner(game.i18n.localize("CPR_NCM.toast.clickToPlace"));
        this.rootEl?.querySelector('[data-ncm-act="place"]')?.classList.add("is-active");
      }
      return;
    }

    const pin = getVisiblePins().find((p) => p.id === this.selectedPinId);
    if (!pin) return;

    if (action === "shop" && boutiqueAt(pin)) {
      const root = this.rootEl;
      const { openBoutique } = await import("./boutique.js");
      if (this.isOpen && root === this.rootEl && pin.id === this.selectedPinId) await openBoutique(root, pin.id);
      return;
    }
    if (action === "focus") {
      this.focusPin(pin.id);
      return;
    }
    if (action === "cardClose") {
      this.selectedPinId = null;
      this.refreshPins();
      return;
    }
    if (action === "ping") {
      const cat = getCategory(pin.category);
      broadcastPing({
        x: pin.x,
        y: pin.y,
        label: pin.name,
        color: cat.color,
        focus: true,
      });
      return;
    }
    if (action === "openDoc" && pin.linkedUuid) {
      await openLinkedDocument(pin.linkedUuid);
      return;
    }
    if (action === "move") {
      this.#clearPlacementModes();
      this.movingPinId = pin.id;
      this.engine?.setPlaceMode(true);
      this.#setBanner(game.i18n.format("CPR_NCM.toast.clickToMove", { name: pin.name }));
      return;
    }
    if (action === "edit") {
      const updated = await showPinDialog(pin, true);
      if (!updated) return;
      const res = await savePin(updated);
      if (!res.ok) this.#warnError(res.reason);
      else this.refreshPins();
      return;
    }
    if (action === "delete") {
      const ok = await confirmDeletePin(pin.name);
      if (!ok) return;
      const res = await deletePin(pin.id);
      if (!res.ok) {
        this.#warnError(res.reason);
        return;
      }
      this.selectedPinId = null;
      this.refreshPins();
    }
  }

  #resetSelection() {
    this.activeDistrict = null;
    this.selectedPinId = null;
    this.#syncMode();
    this.refreshPins();
  }

  #clearPlacementModes() {
    this.atlas?.cancel();
    if (this.hud) {
      this.hud.trip = null;
      this.hud.metro = false;
      syncButtons(this);
    }
    if (this.operation.tool) this.operation.stop();
    this.movingPinId = null;
    this.engine?.setPlaceMode(false);
    this.#setBanner("");
    this.rootEl?.querySelector('[data-ncm-act="place"]')?.classList.remove("is-active");
  }

  #setBanner(text) {
    const el = this.rootEl?.querySelector("[data-ncm-banner]");
    if (!el) return;
    if (!text) {
      el.hidden = true;
      el.textContent = "";
    } else {
      el.hidden = false;
      el.textContent = text;
    }
  }

  #soloCategory(catId) {
    const isAlreadySolo =
      this.enabledCategories.size === 1 && this.enabledCategories.has(catId) && !this.onlyKeyPins;
    if (isAlreadySolo) {
      this.enabledCategories = new Set(PIN_CATEGORIES.map((c) => c.id));
    } else {
      this.enabledCategories = new Set([catId]);
      this.onlyKeyPins = false;
    }
    this.refreshPins();
  }

  #renderSidebar(focusInput = false) {
    const sidebar = this.rootEl?.querySelector("[data-ncm-sidebar]");
    const body = this.rootEl?.querySelector("[data-ncm-sidebar-body]");
    const sideBtn = this.rootEl?.querySelector('[data-ncm-act="toggleSidebar"]');
    const searchBtn = this.rootEl?.querySelector('[data-ncm-act="toggleSearch"]');

    sideBtn?.classList.toggle("is-active", this.sidebarOpen);
    sideBtn?.setAttribute("aria-expanded", this.sidebarOpen ? "true" : "false");
    searchBtn?.classList.toggle("is-active", this.sidebarOpen);

    if (!sidebar || !body) return;
    if (!this.sidebarOpen) {
      sidebar.hidden = true;
      return;
    }

    sidebar.hidden = false;

    const esc = (v) => foundry.utils.escapeHTML(String(v ?? ""));
    const allVisible = getVisiblePins();
    const filtered = this.#getFilteredPins(allVisible).sort((a, b) => a.name.localeCompare(b.name));

    // Count total visible pins per category
    const counts = new Map();
    for (const pin of allVisible) {
      counts.set(pin.category, (counts.get(pin.category) ?? 0) + 1);
    }

    const allChecked = this.enabledCategories.size === PIN_CATEGORIES.length && !this.onlyKeyPins && !this.searchQuery;
    const soloHint = game.i18n.localize("CPR_NCM.controls.soloHint");

    const filterRows = PIN_CATEGORIES.map((c) => {
      const checked = this.enabledCategories.has(c.id);
      const count = counts.get(c.id) ?? 0;
      const style = getCp2077CategoryStyle(c.id, false);
      const label = game.i18n.localize(c.labelKey);
      return `
        <div class="ncm3d-filter-row ${checked ? "is-checked" : ""}" style="--ncm-cat:${style.color};--ncm-fill:${style.fill};--ncm-glyph:${style.glyphColor}" data-ncm-cat-row="${c.id}" title="${esc(soloHint)}">
          <label class="ncm3d-filter-label" for="ncm-cat-${c.id}">
            <input id="ncm-cat-${c.id}" type="checkbox" class="ncm3d-checkbox" data-ncm-cat-check="${c.id}" ${checked ? "checked" : ""} />
            <span class="ncm3d-cat-glyph ncm3d-shape-${style.shape} ${style.isSolid ? "is-solid" : ""}" aria-hidden="true">${renderCategoryGlyphSvg(c.id)}</span>
            <span class="ncm3d-cat-name">${esc(label)}</span>
          </label>
          <button type="button" class="ncm3d-cat-count" data-ncm-act="soloCat" data-cat="${c.id}" title="${esc(soloHint)}" aria-label="${esc(label)} (${count})">${count}</button>
        </div>
      `;
    }).join("");

    const locRows = filtered
      .map((pin) => {
        const mapColor = resolveCp2077IconColor(pin.category, Boolean(pin.gmOnly));
        const sel = pin.id === this.selectedPinId ? "is-selected" : "";
        const isKey = getPinLodTier(pin) === 1;
        return `
          <button type="button" class="ncm3d-search-row ${sel} ${isKey ? "is-key-pin" : ""}" style="--ncm-cat:${mapColor}" data-ncm-act="flyPin" data-pin-id="${esc(pin.id)}">
            <span class="ncm3d-row-dot" aria-hidden="true"></span>
            <span class="ncm3d-row-text">
              <strong>${esc(pin.name)}</strong>
              <small>${boutiqueAt(pin) ? '<b style="color:var(--nc-hot)">'+esc(tr("fashion"))+'</b> · ' : ""}${esc(pin.district)}</small>
            </span>
          </button>
        `;
      })
      .join("");

    const gmRestore = game.user?.isGM
      ? `<button type="button" class="ncm3d-mini ncm3d-restore-btn" data-ncm-act="restoreStarters">
           <i class="fa-solid fa-rotate-left" aria-hidden="true"></i>
           <span>${esc(game.i18n.localize("CPR_NCM.controls.restoreStarters"))}</span>
         </button>`
      : "";

    const layers = citySettings.get(MODULE_ID, SETTINGS_KEYS.LAYERS) ?? {};
    const publicControls = game.user?.isGM
      ? `<div class="ncm-public"><small>${esc(tr("public"))}</small>${["story", "archive"].map((key) => `<button type="button" class="ncm3d-mini" data-ncm-act="layer" data-layer="${key}" aria-pressed="${layers[key] !== false}"><i class="fa-solid fa-eye${layers[key] === false ? "-slash" : ""}"></i>${esc(tr(key))}</button>`).join("")}</div>`
      : "";
    const expanded = body.querySelector("details")?.open ?? false;
    body.innerHTML = `
      <div class="ncm3d-quick-bar">
        <button type="button" class="ncm3d-quick-btn ${allChecked ? "is-active" : ""}" data-ncm-act="filterAll">${esc(game.i18n.localize("CPR_NCM.controls.filterAll"))}</button>
        <button type="button" class="ncm3d-quick-btn ${this.onlyKeyPins ? "is-active" : ""}" data-ncm-act="filterKeyOnly">${esc(game.i18n.localize("CPR_NCM.controls.filterKeyOnly"))}</button>
        <button type="button" class="ncm3d-quick-btn ${this.enabledCategories.size === 0 ? "is-active" : ""}" data-ncm-act="filterNone">${esc(game.i18n.localize("CPR_NCM.controls.filterNone"))}</button>
      </div>
      <div class="ncm-filter-links"><button type="button" class="ncm3d-mini" data-ncm-act="stations">${esc(tr("stations"))}</button></div>
      <details ${expanded ? "open" : ""}><summary>${esc(tr("filter"))}</summary>
      <div class="ncm3d-filter-list" role="group" aria-label="${esc(game.i18n.localize("CPR_NCM.controls.sidebarTitle"))}">${filterRows}</div></details>
      <div class="ncm3d-loc-head">
        <span>${esc(game.i18n.localize("CPR_NCM.controls.locationsHeader"))}</span>
        <span class="ncm3d-loc-count">${filtered.length} / ${allVisible.length}</span>
      </div>
      <div class="ncm3d-search-list">${locRows || `<div class="ncm3d-search-empty">${esc(game.i18n.localize("CPR_NCM.controls.noResults"))}</div>`}</div>
      ${publicControls}
      ${gmRestore}
    `;

    if (focusInput) {
      this.rootEl?.querySelector("[data-ncm-search-input]")?.focus();
    }
  }

  #renderPalettePopover() {
    const pop = this.rootEl?.querySelector("[data-ncm-palette-pop]");
    const toggleBtn = this.rootEl?.querySelector('[data-ncm-act="togglePalette"]');
    toggleBtn?.classList.toggle("is-active", this.paletteOpen);
    if (!pop) return;

    if (!this.paletteOpen) {
      pop.hidden = true;
      return;
    }

    const lang = resolveLang();
    const esc = (v) => foundry.utils.escapeHTML(String(v ?? ""));

    const presetsHtml = Object.values(DISTRICT_PALETTE_PRESETS)
      .map(
        (p) =>
          `<button type="button" class="ncm3d-cat-pill" data-ncm-act="applyPreset" data-preset="${esc(p.id)}">${esc(p[lang] ?? p.en)}</button>`,
      )
      .join("");

    const displayPalette = modePalette(this.mode, this.districtPalette);
    const rowsHtml = DISTRICT_PALETTE_ORDER.map((d) => {
      const val = displayPalette[d.id];
      return `
        <label class="ncm3d-palette-row">
          <span class="ncm3d-palette-name">${esc(d[lang] ?? d.en)}</span>
          <span class="ncm3d-palette-ctrl">
            <code class="ncm3d-palette-hex" data-ncm-hex="${esc(d.id)}">${esc(val.toUpperCase())}</code>
            <input type="color" class="ncm3d-palette-input" data-ncm-dist-color="${esc(d.id)}" value="${esc(val)}" aria-label="${esc(d[lang] ?? d.en)}" />
          </span>
        </label>
      `;
    }).join("");

    pop.hidden = false;
    pop.innerHTML = `
      <div class="ncm3d-palette-head">
        <strong>${esc(game.i18n.localize("CPR_NCM.controls.paletteTitle"))}</strong>
        <button type="button" class="ncm3d-mini" data-ncm-act="resetPalette">
          <i class="fa-solid fa-rotate-left" aria-hidden="true"></i>
          <span>${esc(game.i18n.localize("CPR_NCM.controls.paletteReset"))}</span>
        </button>
      </div>
      <div class="ncm3d-cat-row">${presetsHtml}</div>
      <div class="ncm3d-palette-list">${rowsHtml}</div>
    `;

    for (const input of pop.querySelectorAll("[data-ncm-dist-color]")) {
      const distId = input.dataset.ncmDistColor;
      input.addEventListener("input", (event) => {
        const hex = String(event.currentTarget.value || "").toLowerCase();
        this.districtPalette = normalizeDistrictPalette({
          ...this.districtPalette,
          [distId]: hex,
        });
        const hexEl = pop.querySelector(`[data-ncm-hex="${distId}"]`);
        if (hexEl) hexEl.textContent = hex.toUpperCase();
        this.engine?.setDistrictPalette?.(this.districtPalette);
      });
      input.addEventListener("change", async () => {
        await saveDistrictPalette(this.districtPalette);
      });
    }
  }

  #renderSelectedCard() {
    const card = this.rootEl?.querySelector("[data-ncm-card]");
    if (!card) return;
    const pin = getVisiblePins().find((p) => p.id === this.selectedPinId);
    if (!pin) {
      card.hidden = true;
      card.innerHTML = "";
      return;
    }

    const esc = (v) => foundry.utils.escapeHTML(String(v ?? ""));
    const shop = boutiqueAt(pin);
    const cat = getCategory(pin.category);
    const allowPlayers = Boolean(citySettings.get(MODULE_ID, SETTINGS_KEYS.ALLOW_PLAYER_PINS));
    const canModify = canUserModifyPin(game.user, pin, allowPlayers);

    card.style.setProperty("--ncm-accent", cat.color);
    card.innerHTML = `
      <div class="ncm3d-card-head">
        <div>
          <strong class="ncm3d-card-title">${esc(pin.name)}</strong>
          <span class="ncm3d-card-meta">${esc(game.i18n.localize(cat.labelKey))} · ${esc(pin.district)}</span>
        </div>
        <button type="button" class="ncm3d-card-x" data-ncm-act="cardClose" aria-label="${esc(game.i18n.localize("CPR_NCM.controls.close"))}">
          <i class="fa-solid fa-xmark" aria-hidden="true"></i>
        </button>
      </div>
      ${pin.notes ? `<p class="ncm3d-card-notes">${esc(pin.notes)}</p>` : ""}
      ${shop ? `<button type="button" class="nc-open-store" data-ncm-act="shop" style="--store:${shop[1]}">
         <strong>${esc(tr("shopOpen"))} ↗</strong><small>${esc(tagline(shop,resolveLang()))}</small>
       </button>` : ""}
      <div class="ncm3d-card-actions">
        <button type="button" class="ncm3d-mini ncm-focus" data-ncm-act="focus">${esc(tr("go"))} ↗</button>
        <button type="button" class="ncm3d-mini" data-ncm-act="ping">
          <i class="fa-solid fa-satellite-dish" aria-hidden="true"></i>
          <span>${esc(game.i18n.localize("CPR_NCM.action.ping"))}</span>
        </button>
        ${
          pin.linkedUuid
            ? `<button type="button" class="ncm3d-mini ncm3d-mini-cyan" data-ncm-act="openDoc">
                 <i class="fa-solid fa-up-right-from-square" aria-hidden="true"></i>
                 <span>${esc(pin.linkedName || game.i18n.localize("CPR_NCM.action.openDoc"))}</span>
               </button>`
            : ""
        }
        ${
          canModify
            ? `<button type="button" class="ncm3d-mini" data-ncm-act="move">
                 <i class="fa-solid fa-arrows-up-down-left-right" aria-hidden="true"></i>
                 <span>${esc(game.i18n.localize("CPR_NCM.action.move"))}</span>
               </button>
               <button type="button" class="ncm3d-mini" data-ncm-act="edit">
                 <i class="fa-solid fa-pen" aria-hidden="true"></i>
                 <span>${esc(game.i18n.localize("CPR_NCM.action.edit"))}</span>
               </button>
               <button type="button" class="ncm3d-mini ncm3d-mini-danger" data-ncm-act="delete" aria-label="${esc(game.i18n.localize("CPR_NCM.action.delete"))}">
                 <i class="fa-solid fa-trash" aria-hidden="true"></i>
               </button>`
            : ""
        }
      </div>
    `;
    card.hidden = false;
  }

  #warnError(reason) {
    ui.notifications?.warn(
      game.i18n.localize(reason === "no-gm" ? "CPR_NCM.toast.noActiveGm" : "CPR_NCM.toast.noPermission"),
    );
  }
}

const nightCityOverlay = new NightCity3DOverlay();
export default nightCityOverlay;
