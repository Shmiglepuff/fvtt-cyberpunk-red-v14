import LOGGER from "../../utils/cpr-logger.js";

const SyncTrackedArmor = () => {
  /**
   * Keep tracked armor items synchronized when token resource bars for
   * currentArmorHead / currentArmorBody / currentArmorShield are edited directly.
   * Runs post-update on the initiating client, deduplicates multi-location updates
   * per item, factors SP upgrades, and passes `cprSkipArmorSync` to avoid loops.
   */
  Hooks.on("updateActor", (doc, updatedData, options, userId) => {
    if (options?.cprSkipArmorSync) return;
    if (userId && game.user?.id && userId !== game.user.id) return;
    const extUpdate = updatedData?.system?.externalData;
    if (!extUpdate) return;

    const updatesByItemId = new Map();
    const recordUpdate = (itemId, field, value) => {
      let entry = updatesByItemId.get(itemId);
      if (!entry) {
        entry = { _id: itemId };
        updatesByItemId.set(itemId, entry);
      }
      entry[field] = value;
    };

    for (const [itemType, change] of Object.entries(extUpdate)) {
      if (!change || change.id !== undefined) continue;
      if (change.value === undefined) continue;

      const trackedEntry = doc.system?.externalData?.[itemType];
      const itemId = trackedEntry?.id;
      if (!itemId) continue;

      const item = doc.getOwnedItem?.(itemId);
      if (!item || item.type !== "armor") continue;

      const currentValue = Number(change.value);
      if (!Number.isFinite(currentValue)) continue;

      if (itemType === "currentArmorBody" || itemType === "currentArmorHead") {
        const loc = itemType === "currentArmorBody" ? "body" : "head";
        const locField = `${loc}Location`;
        const upgradeKey = `${loc}Sp`;
        const armorData = item.system[locField];
        const maxSp =
          typeof item.getTotalUpgradeValues === "function"
            ? armorData.sp + item.getTotalUpgradeValues(upgradeKey)
            : armorData.sp;
        const currentSp = Math.max(maxSp - armorData.ablation, 0);
        const diff = currentSp - currentValue;
        if (diff === 0) continue;

        const armorList = doc.getEquippedArmors?.(loc) ?? [];
        for (const a of armorList) {
          const aLoc = a.system[locField];
          const aMaxSp =
            typeof a.getTotalUpgradeValues === "function"
              ? aLoc.sp + a.getTotalUpgradeValues(upgradeKey)
              : aLoc.sp;
          let nextAblation = aLoc.ablation;
          if (diff > 0) {
            nextAblation = Math.min(aLoc.ablation + diff, aMaxSp);
          } else if (diff < 0 && item._id === a._id) {
            nextAblation = Math.max(aLoc.ablation + diff, 0);
          }
          if (nextAblation !== aLoc.ablation) {
            recordUpdate(a.id, `system.${locField}.ablation`, nextAblation);
          }
        }
      } else if (itemType === "currentArmorShield") {
        const clamped = Math.max(0, currentValue);
        if (clamped !== item.system.shieldHitPoints.value) {
          recordUpdate(item.id, "system.shieldHitPoints.value", clamped);
        }
      }
    }

    const embeddedUpdates = Array.from(updatesByItemId.values());
    if (embeddedUpdates.length > 0) {
      Promise.resolve(
        doc.updateEmbeddedDocuments("Item", embeddedUpdates, {
          cprSkipArmorSync: true,
        }),
      ).catch((err) => LOGGER.error(err));
    }
  });
};

export default SyncTrackedArmor;
