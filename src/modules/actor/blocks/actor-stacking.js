import SystemUtils from "../../utils/cpr-systemUtils.js";
import { ContainerUtils } from "../../item/mixins/cpr-container.js";

/**
 * Item stacking predicates and batched stacking operations shared by CPRActor
 * and CPRContainerActor.
 */

function toStackInt(value) {
  const parsed = parseInt(value, 10);
  return Number.isNaN(parsed) ? 1 : parsed;
}

/**
 * Detect whether a live CPRItem or plain item data object carries installed
 * items/upgrades or a serialized `cprInstallTree`. Checking all three avoids
 * losing upgrades when plain objects from `toObject()`/`duplicate()` lack the
 * `installedUpgrades` DataModel getter.
 *
 * @param {object} doc
 * @returns {boolean}
 */
function hasUpgradesOrInstalled(doc) {
  return Boolean(
    doc?.system?.installedUpgrades?.length ||
      doc?.system?.installedItems?.list?.length ||
      ContainerUtils.getInstallTreeFlag(doc)?.length,
  );
}

export function canStackOnto(itemTemplates, itemMatch, newItem) {
  if (!itemTemplates.includes("upgradable")) {
    return !hasUpgradesOrInstalled(itemMatch) && !hasUpgradesOrInstalled(newItem);
  }
  return !hasUpgradesOrInstalled(itemMatch) && !hasUpgradesOrInstalled(newItem);
}

export function findStackTarget(actor, itemTemplates, newItem) {
  return actor.items.find(
    (i) =>
      i.type === newItem.type &&
      i.name === newItem.name &&
      canStackOnto(itemTemplates, i, newItem),
  );
}

export function automaticallyStackItems(actor, newItem) {
  const itemTemplates = SystemUtils.getMixins(newItem.type);
  if (!itemTemplates.includes("stackable")) return [];
  const itemMatch = findStackTarget(actor, itemTemplates, newItem);
  if (!itemMatch) return [];

  const newAmount =
    toStackInt(itemMatch.system.amount) + toStackInt(newItem.system.amount);
  return actor.updateEmbeddedDocuments(
    "Item",
    [{ _id: itemMatch.id, "system.amount": newAmount }],
    { diff: false },
  );
}

/**
 * Partition an incoming batch of items into stack-merged updates (executed in
 * one batched `updateEmbeddedDocuments`) and remaining items to create.
 *
 * @param {Actor} actor
 * @param {Array<object>} itemsToCreate
 * @returns {Promise<{ remainingItems: Array<object>, stackedDocs: Array<CPRItem> }>}
 */
export async function stackIncomingItems(actor, itemsToCreate) {
  const dontCreate = new Set();
  const stackedAmounts = new Map();

  for (const doc of itemsToCreate) {
    if (!doc.system) continue;
    const itemTemplates = SystemUtils.getMixins(doc.type);
    if (!itemTemplates.includes("stackable")) continue;
    const itemMatch = findStackTarget(actor, itemTemplates, doc);
    if (!itemMatch) continue;

    const baseAmount = stackedAmounts.has(itemMatch.id)
      ? stackedAmounts.get(itemMatch.id)
      : toStackInt(itemMatch.system.amount);
    stackedAmounts.set(itemMatch.id, baseAmount + toStackInt(doc.system.amount));
    dontCreate.add(doc);
  }

  let stackedDocs = [];
  if (stackedAmounts.size > 0) {
    const updates = Array.from(stackedAmounts.entries()).map(
      ([_id, amount]) => ({ _id, "system.amount": amount }),
    );
    const updatedDocs = await actor.updateEmbeddedDocuments("Item", updates, {
      diff: false,
    });
    stackedDocs = Array.isArray(updatedDocs) ? updatedDocs : [];
  }

  return {
    remainingItems: itemsToCreate.filter((i) => !dontCreate.has(i)),
    stackedDocs,
  };
}
