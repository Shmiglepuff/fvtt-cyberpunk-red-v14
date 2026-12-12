import ActorUtils from "../../utils/ActorUtils.js";
import SystemUtils from "../../utils/cpr-systemUtils.js";

const createDefaultBlackIceActor = () => {
  /**
   * Create a default Black ICE Actor on first run (GM only, checked before scanning actors).
   */
  Hooks.on("ready", async () => {
    if (!game.user.isGM) return;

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
  });
};

export default createDefaultBlackIceActor;
