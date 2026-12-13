import LOGGER from "../../../utils/cpr-logger.js";
import { rezBlackIceToken } from "./blackice-token-spawn.js";

/**
 * Black ICE token derezzing and REZ synchronization for CPRCyberdeckItem.
 * Token spawning lives in `blackice-token-spawn.js`.
 */

export { rezBlackIceToken };

export async function derezBlackIceToken(programData) {
  const cprFlags = programData.flags?.[game.system.id];
  if (!cprFlags) {
    LOGGER.error(
      `_derezBlackIceToken | CPRItem | No flags found in programData.`,
    );
    return;
  }

  const { biTokenId, sceneId } = cprFlags;
  if (!biTokenId || !sceneId) {
    LOGGER.error(
      `_derezBlackIceToken | CPRItem | Unable to retrieve biTokenId and sceneId from programData: ${programData.name} (${programData._id})`,
    );
    return;
  }

  const scene = game.scenes.get(sceneId);
  if (!scene) {
    LOGGER.error(
      `_derezBlackIceToken | CPRItem | Unable to locate sceneId ${sceneId}`,
    );
  } else if (scene.tokens.has(biTokenId)) {
    await scene.deleteEmbeddedDocuments("Token", [biTokenId]);
  } else {
    LOGGER.warn(
      `_derezBlackIceToken | CPRItem | Unable to find biTokenId (${biTokenId}) in scene ${scene.name} (${scene.id}). May have been already deleted.`,
    );
  }

  // Clear stale token flags after derezzing so future operations never target a removed token.
  if (typeof programData.update === "function") {
    await programData.update({
      [`flags.${game.system.id}.-=biTokenId`]: null,
      [`flags.${game.system.id}.-=sceneId`]: null,
    });
  }
}

export async function syncBlackIceTokenRez(program, newRez) {
  const cprFlags = program.flags?.[game.system.id];
  if (program.system?.class !== "blackice" || !cprFlags?.biTokenId) return;

  const targetScene =
    (cprFlags.sceneId && game.scenes.get(cprFlags.sceneId)) || canvas.scene;
  const biToken = targetScene?.tokens.get(cprFlags.biTokenId);
  if (biToken?.actor) {
    await biToken.actor.update({
      "system.stats.rez.value": newRez,
    });
  }
}
