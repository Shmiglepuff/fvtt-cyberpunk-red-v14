import SystemUtils from "../../utils/cpr-systemUtils.js";

const PreDeleteFolder = () => {
  /**
   * Prevent deleting Item folders whose contents include installed world items,
   * and run `preDeleteItem` hooks for every item in the folder (and subfolders
   * when `options.deleteSubfolders` is set).
   */
  Hooks.on("preDeleteFolder", (folder, options, userId) => {
    if (!options?.deleteContents || folder.type !== "Item") return true;

    const stack = [folder];
    while (stack.length > 0) {
      const current = stack.pop();
      for (const item of current.contents ?? []) {
        if (item.system?.isInstalled) {
          SystemUtils.DisplayMessage(
            "warn",
            SystemUtils.Localize("CPR.messages.cannotDeleteInstalledItem"),
          );
          return false;
        }
        if (Hooks.call("preDeleteItem", item, options, userId) === false) {
          return false;
        }
      }
      if (options.deleteSubfolders) {
        for (const child of current.children ?? []) {
          if (child?.folder) stack.push(child.folder);
        }
      }
    }
    return true;
  });
};

export default PreDeleteFolder;
