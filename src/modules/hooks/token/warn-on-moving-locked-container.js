import SystemUtils from "../../utils/cpr-systemUtils.js";

const WarnOnMovingLockedContainer = () => {
  /**
   * Prevent non-GM players from moving container tokens unless explicitly allowed
   * via the `players-move` flag.
   */
  Hooks.on("preUpdateToken", (tokenDocument, data) => {
    if (game.user.isGM || tokenDocument.actor?.type !== "container") {
      return true;
    }
    if (
      data.x !== undefined ||
      data.y !== undefined ||
      data.elevation !== undefined ||
      data.level !== undefined
    ) {
      if (!tokenDocument.actor.getFlag(game.system.id, "players-move")) {
        SystemUtils.DisplayMessage(
          "warn",
          "CPR.messages.insufficientPermissions",
        );
        return false;
      }
    }
    return true;
  });
};

export default WarnOnMovingLockedContainer;
