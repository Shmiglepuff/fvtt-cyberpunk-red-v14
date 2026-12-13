import CPR from "../../../system/config.js";
import SystemUtils from "../../../utils/cpr-systemUtils.js";
import { toResultRow } from "../browser-formatting.js";

/**
 * Progressive scroll-triggered batch rendering and IntersectionObserver
 * lifecycle for CPRDocumentBrowser results.
 */

const DEFAULT_BATCH_SIZE = 60;

export function cancelResultsRendering(browser) {
  browser._renderGeneration = (browser._renderGeneration ?? 0) + 1;
  if (browser._loadHandle) {
    cancelAnimationFrame(browser._loadHandle);
    browser._loadHandle = null;
  }
  if (browser._scrollObserver) {
    browser._scrollObserver.disconnect();
    browser._scrollObserver = null;
  }
  if (browser._scrollSentinel) {
    browser._scrollSentinel.remove();
    browser._scrollSentinel = null;
  }
  browser._isLoadingBatch = false;
}

export function updateResultsFooter(browser, isBusy = false) {
  const footer = browser.element?.querySelector(".cpr-browser-results-footer");
  if (!footer) return;
  const done = browser._rendered >= browser._results.length;
  footer.classList.toggle("cpr-browser-loading", !done && isBusy);
  const count = footer.querySelector(".cpr-browser-result-count");
  if (count) {
    count.textContent = SystemUtils.Format("CPR.browser.showingCount", {
      shown: browser._rendered,
      total: browser._results.length,
    });
  }
}

export async function appendNextBatch(browser, generation) {
  if (
    generation !== browser._renderGeneration ||
    browser._isLoadingBatch ||
    browser._rendered >= browser._results.length
  ) {
    return;
  }

  const list = browser.element?.querySelector(".cpr-browser-results-list");
  if (!list) return;

  browser._isLoadingBatch = true;
  updateResultsFooter(browser, true);

  try {
    const batchSize = browser.constructor.BATCH_SIZE ?? DEFAULT_BATCH_SIZE;
    const startIndex = browser._rendered;
    const next = browser._results.slice(startIndex, startIndex + batchSize);
    const entryPath = `systems/${CPR.systemId}/templates/apps/browser/cpr-browser-entry.hbs`;

    const prepared = next.map((entry, offset) => {
      const collapsed = browser._collapsedGroups.has(entry.type);
      const row = toResultRow(entry);
      row.groupCollapsed = collapsed;
      row.rowParity = (startIndex + offset) % 2 === 0 ? "even" : "odd";
      return { entry, row, collapsed };
    });

    const renderedEntries = await Promise.all(
      prepared.map(({ row }) =>
        foundry.applications.handlebars.renderTemplate(entryPath, row),
      ),
    );

    // Abort if a newer filter/render invalidated this batch while awaiting templates.
    if (generation !== browser._renderGeneration || !browser.element) return;

    const currentList = browser.element.querySelector(
      ".cpr-browser-results-list",
    );
    if (!currentList) return;

    const chunks = [];
    for (let i = 0; i < prepared.length; i += 1) {
      const { entry, row, collapsed } = prepared[i];
      if (entry.type !== browser._lastGroupType) {
        browser._lastGroupType = entry.type;
        const safeType = foundry.utils.escapeHTML(entry.type);
        const safeLabel = foundry.utils.escapeHTML(row.typeLabel);
        chunks.push(
          `<li class="cpr-browser-group-header${collapsed ? " cpr-browser-group-collapsed" : ""}" data-group="${safeType}">` +
            `<i class="fa-solid fa-chevron-up fa-sm${collapsed ? " fa-flip-vertical" : ""}"></i>` +
            `<span>${safeLabel}</span></li>`,
        );
      }
      chunks.push(renderedEntries[i]);
    }

    const sentinel = browser._scrollSentinel;
    if (sentinel && sentinel.parentElement === currentList) {
      sentinel.insertAdjacentHTML("beforebegin", chunks.join(""));
    } else {
      currentList.insertAdjacentHTML("beforeend", chunks.join(""));
    }
    browser._rendered += next.length;
    if (browser._rendered >= browser._results.length) {
      browser._scrollObserver?.disconnect();
      browser._scrollObserver = null;
      browser._scrollSentinel?.remove();
      browser._scrollSentinel = null;
    }
  } finally {
    if (generation === browser._renderGeneration) {
      browser._isLoadingBatch = false;
      updateResultsFooter(browser, false);
    }
  }

  // If the rendered rows don't yet fill the scroll container (e.g. first group
  // is collapsed or viewport is tall), load one more batch on the next frame.
  if (
    generation === browser._renderGeneration &&
    browser._rendered < browser._results.length
  ) {
    const currentList = browser.element?.querySelector(
      ".cpr-browser-results-list",
    );
    if (
      currentList &&
      currentList.scrollHeight <= currentList.clientHeight + 400
    ) {
      browser._loadHandle = requestAnimationFrame(() => {
        browser._loadHandle = null;
        appendNextBatch(browser, generation);
      });
    }
  }
}

export function attachResultsScrollPagination(browser, list) {
  const generation = browser._renderGeneration;

  if (
    typeof IntersectionObserver !== "undefined" &&
    browser._results.length > 0
  ) {
    const sentinel = document.createElement("li");
    sentinel.className = "cpr-browser-scroll-sentinel";
    sentinel.setAttribute("aria-hidden", "true");
    list.append(sentinel);
    browser._scrollSentinel = sentinel;

    browser._scrollObserver = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          appendNextBatch(browser, generation);
        }
      },
      {
        root: list,
        rootMargin: "400px 0px",
      },
    );
    browser._scrollObserver.observe(sentinel);
  }

  if (browser._rendered < browser._results.length) {
    browser._loadHandle = requestAnimationFrame(() => {
      browser._loadHandle = null;
      appendNextBatch(browser, generation);
    });
  } else {
    updateResultsFooter(browser, false);
  }
}
