import {
  attachResultsScrollPagination,
  cancelResultsRendering,
  updateResultsFooter,
} from "./results/results-pagination.js";
import {
  onGroupHeaderClick,
  onInstalledNameClick,
  onResultDragStart,
  toggleInstalledRow,
} from "./results/results-interactions.js";

/**
 * Facade for CPRDocumentBrowser results rendering and interactions.
 * Implementation lives in `src/modules/apps/browser/results/`.
 */

export { cancelResultsRendering, updateResultsFooter, toggleInstalledRow };

export function activateResultsListeners(browser) {
  cancelResultsRendering(browser);
  browser._lastGroupType = null;

  const list = browser.element?.querySelector(".cpr-browser-results-list");
  if (!list) return;

  list.addEventListener("dragstart", onResultDragStart);
  list.addEventListener("click", onInstalledNameClick);
  list.addEventListener("click", (event) => onGroupHeaderClick(browser, event));

  attachResultsScrollPagination(browser, list);
}
