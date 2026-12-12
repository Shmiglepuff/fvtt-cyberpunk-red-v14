import SystemUtils from "../../utils/cpr-systemUtils.js";

/**
 * Globals bar & sidebar control listeners (search debounce, numeric ranges,
 * collapsible sections, and tri-state filter cycling with auto-promotion).
 */

const TRISTATE_CYCLE = { include: "only", only: "exclude", exclude: "include" };

const TRISTATE_TOOLTIP = {
  include: "CPR.browser.tristate.include",
  exclude: "CPR.browser.tristate.exclude",
  only: "CPR.browser.tristate.only",
};

function tristateTooltip(state) {
  return SystemUtils.Localize(TRISTATE_TOOLTIP[state]);
}

function getToggleOptionLabel(toggle) {
  return toggle
    .closest(".cpr-browser-tristate-row, .cpr-browser-typebox-head")
    ?.querySelector(
      ".cpr-browser-tristate-label, .cpr-browser-tree-type-label",
    )
    ?.textContent?.trim();
}

function syncTristateAccessibility(toggle, state) {
  const tooltip = tristateTooltip(state);
  toggle.setAttribute("data-tooltip", tooltip);
  const label = getToggleOptionLabel(toggle);
  toggle.setAttribute("aria-label", label ? `${label}: ${tooltip}` : tooltip);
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

function setBoxExpanded(browser, box, type, expanded) {
  if (!box) return;
  if (expanded && !box.querySelector(".cpr-browser-collapse-body")) return;
  box.classList.toggle("cpr-browser-collapsed", !expanded);
  box
    .querySelector(".cpr-browser-collapse-toggle i")
    ?.classList.toggle("fa-flip-vertical", !expanded);
  if (expanded) browser.expandedGroups.add(`box:${type}`);
  else browser.expandedGroups.delete(`box:${type}`);
}

function typeHasOnlyChild(filterState, type) {
  const sets = Object.values(filterState.sets[type] ?? {});
  if (sets.some((filter) => Object.values(filter).includes("only"))) {
    return true;
  }
  if (Object.values(filterState.booleans[type] ?? {}).includes("only")) {
    return true;
  }
  return Object.values(filterState.toggles[type] ?? {}).includes("only");
}

function promoteTypeToOnly(browser, child, type) {
  const parentWasManualOnly =
    browser.filterState.types[type] === "only" &&
    !browser.filterState.autoPromoted.has(type);
  browser.filterState.types[type] = "only";
  if (!parentWasManualOnly) browser.filterState.autoPromoted.add(type);

  const box = child.closest(".cpr-browser-collapsible");
  const parent = box?.querySelector('.cpr-browser-tristate[data-tree="type"]');
  if (parent) {
    parent.dataset.state = "only";
    parent.className = "cpr-browser-tristate cpr-browser-tristate-only";
    syncTristateAccessibility(parent, "only");
  }
  setBoxExpanded(browser, box, type, true);
}

function demoteTypeFromOnly(browser, child, type) {
  browser.filterState.types[type] = "include";
  browser.filterState.autoPromoted.delete(type);
  const box = child.closest(".cpr-browser-collapsible");
  const parent = box?.querySelector('.cpr-browser-tristate[data-tree="type"]');
  if (parent) {
    parent.dataset.state = "include";
    parent.className = "cpr-browser-tristate cpr-browser-tristate-include";
    syncTristateAccessibility(parent, "include");
  }
}

function applyTristate(browser, toggle, state) {
  toggle.dataset.state = state;
  toggle.className = `cpr-browser-tristate cpr-browser-tristate-${state}`;
  syncTristateAccessibility(toggle, state);

  const {
    tree,
    type,
    filter,
    value,
    set,
    bool,
    toggle: isToggle,
  } = toggle.dataset;

  if (tree === "type") {
    browser.filterState.types[type] = state;
    browser.filterState.autoPromoted.delete(type);
    const box = toggle.closest(".cpr-browser-collapsible");
    if (state === "exclude") setBoxExpanded(browser, box, type, false);
    else if (state === "only") setBoxExpanded(browser, box, type, true);
  } else if (isToggle) {
    (browser.filterState.toggles[type] ??= {})[filter] = state;
    toggle
      .closest(".cpr-browser-toggle-row")
      ?.querySelector(".cpr-browser-toggle-nested")
      ?.classList.toggle("cpr-browser-hidden", state !== "only");
  } else if (bool) {
    (browser.filterState.booleans[type] ??= {})[filter] = state;
  } else if (set) {
    ((browser.filterState.sets[type] ??= {})[filter] ??= {})[value] = state;
  } else {
    const filterBox = toggle.closest(".cpr-browser-filter-tristate");
    const filterId = filterBox?.dataset?.filterId;
    if (filterId) {
      (browser.filterState.tristate[filterId] ??= {})[value] = state;
    }
  }

  if (state === "only" && (set || bool || isToggle)) {
    promoteTypeToOnly(browser, toggle, type);
  } else if (
    (set || bool || isToggle) &&
    browser.filterState.autoPromoted.has(type) &&
    !typeHasOnlyChild(browser.filterState, type)
  ) {
    demoteTypeFromOnly(browser, toggle, type);
  }
}

export function activateSidebarListeners(browser) {
  const root = browser.element;
  if (!root) return;

  // Price min/max live inside `cpr-browser-sidebar.hbs`, so they must be wired
  // whenever the sidebar renders (including after Refresh Index).
  root
    .querySelector(".cpr-browser-price-min")
    ?.addEventListener("change", (event) => {
      const { value } = event.target;
      browser.filterState.price.min = value === "" ? null : Number(value);
      browser.render({ parts: ["results"] });
    });

  root
    .querySelector(".cpr-browser-price-max")
    ?.addEventListener("change", (event) => {
      const { value } = event.target;
      browser.filterState.price.max = value === "" ? null : Number(value);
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
        const { value } = event.target;
        const bucket = (browser.filterState.ranges[type] ??= {});
        (bucket[filter] ??= { min: null, max: null })[bound] =
          value === "" ? null : Number(value);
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
