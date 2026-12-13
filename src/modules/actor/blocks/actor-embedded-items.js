import LOGGER from "../../utils/cpr-logger.js";
import Rules from "../../utils/cpr-rules.js";
import SystemUtils from "../../utils/cpr-systemUtils.js";
import { ContainerUtils } from "../../item/mixins/cpr-container.js";
import { planInstalledItemDeletion } from "../../item/installed-item-deletion.js";

/**
 * Shared embedded-item lifecycle (stacking, install-tree expansion, safe
 * sequential uninstallation on delete, and mook drag auto-equip) used by both
 * CPRActor and CPRContainerActor.
 */

export function canStackOnto(itemTemplates, itemMatch, newItem) {
  if (!itemTemplates.includes("upgradable")) return true;
  return (
    !itemMatch.system.installedUpgrades?.length &&
    !newItem.system?.installedUpgrades?.length
  );
}

export function automaticallyStackItems(actor, newItem) {
  const itemTemplates = SystemUtils.getMixins(newItem.type);
  if (!itemTemplates.includes("stackable")) return [];
  const itemMatch = actor.items.find(
    (i) => i.type === newItem.type && i.name === newItem.name,
  );
  if (!itemMatch || !canStackOnto(itemTemplates, itemMatch, newItem)) {
    return [];
  }
  const toInt = (value) => {
    const parsed = parseInt(value, 10);
    return Number.isNaN(parsed) ? 1 : parsed;
  };
  const newAmount =
    toInt(itemMatch.system.amount) + toInt(newItem.system.amount);
  return actor.updateEmbeddedDocuments(
    "Item",
    [{ _id: itemMatch.id, "system.amount": newAmount }],
    { diff: false },
  );
}

/**
 * Shared createEmbeddedDocuments pipeline for Actors & Container Actors.
 */
export async function createEmbeddedItemsPipeline(
  actor,
  embeddedName,
  items,
  context,
  superCreate,
  {
    allowStacking = false,
    disallowRoles = false,
    disallowDuplicateRoles = false,
    isMookSheet = false,
  } = {},
) {
  const ctx = context ?? {};
  const isMigration = Boolean(ctx.cprIsMigrating);
  if (isMigration || embeddedName !== "Item") {
    return superCreate(embeddedName, items, ctx);
  }

  let itemsToCreate = items;

  if (itemsToCreate.some((i) => i.system?.core)) {
    Rules.lawyer(false, "CPR.messages.dontAddCoreItems");
    itemsToCreate = itemsToCreate.filter((i) => !i.system?.core);
  }

  if (disallowRoles && itemsToCreate.some((i) => i.type === "role")) {
    SystemUtils.DisplayMessage(
      "error",
      SystemUtils.Localize("CPR.messages.cannotAddRoleToContainer"),
    );
    itemsToCreate = itemsToCreate.filter((i) => i.type !== "role");
  }

  if (disallowDuplicateRoles) {
    const isRoleDuplicate = (doc) =>
      doc.type === "role" &&
      actor.items.some((i) => i.type === "role" && i.name === doc.name);
    if (itemsToCreate.some(isRoleDuplicate)) {
      Rules.lawyer(false, "CPR.messages.roleDuplicates");
      itemsToCreate = itemsToCreate.filter((doc) => !isRoleDuplicate(doc));
    }
  }

  const stackedItemReferences = [];
  if (allowStacking && !ctx.CPRsplitStack) {
    LOGGER.debug("Attempting to stack items on an actor sheet");
    const toInt = (value) => {
      const parsed = parseInt(value, 10);
      return Number.isNaN(parsed) ? 1 : parsed;
    };
    const dontCreate = new Set();
    const stackedAmounts = new Map();
    for (const doc of itemsToCreate) {
      if (!doc.system) continue;
      const itemTemplates = SystemUtils.getMixins(doc.type);
      if (!itemTemplates.includes("stackable")) continue;
      const itemMatch = actor.items.find(
        (i) => i.type === doc.type && i.name === doc.name,
      );
      if (!itemMatch || !canStackOnto(itemTemplates, itemMatch, doc)) continue;
      const baseAmount = stackedAmounts.has(itemMatch.id)
        ? stackedAmounts.get(itemMatch.id)
        : toInt(itemMatch.system.amount);
      stackedAmounts.set(itemMatch.id, baseAmount + toInt(doc.system.amount));
      dontCreate.add(doc);
    }
    if (stackedAmounts.size > 0) {
      const updates = Array.from(stackedAmounts.entries()).map(
        ([_id, amount]) => ({ _id, "system.amount": amount }),
      );
      const updatedDocs = await actor.updateEmbeddedDocuments("Item", updates, {
        diff: false,
      });
      for (const updated of updatedDocs ?? []) {
        stackedItemReferences.push({ id: updated._id, system: {} });
      }
    }
    itemsToCreate = itemsToCreate.filter((i) => !dontCreate.has(i));
  }

  const createdItems =
    itemsToCreate.length > 0
      ? await superCreate(embeddedName, itemsToCreate, ctx)
      : [];

  // Default `createInstalled` to true when callers pass an options object without it.
  const shouldCreateInstalled = ctx.createInstalled ?? true;
  const handledInstalledItems = new Set();
  if (shouldCreateInstalled) {
    for (const item of createdItems) {
      if (!item.system.hasInstalled) continue;
      handledInstalledItems.add(item.id);
      const imported = Boolean(ContainerUtils.getInstallTreeFlag(item));
      await item.createInstalledItemsOnActor(imported);
    }

    const upgradableTypes = SystemUtils.getDocTypesFromMixin("upgradable");
    for (const item of createdItems) {
      if (handledInstalledItems.has(item.id)) continue;
      if (!upgradableTypes.includes(item.type)) continue;
      const installedUpgradeIds = item.system.installedItems?.list ?? [];
      if (installedUpgradeIds.length === 0) continue;

      const sourceUpgrades = [];
      const installTree = ContainerUtils.getInstallTreeFlag(item);
      if (installTree && installTree.length > 0) {
        for (const upgrade of installTree) {
          sourceUpgrades.push(foundry.utils.duplicate(upgrade));
        }
      } else {
        for (const upgradeId of installedUpgradeIds) {
          const sourceUpgrade =
            game.items.get(upgradeId) ?? item.actor?.getOwnedItem(upgradeId);
          if (sourceUpgrade) sourceUpgrades.push(sourceUpgrade);
        }
      }

      if (sourceUpgrades.length === 0) continue;
      const upgradeData = sourceUpgrades.map((u) =>
        typeof u.toObject === "function"
          ? u.toObject()
          : foundry.utils.duplicate(u),
      );
      const newUpgrades = await item.actor.createEmbeddedDocuments(
        "Item",
        upgradeData,
        { keepId: false, createInstalled: false, cprSkipMookAutoInstall: true },
      );
      const newUpgradeIds = newUpgrades.map((u) => u.id);
      await item.update({ "system.installedItems": { list: newUpgradeIds } });
    }
  }

  if (isMookSheet && !ctx.cprSkipMookAutoInstall) {
    for (const item of createdItems) {
      await actor.handleMookDraggedItem(item);
    }
  }

  return createdItems.concat(stackedItemReferences);
}

