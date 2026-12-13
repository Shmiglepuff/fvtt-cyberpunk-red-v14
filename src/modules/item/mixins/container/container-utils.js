import SystemUtils from "../../../utils/cpr-systemUtils.js";
import { cprFormPrompt } from "../../../dialog/cpr-dialog.js";

/**
 * Shared container helpers, flag accessors, and install-cycle detection.
 */
export class ContainerUtils {
  /**
   * Confirm if the user wishes to delete nested installed items or to just uninstall them.
   * @returns {Promise<Object|void>}
   */
  static async confirmContainerDelete() {
    return cprFormPrompt({
      data: {
        deleteInstalled: game.settings.get(game.system.id, "deleteContainer"),
      },
      title: SystemUtils.Localize("CPR.dialog.deleteContainer.title"),
      template: `systems/${game.system.id}/templates/dialog/cpr-delete-container-prompt.hbs`,
    });
  }

  /**
   * Get the install tree stored in the container's flags.
   *
   * @param {Object} containerObj
   * @returns {Array<Object>|undefined}
   */
  static getInstallTreeFlag(containerObj) {
    return foundry.utils.getProperty(
      containerObj?.flags,
      `${game.system.id}.cprInstallTree`,
    );
  }

  /**
   * Set the install tree stored in the container's flags.
   *
   * @param {Object} containerObj
   * @param {Array<Object>|undefined} installTree
   */
  static setInstallTreeFlag(containerObj, installTree) {
    if (!containerObj) return;
    foundry.utils.setProperty(
      containerObj,
      `flags.${game.system.id}.cprInstallTree`,
      installTree,
    );
  }
}

/**
 * Resolve the owning actor for a container (Actor itself, embedded Item's actor, or false).
 *
 * @param {Document} doc
 * @returns {Actor|false}
 */
export function resolveContainerActor(doc) {
  if (doc.documentName === "Actor") return doc;
  if (doc.isEmbedded) return doc.actor ?? false;
  return false;
}

/**
 * Resolve an item by ID either from an actor's embedded items or world items.
 *
 * @param {Actor|false} actor
 * @param {string} id
 * @returns {Item|null|undefined}
 */
export function lookupContainerItem(actor, id) {
  if (!id) return null;
  return actor ? actor.getOwnedItem(id) : game.items.get(id);
}

/**
 * Return true if installing `candidateItem` into `targetContainer` would create
 * a self-install or ancestor cycle (e.g. A -> B -> A).
 *
 * @param {Document} targetContainer
 * @param {Item} candidateItem
 * @returns {boolean}
 */
export function wouldCreateInstallCycle(targetContainer, candidateItem) {
  if (!targetContainer || !candidateItem) return false;
  if (
    targetContainer.documentName === "Item" &&
    targetContainer.id === candidateItem.id
  ) {
    return true;
  }

  // Only container items can be ancestors of targetContainer.
  if (
    targetContainer.documentName !== "Item" ||
    !SystemUtils.hasMixin(candidateItem.type, "container")
  ) {
    return false;
  }

  // Walk descendants of candidateItem; if targetContainer is reachable, installing
  // candidateItem into targetContainer would close a cycle.
  const actor = resolveContainerActor(candidateItem);
  const visited = new Set([candidateItem.id]);
  const queue = [...(candidateItem.system?.installedItems?.list ?? [])];

  while (queue.length > 0) {
    const id = queue.shift();
    if (!id || visited.has(id)) continue;
    if (id === targetContainer.id) return true;
    visited.add(id);

    const child = lookupContainerItem(actor, id);
    if (child?.system?.installedItems?.list?.length > 0) {
      for (const grandchildId of child.system.installedItems.list) {
        if (!visited.has(grandchildId)) queue.push(grandchildId);
      }
    }
  }
  return false;
}
