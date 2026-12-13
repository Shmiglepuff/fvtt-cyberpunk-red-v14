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
  // so electronic items inside non-electronic parents still detect ancestor/sibling hardening.
  const parentByChildId = new Map();
  const actorRootInstalled = new Set(
    actorData.system?.installedItems?.list ?? [],
  );
  const allElectronic = [];

  for (const item of actorData.items) {
    const installedList = item.system?.installedItems?.list;
    if (Array.isArray(installedList)) {
      for (const childId of installedList) {
        if (childId && !parentByChildId.has(childId)) {
          parentByChildId.set(childId, item);
        }
      }
    }
    if (item.system?.isElectronic) {
      allElectronic.push(item);
    }
  }

  const getItemId = (doc) => doc.id ?? doc._id;

  const isActiveOnActor = (item) => {
    const equipped = item.system?.equipped;
    if (
      equipped === "carried" ||
      equipped === "equipped" ||
      item.system?.isInstalledInActor
    ) {
      return true;
    }
    const visited = new Set([getItemId(item)]);
    let cur = item;
    while (cur) {
      const curId = getItemId(cur);
      if (actorRootInstalled.has(curId)) return true;
      const parent = parentByChildId.get(curId);
      if (!parent) return false;
      const parentId = getItemId(parent);
      if (visited.has(parentId)) return false;
      visited.add(parentId);
      if (
        parent.system?.equipped === "carried" ||
        parent.system?.equipped === "equipped" ||
        parent.system?.isInstalledInActor
      ) {
        return true;
      }
      cur = parent;
    }
    return false;
  };

  const empableItems = [];
  for (const item of allElectronic) {
    if (!isActiveOnActor(item)) continue;
    if (item.system.providesHardening) continue;

    // Check installed children
    const childList = item.system?.installedItems?.list ?? [];
    const childProvidesHardening = childList.some(
      (id) => actorData.items.get(id)?.system?.providesHardening,
    );
    if (childProvidesHardening) continue;

    // Walk full ancestor chain (with cycle guard) checking ancestors & siblings.
    let hardenedByAncestorOrSibling = false;
    const visited = new Set([getItemId(item)]);
    let curId = getItemId(item);
    let parent = parentByChildId.get(curId);
    while (parent) {
      const parentId = getItemId(parent);
      if (visited.has(parentId)) break;
      visited.add(parentId);

      if (parent.system?.providesHardening) {
        hardenedByAncestorOrSibling = true;
        break;
      }
      const siblingList = parent.system?.installedItems?.list ?? [];
      if (
        siblingList.some((id) => {
          if (id === curId) return false;
          return actorData.items.get(id)?.system?.providesHardening;
        })
      ) {
        hardenedByAncestorOrSibling = true;
        break;
      }
      curId = parentId;
      parent = parentByChildId.get(curId);
    }
    if (hardenedByAncestorOrSibling) continue;

    empableItems.push(item.name);
  }

  return empableItems;
}

export default getEMPableItems;
