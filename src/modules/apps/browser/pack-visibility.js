import { keys, settings } from "../../system/corgo/rules.js";

export const CORGO_PACK = "cyberpunk-red-core.corgo_items";

export function corgoAvailable(rules = settings()) {
  return keys.some((key) => rules[key] === true);
}

export function packAvailable(id) {
  if (
    id.startsWith("cyberpunk-red-core.nightcity_") &&
    game.modules?.get?.("cpr-night-city-2077")?.active
  )
    return false;
  return id !== CORGO_PACK || corgoAvailable();
}

export function activePacks() {
  return game.settings.get(game.system.id, "browserActiveCompendia") ?? {};
}

// Foundry normally stores a flat map. Also accept settings expanded by older
// forms into { package: { pack: boolean } } without changing other packages.
export function isSelected(id, selection = activePacks()) {
  const dot = id.indexOf(".");
  const choice =
    selection[id] ?? selection[id.slice(0, dot)]?.[id.slice(dot + 1)];
  return choice !== false;
}

export function packShown(id, selection = activePacks()) {
  return packAvailable(id) && isSelected(id, selection);
}

// Keep the real collections and their permissions intact. In particular,
// automation can still resolve UUIDs and the GM can re-enable hidden packs.
export function directoryTree(node, selection) {
  const entries = node.entries.filter((pack) =>
    packShown(pack.collection, selection),
  );
  const children = node.children
    .map((child) => directoryTree(child, selection))
    .filter(Boolean);
  if (
    node.folder &&
    !entries.length &&
    !children.length &&
    (node.entries.length || node.children.length)
  )
    return null;
  return { ...node, entries, children };
}

export function withPackVisibility(Directory) {
  return class CPRCompendiumDirectory extends Directory {
    async _prepareDirectoryContext(context, options) {
      await super._prepareDirectoryContext(context, options);
      context.tree = directoryTree(context.tree, activePacks());
    }

    // Foundry v14 searches the separate document index, even for packs
    // absent from the directory tree.
    _matchSearchDocuments(query, documents) {
      super._matchSearchDocuments(query, documents);
      const selection = activePacks();
      for (const entry of documents) {
        const id = foundry.utils.parseUuid(entry.uuid).collection?.collection;
        if (id && !packShown(id, selection)) documents.delete(entry);
      }
    }
  };
}
