import SystemUtils from "../../utils/cpr-systemUtils.js";
import { buildNeuroportStarterItem, isEra2077 } from "../../system/era-2077.js";

/**
 * Fresh-actor bootstrap helper: injects core skills and foundational core
 * cyberware while preserving any caller-supplied items intact.
 */

export async function createBootstrappedActor(data, options, superCreate) {
  const createData = data;
  const newActor = typeof data.system === "undefined";
  if (!newActor) {
    return superCreate(data, options);
  }

  // Preserve caller-supplied items intact (including effects/flags/install slots)
  // and only normalize core skills/cyberware injected for newly created actors.
  const existingItems = Array.isArray(data.items)
    ? data.items.map((item) => foundry.utils.duplicate(item))
    : [];
  const [coreSkills, coreCyberware] = await Promise.all([
    SystemUtils.GetCoreSkills(),
    SystemUtils.GetCoreCyberware(),
  ]);
  const containerTypes = SystemUtils.getDocTypesFromMixin("container");
  const preparedCoreItems = [...coreSkills, ...coreCyberware].map((item) => {
    const updatedSystem = foundry.utils.duplicate(item.system);
    if (containerTypes.includes(item.type)) {
      updatedSystem.installedItems.slots = 7;
      updatedSystem.installedItems.allowedTypes = ["itemUpgrade", "cyberware"];
    }
    return {
      name: item.name,
      img: item.img,
      type: item.type,
      system: updatedSystem,
    };
  });

  createData.items = existingItems.concat(preparedCoreItems);

  // Flag brand-new blank character actors BEFORE Foundry's cleanData() populates
  // default `system` fields so the Creation Mode prompt (Manual vs Wizard)
  // triggers reliably only for fresh characters and never for imports/clones.
  const isFreshCharacter =
    createData.type === "character" &&
    !options?.fromCompendium &&
    !options?.pack &&
    !options?.keepId &&
    !options?.cprSkipWizard;
  const sysId = game?.system?.id || "cyberpunk-red-core";

  // In Cyberpunk 2077 (CEMK) era mode, every brand-new character starts with
  // a free Gen-3 Neuroport (0 eb, 0 HL, 5 neuralware slots) pre-installed.
  const hasExistingNeuroport = existingItems.some(
    (it) =>
      it?.flags?.[sysId]?.isNeuroport2077 ||
      /\bneuroport\b|нейропорт/i.test(String(it?.name || "")),
  );
  if (
    createData.type === "character" &&
    !options?.fromCompendium &&
    !options?.pack &&
    !options?.keepId &&
    isEra2077() &&
    !hasExistingNeuroport
  ) {
    const lang = game?.i18n?.lang || "en";
    createData.items.push(buildNeuroportStarterItem(sysId, lang));
  }

  if (isFreshCharacter) {
    createData.flags = createData.flags || {};
    createData.flags[sysId] = {
      ...(createData.flags[sysId] || {}),
      pendingCharWizard: true,
    };
  }

  const actor = await superCreate(createData, options);
  if (!actor) return actor;

  const installedItems = actor.itemTypes.cyberware
    .filter(
      (cw) => cw.system?.core || cw.flags?.[sysId]?.isNeuroport2077 === true,
    )
    .map((cw) => cw.id);
  const neuroportItem = actor.itemTypes.cyberware.find(
    (cw) => cw.flags?.[sysId]?.isNeuroport2077 === true,
  );
  if (neuroportItem) {
    await neuroportItem.update({
      "system.isInstalled": true,
      "system.installedIn": [actor.id],
    });
  }
  await actor.update({ "system.installedItems.list": installedItems });
  return actor;
}
