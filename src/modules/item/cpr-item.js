import {
  wardrobeInventoryName,
  wardrobeLegacyDescription,
} from "../actor/sheet/blocks/character/character-wardrobe-data.js";
import { ContainerUtils } from "./mixins/cpr-container.js";
import { bindItemMixins } from "./blocks/item-mixins.js";
import {
  attachCompendiumInstallTree,
  cloneDropItemWithInstallTree,
  confirmAndCleanWorldContainer,
  prepareItemUpdate,
  processCreatedWorldItems,
} from "./blocks/item-lifecycle.js";
import {
  confirmItemRoll,
  dispatchCreateItemRoll,
  dispatchItemAction,
  dispatchItemUpgradeAction,
} from "./blocks/item-actions-rolls.js";

/**
 * Base CPR Item document. Core logic is organized into focused blocks under
 * `src/modules/item/blocks/`.
 *
 * @extends {Item}
 */
export default class CPRItem extends Item {
  /** @override */
  static async createDocuments(data = [], operation = {}) {
    const items = await super.createDocuments(data, operation);
    await processCreatedWorldItems(items, operation);
    return items;
  }

  /** @override */
  getRollData() {
    const actorData = this.actor?.getRollData() ?? {};
    return { ...actorData, item: this.system };
  }

  /** @override */
  async update(data = {}, options = {}) {
    const cprData = await prepareItemUpdate(this, data);
    return super.update(cprData, options);
  }

  /** @override */
  async delete(context) {
    if (!this.system.hasInstalled || this.pack || this.isEmbedded) {
      return super.delete(context);
    }
    const shouldDelete = await confirmAndCleanWorldContainer(this);
    if (!shouldDelete) return undefined;
    return super.delete(context);
  }

  loadMixins() {
    bindItemMixins(this);
  }

  /** @override */
  prepareDerivedData() {
    super.prepareDerivedData();
    if (this.type === "clothing") {
      const id = this.flags?.["cyberpunk-red-core"]?.cp2077WardrobeId;
      this.name = wardrobeInventoryName(this.name, id);
      const desc = this.system?.description;
      if (desc?.value && id) {
        const value = wardrobeLegacyDescription(desc.value, id);
        if (value !== desc.value) desc.value = value;
      }
    }
    this.loadMixins();
  }

  /** @override */
  toCompendium(pack, options) {
    const data = super.toCompendium(pack, options);
    return attachCompendiumInstallTree(this, data);
  }

  /** @override */
  static async fromDropData(data, options) {
    const item = await super.fromDropData(data, options);
    return cloneDropItemWithInstallTree(item);
  }

  /** @override */
  async importFromJSON(json) {
    const item = await super.importFromJSON(json);
    if (ContainerUtils.getInstallTreeFlag(item)) {
      return item.importInstalledToWorld(true);
    }
    return item;
  }

  doAction(actor, actionAttributes) {
    return dispatchItemAction(this, actor, actionAttributes);
  }

  _itemUpgradeAction(actor, actionAttributes) {
    return dispatchItemUpgradeAction(this, actor, actionAttributes);
  }

  async confirmRoll(cprRoll) {
    return confirmItemRoll(this, cprRoll);
  }

  toggleFavorite() {
    return this.update({ "system.favorite": !this.system.favorite });
  }

  createRoll(type, actor, extraData = {}) {
    return dispatchCreateItemRoll(this, type, actor, extraData);
  }
}
