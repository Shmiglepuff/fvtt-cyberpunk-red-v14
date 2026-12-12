const SyncBlackIceWithProgram = () => {
  /**
   * When a Black ICE token's REZ stat changes, mirror the new REZ value back to
   * the owning netrunner's embedded program item.
   */
  Hooks.on("preUpdateActor", async (doc, updatedData) => {
    const updatedRez = updatedData.system?.stats?.rez;
    if (doc.type !== "blackIce" || !doc.isToken || updatedRez === undefined) {
      return;
    }

    const biToken = doc.token;
    if (!biToken) return;

    const netrunnerTokenId = biToken.getFlag(
      game.system.id,
      "netrunnerTokenId",
    );
    const programUUID = biToken.getFlag(game.system.id, "programUUID");
    const sceneId = biToken.getFlag(game.system.id, "sceneId");
    if (!sceneId || !netrunnerTokenId || !programUUID) return;

    const scene = game.scenes?.get(sceneId);
    const netrunnerToken = scene?.tokens?.get(netrunnerTokenId);
    const netrunner = netrunnerToken?.actor;
    const program = netrunner?.getOwnedItem(programUUID);
    if (!program) return;

    await program.update({ "system.rez": updatedRez });
  });
};

export default SyncBlackIceWithProgram;
