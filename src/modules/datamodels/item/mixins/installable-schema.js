import CPR from "../../../system/config.js";
import CPRSystemDataModel from "../../system-data-model.js";

/**
 * Microtask-scoped reverse index mapping each child item ID to the parent IDs
 * that list it in `system.installedItems.list`. Eliminates O(N^2) scans during
 * sheet rendering and automatically invalidates on the next microtask.
 *
 * @type {WeakMap<object, Map<string, string[]>>}
 */
const reverseInstallIndexCache = new WeakMap();

function getActorInstallIndex(actor) {
  let index = reverseInstallIndexCache.get(actor);
  if (index) return index;

  index = new Map();
  const addEntry = (childId, parentId) => {
    if (!childId) return;
    let parents = index.get(childId);
    if (!parents) {
      parents = [];
      index.set(childId, parents);
    }
    parents.push(parentId);
  };

  // Container actors do not have `installedItems.list`.
  for (const childId of actor.system?.installedItems?.list ?? []) {
    addEntry(childId, actor.id);
  }
  for (const item of actor.items ?? []) {
    const list = item.system?.installedItems?.list;
    if (!Array.isArray(list) || list.length === 0) continue;
    for (const childId of list) {
      addEntry(childId, item.id);
    }
  }

  reverseInstallIndexCache.set(actor, index);
  queueMicrotask(() => reverseInstallIndexCache.delete(actor));
  return index;
}

function getWorldInstallIndex() {
  const worldItems = game?.items;
  if (!worldItems) return null;

  let index = reverseInstallIndexCache.get(worldItems);
  if (index) return index;

  index = new Map();
  for (const item of worldItems) {
    const list = item.system?.installedItems?.list;
    if (!Array.isArray(list) || list.length === 0) continue;
    for (const childId of list) {
      if (!childId) continue;
      let parents = index.get(childId);
      if (!parents) {
        parents = [];
        index.set(childId, parents);
      }
      parents.push(item.id);
    }
  }

  reverseInstallIndexCache.set(worldItems, index);
  queueMicrotask(() => reverseInstallIndexCache.delete(worldItems));
  return index;
}

export default class InstallableSchema extends CPRSystemDataModel {
  static mixinName = "installable";

  static defineSchema({ initialSize = 1 } = {}) {
    const { fields } = foundry.data;
    return {
      installLocation: new fields.StringField({
        initial: "mall",
        choices: Object.keys(CPR.cyberwareInstallList),
      }),
      size: new fields.NumberField({
        required: true,
        nullable: false,
        integer: true,
        initial: initialSize,
        min: 0,
      }),
    };
  }

  /**
   * This and `installedIn` are getters so that `containerItem.system.installedItems.list` is
   * always the source of truth for what is installed where.
   *
   * @getter
   * @returns {Boolean} - whether or not this is installed in an actor/item.
   */
  get isInstalled() {
    if (!this.parent || this.parent.pack) return false;
    const { id } = this.parent;
    if (!id) return false;
    const actor = this.parent.isEmbedded ? this.parent.actor : false;
    if (actor) {
      return (getActorInstallIndex(actor).get(id)?.length ?? 0) > 0;
    }
    const worldIndex = getWorldInstallIndex();
    return (worldIndex?.get(id)?.length ?? 0) > 0;
  }

  /**
   * World installable items can be installed into multiple other world items.
   *
   * Most actor embedded items should only be installed in a single other embedded item.
   * Ammo is the exception. Ammo can be installed into multiple different weapons.
   *
   * @getter
   * @returns {Array<String>} - the id or list of ids of the item(s) that this is installed in.
   */
  get installedIn() {
    if (!this.parent || this.parent.pack) return [];
    const { id } = this.parent;
    if (!id) return [];
    const actor = this.parent.isEmbedded ? this.parent.actor : false;
    if (actor) {
      const parents = getActorInstallIndex(actor).get(id);
      if (!parents || parents.length === 0) return [];
      if (parents.includes(actor.id)) return [actor.id];
      return [...parents];
    }
    const worldIndex = getWorldInstallIndex();
    const parents = worldIndex?.get(id);
    return parents ? [...parents] : [];
  }

  /**
   * There are times it may be useful to know how many layers deep an item is installed. For example,
   * a Skill Chip in a Chipware Socket in a Neural Ware in an Actor is 3 layers deep:
   *
   * Actor (Depth: 0) -> Neural Ware (Depth: 1) -> Chipware Socket (Depth: 2) -> Skill Chip (Depth: 3)
   *
   * @getter
   * @returns {Number} - The amount of layers deep that this item is installed. Returns 0 if uninstalled.
   */
  get installDepth() {
    if (!this.parent || this.parent.pack) return 0;
    const visited = new Set();
    let depth = 0;
    let doc = this.parent;

    while (doc && !visited.has(doc.id)) {
      visited.add(doc.id);
      if (!doc.system?.isInstalled || doc.documentName === "Actor") break;
      const parentId = doc.system.installedIn?.[0];
      if (!parentId) break;

      const actor = doc.isEmbedded ? doc.actor : false;
      let parentDoc;
      if (actor) {
        parentDoc =
          parentId === actor.id ? actor : actor.getOwnedItem(parentId);
      } else {
        parentDoc = game?.items?.get(parentId);
      }
      if (!parentDoc || visited.has(parentDoc.id)) break;
      depth += 1;
      doc = parentDoc;
    }

    return depth;
  }
}
