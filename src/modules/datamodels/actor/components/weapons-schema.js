import CPRSystemDataModel from "../../system-data-model.js";
import CPR from "../../../system/config.js";

/** @type {WeakMap<object, Map<string, Array>>} */
const weaponsCache = new WeakMap();

const EQUIPPED_STATES = new Set(Object.keys(CPR.equipped));

export default class ActorWeaponsSchema extends CPRSystemDataModel {
  static defineSchema() {
    return {};
  }

  /**
   * Returns a list of weapons based on the options passed.
   *
   * @param {string} option - "all" | "available" | "owned" | "carried" | "equipped"
   * @return {Array} of CPRItems that match the filter option.
   */
  getWeapons(option) {
    const actor = this.parent?.parent;
    if (!actor?.items) return [];

    let actorCache = weaponsCache.get(actor);
    if (actorCache?.has(option)) {
      return [...actorCache.get(option)];
    }

    const weapons = actor.itemTypes?.weapon ?? [];
    const cyberWeapons = (actor.itemTypes?.cyberware ?? []).filter(
      (item) => item.system.isWeapon,
    );
    const allWeapons = [...weapons, ...cyberWeapons];
    const allUpgrades = (actor.itemTypes?.itemUpgrade ?? []).filter(
      (item) => item.system.modifiers?.secondaryWeapon?.configured,
    );

    const isAvailable = (item) =>
      EQUIPPED_STATES.has(item.system.equipped) ||
      (item.type === "cyberware" && item.system.isInstalledInActor) ||
      (item.type === "itemUpgrade" &&
        item.system.modifiers?.secondaryWeapon?.configured);

    const filterUpgrades = (upgrades, condition) =>
      upgrades.filter((upgrade) => {
        const parentId = upgrade.system.installedIn?.[0];
        if (!parentId) return false;
        const parent = actor.items.get(parentId);
        return parent && condition(parent);
      });

    let result;
    switch (option) {
      case "all": {
        result = [...allWeapons, ...allUpgrades];
        break;
      }
      case "available": {
        const availableWeapons = allWeapons.filter(isAvailable);
        const availableUpgrades = filterUpgrades(allUpgrades, isAvailable);
        result = [...availableWeapons, ...availableUpgrades];
        break;
      }
      case "owned":
      case "carried":
      case "equipped": {
        if (option === "equipped") {
          const isEquippedParent = (item) =>
            item.system.equipped === "equipped" ||
            (item.type === "cyberware" && item.system.isInstalledInActor);
          const equippedWeapons = weapons.filter(
            (item) => item.system.equipped === "equipped",
          );
          const installedCyberWeapons = cyberWeapons.filter(
            (item) => item.system.isInstalledInActor,
          );
          const equippedUpgrades = filterUpgrades(
            allUpgrades,
            isEquippedParent,
          );
          result = [
            ...equippedWeapons,
            ...equippedUpgrades,
            ...installedCyberWeapons,
          ];
        } else {
          const condition = (item) => item.system.equipped === option;
          const specificWeapons = weapons.filter(condition);
          const specificUpgrades = filterUpgrades(allUpgrades, condition);
          result = [...specificWeapons, ...specificUpgrades];
        }
        break;
      }
      default: {
        result = [];
      }
    }

    if (!actorCache) {
      actorCache = new Map();
      weaponsCache.set(actor, actorCache);
      queueMicrotask(() => weaponsCache.delete(actor));
    }
    actorCache.set(option, result);
    return [...result];
  }

  // Getters to return one of the above options from `getWeapons`
  // Accessed via `actor.system.weapons.all` etc.
  get all() {
    return this.getWeapons("all");
  }

  get available() {
    return this.getWeapons("available");
  }

  get owned() {
    return this.getWeapons("owned");
  }

  get carried() {
    return this.getWeapons("carried");
  }

  get equipped() {
    return this.getWeapons("equipped");
  }
}
