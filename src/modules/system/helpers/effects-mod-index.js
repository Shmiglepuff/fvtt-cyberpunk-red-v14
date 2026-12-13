import SystemUtils from "../../utils/cpr-systemUtils.js";
import CPRMod from "../../rolls/cpr-modifiers.js";

/**
 * Synchronous microtask-scoped indexes of an Actor's active-effect modifiers
 * and custom skill names. Shared by `effects-modifiers.js` Handlebars helpers.
 */

/** @type {WeakMap<object, Map<string, Array<CPRMod>>>} */
const renderModIndexCache = new WeakMap();

/** @type {WeakMap<object, Map<string, string>>} */
const renderCustomSkillMapCache = new WeakMap();

export function getActorModifierIndex(actor) {
  let index = renderModIndexCache.get(actor);
  if (index) return index;

  index = new Map();
  const effects = Array.from(actor.allApplicableEffects());
  const allMods = CPRMod.getAllModifiers(effects);

  for (const mod of allMods) {
    if (typeof mod.key !== "string") continue;
    const normalizedKey = mod.key.startsWith("bonuses.")
      ? mod.key.slice("bonuses.".length)
      : mod.key;
    let bucket = index.get(normalizedKey);
    if (!bucket) {
      bucket = [];
      index.set(normalizedKey, bucket);
    }
    bucket.push(mod);
  }

  renderModIndexCache.set(actor, index);
  queueMicrotask(() => renderModIndexCache.delete(actor));
  return index;
}

export function getCustomSkillMap(sourceDoc) {
  let skillMap = renderCustomSkillMapCache.get(sourceDoc);
  if (skillMap) return skillMap;

  skillMap = new Map();
  const addSkills = (items) => {
    for (const item of items) {
      if (item.type === "skill") {
        skillMap.set(`bonuses.${SystemUtils.slugify(item.name)}`, item.name);
      }
    }
  };

  if (game.items) addSkills(game.items);
  if (
    sourceDoc.documentName === "Item" &&
    sourceDoc.isOwned &&
    sourceDoc.parent
  ) {
    addSkills(sourceDoc.parent.items);
  } else if (sourceDoc.documentName === "Actor" && sourceDoc.items) {
    addSkills(sourceDoc.items);
  }

  renderCustomSkillMapCache.set(sourceDoc, skillMap);
  queueMicrotask(() => renderCustomSkillMapCache.delete(sourceDoc));
  return skillMap;
}
