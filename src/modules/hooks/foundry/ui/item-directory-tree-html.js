import SystemUtils from "../../../utils/cpr-systemUtils.js";

/**
 * Pure HTML builders for installed-item sub-lists and chevron toggles in the
 * Foundry Item Directory sidebar.
 */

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

function getPreferredChildOrder(parentType) {
  switch (parentType) {
    case "weapon":
    case "itemUpgrade":
      return ["ammo"];
    case "cyberdeck":
      return ["program"];
    case "cyberware":
      return ["cyberware"];
    default:
      return [];
  }
}

function renderRecursiveSubItems(
  parentItem,
  topLevelId,
  level = 0,
  visited = new Set(),
) {
  const parentId = parentItem._id ?? parentItem.id;
  if (parentId) visited.add(parentId);

  const sortOrder = getPreferredChildOrder(parentItem.type);
  const installedItems = [...parentItem.getInstalledItems()]
    .filter(Boolean)
    .sort((a, b) => {
      if (a.type === b.type) {
        return (a.name ?? "").localeCompare(b.name ?? "", game.i18n?.lang);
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
      listItem += renderRecursiveSubItems(
        childItem,
        topLevelId,
        level + 1,
        visited,
      );
    }
  }
  return listItem;
}

export function buildItemDirectorySubListHtml(item, showInstallFlag) {
  if (!item?.system?.hasInstalled || item.system.isInstalled) return "";

  const display = showInstallFlag?.[item.id] ? "" : "item-hidden";
  const listItems = renderRecursiveSubItems(item, item.id);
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

export function buildItemDirectoryChevronHtml(itemId, showInstallFlag) {
  const display = showInstallFlag?.[itemId] ? "fa-flip-vertical" : "";
  return `<a class="toggle-install-list-button"><i class="fas fa-chevron-down ${display}"></i></a>`;
}
