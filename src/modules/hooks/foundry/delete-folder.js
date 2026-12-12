const PreDeleteFolder = () => {
  /**
   * Call `preDeleteItem` for every item inside a deleted Item folder (including
   * nested subfolders) and short-circuit on the first hook returning `false` so
   * installed world items cannot be silently deleted.
   */
  Hooks.on("preDeleteFolder", (folder, options, userId) => {
    if (!options?.deleteContents || folder.type !== "Item") return true;

    const stack = [folder];
    while (stack.length > 0) {
      const current = stack.pop();
      for (const item of current.contents ?? []) {
        if (Hooks.call("preDeleteItem", item, options, userId) === false) {
          return false;
        }
      }
      for (const child of current.children ?? []) {
        if (child?.folder) stack.push(child.folder);
      }
    }
    return true;
  });
};

export default PreDeleteFolder;
