import LOGGER from "../../utils/cpr-logger.js";
import CPR from "../config.js";
import SystemUtils from "../../utils/cpr-systemUtils.js";
import CPRActiveEffect from "../../cpr-active-effect.js";
import {
  getActorModifierIndex,
  getCustomSkillMap,
} from "./effects-mod-index.js";

/**
 * Handlebars helpers for Active Effect display and skill modifier queries.
 * Microtask-scoped caches live in `effects-mod-index.js`.
 */
export default function registerEffectModifierHelpers() {
  Handlebars.registerHelper("cprEffectModMode", (mode, value) => {
    switch (mode) {
      case 1:
      case "multiply":
        return `*${value}`;
      case 2:
      case "add":
        return value > 0 ? `+${value}` : value;
      case "subtract":
        return value > 0 ? `-${value}` : `+${Math.abs(value)}`;
      case 3:
      case "downgrade":
        return `<=${value}`;
      case 4:
      case "upgrade":
        return `>=${value}`;
      case 5:
      case "override":
        return `=${value}`;
      default:
        return `?${value}`;
    }
  });

  Handlebars.registerHelper("cprShowEffectToggle", (effect, name) => {
    if (!effect) return false;
    if (effect.sourceName === name) return true;
    const suppressed = Boolean(effect.system?.isSuppressed);
    if (!suppressed && effect.usage !== "always") return true;
    if (suppressed && effect.usage === "toggled") return true;
    return false;
  });

  Handlebars.registerHelper("cprGetChangeNameByKey", (doc, cat, key) => {
    if (!cat) {
      let returnString = "(updating)";
      const flag =
        typeof doc?.getFlag === "function"
          ? (doc.getFlag(game.system.id, "changes") ?? {})
          : (doc?.flags?.[game.system.id]?.changes ?? {});
      const flagCount = Array.isArray(flag)
        ? flag.length
        : Object.keys(flag?.cats ?? {}).length;
      const changeCount = (doc?.system?.changes ?? doc?.changes ?? []).length;
      if (changeCount === flagCount) {
        returnString = "???";
        LOGGER.error(
          "Undefined change category! No idea what this effect changes!",
        );
      }
      return returnString;
    }
    if (cat === "custom") return key;

    // Fast path: static core config lookup (avoids scanning world/actor skills).
    const staticKey = CPR.activeEffectKeys[cat]?.[key];
    if (staticKey) {
      return SystemUtils.Localize(staticKey);
    }

    if (cat !== "skill" || !doc) {
      return key ?? "???";
    }

    let sourceDoc = doc instanceof CPRActiveEffect ? doc.parent : doc;
    if (!sourceDoc) return "???";
    if (!sourceDoc.documentName && sourceDoc.uuid) {
      const effect = foundry.utils.fromUuidSync(sourceDoc.uuid);
      if (effect?.parent) sourceDoc = effect.parent;
    }

    const customName = getCustomSkillMap(sourceDoc).get(key);
    return customName ? SystemUtils.Localize(customName) : (key ?? "???");
  });

  Handlebars.registerHelper(
    "cprGetSkillModInfo",
    (skillName, actor, infoType, options) => {
      if (!actor || !skillName) {
        if (infoType === "modList") return [];
        if (infoType === "hasSituational") return false;
        return 0;
      }

      const skillSlug = SystemUtils.slugify(skillName);
      const index = getActorModifierIndex(actor);
      const baseMods = index.get(skillSlug);
      const hearingMods = index.get(`${skillSlug}Hearing`);
      const sightMods = index.get(`${skillSlug}Sight`);

      let relevantMods = [];
      if (baseMods) relevantMods.push(...baseMods);
      if (hearingMods) relevantMods.push(...hearingMods);
      if (sightMods) relevantMods.push(...sightMods);

      const hasSituational = relevantMods.some((m) => m.isSituational);
      if (!options?.hash?.keepSituational) {
        relevantMods = relevantMods.filter((m) => !m.isSituational);
      }

      if (infoType === "hasSituational") return hasSituational;
      if (infoType === "modList") return relevantMods;
      if (infoType === "modTotal") {
        let modTotal = 0;
        for (const m of relevantMods) {
          const isAdditive =
            m.changeType === "add" ||
            m.changeType === "subtract" ||
            (m.changeType === undefined && m.changeMode === 2);
          if (!isAdditive) continue;
          const parsed = Number.parseInt(m.value, 10);
          if (Number.isFinite(parsed)) {
            modTotal +=
              m.changeType === "subtract" ? -Math.abs(parsed) : parsed;
          }
        }
        return modTotal;
      }

      return LOGGER.error("Did not pass valid string to infoType");
    },
  );
}
