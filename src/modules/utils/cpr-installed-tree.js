import SystemUtils from "./cpr-systemUtils.js";
import { ContainerUtils } from "../item/mixins/cpr-container.js";

function escapeHtml(value) {
  const str = String(value ?? "");
  if (typeof foundry?.utils?.escapeHTML === "function") {
    return foundry.utils.escapeHTML(str);
  }
  if (typeof Handlebars?.escapeExpression === "function") {
    return Handlebars.escapeExpression(str);
  }
  return str
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

/**
 * Render the nested tree of items installed in a container item as an HTML
 * fragment. Shared by the item/actor sheets (interactive) and the document
 * browser (read-only) so the two never drift apart.
 *
 * @param {CPRItem} item - the top-level container item
 * @param {object} [options]
 * @param {boolean} [options.interactive=true]
 * @param {boolean} [options.isItemSheet=false]
 * @param {boolean} [options.alwaysExpanded=false]
 * @returns {Handlebars.SafeString}
 */
export default function renderInstalledTree(item, options = {}) {
  const {
    interactive = true,
    isItemSheet = false,
    alwaysExpanded = false,
  } = options;

  if (!item?.system?.hasInstalled) return new Handlebars.SafeString("");

  const inItemPack = item.pack && !item.isEmbedded;
  const visited = new Set();
  if (item._id ?? item.id) visited.add(item._id ?? item.id);

  /**
   * @param {CPRItem|object} parentItem
   * @param {number} [level=0]
   * @returns {string}
   */
  function recursiveHTML(parentItem, level = 0) {
    const installedItems = inItemPack
      ? ContainerUtils.getInstallTreeFlag(parentItem)
      : parentItem.getInstalledItems();
    if (!Array.isArray(installedItems) || installedItems.length === 0)
      return "";

    const sortedInstalled = [...installedItems]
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
        return sortOrder.indexOf(a.type) > sortOrder.indexOf(b.type) ? -1 : 1;
      });

    let html = "";
    for (const childItem of sortedInstalled) {
      const childId = childItem._id ?? childItem.id;
      if (childId && visited.has(childId)) continue;
      if (childId) visited.add(childId);

      const safeChildId = escapeHtml(childId);
      const safeParentId = escapeHtml(parentItem._id ?? parentItem.id);
      const safeChildType = escapeHtml(childItem.type);
      const safeChildName = escapeHtml(childItem.name);
      const localizedType = escapeHtml(
        SystemUtils.Localize(`TYPES.Item.${childItem.type}`),
      );

      let actions = "";
      if (interactive) {
        let uninstallIcon = "fa-arrow-right-from-bracket";
        const uninstallTooltip = escapeHtml(
          SystemUtils.Localize("CPR.actorSheets.commonActions.uninstall"),
        );
        switch (childItem.type) {
          case "itemUpgrade": {
            if (
              childItem.system?.type === "weapon" &&
              childItem.system?.isRanged &&
              !isItemSheet
            ) {
              const reloadTooltip = escapeHtml(
                SystemUtils.Localize(
                  "CPR.actorSheets.commonActions.changeAmmo",
                ),
              );
              actions += `<a class="item-action" data-item-id="${safeChildId}" data-action="select-ammo">`;
              actions += `  <i class="fas fa-arrow-right-arrow-left" data-tooltip="${reloadTooltip}"></i>`;
              actions += `</a>`;
            }
            break;
          }
          case "program":
            uninstallIcon = "fa-folder-minus";
            break;
          default:
            break;
        }
        actions += `<a class="uninstall-single-item" data-item-id="${safeChildId}" data-direct-parent="${safeParentId}">`;
        actions += `  <i class="fas ${uninstallIcon}" data-tooltip="${uninstallTooltip}"></i>`;
        actions += `</a>`;
      }

      html += `<li class="item flexrow" data-row-level="${level}"
                     data-item-id="${safeChildId}"
                     data-item-category="${safeChildType}">`;
      html += `  <a class="name item-view flex-center"><span class="type-tag">${localizedType}</span> ${safeChildName}</a>`;
      html += `  <div class="action-container">`;
      html += `    ${actions}`;
      html += `  </div>`;
      html += `</li>`;

      if (childItem.system?.installedItems?.list?.length > 0) {
        html += recursiveHTML(childItem, level + 1);
      }
    }
    return html;
  }

  const inner = recursiveHTML(item);
  if (!inner) return new Handlebars.SafeString("");

  const visible =
    alwaysExpanded ||
    isItemSheet ||
    item.actor?.flags?.[game.system.id]?.showInstalled?.[item.id];
  const display = visible ? "" : "item-hidden";
  const safeTopId = escapeHtml(item.id);

  return new Handlebars.SafeString(
    `<div class="sub-list ${display}" data-items-wrapper-for-parent="${safeTopId}" style="padding: 0;"><ol>${inner}</ol></div>`,
  );
}
