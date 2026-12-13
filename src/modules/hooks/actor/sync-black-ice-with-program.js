import LOGGER from "../../utils/cpr-logger.js";

const SyncBlackIceWithProgram = () => {
  /**
   * When a Black ICE token's REZ stat changes, mirror the new REZ value back to
   * the linked netrunner's embedded program item (or linked world program).
   */
  Hooks.on("updateActor", (doc, updatedData, _options, userId) => {
    if (userId && game.user?.id && userId !== game.user.id) return;
    const updatedRez = updatedData?.system?.stats?.rez;
    if (doc.type !== "blackIce" || !doc.isToken || updatedRez === undefined) {
      return;
    }

    const biToken = doc.token;
    if (!biToken) return;

    const programUUID = biToken.getFlag(game.system.id, "programUUID");
    if (!programUUID) return;

    const netrunnerTokenId = biToken.getFlag(
      game.system.id,
      "netrunnerTokenId",
    );
    const sceneId = biToken.getFlag(game.system.id, "sceneId");

    let program = null;
    if (sceneId && netrunnerTokenId) {
      const scene = game.scenes?.get(sceneId);
      const netrunnerToken = scene?.tokens?.get(netrunnerTokenId);
      const netrunner = netrunnerToken?.actor;
      program = netrunner?.getOwnedItem?.(programUUID) ?? null;
    }
    if (!program) {
      program = game.items?.find((i) => i.uuid === programUUID) ?? null;
    }
    if (!program || !program.isOwner) return;

    const nextRez = doc.system?.stats?.rez?.value;
    if (nextRez === undefined || program.system?.rez?.value === nextRez) return;

    Promise.resolve(program.update({ "system.rez.value": nextRez })).catch(
      (err) => LOGGER.error(err),
    );
  });
};

export default SyncBlackIceWithProgram;
