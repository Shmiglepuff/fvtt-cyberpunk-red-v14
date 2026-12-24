import { dvTableLabel } from "../../../hud/dv-display.js";
import CPR from "../../../system/config.js";
import SystemUtils from "../../../utils/cpr-systemUtils.js";
import { applyUpgradeValue } from "../../mixins/cpr-upgradable.js";

/**
 * Upgrade-adjusted chip stats and select-option builders for CPRItemSheet.
 */

const UPGRADE_ADJUSTED_FIELDS = {
  headSp: "headLocation.sp",
  bodySp: "bodyLocation.sp",
  shieldHp: "shieldHitPoints.max",
  seats: "seats",
  sdp: "sdp",
  speedCombat: "speedCombat",
  rof: "rof",
  damage: "damage",
  attackmod: "attackmod",
  magazine: "magazine.max",
  slots: "installedItems.slots",
};

export function getChipSystem(item) {
  const baseSystem = item.system;
  const isActorUpgraded =
    item.isOwned && item.actor?.type !== "container" && baseSystem.isUpgraded;
  if (!isActorUpgraded) return baseSystem;

  const chipSystem = { ...baseSystem };
  for (const [dataPoint, path] of Object.entries(UPGRADE_ADJUSTED_FIELDS)) {
    if (!foundry.utils.hasProperty(baseSystem, path)) continue;
    const baseValue = foundry.utils.getProperty(baseSystem, path);
    const adjustedValue = applyUpgradeValue(
      baseValue,
      item.getTotalUpgradeValues(dataPoint),
    );
    if (adjustedValue === baseValue) continue;

    const parts = path.split(".");
    let cursor = chipSystem;
    for (let i = 0; i < parts.length - 1; i += 1) {
      cursor[parts[i]] = { ...cursor[parts[i]] };
      cursor = cursor[parts[i]];
    }
    cursor[parts[parts.length - 1]] = adjustedValue;
  }
  return chipSystem;
}

export async function getWeaponDVSelectOptions() {
  const dvTablesNames = (await SystemUtils.GetDvTables()).map((t) => ({
    value: t.name,
    label: dvTableLabel(t.name),
  }));
  return [
    {
      value: "",
      label: SystemUtils.Localize("CPR.global.generic.notApplicable"),
    },
    ...dvTablesNames,
  ];
}

export function getWeaponSkillSelectOptions(skillsList) {
  const options = [];

  Object.entries(CPR.skillCategoriesForWeapons).forEach(([k, v]) => {
    const optionGroup = SystemUtils.Localize(v);
    const skillByCategory = skillsList
      .filter((s) => k === s.system.category)
      .sort((a, b) => a.name.localeCompare(b.name));

    skillByCategory.forEach((s) => {
      options.push({
        value: s.name,
        label: s.name,
        group: optionGroup,
      });
    });
  });

  return options;
}

export function getRoleSelectOptions(
  skillList,
  { includeMultiplier = false } = {},
) {
  const optionGroups = {
    specialOptions: SystemUtils.Localize(
      "CPR.dialog.createEditRoleAbility.specialOptions",
    ),
    list: SystemUtils.Localize("CPR.dialog.createEditRoleAbility.skillList"),
  };

  const skillOptions = [
    ...Object.entries(CPR.roleSpecialOptions).map(([k, v]) => ({
      value: k,
      label: SystemUtils.Localize(v),
      group: optionGroups.specialOptions,
    })),
    ...skillList.map((s) => ({
      value: s.name,
      label: s.name,
      group: optionGroups.list,
    })),
  ];

  const statOptions = [
    {
      value: "--",
      label: SystemUtils.Localize("CPR.global.generic.notApplicable"),
      group: optionGroups.specialOptions,
    },
    ...Object.entries(CPR.statList).map(([k, v]) => ({
      value: k,
      label: SystemUtils.Localize(v),
      group: optionGroups.list,
    })),
  ];

  const selectOptions = {
    statOptions,
    skillOptions,
  };

  if (includeMultiplier) {
    selectOptions.multiplierOptions = [0.25, 0.5, 1, 2].map((v) => ({
      value: v,
    }));
  }

  return selectOptions;
}

export function getItemUpgradeData(item) {
  const upgradableTypes = SystemUtils.getDocTypesFromMixin("upgradable");
  const upgradableSelectOptions = upgradableTypes.map((type) => ({
    value: type,
    label: CPR.objectTypes[type],
  }));

  const upgradeType = item.system.type;
  const upgradableConfigData = CPR.upgradableDataPoints[upgradeType] ?? {};
  const dataPointModTypes =
    CPR.upgradableDataPoints.upgradeConfig.configurableTypes;
  const configurableTypeKeys = Object.keys(dataPointModTypes);
  const upgradableSheetData = [];

  for (const [key, value] of Object.entries(upgradableConfigData)) {
    if (!configurableTypeKeys.includes(value.type)) continue;

    const modData = item.system.modifiers[key];
    const dataPoint = {
      key,
      localization: value.localization,
      selectOptions: foundry.utils.duplicate(dataPointModTypes),
      modData,
      disableSituational: typeof value.isSituational === "undefined",
      disableOnByDefault: !modData?.isSituational,
    };

    if (upgradeType === "clothing") delete dataPoint.selectOptions.override;
    upgradableSheetData.push(dataPoint);
  }

  return { upgradableSelectOptions, upgradableSheetData };
}
