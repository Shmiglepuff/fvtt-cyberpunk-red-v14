import LOGGER from "../../utils/cpr-logger.js";
import Rules from "../../utils/cpr-rules.js";
import SystemUtils from "../../utils/cpr-systemUtils.js";
import { ContainerUtils } from "../../item/mixins/cpr-container.js";
import { stackIncomingItems } from "./actor-stacking.js";

/**
 * Shared createEmbeddedDocuments pipeline for CPRActor and CPRContainerActor:
 * filters invalid/core/duplicate items, stacks stackables, expands install
 * trees, clones legacy upgrades, and runs mook auto-equip.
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
  if (Boolean(ctx.cprIsMigrating) || embeddedName !== "Item") {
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

  let stackedDocs = [];
  if (allowStacking && !ctx.CPRsplitStack) {
    LOGGER.debug("Attempting to stack items on an actor sheet");
    const stacked = await stackIncomingItems(actor, itemsToCreate);
    itemsToCreate = stacked.remainingItems;
    stackedDocs = stacked.stackedDocs;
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

  return createdItems.concat(stackedDocs);
}
