import SystemUtils from "../../utils/cpr-systemUtils.js";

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

  const actor = await superCreate(createData, options);
  if (!actor) return actor;

  const installedItems = actor.itemTypes.cyberware
    .filter((cw) => cw.system?.core)
    .map((cw) => cw.id);
  await actor.update({ "system.installedItems.list": installedItems });
  return actor;
}
