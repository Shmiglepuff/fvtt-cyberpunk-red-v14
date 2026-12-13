import SystemUtils from "../../utils/cpr-systemUtils.js";

const PreDeleteFolder = () => {
  /**
   * Prevent deleting Item folders whose contents include installed world items
   * or containers holding installed items outside the deleted folder tree, and
   * run `preDeleteItem` hooks for every item in the folder (and subfolders when
   * `options.deleteSubfolders` is set).
   */
  Hooks.on("preDeleteFolder", (folder, options, userId) => {
    if (!options?.deleteContents || folder.type !== "Item") return true;

    const itemsInFolderTree = [];
    const idsInFolderTree = new Set();
    const stack = [folder];
    while (stack.length > 0) {
      const current = stack.pop();
      for (const item of current.contents ?? []) {
        itemsInFolderTree.push(item);
        idsInFolderTree.add(item.id);
      }
      if (options.deleteSubfolders) {
        for (const child of current.children ?? []) {
          if (child?.folder) stack.push(child.folder);
        }
      }
    }

    for (const item of itemsInFolderTree) {
      if (item.system?.isInstalled) {
        SystemUtils.DisplayMessage(
          "warn",
          SystemUtils.Localize("CPR.messages.cannotDeleteInstalledItem"),
        );
        return false;
      }
      if (item.system?.hasInstalled) {
        const installedIds = item.system.installedItems?.list ?? [];
        const hasExternalInstalled = installedIds.some(
          (childId) => !idsInFolderTree.has(childId),
        );
        if (hasExternalInstalled) {
          SystemUtils.DisplayMessage(
            "warn",
            SystemUtils.Localize("CPR.messages.cannotDeleteInstalledItem"),
          );
          return false;
        }
      }
      if (Hooks.call("preDeleteItem", item, options, userId) === false) {
        return false;
      }
    }
    return true;
  });
};

export default PreDeleteFolder;
