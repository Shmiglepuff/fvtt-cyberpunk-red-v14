import { IMG_MAP as SPLIT_PACK_IMG_MAP } from "./split-packs-maps.js";
import { IMG_MAP as AMMO_ICON_IMG_MAP } from "./ammo-icons-map.js";

/**
 * Pure DLC icon/UUID relinking tables and recursive string transformer used by
 * migration 046-relink-dlc-content.
 */

const OLD_BRANDED_WEAPONS_PACK = "cyberpunk-red-core.core_weapons-branded";
const NEW_BRANDED_WEAPONS_PACK = "cyberpunk-red-core.dlc_weapons";
const OLD_READIED_ACTION_IMG =
  "systems/cyberpunk-red-core/icons/compendium/status/readied_action.svg";
const NEW_TIMEWARP_IMG =
  "systems/cyberpunk-red-core/icons/dlc/status/timewarp.svg";

// Compose 039's legacy icon map through 040's ammo `.png -> .svg` map so
// relinking in 046 never re-introduces deleted `.png` ammo paths.
const RESOLVED_SPLIT_PACK_IMG_MAP = Object.fromEntries(
  Object.entries(SPLIT_PACK_IMG_MAP).map(([oldPath, targetPath]) => [
    oldPath,
    AMMO_ICON_IMG_MAP[targetPath] ?? targetPath,
  ]),
);

const IMG_MAP = {
  ...RESOLVED_SPLIT_PACK_IMG_MAP,
  ...AMMO_ICON_IMG_MAP,
  "systems/cyberpunk-red-core/icons/compendium/spinning_your_wheels/bulletproof_glass.svg":
    "systems/cyberpunk-red-core/icons/compendium/upgrades/bulletproof_glass.svg",
  "systems/cyberpunk-red-core/icons/compendium/spinning_your_wheels/smuggling_upgrade.svg":
    "systems/cyberpunk-red-core/icons/compendium/upgrades/smuggling_upgrade.svg",
  ...Object.fromEntries(
    [
      "beserker.svg",
      "beserker_addiction.svg",
      "deathtrance.svg",
      "piranha-smash-addiction.svg",
      "piranha-smash.svg",
      "poser_chip.svg",
      "prime_time.svg",
      "prime_time_addiction.svg",
      "sedative.svg",
      "sixgun.svg",
      "sixgun_addiction.svg",
      "timewarp.svg",
      "timewarp_addiction.svg",
      "veritas.svg",
    ].map((file) => [
      `systems/cyberpunk-red-core/icons/compendium/status/${file}`,
      `systems/cyberpunk-red-core/icons/dlc/status/${file}`,
    ]),
  ),
};

const COMPENDIUM_ICON_PREFIX = "systems/cyberpunk-red-core/icons/compendium/";
const DLC_ICON_PREFIX = "modules/cyberpunk-red-dlc/icons/";
const SYSTEM_AMMO_PREFIX = "systems/cyberpunk-red-core/icons/";

// Compile a single matcher across all legacy icon paths so rich HTML/journal
// strings are rewritten in one O(len) pass instead of 400+ replaceAll scans.
const IMG_REGEX = new RegExp(
  Object.keys(IMG_MAP)
    .map((key) => key.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"))
    .join("|"),
  "g",
);

export function relinkDlcString(value) {
  const result = value.replaceAll(
    OLD_BRANDED_WEAPONS_PACK,
    NEW_BRANDED_WEAPONS_PACK,
  );

  if (IMG_MAP[result]) return IMG_MAP[result];
  if (
    !result.includes(COMPENDIUM_ICON_PREFIX) &&
    !result.includes(DLC_ICON_PREFIX) &&
    !result.includes(SYSTEM_AMMO_PREFIX)
  ) {
    return result;
  }
  // Fast-path standalone icon paths that didn't match IMG_MAP directly.
  if (
    (result.startsWith(COMPENDIUM_ICON_PREFIX) ||
      result.startsWith(DLC_ICON_PREFIX) ||
      result.startsWith(SYSTEM_AMMO_PREFIX)) &&
    !/[\s<"']/.test(result)
  ) {
    return result;
  }

  return result.replace(IMG_REGEX, (match) => IMG_MAP[match] ?? match);
}

export function relinkDlcContent(data, { skipActorItems = false } = {}) {
  let changed = false;

  function visit(value, isEffect = false, isRoot = false) {
    if (typeof value === "string") {
      const result = relinkDlcString(value);
      if (result !== value) changed = true;
      return result;
    }

    if (!value || typeof value !== "object") return value;

    if (
      isEffect &&
      !Array.isArray(value) &&
      value.name === "Timewarp Primary" &&
      value.img === OLD_READIED_ACTION_IMG
    ) {
      value.img = NEW_TIMEWARP_IMG;
      changed = true;
    }

    if (Array.isArray(value)) {
      for (let index = 0; index < value.length; index += 1) {
        value[index] = visit(value[index], isEffect);
      }
      return value;
    }

    for (const [key, child] of Object.entries(value)) {
      if (skipActorItems && isRoot && key === "items") continue;
      value[key] = visit(child, key === "effects");
    }
    return value;
  }

  visit(data, false, true);
  return changed;
}
