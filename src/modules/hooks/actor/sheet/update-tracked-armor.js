import LOGGER from "../../../utils/cpr-logger.js";

const updateTrackedArmor = () => {
  /**
   * Executes only for tracked armor items on the initiating client.
   * Updates the armor tracking on the associated actor when shield HP or
   * body/head locations change, sequencing multi-location edits cleanly.
   */
  Hooks.on("updateItem", (doc, updateData, options, userId) => {
    if (options?.cprSkipArmorSync) return;
    if (userId && game.user?.id && userId !== game.user.id) return;
    if (updateData?.system == null) return;

    if (doc.type === "armor" && doc.isEmbedded) {
      const { actor } = doc;
      const tracked = actor?.system?.externalData;
      if (!tracked) return;

      const locations = [];
      if (
        "headLocation" in updateData.system &&
        tracked.currentArmorHead?.id === doc.id
      ) {
        locations.push("head");
      }
      if (
        "bodyLocation" in updateData.system &&
        tracked.currentArmorBody?.id === doc.id
      ) {
        locations.push("body");
      }
      if (
        "shieldHitPoints" in updateData.system &&
        tracked.currentArmorShield?.id === doc.id
      ) {
        locations.push("shield");
      }
      if (locations.length === 0) return;

      (async () => {
        for (const loc of locations) {
          await actor.updateTrackedArmor(loc, doc._id);
        }
      })().catch((err) => LOGGER.error(err));
    }
  });
};

export default updateTrackedArmor;
