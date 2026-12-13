import SystemUtils from "../../../utils/cpr-systemUtils.js";

/**
 * Tri-state filter toggle state machine, accessibility labels, and parent-type
 * auto-promotion / demotion helpers for CPRDocumentBrowser's sidebar.
 */

export const TRISTATE_CYCLE = Object.freeze({
  include: "only",
  only: "exclude",
  exclude: "include",
});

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

export function syncTristateAccessibility(toggle, state) {
  const tooltip = tristateTooltip(state);
  toggle.setAttribute("data-tooltip", tooltip);
  const label = getToggleOptionLabel(toggle);
  toggle.setAttribute("aria-label", label ? `${label}: ${tooltip}` : tooltip);
}

export function setBoxExpanded(browser, box, type, expanded) {
  if (!box) return;
  if (expanded && !box.querySelector(".cpr-browser-collapse-body")) return;
  box.classList.toggle("cpr-browser-collapsed", !expanded);
  box
    .querySelector(".cpr-browser-collapse-toggle i")
    ?.classList.toggle("fa-flip-vertical", !expanded);
  if (expanded) browser.expandedGroups.add(`box:${type}`);
  else browser.expandedGroups.delete(`box:${type}`);
}

export function typeHasOnlyChild(filterState, type) {
  const sets = Object.values(filterState.sets[type] ?? {});
  if (sets.some((filter) => Object.values(filter).includes("only"))) {
    return true;
  }
  if (Object.values(filterState.booleans[type] ?? {}).includes("only")) {
    return true;
  }
  if (Object.values(filterState.toggles[type] ?? {}).includes("only")) {
    return true;
  }
  const ranges = Object.values(filterState.ranges[type] ?? {});
  return ranges.some((r) => r && (r.min !== null || r.max !== null));
}

export function promoteTypeToOnly(browser, child, type) {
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

export function demoteTypeFromOnly(browser, child, type) {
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

export function applyTristate(browser, toggle, state) {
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
