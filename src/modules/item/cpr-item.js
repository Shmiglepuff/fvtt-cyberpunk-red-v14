import * as CPRRolls from "../rolls/cpr-rolls.js";
import LOGGER from "../utils/cpr-logger.js";
import SystemUtils from "../utils/cpr-systemUtils.js";

// Item mixins
import Attackable from "./mixins/cpr-attackable.js";
import Effects from "./mixins/cpr-effects.js";
import Electronic from "./mixins/cpr-electronic.js";
import Equippable from "./mixins/cpr-equippable.js";
import Loadable from "./mixins/cpr-loadable.js";
import Installable from "./mixins/cpr-installable.js";
import Physical from "./mixins/cpr-physical.js";
import Quality from "./mixins/cpr-quality.js";
import Stackable from "./mixins/cpr-stackable.js";
import Upgradable from "./mixins/cpr-upgradable.js";
import Valuable from "./mixins/cpr-valuable.js";
import Container, { ContainerUtils } from "./mixins/cpr-container.js";

const MIXIN_MAP = {
  attackable: Attackable,
  effects: Effects,
  electronic: Electronic,
  equippable: Equippable,
  loadable: Loadable,
  installable: Installable,
  container: Container,
  physical: Physical,
  quality: Quality,
  stackable: Stackable,
  upgradable: Upgradable,
  valuable: Valuable,
};

/**
 * Base CPR Item document.
 *
 * @extends {Item}
 */
export default class CPRItem extends Item {
  /**
   * Create items and rebuild installed-item references for newly created world items.
   *
   * @override
   */
  static async createDocuments(data = [], operation = {}) {
    const items = await super.createDocuments(data, operation);
    if (operation.cprSkipInstalledProcessing) return items;

    for (const item of items) {
      if (item.parent || item.pack) continue;

      const installTree = ContainerUtils.getInstallTreeFlag(item);
      if (installTree) {
        await item.importInstalledToWorld(true);
        continue;
      }
      if (!item.system.hasInstalled) continue;

      const installedItemList = item.system.installedItems.list
        .map((id) => game.items.get(id))
        .filter(Boolean);
      if (installedItemList.length === 0) {
        await item.update({
          "system.installedItems": { list: [], usedSlots: 0 },
        });
        continue;
      }

      // Reset slots before cloning so availableInstallSlots reflects full capacity,
      // and only proceed when the container can still accept the resolved items.
      await item.update({
        "system.installedItems": { list: [], usedSlots: 0 },
      });
      if (item.canInstallItems(installedItemList)) {
        await item.installItems(installedItemList);
      }
    }

    return items;
  }

  /** @override */
  getRollData() {
    const actorData = this.actor?.getRollData() ?? {};
    return { ...actorData, item: this.system };
  }

  /** @override */
  async update(data = {}, options = {}) {
    const cprData = data;
    const incomingType = data["system.type"] ?? data.system?.type;
    if (
      incomingType === "cyberwareInternal" ||
      incomingType === "cyberwareExternal" ||
      incomingType === "fashionware"
    ) {
      if (data.system && typeof data.system === "object") {
        cprData.system.isFoundational = false;
      } else {
        cprData["system.isFoundational"] = false;
      }
    }

    // Only normalize dvTable when explicitly included in the update payload.
    if (this.type === "weapon") {
      if (data["system.dvTable"] === null) {
        cprData["system.dvTable"] = "";
      } else if (data.system && data.system.dvTable === null) {
        cprData.system.dvTable = "";
      }
    }

    // Batch re-enabling disabled effects when switching away from toggled/snorted.
    const usage = data["system.usage"] ?? data.system?.usage;
    if (
      usage &&
      usage !== this.system.usage &&
      usage !== "toggled" &&
      usage !== "snorted"
    ) {
      const enableUpdates = [];
      for (const e of this.effects) {
        if (e.disabled) {
          enableUpdates.push({ _id: e.id, disabled: false });
        }
      }
      if (enableUpdates.length > 0) {
        await this.updateEmbeddedDocuments("ActiveEffect", enableUpdates);
      }
    }

    return super.update(cprData, options);
  }

  /** @override */
  async delete(context) {
    if (!this.system.hasInstalled || this.pack || this.isEmbedded) {
      return super.delete(context);
    }

    const formData = await ContainerUtils.confirmContainerDelete(this);
    if (!formData) {
      LOGGER.debug("Form submission cancelled or dialog closed.");
      return undefined;
    }
    if (formData.deleteInstalled) {
      const deleteItems = this.recursiveGetAllInstalledItems().map((i) => i.id);
      if (deleteItems.length > 0) {
        await Item.deleteDocuments(deleteItems);
      }

      const showInstallFlag = { [`-=${this.id}`]: null };
      deleteItems.forEach((id) => {
        showInstallFlag[`-=${id}`] = null;
      });
      await game.user.setFlag(
        game.system.id,
        "showInstalledList",
        showInstallFlag,
      );
    }
    return super.delete(context);
  }

