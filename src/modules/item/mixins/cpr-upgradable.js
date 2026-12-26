import { enabled } from "../../system/corgo/rules.js";
import { bookMagazine, info, tune } from "../../system/corgo/gear.js";
/**
 * Apply an upgrade result to a base stat value, preserving the system's
 * modifier/override semantics: a numeric override replaces the base, a numeric
 * modifier is summed onto a numeric base, and a numeric modifier applied to a
 * non-numeric base (e.g. dice damage) becomes a "base + mod" string. An empty
 * or zero upgrade value leaves the (coerced) base unchanged.
 *
 * This is the single source of truth shared by the `cprApplyUpgrade` Handlebars
 * helper and the item sheet's chip-adjustment logic.
 *
 * @param {number|string} baseValue - the un-upgraded stat value
 * @param {{type: string, value: number|string}} upgrade - the result of
 *   `getTotalUpgradeValues(dataPoint)` (`{type: "modifier"|"override", value}`)
 * @returns {number|string} the upgrade-adjusted value
 */
export const applyUpgradeValue = function applyUpgradeValue(
  baseValue,
  upgrade,
) {
  let result = Number(baseValue);
  if (Number.isNaN(result)) result = baseValue;
  if (upgrade.value === "" || upgrade.value === 0) return result;
  if (upgrade.type === "override") return upgrade.value;
  if (typeof result !== "number" || typeof upgrade.value !== "number") {
    return `${result} + ${upgrade.value}`;
  }
  return result + upgrade.value;
};

/**
 * If an item can ACCEPT upgrades (i.e. it has slots), then it should include this
 * mixin. This does not accommodate items that are upgrades.
 */
const Upgradable = function Upgradable() {
  /**
   * Given a data point that this upgrade improves, find out the type of upgrade and total up all
   * of the modifications being applied to it, and consider overrides. In some ways
   * this is a reimplementation of what Active Effects provides, returnign the "mode" and value.
   * We could not use AEs here because AE cannot modify other items, only actors. Do not confuse
   * this with the upgradeType property either, which controls what item types this upgrade is applicable for.
   *
   * @param {String} dataPoint - a stat/property/value that this upgrade modifies on the parent item
   * @returns {Object} upgradeData - an object with a key for "type" and "value" of the upgrade
   *
   */
  this.getTotalUpgradeValues = function getTotalUpgradeValues(dataPoint) {
    let upgradeNumber = 0;
    let baseOverride = -100000;
    const upgradeData = {
      type: "modifier",
      value: 0,
    };
    if (
      this.actor &&
      typeof this.system.isUpgraded === "boolean" &&
      this.system.isUpgraded
    ) {
      const { installedUpgrades } = this.system;
      const mag = dataPoint === "magazine" && this.type === "weapon";
      const fixed = mag && enabled("locked") && info(this).lockedMag;
      const capacity = mag && enabled("capacity");
      installedUpgrades.forEach((upgrade) => {
        const modifier =
          (capacity && bookMagazine(this, upgrade)) ||
          upgrade.system.modifiers[dataPoint];
        if (modifier) {
          const { type: modType, value: modValue } = modifier;
          if (
            fixed &&
            (modType === "override"
              ? modValue > this.system.magazine.max
              : modValue > 0)
          )
            return;
          if (typeof modValue === "number" && modValue !== 0) {
            if (modType === "override") {
              baseOverride = modValue > baseOverride ? modValue : baseOverride;
            } else {
              upgradeNumber += modValue;
            }
          }
        }
      });
      if (baseOverride === 0 || baseOverride === -100000) {
        upgradeData.type = "modifier";
        upgradeData.value = upgradeNumber;
      } else {
        upgradeData.type = "override";
        upgradeData.value = baseOverride;
      }
    }
    if (dataPoint === "slots") upgradeData.value += tune(this).slots ?? 0;
    return upgradeData;
  };

  /**
   * Given a data point, return an array of all modifications being applied to it. If one of the modifier types is
   * set to "override", use that value and ignore others (favoring the largest override).
   *
   * Note: We structure each object in the array similar to a CPRMod so that we can add these mods to rolls.
   *
   * @param {} dataPoint - a stat/property/value that this upgrade modifies on the parent item
   * @returns
   */
  this.getAllUpgradeMods = function getAllUpgradeMods(dataPoint) {
    const relevantUpgrades = [];
    if (
      this.actor &&
      typeof this.system.isUpgraded === "boolean" &&
      this.system.isUpgraded
    ) {
      // Get all installed upgrades.
      const { installedUpgrades } = this.system;

      // Only non-zero numeric overrides supersede modifier upgrades.
      const overrides = installedUpgrades.filter((u) => {
        const mod = u.system.modifiers[dataPoint];
        return (
          mod?.type === "override" &&
          typeof mod.value === "number" &&
          mod.value !== 0
        );
      });

      // Key and category are used to display what the bonus upgrades.
      let key;
      let category;
      switch (dataPoint) {
        case "attackmod":
          key = "bonuses.universalAttack";
          category = "combat";
          break;
        case "damage":
          key = "bonuses.universalDamage";
          category = "combat";
          break;
        default:
          break;
      }

      const activeOverrides = overrides.filter((u) => {
        const mod = u.system.modifiers[dataPoint];
        return !mod.isSituational || mod.onByDefault;
      });
      const inactiveSituationalOverrides = overrides.filter((u) => {
        const mod = u.system.modifiers[dataPoint];
        return mod.isSituational && !mod.onByDefault;
      });

      const buildMod = (upgrade, index) => {
        const mod = foundry.utils.duplicate(
          upgrade.system.modifiers[dataPoint],
        );
        mod.id = `${upgrade.name}-${key}-${index}`;
        mod.source = upgrade.name;
        mod.key = key;
        mod.category = category;
        mod.changeType = "add";
        mod.changeMode = 2;
        return mod;
      };

      if (activeOverrides.length > 0) {
        activeOverrides.sort(
          (a, b) =>
            b.system.modifiers[dataPoint].value -
            a.system.modifiers[dataPoint].value,
        );
        relevantUpgrades.push(buildMod(activeOverrides[0], 0));
      } else {
        // Inactive situational overrides do not discard regular modifier upgrades.
        installedUpgrades.forEach((u, index) => {
          const modData = u.system.modifiers[dataPoint];
          if (
            modData?.type !== "override" &&
            typeof modData?.value === "number" &&
            modData.value !== 0
          ) {
            relevantUpgrades.push(buildMod(u, index));
          }
        });
        inactiveSituationalOverrides.forEach((u, index) => {
          relevantUpgrades.push(buildMod(u, installedUpgrades.length + index));
        });
      }
    }
    return relevantUpgrades;
  };
};

export default Upgradable;
