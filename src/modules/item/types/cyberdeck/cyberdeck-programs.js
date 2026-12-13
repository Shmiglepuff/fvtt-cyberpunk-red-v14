import {
  derezBlackIceToken,
  rezBlackIceToken,
  syncBlackIceTokenRez,
} from "./cyberdeck-blackice-tokens.js";

/**
 * Program lifecycle operations (uninstall, rez, derez, reset/reduce REZ)
 * for CPRCyberdeckItem.
 */

export async function uninstallCyberdeckPrograms(cyberdeck, programs) {
  const tokensByScene = new Map();
  const derezUpdates = [];

  for (const program of programs) {
    if (!program) continue;
    const wasRezzed = Boolean(program.system?.isRezzed);
    const cprFlags = program.flags?.[game.system.id];
    const hasTokenFlags = Boolean(cprFlags?.biTokenId || cprFlags?.sceneId);

    if (wasRezzed || hasTokenFlags) {
      const updateEntry = { _id: program.id };
      if (wasRezzed) updateEntry["system.isRezzed"] = false;
      if (hasTokenFlags) {
        updateEntry[`flags.${game.system.id}.-=biTokenId`] = null;
        updateEntry[`flags.${game.system.id}.-=sceneId`] = null;
      }
      derezUpdates.push(updateEntry);
    }

    if (program.system?.class === "blackice" && wasRezzed) {
      if (cprFlags?.biTokenId && cprFlags?.sceneId) {
        const list = tokensByScene.get(cprFlags.sceneId) ?? [];
        list.push(cprFlags.biTokenId);
        tokensByScene.set(cprFlags.sceneId, list);
      }
    }
  }

  if (derezUpdates.length > 0) {
    if (cyberdeck.actor) {
      await cyberdeck.actor.updateEmbeddedDocuments("Item", derezUpdates);
    } else {
      await Item.updateDocuments(derezUpdates);
    }
  }

  for (const [sceneId, tokenIds] of tokensByScene.entries()) {
    const scene = game.scenes.get(sceneId);
    if (!scene) continue;
    const existingIds = tokenIds.filter((id) => scene.tokens.has(id));
    if (existingIds.length > 0) {
      await scene.deleteEmbeddedDocuments("Token", existingIds);
    }
  }
}

export async function rezCyberdeckProgram(cyberdeck, program, callingToken) {
  const programClass = program.system.class;
  if (programClass === "blackice") {
    // Prevent re-rezzing an already active Black ICE token (which would spawn a
    // duplicate and orphan the previous token).
    const cprFlags = program.flags?.[game.system.id];
    const existingScene = cprFlags?.sceneId
      ? game.scenes.get(cprFlags.sceneId)
      : null;
    if (
      program.system.isRezzed &&
      cprFlags?.biTokenId &&
      existingScene?.tokens?.has(cprFlags.biTokenId)
    ) {
      return;
    }
    const spawned = await rezBlackIceToken(cyberdeck, program, callingToken);
    if (!spawned) return;
  }
  await program.setRezzed();
}

export async function derezCyberdeckProgram(program) {
  await program.unsetRezzed();
  if (program.system.class === "blackice") {
    await derezBlackIceToken(program);
  }
}

export async function resetCyberdeckProgramRez(program) {
  const maxRez = program.system.rez.max;
  await syncBlackIceTokenRez(program, maxRez);
  await program.update({ "system.rez.value": maxRez });
}

export async function reduceCyberdeckProgramRez(program, reduceAmount = 1) {
  const newRez = Math.max(program.system.rez.value - reduceAmount, 0);
  await syncBlackIceTokenRez(program, newRez);
  await program.update({ "system.rez.value": newRez });
}
