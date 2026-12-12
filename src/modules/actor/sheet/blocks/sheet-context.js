import SystemUtils from "../../../utils/cpr-systemUtils.js";
import CPRMod from "../../../rolls/cpr-modifiers.js";

const TextEditor = foundry.applications.ux.TextEditor.implementation;

/**
 * Context preparation, parallel HTML enrichment, and Active Effect
 * categorization for CPRActorSheet.
 */

const CHARACTER_LIFEPATH_FIELDS = [
  ["systemLifepathCulturalOrigin", "culturalOrigin"],
  ["systemLifepathLanguages", "languages"],
  ["systemLifepathPersonality", "personality"],
  ["systemLifepathClothingStyle", "clothingStyle"],
  ["systemLifepathHairStyle", "hairStyle"],
  ["systemLifepathAffectations", "affectations"],
  ["systemLifepathValueMost", "valueMost"],
  ["systemLifepathAboutPeople", "aboutPeople"],
  ["systemLifepathValuedPerson", "valuedPerson"],
  ["systemLifepathValuedPossession", "valuedPossession"],
  ["systemLifepathFamilyBackground", "familyBackground"],
  ["systemLifepathChildhoodEnvironment", "childhoodEnvironment"],
  ["systemLifepathFamilyCrisis", "familyCrisis"],
  ["systemLifepathLifeGoals", "lifeGoals"],
  ["systemLifepathRoleLifepath", "roleLifepath"],
  ["systemLifepathFriends", "friends"],
  ["systemLifepathTragicLoveAffairs", "tragicLoveAffairs"],
  ["systemLifepathEnemies", "enemies"],
];

export async function prepareActiveEffectCategories(actor) {
  const categories = {
    permanent: {
      type: "permanent",
      label: SystemUtils.Localize(
        "CPR.characterSheet.rightPane.effects.permanent",
      ),
      effects: [],
    },
    situational: {
      type: "situational",
      label: SystemUtils.Localize(
        "CPR.characterSheet.rightPane.effects.situational",
      ),
      effects: [],
    },
    inactive: {
      type: "inactive",
      label: SystemUtils.Localize(
        "CPR.characterSheet.rightPane.effects.inactive",
      ),
      effects: [],
    },
  };

  const showStatusEffects = game.settings.get(
    game.system.id,
    "displayStatusAsActiveEffects",
  );

  for (const e of actor.allApplicableEffects()) {
    const isStatusEffect =
      (e.statuses?.size ?? 0) > 0 || e.flags?.core?.statusId !== undefined;
    if (isStatusEffect && !showStatusEffects) continue;

    const isSuppressed = Boolean(e.isSuppressed ?? e.system?.isSuppressed);
    const simplifiedEffect = {
      name: e.name,
      sourceName: e.sourceName,
      parentName: e.parent?.name ?? "",
      uuid: e.uuid,
      img: e.img,
      usage: e.usage,
      system: {
        isSuppressed,
      },
      disabled: e.disabled,
    };

    if (e.disabled || isSuppressed) {
      simplifiedEffect.changes = CPRMod.getAllModifiers([e], true);
      categories.inactive.effects.push(simplifiedEffect);
      continue;
    }

    const effectChanges = e.system?.changes ?? e.changes ?? [];
    if (effectChanges.length === 0) {
      categories.permanent.effects.push(simplifiedEffect);
      continue;
    }

    // Compute CPRMod list ONCE per active effect and split in a single pass.
    const mods = CPRMod.getAllModifiers([e]);
    const situationalMods = [];
    const permanentMods = [];
    for (const mod of mods) {
      if (mod.isSituational) situationalMods.push(mod);
      else permanentMods.push(mod);
    }

    if (situationalMods.length > 0) {
      categories.situational.effects.push({
        ...simplifiedEffect,
        system: { isSuppressed },
        changes: situationalMods,
      });
    }
    if (permanentMods.length > 0) {
      simplifiedEffect.changes = permanentMods;
      categories.permanent.effects.push(simplifiedEffect);
    }
  }

  return categories;
}

export async function buildActorSheetContext(sheet, foundryData) {
  const { actor } = sheet;
  foundryData.actor = actor;
  foundryData.system = actor.system;
  foundryData.owner = actor.isOwner;
  foundryData.editable = sheet.isEditable;

  const cprData = {
    fightData: {},
    isGM: game.user.isGM,
    isTokenSheet: Boolean(sheet.token),
    enrichedHTML: {},
    options: {
      collapsedSections: sheet.collapsedSections,
      cprContentFilter: sheet.cprContentFilter ?? "",
    },
  };

  if (actor.type === "mook" || actor.type === "character") {
    cprData.isHardened = actor.system.derivedStats.isHardened;
    cprData.fightData.fightOptions = actor.hasItemTypeEquipped("cyberdeck")
      ? "both"
      : "";
    let fightState = actor.getFlag(game.system.id, "fightState");
    if (!fightState || cprData.fightData.fightOptions !== "both") {
      fightState = "Meatspace";
    }
    cprData.fightData.fightState = fightState;
    cprData.fightData.cyberdeck =
      fightState === "Netspace" ? actor.getEquippedCyberdeck() : "";
    cprData.filteredEffects = await sheet.prepareActiveEffectCategories();
  }

  // Enrich only non-empty HTML fields in parallel with Foundry v14 options.
  const enrichOptions = { relativeTo: actor, secrets: actor.isOwner };
  const enrichTasks = [];
  const queueEnrich = (targetKey, rawValue) => {
    if (!rawValue) {
      cprData.enrichedHTML[targetKey] = "";
      return;
    }
    enrichTasks.push(
      TextEditor.enrichHTML(rawValue, enrichOptions).then((html) => {
        cprData.enrichedHTML[targetKey] = html;
      }),
    );
  };

  if (actor.type !== "container") {
    queueEnrich("systemInformationNotes", actor.system.information?.notes);
  }
  if (actor.type === "character" && actor.system.lifepath) {
    for (const [targetKey, fieldKey] of CHARACTER_LIFEPATH_FIELDS) {
      queueEnrich(targetKey, actor.system.lifepath[fieldKey]);
    }
  }

  if (enrichTasks.length > 0) {
    await Promise.all(enrichTasks);
  }

  return { ...foundryData, ...cprData };
}