/**
 * Shared deleteEmbeddedDocuments pipeline for Actors & Container Actors.
 * Runs uninstallation sequentially so multi-weapon shared-ammo deletions never race.
 */
export async function deleteEmbeddedItemsPipeline(
  actor,
  embeddedName,
  ids,
  options,
  superDelete,
) {
  const opts = options ?? {};
  const isMigration = Boolean(opts.cprIsMigrating);
  if (isMigration) {
    return superDelete(embeddedName, ids, opts);
  }

  const unloadAmmo = opts.unloadAmmo ?? true;
  const deleteInstalled = opts.deleteInstalled ?? false;

  let idsToDelete = ids;
  if (embeddedName === "Item") {
    idsToDelete = planInstalledItemDeletion(actor, ids);
  }

  if (embeddedName === "Item") {
    for (const itemId of idsToDelete) {
      const item = actor.getOwnedItem(itemId);
      if (!item) continue;

      if (item.system.isInstalled) {
        await item.uninstall({ skipDialog: true });
      }

      if (item.system.hasInstalled && !deleteInstalled) {
        const installedItemsList = item.system.installedItems.list
          .map((id) => actor.getOwnedItem(id))
          .filter(Boolean);
        if (installedItemsList.length > 0) {
          await item.uninstallItems(installedItemsList, { unloadAmmo });
        }
      }
    }
  }

  return superDelete(embeddedName, idsToDelete, opts);
}

export async function handleMookDraggedItem(actor, item) {
  if (item.type === "criticalInjury") {
    return item;
  }

  const allInstalled = SystemUtils.hasMixin(item.type, "container")
    ? item.recursiveGetAllInstalledItems()
    : [];

  if (item.type === "cyberware") {
    const installResult = await actor.installCyberware(item._id);
    if (!installResult) {
      const deleteInstalled = allInstalled.map((i) => i._id);
      return actor.deleteEmbeddedDocuments(
        "Item",
        [...deleteInstalled, item._id],
        { deleteInstalled: true },
      );
    }
  }

  const updateData = [];
  if (SystemUtils.hasMixin(item.type, "equippable")) {
    updateData.push({ _id: item._id, "system.equipped": "equipped" });
  }
  for (const installed of allInstalled) {
    if (SystemUtils.hasMixin(installed.type, "equippable")) {
      updateData.push({ _id: installed._id, "system.equipped": "equipped" });
    }
  }

  if (updateData.length === 0) return [];
  return actor.updateEmbeddedDocuments("Item", updateData);
}
