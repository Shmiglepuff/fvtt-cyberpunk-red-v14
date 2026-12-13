import LOGGER from "../../../utils/cpr-logger.js";
import {
  buildItemDirectoryChevronHtml,
  buildItemDirectorySubListHtml,
} from "./item-directory-tree-html.js";

/**
 * Inject install-tree toggles and sub-lists into the Item Directory using
 * idempotent native DOM operations and delegated listeners. HTML rendering
 * lives in `item-directory-tree-html.js`.
 */

function renderViewOnlyItemSheet(itemId) {
  const item = game.items.get(itemId);
  item?.sheet?.render({ force: true, editable: false });
}

async function toggleInstalledVisibility(button) {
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

      const existingToggle = element.querySelector(
        ".toggle-install-list-button",
      );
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
            buildItemDirectoryChevronHtml(itemId, showInstallFlag),
          );
        } else {
          existingToggle
            .querySelector("i")
            ?.classList.toggle(
              "fa-flip-vertical",
              Boolean(showInstallFlag?.[itemId]),
            );
        }
        const installedListHTML = buildItemDirectorySubListHtml(
          item,
          showInstallFlag,
        );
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
          toggleInstalledVisibility(toggleBtn).catch((err) =>
            LOGGER.error(err),
          );
          return;
        }
        const viewLink = event.target?.closest?.(".sub-list .item-view");
        if (viewLink) {
          event.preventDefault();
          const row = viewLink.closest("li[data-item-id]");
          if (row?.dataset?.itemId) {
            renderViewOnlyItemSheet(row.dataset.itemId);
          }
        }
      });
    }
  });
};

export default renderItemDirHooks;
