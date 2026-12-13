import CPRSheetUtils from "../../../utils/SheetUtils.js";
import renderInstalledTree from "../../../utils/cpr-installed-tree.js";
import { ContainerUtils } from "../../../item/mixins/cpr-container.js";
import { isShopMode } from "../browser-formatting.js";
import { appendNextBatch } from "./results-pagination.js";

/**
 * Row interactions for CPRDocumentBrowser results: drag-out, group header
 * collapsing, installed-tree expansion, and installed-child inspection.
 */

export function onResultDragStart(event) {
  if (isShopMode()) {
    event.preventDefault();
    return;
  }
  const row = event.target.closest("[data-uuid]");
  if (!row) return;
  const { uuid, docClass } = row.dataset;
  event.dataTransfer.setData(
    "text/plain",
    JSON.stringify({ type: docClass, uuid }),
  );
}

export async function onInstalledNameClick(event) {
  const name = event.target.closest(".cpr-browser-installed .item-view");
  if (!name) return;
  const { itemId } = name.closest("[data-item-id]")?.dataset ?? {};
  if (!itemId) return;

  const worldItem = game.items.get(itemId);
  if (worldItem) {
    worldItem.sheet?.render({ force: true, editable: !isShopMode() });
    return;
  }

  // Compendium containers store installed children in their `cprInstallTree` flag.
  const parentRow = name.closest(".cpr-browser-row[data-uuid]");
  const parentUuid = parentRow?.dataset?.uuid;
  if (!parentUuid) return;
  const parentDoc = await foundry.utils.fromUuid(parentUuid).catch(() => null);
  if (!parentDoc || typeof parentDoc.flattenInstallTree !== "function") return;
  const tree = ContainerUtils.getInstallTreeFlag(parentDoc);
  const childData = parentDoc
    .flattenInstallTree(tree)
    .find((entry) => entry._id === itemId);
  if (!childData) return;
  const syntheticItem = new CONFIG.Item.documentClass(childData);
  syntheticItem.sheet?.render({ force: true, editable: false });
}

export function onGroupHeaderClick(browser, event) {
  const header = event.target.closest(".cpr-browser-group-header");
  if (!header) return;
  const group = header.dataset.group;
  const collapsed = !browser._collapsedGroups.has(group);
  if (collapsed) browser._collapsedGroups.add(group);
  else browser._collapsedGroups.delete(group);
  header.classList.toggle("cpr-browser-group-collapsed", collapsed);
  header.querySelector("i")?.classList.toggle("fa-flip-vertical", collapsed);

  let sibling = header.nextElementSibling;
  while (
    sibling &&
    !sibling.classList.contains("cpr-browser-group-header") &&
    !sibling.classList.contains("cpr-browser-scroll-sentinel")
  ) {
    sibling.classList.toggle("cpr-browser-hidden", collapsed);
    sibling = sibling.nextElementSibling;
  }

  // Collapsing a large group may pull the footer into view; top up if needed.
  if (collapsed && browser._rendered < browser._results.length) {
    const list = browser.element?.querySelector(".cpr-browser-results-list");
    if (list && list.scrollHeight <= list.clientHeight + 400) {
      appendNextBatch(browser, browser._renderGeneration);
    }
  }
}

function resizeInstalledTags(browser) {
  window.requestAnimationFrame(() => {
    if (browser.element) {
      CPRSheetUtils.setCssClassWidth(
        browser.element,
        ".cpr-browser-installed .type-tag",
      );
    }
  });
}

export async function toggleInstalledRow(browser, target) {
  const row = target.closest("[data-uuid]");
  if (!row || row.dataset.loadingInstalled === "1") return;

  const icon = target.querySelector("i");
  const next = row.nextElementSibling;
  if (next?.classList.contains("cpr-browser-installed")) {
    next.remove();
    icon?.classList.add("fa-flip-vertical");
    resizeInstalledTags(browser);
    return;
  }

  row.dataset.loadingInstalled = "1";
  try {
    const item = await foundry.utils.fromUuid(row.dataset.uuid);
    if (!row.isConnected) return;
    if (row.nextElementSibling?.classList.contains("cpr-browser-installed")) {
      return;
    }

    const html = item
      ? renderInstalledTree(item, {
          interactive: false,
          alwaysExpanded: true,
        }).toString()
      : "";
    if (!html) {
      icon?.classList.add("fa-flip-vertical");
      return;
    }

    const wrapper = document.createElement("li");
    wrapper.classList.add("cpr-browser-installed");
    wrapper.innerHTML = html;
    row.after(wrapper);
    icon?.classList.remove("fa-flip-vertical");
    resizeInstalledTags(browser);
  } finally {
    delete row.dataset.loadingInstalled;
  }
}
