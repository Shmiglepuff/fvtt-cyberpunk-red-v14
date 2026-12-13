import ActorUtils from "../../utils/ActorUtils.js";
import SystemUtils from "../../utils/cpr-systemUtils.js";

/**
 * Create a default Black ICE Actor on first run (invoked sequentially from
 * `cpr.js` after new-world stamping and migration checks complete, preventing
 * any race against `MigrationRunner.stampClassification`).
 *
 * @returns {Promise<void>}
 */
export async function ensureDefaultBlackIceActor() {
  if (game.users.activeGM !== game.user) return;
  if (game.cpr?.MigrationRunner?.needsMigration) return;

  const settingKey = "firstRunCreateBlackIceActor";
  if (game.settings.get(game.system.id, settingKey)) return;

  const localizedName = SystemUtils.Localize("CPR.global.programClass.blackice")
    .toLowerCase()
    .replace(/\s+/g, "");
  const searchNames = new Set([localizedName, "blackice"]);

  const hasExisting = game.actors.some(
    (bi) =>
      bi.type === "blackIce" &&
      searchNames.has(bi.name.toLowerCase().replace(/\s+/g, "")),
  );

  if (!hasExisting) {
    await ActorUtils.createBlackIceActor({
      system: {
        notes: SystemUtils.Localize("CPR.blackIceSheet.defaultNotes"),
      },
    });
  }
  await game.settings.set(game.system.id, settingKey, true);
}

/**
 * Legacy no-op hook registrar kept for module compatibility.
 * Execution is sequenced directly from `src/cpr.js`'s `ready` hook.
 */
const createDefaultBlackIceActor = () => {};

export default createDefaultBlackIceActor;
