import {
  applyTristate,
  demoteTypeFromOnly,
  promoteTypeToOnly,
  syncTristateAccessibility,
  TRISTATE_CYCLE,
  typeHasOnlyChild,
} from "./sidebar/tristate-controls.js";

/**
 * Globals bar & sidebar control listeners (search debounce, numeric ranges,
 * collapsible sections, and tri-state filter binding). Tri-state state machine
 * lives in `src/modules/apps/browser/sidebar/tristate-controls.js`.
 */

function parseOptionalNumber(raw) {
  const trimmed = String(raw ?? "").trim();
  if (!trimmed) return null;
  const parsed = Number(trimmed);
  return Number.isFinite(parsed) ? parsed : null;
}

export function clearSearchDebounce(browser) {
  if (browser._searchTimer) {
    clearTimeout(browser._searchTimer);
    browser._searchTimer = null;
  }
}

export function activateGlobalsListeners(browser) {
  const root = browser.element;
  if (!root) return;

  const nameInput = root.querySelector(".cpr-browser-name-input");
  if (nameInput) {
    nameInput.addEventListener("input", (event) => {
      const value = event.target.value;
      clearSearchDebounce(browser);
      browser._searchTimer = setTimeout(() => {
        browser._searchTimer = null;
        if (!browser.element) return;
        browser.filterState.name = value;
        browser.render({ parts: ["results"] });
      }, 200);
    });
  }

  root
    .querySelector(".cpr-browser-price-category-op")
    ?.addEventListener("change", (event) => {
      browser.filterState.priceCategory.op = event.target.value;
      browser.render({ parts: ["results"] });
    });

  root
    .querySelector(".cpr-browser-price-category-value")
    ?.addEventListener("change", (event) => {
      const { value } = event.target;
      browser.filterState.priceCategory.value = value === "" ? null : value;
      browser.render({ parts: ["results"] });
    });

  root
    .querySelector(".cpr-browser-source-scope")
    ?.addEventListener("change", (event) => {
      browser.filterState.sourceScope = event.target.value;
      browser.render({ parts: ["results"] });
    });

  root
    .querySelector(".cpr-browser-quality")
    ?.addEventListener("change", (event) => {
      browser.filterState.quality = event.target.value;
      browser.render({ parts: ["results"] });
    });
}

export function activateSidebarListeners(browser) {
  const root = browser.element;
  if (!root) return;

  // Price min/max live inside `cpr-browser-sidebar.hbs`, so they must be wired
  // whenever the sidebar renders (including after Refresh Index).
  root
    .querySelector(".cpr-browser-price-min")
    ?.addEventListener("change", (event) => {
      browser.filterState.price.min = parseOptionalNumber(event.target.value);
      browser.render({ parts: ["results"] });
    });

  root
    .querySelector(".cpr-browser-price-max")
    ?.addEventListener("change", (event) => {
      browser.filterState.price.max = parseOptionalNumber(event.target.value);
      browser.render({ parts: ["results"] });
    });

  root.querySelectorAll(".cpr-browser-collapse-toggle").forEach((toggle) => {
    toggle.addEventListener("click", () => {
      const { collapse } = toggle.dataset;
      const fieldset = toggle.closest(".cpr-browser-collapsible");
      if (!fieldset) return;
      const collapsed = fieldset.classList.toggle("cpr-browser-collapsed");
      toggle
        .querySelector("i")
        ?.classList.toggle("fa-flip-vertical", collapsed);
      if (collapsed) browser.expandedGroups.delete(collapse);
      else browser.expandedGroups.add(collapse);
    });
  });

  root
    .querySelectorAll(".cpr-browser-range-min, .cpr-browser-range-max")
    .forEach((input) => {
      input.addEventListener("change", (event) => {
        const { type, filter } = event.target.dataset;
        const bound = event.target.classList.contains("cpr-browser-range-min")
          ? "min"
          : "max";
        const parsed = parseOptionalNumber(event.target.value);
        const bucket = (browser.filterState.ranges[type] ??= {});
        (bucket[filter] ??= { min: null, max: null })[bound] = parsed;
        if (parsed !== null && type) {
          promoteTypeToOnly(browser, event.target, type);
        } else if (
          parsed === null &&
          type &&
          browser.filterState.autoPromoted.has(type) &&
          !typeHasOnlyChild(browser.filterState, type)
        ) {
          demoteTypeFromOnly(browser, event.target, type);
        }
        browser.render({ parts: ["results"] });
      });
    });

  root.querySelectorAll(".cpr-browser-tristate").forEach((toggle) => {
    toggle.setAttribute("tabindex", "0");
    syncTristateAccessibility(toggle, toggle.dataset.state);
    const cycleState = () => {
      const next = TRISTATE_CYCLE[toggle.dataset.state] ?? "include";
      applyTristate(browser, toggle, next);
      browser.render({ parts: ["results"] });
    };
    toggle.addEventListener("click", cycleState);
    toggle.addEventListener("keydown", (event) => {
      if (event.key !== "Enter" && event.key !== " ") return;
      event.preventDefault();
      cycleState();
    });
  });
}
