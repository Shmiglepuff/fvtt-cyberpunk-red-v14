/**
 * Filter out electronic items that are EMPable. An item is considered
 * EMPable if none of its installed items, sibling items, parent container, or
 * itself provide hardening against EMP attacks.
 *
 * @param {Actor} actorData
 * @returns {Array<string>}
 */
function getEMPableItems(actorData) {
  if (!actorData?.items) return [];

  // Build O(N) child -> parent lookup across ALL items (not just electronic ones)
  // so electronic items inside non-electronic parents still detect sibling/parent hardening.
  const parentByChildId = new Map();
  const electronicItems = [];

  for (const item of actorData.items) {
    const installedList = item.system?.installedItems?.list;
    if (Array.isArray(installedList)) {
      for (const childId of installedList) {
        if (childId && !parentByChildId.has(childId)) {
          parentByChildId.set(childId, item);
        }
      }
    }

    if (
      item.system?.isElectronic &&
      (item.system.equipped === "carried" ||
        item.system.equipped === "equipped" ||
        item.system.isInstalledInActor)
    ) {
      electronicItems.push(item);
    }
  }

  const empableItems = [];
  for (const item of electronicItems) {
    if (item.system.providesHardening) continue;

    // Check installed children
    const childList = item.system?.installedItems?.list ?? [];
    const childProvidesHardening = childList.some(
      (id) => actorData.items.get(id)?.system?.providesHardening,
    );
    if (childProvidesHardening) continue;

    // Check parent container and siblings installed in the same parent
    const parent = parentByChildId.get(item._id);
    if (parent) {
      if (parent.system?.providesHardening) continue;
      const siblingList = parent.system?.installedItems?.list ?? [];
      const siblingProvidesHardening = siblingList.some((id) => {
        if (id === item._id) return false;
        return actorData.items.get(id)?.system?.providesHardening;
      });
      if (siblingProvidesHardening) continue;
    }

    empableItems.push(item.name);
  }

  return empableItems;
}

export default getEMPableItems;
