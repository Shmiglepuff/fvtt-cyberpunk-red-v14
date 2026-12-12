import LOGGER from "../../utils/cpr-logger.js";
import CPR from "../config.js";
import SystemUtils from "../../utils/cpr-systemUtils.js";

const PRICE_TIERS = Object.entries(CPR.itemPriceCategoryMap)
  .map(([category, rawCost]) => ({
    category,
    cost: Number.parseInt(rawCost, 10),
  }))
  .sort((a, b) => a.cost - b.cost);

const WIKI_ITEM_PAGES = Object.freeze({
  ammo: "Ammo",
  armor: "Armor",
  clothing: "Clothing",
  criticalInjury: "Critical-Injuries",
  cyberdeck: "Cyberdecks",
  cyberware: "Cyberware",
  drug: "Drugs",
  gear: "Gear",
  itemUpgrade: "Upgrades",
  netarch: "NET-Architecture",
  program: "Programs",
  role: "Roles",
  skill: "Skills",
  vehicle: "Vehicles",
  weapon: "Weapons",
});

export default function registerConfigSystemHelpers() {
  Handlebars.registerHelper("cprFindConfigValue", (obj, key) => {
    if (obj in CPR) {
      return CPR[obj][key];
    }
    return "INVALID_KEY";
  });

  Handlebars.registerHelper("cprFindConfigObj", (obj) => {
    if (obj in CPR) {
      return CPR[obj];
    }
    return "INVALID_LIST";
  });

  Handlebars.registerHelper("cprSystemConfig", (settingName) =>
    game.settings.get(game.system.id, settingName),
  );

  /**
   * Stat tooltip keys preserved for unused-string CI checks:
   * "CPR.global.stats.bodyToolTip"
   * "CPR.global.stats.coolToolTip"
   * "CPR.global.stats.dexToolTip"
   * "CPR.global.stats.empToolTip"
   * "CPR.global.stats.intToolTip"
   * "CPR.global.stats.luckToolTip"
   * "CPR.global.stats.moveToolTip"
   * "CPR.global.stats.refToolTip"
   * "CPR.global.stats.techToolTip"
   * "CPR.global.stats.willToolTip"
   */
  Handlebars.registerHelper("cprGetStatToolTip", (stat) =>
    SystemUtils.Localize(`${CPR.statList[stat]}ToolTip`),
  );

  Handlebars.registerHelper("cprHasTemplate", (itemType, templateName) =>
    SystemUtils.hasMixin(itemType, templateName),
  );

  Handlebars.registerHelper("cprGetTemplates", (itemType) =>
    SystemUtils.getMixins(itemType),
  );

  Handlebars.registerHelper("cprGetPriceCategory", (price) => {
    const numericPrice = Number(price) || 0;
    let priceCategory = "free";
    for (const tier of PRICE_TIERS) {
      if (tier.cost <= numericPrice) {
        priceCategory = tier.category;
      } else if (priceCategory === "free" && numericPrice > 0) {
        priceCategory = tier.category;
      }
    }
    return priceCategory;
  });

  Handlebars.registerHelper("cprDebug", (msg) => {
    LOGGER.debug(msg);
  });

  Handlebars.registerHelper("cprWikiLink", (string) => {
    const page = WIKI_ITEM_PAGES[string];
    if (!page) return string;
    const gitlabUrl = `https://gitlab.com/cyberpunk-red-team/fvtt-${game.system.id}`;
    return `${gitlabUrl}/-/wikis/System-Documentation/Items/${page}`;
  });
}
