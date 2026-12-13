import CPR from "../../system/config.js";
import SystemUtils from "../../utils/cpr-systemUtils.js";
import { buildItemChips, buildItemBreadcrumb } from "../item-chips.js";
import {
  getChipSystem,
  getItemUpgradeData,
  getRoleSelectOptions,
  getWeaponDVSelectOptions,
  getWeaponSkillSelectOptions,
} from "./blocks/item-sheet-options.js";

const TextEditor = foundry.applications.ux.TextEditor.implementation;

export {
  getChipSystem,
  getItemUpgradeData,
  getRoleSelectOptions,
  getWeaponDVSelectOptions,
  getWeaponSkillSelectOptions,
};

/**
 * Context preparation block for CPRItemSheet.
 */
export async function buildItemSheetContext(sheet, foundryData) {
  const { item } = sheet;
  foundryData.item = item;
  foundryData.system = item.system;
  foundryData.owner = item.isOwner;
  foundryData.editable = sheet.isEditable;
  foundryData.sourceDisplay = SystemUtils.FormatSourceDisplay(
    item.system.sources,
  );

  const cprData = { isGM: game.user.isGM };
  const itemType = item.type;
  const mixins = SystemUtils.getMixins(itemType);

  if (itemType === "role" || mixins.includes("attackable")) {
    if (item.isOwned && item.actor?.type !== "container") {
      cprData.relativeSkills = item.actor.itemTypes.skill;
      cprData.relativeAmmo = item.actor.itemTypes.ammo;
    } else {
      const coreSkills = await SystemUtils.GetCoreSkills();
      const worldSkills = game.items.filter((i) => i.type === "skill");
      cprData.relativeSkills = coreSkills.concat(worldSkills);
    }
  }

  if (mixins.includes("attackable")) {
    cprData.dvTableNames = await getWeaponDVSelectOptions();
    cprData.weaponSkillSelectOptions = getWeaponSkillSelectOptions(
      cprData.relativeSkills,
    );
  }

  if (mixins.includes("effects")) {
    cprData.effectNames = item.getEffectNames();
    cprData.effectNames.push({
      label: SystemUtils.Localize("CPR.itemSheet.effects.none"),
      value: "none",
    });

    cprData.allowedUsages =
      item.system.allowedUsage &&
      item.system.allowedUsage.map((use) => ({
        value: use,
        label: CPR.effectUses[use],
      }));
  }

  if (itemType === "itemUpgrade") {
    const { upgradableSelectOptions, upgradableSheetData } =
      getItemUpgradeData(item);
    cprData.upgradableTypes = upgradableSelectOptions;
    cprData.upgradableDataPoints = upgradableSheetData;
  }

  if (itemType === "role") {
    cprData.selectOptions = getRoleSelectOptions(cprData.relativeSkills);
  }

  const rawDescription = item.system.description?.value ?? "";
  foundryData.enrichedHTMLDescription = rawDescription
    ? await TextEditor.enrichHTML(rawDescription, {
        relativeTo: item,
        secrets: item.isOwner,
      })
    : "";

  const market = item.system.price?.market;
  const hasPrice = SystemUtils.hasMixin(item.type, "valuable");
  foundryData.headerBody = {
    img: item.img,
    editImg: true,
    statusUpgraded: item.system.isUpgraded,
    statusInstalled: item.system.isInstalled,
    name: SystemUtils.Localize(
      Handlebars.helpers.cprGetLocalizedlNameKey(item),
    ),
    debugId: game.settings.get(game.system.id, "debugElements")
      ? item.id
      : null,
    breadcrumb: buildItemBreadcrumb({
      type: item.type,
      system: item.system,
    }).map((label, index) => ({
      label,
      opacity: Math.max(0, 1 - 0.15 * index),
    })),
    wikiType: item.type,
    hasPrice,
    priceLabel: hasPrice
      ? SystemUtils.Format("CPR.browser.price.amount", {
          amount: Handlebars.helpers.cprNumberFormat(market, { hash: {} }),
        })
      : "",
    priceCategoryLabel: hasPrice
      ? (CPR.itemPriceCategory[
          Handlebars.helpers.cprGetPriceCategory(market)
        ] ?? "")
      : "",
    chips: buildItemChips({
      type: item.type,
      system: sheet._getChipSystem(),
    }),
    source: foundryData.sourceDisplay.source,
    sourceTooltip: foundryData.sourceDisplay.sourceTooltip,
  };

  return { ...foundryData, ...cprData };
}
