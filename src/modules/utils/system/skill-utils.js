import { slugify } from "./i18n-text-utils.js";

const WEAPON_SKILL_CATEGORIES = new Set([
  "rangedweaponSkills",
  "fightingSkills",
]);
const EXCLUDED_ATTACK_SKILLS = new Set(["evasion"]);

/**
 * Retrieve the slugified martial art skill names on an actor.
 *
 * @param {object} actorData
 * @returns {Set<string>}
 */
export function GetMartialArtSkills(actorData) {
  const martialArtSkills = new Set();
  for (const item of actorData?.itemTypes?.skill ?? []) {
    if (item.system.skillType === "martialArt") {
      martialArtSkills.add(slugify(item.name));
    }
  }
  return martialArtSkills;
}

/**
 * Retrieve all slugified attackable skills on an actor (fighting, ranged,
 * martial arts, plus every non-empty weaponSkill on owned weapons).
 *
 * @param {object} actorData
 * @returns {Set<string>}
 */
export function GetAttackableSkills(actorData) {
  const attackSkills = new Set();

  for (const item of actorData?.itemTypes?.skill ?? []) {
    const slug = slugify(item.name);
    if (item.system.skillType === "martialArt") {
      attackSkills.add(slug);
    }
    if (
      WEAPON_SKILL_CATEGORIES.has(item.system.category) &&
      !EXCLUDED_ATTACK_SKILLS.has(slug)
    ) {
      attackSkills.add(slug);
    }
  }

  for (const weapon of actorData?.system?.weapons?.available ?? []) {
    const weaponSkill = weapon?.system?.weaponSkill;
    if (weaponSkill) {
      attackSkills.add(slugify(weaponSkill));
    }
  }

  return attackSkills;
}
