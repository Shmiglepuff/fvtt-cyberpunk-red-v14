import LOGGER from "../../../utils/cpr-logger.js";
import SystemUtils from "../../../utils/cpr-systemUtils.js";

function escapeHtml(value) {
  const str = String(value ?? "");
  return typeof foundry?.utils?.escapeHTML === "function"
    ? foundry.utils.escapeHTML(str)
    : str
        .replaceAll("&", "&amp;")
        .replaceAll("<", "&lt;")
        .replaceAll(">", "&gt;")
        .replaceAll('"', "&quot;");
}

function recursiveHTML(parentItem, topLevelId, level = 0, visited = new Set()) {
  const parentId = parentItem._id ?? parentItem.id;
  if (parentId) visited.add(parentId);

  const installedItems = [...parentItem.getInstalledItems()]
    .filter(Boolean)
    .sort((a, b) => {
      if (a.type === b.type) {
        return (a.name ?? "").localeCompare(b.name ?? "", game.i18n?.lang);
      }
      let sortOrder = [];
      switch (parentItem.type) {
        case "weapon":
        case "itemUpgrade":
          sortOrder = ["ammo"];
          break;
        case "cyberdeck":
          sortOrder = ["program"];
          break;
        case "cyberware":
          sortOrder = ["cyberware"];
          break;
        default:
          break;
      }
      const orderA = sortOrder.indexOf(a.type);
      const orderB = sortOrder.indexOf(b.type);
      const rankA = orderA === -1 ? sortOrder.length : orderA;
      const rankB = orderB === -1 ? sortOrder.length : orderB;
      if (rankA !== rankB) return rankA - rankB;
      return (a.type ?? "").localeCompare(b.type ?? "", game.i18n?.lang);
    });

  let listItem = "";
  for (const childItem of installedItems) {
    const childId = childItem._id ?? childItem.id;
    if (childId && visited.has(childId)) continue;
    if (childId) visited.add(childId);

    const safeId = escapeHtml(childId);
    const safeTopId = escapeHtml(topLevelId);
    const safeName = escapeHtml(childItem.name);

    listItem += `<li class="item flexrow" data-row-level="${level}" data-top-level-parent="${safeTopId}" data-item-id="${safeId}">`;
    listItem += `  <a class="name item-view flex-center">${safeName}</a>`;
    listItem += `</li>`;
    if (childItem.system?.hasInstalled) {
      listItem += recursiveHTML(childItem, topLevelId, level + 1, visited);
    }
  }
  return listItem;
}

function _prepareSubList(element, showInstallFlag) {
  const item = game.items.get(element.dataset.entryId);
  if (!item?.system?.hasInstalled || item.system.isInstalled) return "";

  const showNested = showInstallFlag?.[item.id];
  const display = showNested ? "" : "item-hidden";
  const listItems = recursiveHTML(item, item.id);
  const safeHeader = escapeHtml(
    SystemUtils.Localize("CPR.global.generic.installedItems"),
  );
  const safeId = escapeHtml(item.id);

  return (
    `<div class="sub-list ${display}" data-items-wrapper-for-parent="${safeId}">` +
    `<ol><li class="sub-list-header flexrow">${safeHeader}</li>${listItems}</ol>` +
    `</div>`
  );
}

function _prepareChevron(itemId, showInstallFlag) {
  const display = showInstallFlag?.[itemId] ? "fa-flip-vertical" : "";
  return `<a class="toggle-install-list-button"><i class="fas fa-chevron-down ${display}"></i></a>`;
}

function _renderViewOnlyItemSheet(itemId) {
  const item = game.items.get(itemId);
  item?.sheet?.render({ force: true, editable: false });
}

async function _toggleInstalledVisibility(button) {
  const itemRow = button.closest("li[data-entry-id]");
  const itemId = itemRow?.dataset?.entryId;
  if (!itemId) return;

  const iconElement = button.querySelector("i");
  iconElement?.classList.toggle("fa-flip-vertical");

  const listRoot = button.closest(".directory-list");
  const installedRow = listRoot?.querySelector(
    `div[data-items-wrapper-for-parent="${CSS.escape(itemId)}"]`,
  );
  if (!installedRow) return;

  const isNowHidden = installedRow.classList.toggle("item-hidden");
  await game.user.setFlag(game.system.id, "showInstalledList", {
    [itemId]: !isNowHidden,
  });
}

/**
 * Inject install-tree toggles and sub-lists into the Item Directory using
 * idempotent native DOM operations and delegated listeners.
 */
const renderItemDirHooks = () => {
  Hooks.on("renderItemDirectory", (_, html) => {
    const root = html instanceof HTMLElement ? html : html?.[0];
    if (!root) return;

    const showInstallFlag =
      game.user.getFlag(game.system.id, "showInstalledList") ?? {};
    const itemElements = root.querySelectorAll(
      "li.directory-item[data-entry-id], li.item[data-entry-id]",
    );

    for (const element of itemElements) {
      const itemId = element.dataset.entryId;
      const item = itemId ? game.items.get(itemId) : null;
      if (!item) continue;

      const existingToggle = element.querySelector(".toggle-install-list-button");
      const existingSubList =
        element.nextElementSibling?.matches?.(".sub-list") &&
        element.nextElementSibling.dataset.itemsWrapperForParent === itemId
          ? element.nextElementSibling
          : null;

      if (item.system?.isInstalled) {
        element.classList.add("directory-item-hidden");
        existingToggle?.remove();
        existingSubList?.remove();
        continue;
      }

      element.classList.remove("directory-item-hidden");

      if (item.system?.hasInstalled) {
        if (!existingToggle) {
          element.insertAdjacentHTML(
            "beforeend",
            _prepareChevron(itemId, showInstallFlag),
          );
        } else {
          existingToggle
            .querySelector("i")
            ?.classList.toggle(
              "fa-flip-vertical",
              Boolean(showInstallFlag?.[itemId]),
            );
        }
        const installedListHTML = _prepareSubList(element, showInstallFlag);
        existingSubList?.remove();
        if (installedListHTML) {
          element.insertAdjacentHTML("afterend", installedListHTML);
        }
      } else {
        existingToggle?.remove();
        existingSubList?.remove();
      }
    }

    // Bind a single delegated click listener per directory root element.
    if (!root.dataset.cprInstallDirBound) {
      root.dataset.cprInstallDirBound = "1";
      root.addEventListener("click", (event) => {
        const toggleBtn = event.target?.closest?.(
          ".toggle-install-list-button",
        );
        if (toggleBtn) {
          event.preventDefault();
          event.stopPropagation();
          _toggleInstalledVisibility(toggleBtn).catch((err) =>
            LOGGER.error(err),
          );
          return;
        }
        const viewLink = event.target?.closest?.(".sub-list .item-view");
        if (viewLink) {
          event.preventDefault();
          const row = viewLink.closest("li[data-item-id]");
          if (row?.dataset?.itemId) {
            _renderViewOnlyItemSheet(row.dataset.itemId);
          }
        }
      });
    }
  });
};

export default renderItemDirHooks;
