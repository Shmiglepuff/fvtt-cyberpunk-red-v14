import SystemUtils from "../../utils/cpr-systemUtils.js";
import { cprFormPrompt } from "../../dialog/cpr-dialog.js";

/**
 * Shared Black ICE token <-> Program lookup and interactive linking helpers
 * used by both CPRBlackIceActor and CPRBlackIceActorSheet.
 */

/**
 * Resolve the Program item linked to a Black ICE token (via netrunner token on
 * the recorded or any scene, falling back to world `game.items`).
 *
 * @param {string|null|undefined} programUUID
 * @param {string|null|undefined} netrunnerTokenId
 * @param {string|null|undefined} sceneId
 * @returns {CPRItem|null}
 */
export function resolveLinkedProgram(programUUID, netrunnerTokenId, sceneId) {
  let program = null;
  if (netrunnerTokenId) {
    let netrunnerToken = null;
    if (sceneId) {
      netrunnerToken =
        game.scenes?.get(sceneId)?.tokens.get(netrunnerTokenId) ?? null;
    } else {
      for (const scene of game.scenes ?? []) {
        const found = scene.tokens.get(netrunnerTokenId);
        if (found) {
          netrunnerToken = found;
          break;
        }
      }
    }
    if (netrunnerToken?.actor) {
      program = netrunnerToken.actor.getOwnedItem(programUUID) ?? null;
    }
  }
  if (!program && programUUID) {
    program = game.items?.find((i) => i.uuid === programUUID) ?? null;
  }
  return program;
}

/**
 * Interactive prompt to link or unlink a Black ICE token actor to a world
 * Black ICE Program item, clearing any stale `program`/`netrunnerTokenId`/`sceneId` flags.
 *
 * @param {CPRBlackIceActor} actor
 * @returns {Promise<void>}
 */
export async function configureBlackIceFromProgram(actor) {
  if (!actor.isToken) {
    SystemUtils.DisplayMessage(
      "error",
      SystemUtils.Localize("CPR.messages.linkBlackIceWithoutToken"),
    );
    return;
  }

  const biPrograms = game.items
    .filter((i) => i.type === "program" && i.system.class === "blackice")
    .sort((a, b) => a.name.localeCompare(b.name, game.i18n?.lang));

  const linkedProgramUUID = actor.token.getFlag(game.system.id, "programUUID");

  const dialogData = await cprFormPrompt({
    data: {
      biProgramList: biPrograms,
      programUUID: linkedProgramUUID || "unlink",
    },
    title: SystemUtils.Localize(
      "CPR.dialog.configureBlackIceActorFromProgram.title",
    ),
    template: `systems/${game.system.id}/templates/dialog/cpr-configure-bi-actor-from-program-prompt.hbs`,
  });
  if (!dialogData) return;

  const { programUUID } = dialogData;
  const sys = game.system.id;
  if (programUUID === "unlink") {
    await actor.token.update({
      [`flags.${sys}.-=program`]: null,
      [`flags.${sys}.-=programUUID`]: null,
      [`flags.${sys}.-=netrunnerTokenId`]: null,
      [`flags.${sys}.-=sceneId`]: null,
    });
    return;
  }

  const program = biPrograms.find((p) => p.uuid === programUUID);
  if (!program) return;

  await actor.update({
    name: program.name,
    img: program.img,
    "system.class": program.system.blackIceType,
    "system.stats": {
      per: program.system.per,
      spd: program.system.spd,
      atk: program.system.atk,
      def: program.system.def,
      rez: foundry.utils.duplicate(program.system.rez),
    },
    "system.notes": program.system.description.value,
  });
  await actor.token.update({
    name: program.name,
    texture: { src: program.img },
    [`flags.${sys}.-=program`]: null,
    [`flags.${sys}.programUUID`]: program.uuid,
    [`flags.${sys}.-=netrunnerTokenId`]: null,
    [`flags.${sys}.-=sceneId`]: null,
  });
}