  /**
   * Bind all mixins configured for this Item type once per document instance,
   * while refreshing ephemeral DataModel-derived fields on every prepare pass.
   *
   * @public
   */
  loadMixins() {
    if (!this._cprMixinsBound) {
      const mixins = SystemUtils.getMixins(this.type);
      for (let m = 0; m < mixins.length; m += 1) {
        const mixinFn = MIXIN_MAP[mixins[m]];
        if (mixinFn) {
          mixinFn.call(this);
        } else {
          LOGGER.warn(`Tried to load an unknown mixin, ${mixins[m]}`);
        }
      }
      this._cprMixinsBound = true;
    }

    if (typeof this.getAllowedUsage === "function") {
      this.system.allowedUsage = this.getAllowedUsage();
    }
  }

  /** @override */
  prepareDerivedData() {
    super.prepareDerivedData();
    this.loadMixins();
  }

  /** @override */
  toCompendium(pack, options) {
    const data = super.toCompendium(pack, options);

    const containerTypes = SystemUtils.getDocTypesFromMixin("container");
    if (!containerTypes.includes(this.type)) {
      return data;
    }

    const cprInstallTree = this.createInstalledObjectData();
    if (cprInstallTree) {
      data.flags = foundry.utils.duplicate(data.flags ?? this.flags ?? {});
      ContainerUtils.setInstallTreeFlag(data, cprInstallTree);
    }

    return data;
  }

  /** @override */
  static async fromDropData(data, options) {
    const item = await super.fromDropData(data, options);
    if (!item) return item;

    const containerTypes = SystemUtils.getDocTypesFromMixin("container");
    if (
      !containerTypes.includes(item.type) ||
      !item.parent ||
      !item.system.hasInstalled
    ) {
      return item;
    }

    // Clone in-memory so we attach `cprInstallTree` without mutating the source document in DB.
    const cprInstallTree = item.createInstalledObjectData();
    if (cprInstallTree) {
      return item.clone(
        { [`flags.${game.system.id}.cprInstallTree`]: cprInstallTree },
        { keepId: true },
      );
    }

    return item;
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
    switch (this.type) {
      case "cyberware":
        return this._cyberwareAction(actor, actionAttributes);
      case "itemUpgrade":
        return this._itemUpgradeAction(actor, actionAttributes);
      case "weapon":
        return this._weaponAction(actor, actionAttributes);
      case "ammo":
        return this._ammoAction(actionAttributes);
      default:
        return Promise.resolve();
    }
  }

  _itemUpgradeAction(actor, actionAttributes) {
    switch (this.system.type) {
      case "weapon":
        if (this.system.modifiers.secondaryWeapon.configured) {
          return this._weaponAction(actor, actionAttributes);
        }
        break;
      default:
    }
    return null;
  }

  async confirmRoll(cprRoll) {
    const itemType = this.type;
    const cprItemData = this.system;
    const localCprRoll = cprRoll;

    if (SystemUtils.hasMixin(itemType, "loadable")) {
      if (localCprRoll instanceof CPRRolls.CPRAttackRoll) {
        if (cprItemData.isRanged) {
          await this.dischargeItem(localCprRoll);
          const ammoType = this._getLoadedAmmoProp("type");
          if (ammoType !== undefined && ammoType !== "undefined") {
            localCprRoll.rollCardExtraArgs.ammoType = ammoType;
          }
        }
      }
      if (localCprRoll instanceof CPRRolls.CPRDamageRoll) {
        if (localCprRoll.isAutofire) {
          localCprRoll.setAutofire();
        }
      }
    }
    return localCprRoll;
  }

  toggleFavorite() {
    return this.update({ "system.favorite": !this.system.favorite });
  }

  createRoll(type, actor, extraData = {}) {
    switch (type) {
      case CPRRolls.rollTypes.SKILL:
        return this._createSkillRoll(actor);
      case CPRRolls.rollTypes.INTERFACEABILITY:
        return this._createInterfaceRoll(actor, extraData);
      case CPRRolls.rollTypes.ROLEABILITY:
        return this._createRoleRoll(type, actor, extraData);
      case CPRRolls.rollTypes.SUPPRESSIVE:
      case CPRRolls.rollTypes.AUTOFIRE:
      case CPRRolls.rollTypes.AIMED:
      case CPRRolls.rollTypes.ATTACK:
        return this._createAttackRoll(type, actor);
      case CPRRolls.rollTypes.DAMAGE: {
        const damageType = extraData.damageType ? extraData.damageType : type;
        return this._createDamageRoll(damageType, actor);
      }
      case CPRRolls.rollTypes.CYBERDECKPROGRAM:
        return this._createCyberdeckRoll(actor, extraData);
      default:
        return null;
    }
  }
}
