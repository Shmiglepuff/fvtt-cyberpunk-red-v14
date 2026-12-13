import {
  getMultipleOwnedItems,
  getOwnedItem,
} from "./blocks/actor-queries.js";
import {
  automaticallyStackItems,
  canStackOnto,
  createEmbeddedItemsPipeline,
  deleteEmbeddedItemsPipeline,
} from "./blocks/actor-embedded-items.js";
import {
  clearLedger,
  deltaLedgerProperty,
  isLedgerProperty,
  setLedgerProperty,
} from "./blocks/actor-ledger.js";
import {
  applyContainerTypePreset,
  recordContainerTransaction,
  resetContainerInstalledItems,
} from "./blocks/container-actor-ops.js";

/**
 * Container actors function like loot boxes, player or party stashes, stores,
 * and vending machines. Shares embedded-item, query, ledger, and container
 * operation blocks under `src/modules/actor/blocks/`.
 *
 * @extends {Actor}
 */
export default class CPRContainerActor extends Actor {
  /** @override */
  static async create(data, options) {
    const createData = data;
    const isFreshActor = typeof data.system === "undefined";
    if (isFreshActor) {
      createData.prototypeToken = {
        disposition: 0,
      };
      createData.ownership = { default: 3 };
    }
    const newContainerActor = await super.create(createData, options);
    if (!newContainerActor) return newContainerActor;
    if (
      isFreshActor ||
      !newContainerActor.getFlag(game.system.id, "container-type")
    ) {
      await newContainerActor.setContainerType("shop");
    }
    return newContainerActor;
  }

  /** @override */
  async createEmbeddedDocuments(
    embeddedName,
    items,
    context = { createInstalled: true },
  ) {
    return createEmbeddedItemsPipeline(
      this,
      embeddedName,
      items,
      context,
      (name, docs, ctx) => super.createEmbeddedDocuments(name, docs, ctx),
      {
        allowStacking: true,
        disallowRoles: true,
      },
    );
  }

  /** @override */
  async deleteEmbeddedDocuments(
    embeddedName,
    ids,
    options = {
      cprIsMigrating: false,
      unloadAmmo: true,
      deleteInstalled: false,
    },
  ) {
    return deleteEmbeddedItemsPipeline(
      this,
      embeddedName,
      ids,
      options,
      (name, deleteIds, opts) =>
        super.deleteEmbeddedDocuments(name, deleteIds, opts),
    );
  }

  async resetInstalled() {
    return resetContainerInstalledItems(this);
  }

  automaticallyStackItems(newItem) {
    return automaticallyStackItems(this, newItem);
  }

  static _canStackOnto(itemTemplates, itemMatch, newItem) {
    return canStackOnto(itemTemplates, itemMatch, newItem);
  }

  async setContainerType(containerType) {
    return applyContainerTypePreset(this, containerType);
  }

  async toggleFlag(flagName) {
    const flag = this.getFlag(game.system.id, flagName);
    if (flag === undefined || flag === false) {
      return this.setFlag(game.system.id, flagName, true);
    }
    return this.unsetFlag(game.system.id, flagName);
  }

  listRecords(prop) {
    if (prop === "wealth") {
      return foundry.utils.getProperty(this.system, `${prop}.transactions`);
    }
    return null;
  }

  isLedgerProperty(prop) {
    return isLedgerProperty(this, prop);
  }

  recordTransaction(value, reason, seller = null) {
    return recordContainerTransaction(this, value, reason, seller);
  }

  clearLedger(prop) {
    return clearLedger(this, prop);
  }

  deltaLedgerProperty(prop, value, reason) {
    return deltaLedgerProperty(this, prop, value, reason);
  }

  setLedgerProperty(prop, value, reason) {
    return setLedgerProperty(this, prop, value, reason);
  }

  getOwnedItem(itemId) {
    return getOwnedItem(this, itemId);
  }

  getMultipleOwnedItems(itemIds) {
    return getMultipleOwnedItems(this, itemIds);
  }
}
