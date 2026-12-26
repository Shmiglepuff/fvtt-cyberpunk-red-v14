import { powerSize, effectiveUsed } from "../corgo/gear.js";
import CPR from "../config.js";
import SystemUtils from "../../utils/cpr-systemUtils.js";
import renderInstalledTree from "../../utils/cpr-installed-tree.js";
import { applyUpgradeValue } from "../../item/mixins/cpr-upgradable.js";

const MOOK_CYBERWARE_EXCLUSIONS = new Set([
  "cyberwareInternal",
  "cyberwareExternal",
  "fashionware",
]);

export default function registerActorItemHelpers() {
  Handlebars.registerHelper("cprGetOwnedItem", (actor, itemId) => {
    if (!itemId) return undefined;
    if (!actor) {
      return game.items.get(itemId) ?? foundry.utils.fromUuidSync(itemId);
    }
    return actor.getOwnedItem(itemId);
  });

  Handlebars.registerHelper("cprItemIdFromName", (itemName, itemType) => {
    const item = game.items.find(
      (i) => i.name === itemName && i.type === itemType,
    );
    return item !== undefined ? item._id : "DOES NOT EXIST";
  });

  Handlebars.registerHelper("cprGetMookCyberware", (mook) => {
    const installedCyberwareList = [];
    for (const installedId of mook?.system?.installedItems?.list ?? []) {
      const item = mook.getOwnedItem(installedId);
      if (!item || item.type !== "cyberware") continue;
      const optionals = [];
      if (item.system.hasInstalled) {
        for (const optionalId of item.system.installedItems.list) {
          const optionalItem = mook.getOwnedItem(optionalId);
          if (optionalItem) optionals.push(optionalItem);
        }
      }
      installedCyberwareList.push({ foundation: item, optionals });
    }
    return installedCyberwareList;
  });

  Handlebars.registerHelper("cprGetMookCyberwareLength", (mook) => {
    let count = 0;
    for (const installedId of mook?.system?.installedItems?.list ?? []) {
      const item = mook.getOwnedItem(installedId);
      if (
        !item ||
        item.type !== "cyberware" ||
        MOOK_CYBERWARE_EXCLUSIONS.has(item.system.type)
      ) {
        continue;
      }
      count += 1;
      if (item.system.hasInstalled) {
        for (const optionalId of item.system.installedItems.list) {
          if (mook.getOwnedItem(optionalId)) count += 1;
        }
      }
    }
    return count;
  });

  Handlebars.registerHelper("cprIsUpgradable", (item) => {
    if (!item) return false;
    return (
      SystemUtils.hasMixin(item.type, "upgradable") &&
      Boolean(item.system?.installedItems?.allowed) &&
      Boolean(
        item.system?.installedItems?.allowedTypes?.includes("itemUpgrade"),
      )
    );
  });

  Handlebars.registerHelper(
    "cprListInstalledItems",
    (item, delimiter = " ") => {
      const actor = item?.actor;
      const itemList = item?.system?.installedItems?.list;
      if (!actor || !Array.isArray(itemList) || itemList.length === 0) {
        return "";
      }
      // Handlebars passes its options hash object as the last argument when omitted.
      const sep = typeof delimiter === "string" ? delimiter : " ";
      let returnString = "";
      for (const itemId of itemList) {
        const installedItem = actor.getOwnedItem(itemId);
        if (installedItem) {
          const itemType = SystemUtils.Localize(
            CPR.objectTypes[installedItem.type],
          );
          returnString += `${installedItem.name} (${itemType})${sep}`;
        }
      }
      return returnString;
    },
  );

  Handlebars.registerHelper("cprNestedInstalledGearTab", (item, options) =>
    renderInstalledTree(item, { isItemSheet: !!options?.hash?.isItemSheet }),
  );

  Handlebars.registerHelper(
    "cprIndentCyberware",
    (depth) =>
      new Handlebars.SafeString(
        `style="padding-left:${Number(depth) || 0}rem;"`,
      ),
  );

  Handlebars.registerHelper("cprShowUpgrade", (obj, dataPoint) => {
    if (!obj) return "";
    const itemType = obj.type;
    if (
      SystemUtils.hasMixin(itemType, "upgradable") &&
      obj.system?.isUpgraded
    ) {
      const upgradeData = obj.getTotalUpgradeValues(dataPoint);
      if (upgradeData.value !== 0 && upgradeData.value !== "") {
        const modSource =
          itemType === "weapon"
            ? SystemUtils.Localize("CPR.itemSheet.weapon.attachments")
            : SystemUtils.Localize("CPR.itemSheet.common.upgrades");
        return `(${SystemUtils.Format("CPR.itemSheet.common.modifierChange", {
          modSource,
          modType: upgradeData.type,
          value: upgradeData.value,
        })})`;
      }
    }
    return "";
  });

  Handlebars.registerHelper("cprItemSize", powerSize);
  Handlebars.registerHelper("cprUsedSlots", effectiveUsed);
  Handlebars.registerHelper("cprApplyUpgrade", (obj, baseValue, dataPoint) => {
    if (!obj) return baseValue;
    const upgrade =
      SystemUtils.hasMixin(obj.type, "upgradable") && obj.system?.isUpgraded
        ? obj.getTotalUpgradeValues(dataPoint)
        : { type: "modifier", value: 0 };
    return applyUpgradeValue(baseValue, upgrade);
  });
}
