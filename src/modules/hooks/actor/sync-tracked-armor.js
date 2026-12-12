const SyncTrackedArmor = () => {
  /**
   * Keep tracked armor items synchronized when token resource bars for
   * currentArmorHead / currentArmorBody / currentArmorShield are edited directly.
   * Uses minimal dot-path updates and skips no-op writes to avoid ping-pong loops.
   */
  Hooks.on("preUpdateActor", (doc, updatedData, options) => {
    if (options?.cprSkipArmorSync) return;
    const extUpdate = updatedData.system?.externalData;
    if (!extUpdate) return;

    const embeddedUpdates = [];
    for (const [itemType, change] of Object.entries(extUpdate)) {
      if (!change || change.id !== undefined) continue;
      if (change.value === undefined) continue;

      const trackedEntry = doc.system?.externalData?.[itemType];
      const itemId = trackedEntry?.id;
      if (!itemId) continue;

      const item = doc.getOwnedItem(itemId);
      if (!item || item.type !== "armor") continue;

      const currentValue = Number(change.value);
      if (!Number.isFinite(currentValue)) continue;

      if (itemType === "currentArmorBody" || itemType === "currentArmorHead") {
        const loc = itemType === "currentArmorBody" ? "body" : "head";
        const locField = `${loc}Location`;
        const armorData = item.system[locField];
        const currentSp = Math.max(armorData.sp - armorData.ablation, 0);
        const diff = currentSp - currentValue;
        if (diff === 0) continue;

        const armorList = doc.getEquippedArmors(loc);
        for (const a of armorList) {
          const aLoc = a.system[locField];
          let nextAblation = aLoc.ablation;
          if (diff > 0) {
            nextAblation = Math.min(aLoc.ablation + diff, aLoc.sp);
          } else if (diff < 0 && item._id === a._id) {
            nextAblation = Math.max(aLoc.ablation + diff, 0);
          }
          if (nextAblation !== aLoc.ablation) {
            embeddedUpdates.push({
              _id: a.id,
              [`system.${locField}.ablation`]: nextAblation,
            });
          }
        }
      } else if (itemType === "currentArmorShield") {
        const clamped = Math.max(0, currentValue);
        if (clamped !== item.system.shieldHitPoints.value) {
          embeddedUpdates.push({
            _id: item.id,
            "system.shieldHitPoints.value": clamped,
          });
        }
      }
    }

    if (embeddedUpdates.length > 0) {
      doc.updateEmbeddedDocuments("Item", embeddedUpdates);
    }
  });
};

export default SyncTrackedArmor;
