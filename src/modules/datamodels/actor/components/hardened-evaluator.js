import SystemUtils from "../../../utils/cpr-systemUtils.js";

/**
 * Hardened-status evaluator for Cyberpunk RED characters and mooks, with
 * microtask-scoped WeakMap caching to prevent repeated full-actor scans during
 * a single sheet render.
 */

/** @type {WeakMap<object, { value: boolean, reasons: string[] }>} */
const hardenedCache = new WeakMap();

function getLocalizedSkillName(actorData, skillSlug) {
  const i18nKey = `CPR.global.itemType.skill.${skillSlug}`;
  const translatedSkill = SystemUtils.Localize(i18nKey);
  if (translatedSkill === i18nKey) {
    const skillPool = actorData.itemTypes?.skill ?? actorData.items ?? [];
    const skillItem = skillPool.find(
      (item) => SystemUtils.slugify(item.name) === skillSlug,
    );
    return skillItem?.name ?? skillSlug;
  }
  return translatedSkill;
}

export function evaluateHardenedStatus(actorData) {
  if (!actorData) {
    return { value: false, reasons: [] };
  }
  const cached = hardenedCache.get(actorData);
  if (cached) {
    return { value: cached.value, reasons: [...cached.reasons] };
  }

  const output = { value: false, reasons: [] };
  const attackSkills = SystemUtils.GetAttackableSkills(actorData);
  const actorSkills = actorData.system.skills;

  // REF >= 8 and Evasion >= 6
  if (
    actorData.system.stats.ref.value >= 8 &&
    actorSkills.evasion &&
    actorSkills.evasion.level + actorSkills.evasion.mods >= 6
  ) {
    output.value = true;
    output.reasons.push(
      SystemUtils.Format(
        "CPR.characterSheet.leftPane.hardened.reasons.refAndEvasion",
        {
          ref: SystemUtils.Localize("CPR.global.stats.ref"),
          evasion: SystemUtils.Localize("CPR.global.itemType.skill.evasion"),
        },
      ),
    );
  }

  // Can Attack with STAT + Skill + Mod >= 15
  for (const skill of attackSkills) {
    const entry = actorSkills[skill];
    if (!entry) continue;
    if (entry.level + entry.stat + entry.mods >= 15) {
      output.value = true;
      output.reasons.push(
        SystemUtils.Format(
          "CPR.characterSheet.leftPane.hardened.reasons.canAttack",
          { skillName: getLocalizedSkillName(actorData, skill) },
        ),
      );
    }
  }

  // WILL + BODY >= 16
  if (
    actorData.system.stats.will.value + actorData.system.stats.body.value >=
    16
  ) {
    output.value = true;
    output.reasons.push(
      SystemUtils.Format(
        "CPR.characterSheet.leftPane.hardened.reasons.willBody",
        {
          will: SystemUtils.Localize("CPR.global.stats.will"),
          body: SystemUtils.Localize("CPR.global.stats.body"),
        },
      ),
    );
  }

  // Weapon of >= 5000 eb
  for (const weapon of actorData.system.weapons.available) {
    if (weapon.system.price.market >= 5000) {
      output.value = true;
      output.reasons.push(
        SystemUtils.Format(
          "CPR.characterSheet.leftPane.hardened.reasons.weaponValue",
          { weaponName: weapon.name },
        ),
      );
    }
  }

  // DEX >= 8 & MOVE >= 8
  if (
    actorData.system.stats.dex.value >= 8 &&
    actorData.system.stats.move.value >= 8
  ) {
    output.value = true;
    output.reasons.push(
      SystemUtils.Format(
        "CPR.characterSheet.leftPane.hardened.reasons.dexPlusMove",
        {
          dex: SystemUtils.Localize("CPR.global.stats.dex"),
          move: SystemUtils.Localize("CPR.global.stats.move"),
        },
      ),
    );
  }

  // Autofire or any Martial Arts >= 6
  const martialArtSkills = SystemUtils.GetMartialArtSkills(actorData);
  const skillsToCheck = attackSkills.has("autofire")
    ? [...martialArtSkills, "autofire"]
    : martialArtSkills;

  for (const skill of skillsToCheck) {
    const entry = actorSkills[skill];
    if (!entry) continue;
    if (entry.level + entry.mods >= 6) {
      output.value = true;
      output.reasons.push(
        SystemUtils.Format(
          "CPR.characterSheet.leftPane.hardened.reasons.autofireMartialArts",
          { skillName: getLocalizedSkillName(actorData, skill) },
        ),
      );
    }
  }

  // Solo rank >= 4
  for (const role of actorData.itemTypes?.role ?? []) {
    if (SystemUtils.slugify(role.name) === "solo" && role.system.rank >= 4) {
      output.value = true;
      output.reasons.push(
        SystemUtils.Format(
          "CPR.characterSheet.leftPane.hardened.reasons.solo",
          { roleName: SystemUtils.Localize("CPR.global.role.solo.name") },
        ),
      );
    }
  }

  hardenedCache.set(actorData, output);
  queueMicrotask(() => hardenedCache.delete(actorData));
  return { value: output.value, reasons: [...output.reasons] };
}
