import CPR from "../../system/config.js";
import SystemUtils from "../../utils/cpr-systemUtils.js";
import { enumLabel } from "./chip-primitives.js";

/**
 * Item type/subtype/quality/brand breadcrumb builders shared by the document
 * browser and item sheet headers.
 */

const typeLabel = (type) =>
  SystemUtils.Localize(CPR.objectTypes[type] ?? `TYPES.Item.${type}`);

const subtypeSegments = (type, s) => {
  switch (type) {
    case "weapon":
      return [enumLabel(CPR.weaponTypes, s.weaponType)];
    case "ammo":
      return [
        enumLabel(CPR.ammoTypes, s.type),
        enumLabel(CPR.ammoVarieties, s.variety),
      ];
    case "program": {
      const segments = [enumLabel(CPR.programClassList, s.class)];
      if (s.class === "blackice") {
        segments.push(enumLabel(CPR.blackIceType, s.blackIceType));
      }
      return segments;
    }
    case "cyberware":
      return [enumLabel(CPR.cyberwareTypes, s.type)];
    case "criticalInjury":
      return [enumLabel(CPR.criticalInjuryLocation, s.location)];
    case "itemUpgrade":
      return [enumLabel(CPR.objectTypes, s.type)];
    case "skill":
      return [enumLabel(CPR.skillCategories, s.category)];
    case "clothing":
      return [
        enumLabel(CPR.clothingTypes, s.type),
        enumLabel(CPR.clothingVarieties, s.style),
      ];
    case "armor": {
      const locations = [];
      if (s.isHeadLocation)
        locations.push(SystemUtils.Localize("CPR.global.location.head"));
      if (s.isBodyLocation)
        locations.push(SystemUtils.Localize("CPR.global.location.body"));
      if (s.isShield)
        locations.push(
          SystemUtils.Localize("CPR.browser.armorLocation.shield"),
        );
      return locations.length ? [locations.join(" & ")] : [];
    }
    default:
      return [];
  }
};

export function buildItemBreadcrumb(source, { includeType = true } = {}) {
  const { type } = source;
  const s = source.system ?? {};
  const mixins = SystemUtils.getMixins(type);

  const segments = [];
  if (includeType) segments.push(typeLabel(type));
  segments.push(...subtypeSegments(type, s));

  if (mixins.includes("quality") && ["poor", "excellent"].includes(s.quality)) {
    segments.push(enumLabel(CPR.itemQuality, s.quality));
  }

  if (s.brand) segments.push(s.brand);

  return segments.filter(Boolean);
}
