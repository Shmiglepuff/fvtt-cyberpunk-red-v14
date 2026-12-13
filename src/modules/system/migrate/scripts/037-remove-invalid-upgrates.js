import BaseMigrationScript from "../base-migration-script.js";

/**
 * For all actors, remove from all weapons any upgradeItems that cannot be found
 * either in the actor inventory, or in the game items.
 */
export default class RemoveInvalidUpgrates extends BaseMigrationScript {
  static version = 37;

  static name =
    "Weapons, remove invalid/undefnied/unfindable items from weapon installedItems";

  static documentFilters = {
    Actor: { types: ["character", "container", "mook"], mixins: [] },
  };

  async updateActor(actorData) {
    const items = Array.isArray(actorData.items) ? actorData.items : [];
    const validInstallablesById = new Map();
    for (const actorItem of items) {
      if (
        actorItem?._id &&
        (actorItem.type === "ammo" || actorItem.type === "itemUpgrade")
      ) {
        validInstallablesById.set(actorItem._id, actorItem);
      }
    }

    for (const itemData of items) {
      if (itemData?.type !== "weapon") continue;
      const installedItems = itemData.system?.installedItems?.list;
      if (!Array.isArray(installedItems) || installedItems.length === 0) {
        continue;
      }

      const validatedInstalledItems = [];
      let usedSlots = 0;
      for (const id of installedItems) {
        const match = validInstallablesById.get(id);
        if (match) {
          validatedInstalledItems.push(id);
          usedSlots += Number(match.system?.size) || 0;
        }
      }
      itemData.system.installedItems.list = validatedInstalledItems;
      itemData.system.installedItems.usedSlots = usedSlots;
    }
  }
}
