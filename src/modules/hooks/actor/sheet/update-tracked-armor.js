const updateTrackedArmor = () => {
  /**
   * Executes only for tracked armor items on the initiating client.
   * Updates the armor tracking on the associated actor when shield HP or
   * body/head locations change.
   */
  Hooks.on("updateItem", (doc, updateData, options, userId) => {
    if (options?.cprSkipArmorSync) return;
    if (userId && game.user?.id && userId !== game.user.id) return;
    if (updateData?.system == null) return;

    if (doc.type === "armor" && doc.isEmbedded) {
      const { actor } = doc;
      const tracked = actor?.system?.externalData;
      if (!tracked) return;
      if (
        "headLocation" in updateData.system &&
        tracked.currentArmorHead?.id === doc.id
      ) {
        actor.updateTrackedArmor("head", doc._id);
      }
      if (
        "bodyLocation" in updateData.system &&
        tracked.currentArmorBody?.id === doc.id
      ) {
        actor.updateTrackedArmor("body", doc._id);
      }
      if (
        "shieldHitPoints" in updateData.system &&
        tracked.currentArmorShield?.id === doc.id
      ) {
        actor.updateTrackedArmor("shield", doc._id);
      }
    }
  });
};

export default updateTrackedArmor;
