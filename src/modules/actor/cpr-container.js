import SystemUtils from "../utils/cpr-systemUtils.js";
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

/**
 * Container actors function like loot boxes, player or party stashes, stores,
 * and vending machines. Shares embedded-item, query, and ledger blocks with
 * CPRActor to avoid logic drift.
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

  /**
   * Reset all installed item references on items held inside this container.
   *
   * @async
   */
  async resetInstalled() {
    const containerTypes = SystemUtils.getDocTypesFromMixin("container");
    const installableTypes = SystemUtils.getDocTypesFromMixin("installable");
    const relevantItems = this.items.filter(
      (i) =>
        containerTypes.includes(i.type) || installableTypes.includes(i.type),
    );
    const updateList = [];
    for (const item of relevantItems) {
      const updateData = { _id: item.id };
      if (item.system.installedItems?.list) {
        updateData["system.installedItems.list"] = [];
      }
      if (item.system.installedItems?.slots !== undefined) {
        updateData["system.installedItems.usedSlots"] = 0;
      }
      if (item.type === "program") {
        updateData["system.isRezzed"] = false;
      }
      updateList.push(updateData);
    }

    if (updateList.length > 0) {
      await this.updateEmbeddedDocuments("Item", updateList);
    }
  }

  automaticallyStackItems(newItem) {
    return automaticallyStackItems(this, newItem);
  }

  static _canStackOnto(itemTemplates, itemMatch, newItem) {
    return canStackOnto(itemTemplates, itemMatch, newItem);
  }

  /**
   * Set the container preset type and all associated permission flags in ONE
   * atomic actor update instead of 8 sequential DB writes.
   *
   * @param {string} containerType
   */
  async setContainerType(containerType) {
    const prefix = `flags.${game.system.id}`;
    const updates = {
      [`${prefix}.container-type`]: containerType,
    };

    switch (containerType) {
      case "shop": {
        updates[`${prefix}.-=items-free`] = null;
        updates[`${prefix}.-=players-create`] = null;
        updates[`${prefix}.-=players-delete`] = null;
        updates[`${prefix}.-=players-modify`] = null;
        updates[`${prefix}.players-sell`] = true;
        updates[`${prefix}.-=players-move`] = null;
        break;
      }
      case "loot": {
        updates[`${prefix}.-=infinite-stock`] = null;
        updates[`${prefix}.items-free`] = true;
        updates[`${prefix}.-=players-create`] = null;
        updates[`${prefix}.-=players-delete`] = null;
        updates[`${prefix}.-=players-modify`] = null;
        updates[`${prefix}.-=players-sell`] = null;
        updates[`${prefix}.-=players-move`] = null;
        break;
      }
      case "stash": {
        updates[`${prefix}.-=infinite-stock`] = null;
        updates[`${prefix}.-=players-sell`] = null;
        updates[`${prefix}.items-free`] = true;
        updates[`${prefix}.players-create`] = true;
        updates[`${prefix}.players-delete`] = true;
        updates[`${prefix}.players-modify`] = true;
        updates[`${prefix}.players-move`] = true;
        break;
      }
      case "custom":
      default:
        break;
    }

    return this.update(updates);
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
    let newValue = foundry.utils.getProperty(this.system, "wealth.value") || 0;
    let transactionSentence = "CPR.ledger.setSentence";
    let transactionType;

    if (seller) {
      transactionType = seller.uuid === this.uuid ? "add" : "subtract";
    } else {
      transactionType = String(reason ?? "").split(" ")[2];
    }

    switch (transactionType) {
      case "set":
        newValue = value;
        transactionSentence = "CPR.ledger.setSentence";
        break;
      case "add":
        newValue += value;
        transactionSentence = "CPR.ledger.increaseSentence";
        break;
      case "subtract":
        newValue -= value;
        transactionSentence = "CPR.ledger.decreaseSentence";
        break;
      default:
        break;
    }

    const existingLedger =
      foundry.utils.getProperty(this.system, "wealth.transactions") ?? [];
    const entry = [
      SystemUtils.Format(transactionSentence, {
        property: "wealth",
        amount: value,
        total: newValue,
      }),
      reason,
    ];

    return this.update({
      "system.wealth.value": newValue,
      "system.wealth.transactions": [...existingLedger, entry],
    });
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
