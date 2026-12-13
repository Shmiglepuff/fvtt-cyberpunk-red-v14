import SystemUtils from "../../utils/cpr-systemUtils.js";

/**
 * Container-actor preset flags, installed-item reset, and wealth ledger
 * transaction recording helpers for CPRContainerActor.
 */

const CONTAINER_TYPE_PRESETS = Object.freeze({
  shop: {
    "-=items-free": null,
    "-=players-create": null,
    "-=players-delete": null,
    "-=players-modify": null,
    "players-sell": true,
    "-=players-move": null,
  },
  loot: {
    "-=infinite-stock": null,
    "items-free": true,
    "-=players-create": null,
    "-=players-delete": null,
    "-=players-modify": null,
    "-=players-sell": null,
    "-=players-move": null,
  },
  stash: {
    "-=infinite-stock": null,
    "-=players-sell": null,
    "items-free": true,
    "players-create": true,
    "players-delete": true,
    "players-modify": true,
    "players-move": true,
  },
});

/**
 * Reset all installed item references on items held inside this container.
 *
 * @param {CPRContainerActor} actor
 */
export async function resetContainerInstalledItems(actor) {
  const containerTypes = SystemUtils.getDocTypesFromMixin("container");
  const installableTypes = SystemUtils.getDocTypesFromMixin("installable");
  const relevantItems = actor.items.filter(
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
    await actor.updateEmbeddedDocuments("Item", updateList);
  }
}

/**
 * Set the container preset type and all associated permission flags in ONE
 * atomic actor update instead of 8 sequential DB writes.
 *
 * @param {CPRContainerActor} actor
 * @param {string} containerType
 */
export function applyContainerTypePreset(actor, containerType) {
  const prefix = `flags.${game.system.id}`;
  const updates = {
    [`${prefix}.container-type`]: containerType,
  };
  const preset = CONTAINER_TYPE_PRESETS[containerType];
  if (preset) {
    for (const [flagKey, flagValue] of Object.entries(preset)) {
      updates[`${prefix}.${flagKey}`] = flagValue;
    }
  }
  return actor.update(updates);
}

/**
 * Record a wealth transaction on a container actor and update its balance.
 *
 * @param {CPRContainerActor} actor
 * @param {number} value
 * @param {string} reason
 * @param {Actor|null} [seller=null]
 */
export function recordContainerTransaction(actor, value, reason, seller = null) {
  let newValue = foundry.utils.getProperty(actor.system, "wealth.value") || 0;
  let transactionSentence = "CPR.ledger.setSentence";
  let transactionType;

  if (seller) {
    transactionType = seller.uuid === actor.uuid ? "add" : "subtract";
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
    foundry.utils.getProperty(actor.system, "wealth.transactions") ?? [];
  const entry = [
    SystemUtils.Format(transactionSentence, {
      property: "wealth",
      amount: value,
      total: newValue,
    }),
    reason,
  ];

  return actor.update({
    "system.wealth.value": newValue,
    "system.wealth.transactions": [...existingLedger, entry],
  });
}
