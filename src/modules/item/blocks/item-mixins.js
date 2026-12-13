import LOGGER from "../../utils/cpr-logger.js";
import SystemUtils from "../../utils/cpr-systemUtils.js";
import Attackable from "../mixins/cpr-attackable.js";
import Effects from "../mixins/cpr-effects.js";
import Electronic from "../mixins/cpr-electronic.js";
import Equippable from "../mixins/cpr-equippable.js";
import Loadable from "../mixins/cpr-loadable.js";
import Installable from "../mixins/cpr-installable.js";
import Physical from "../mixins/cpr-physical.js";
import Quality from "../mixins/cpr-quality.js";
import Stackable from "../mixins/cpr-stackable.js";
import Upgradable from "../mixins/cpr-upgradable.js";
import Valuable from "../mixins/cpr-valuable.js";
import Container from "../mixins/cpr-container.js";

/**
 * Registry of all Cyberpunk RED item mixins and one-time instance binder.
 */
export const ITEM_MIXIN_MAP = Object.freeze({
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
});

/**
 * Bind all configured mixins for an item once per instance, while refreshing
 * ephemeral DataModel-derived fields on every prepare pass.
 *
 * @param {CPRItem} item
 */
export function bindItemMixins(item) {
  if (!item._cprMixinsBound) {
    const mixins = SystemUtils.getMixins(item.type);
    for (let m = 0; m < mixins.length; m += 1) {
      const mixinFn = ITEM_MIXIN_MAP[mixins[m]];
      if (mixinFn) {
        mixinFn.call(item);
      } else {
        LOGGER.warn(`Tried to load an unknown mixin, ${mixins[m]}`);
      }
    }
    item._cprMixinsBound = true;
  }

  if (typeof item.getAllowedUsage === "function") {
    item.system.allowedUsage = item.getAllowedUsage();
  }
}
