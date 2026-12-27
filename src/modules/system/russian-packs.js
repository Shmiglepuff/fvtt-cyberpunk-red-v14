import { packs, folders, labels } from "./russian-pack-data.js";

const embedded = new Set(["results", "drawings", "pages", "effects"]);
const canonical = new Set([
  "internal_dv-tables",
  "nightcity_dv-tables",
  "internal_skills",
]);
const installed = new WeakSet();

export function localizeIndex(entry, rows) {
  const row = rows[entry._id];
  if (!row) return;
  entry.flags ??= {};
  entry.flags.babele ??= {};
  entry.flags.babele.originalName = row.original;
  entry.name = row.name;
  if (entry.system?.description && row["system.description.value"])
    entry.system.description.value = row["system.description.value"];
  if (entry.description && row.description) entry.description = row.description;
}

function localizeDocument(doc, rows, key) {
  const row = rows[doc.id];
  if (!row || doc.invalid) return;
  const patch = { "flags.babele.originalName": row.original };
  for (const [path, value] of Object.entries(row)) {
    if (path === "original" || (path === "name" && canonical.has(key)))
      continue;
    const [group, id, ...field] = path.split(".");
    if (embedded.has(group)) {
      const child =
        doc[group]?.get?.(id) ??
        (group === "pages"
          ? doc.pages.find((page) => page.name === row["pages." + id + ".name"])
          : null);
      if (child) child.updateSource({ [field.join(".")]: value });
    } else patch[path] = value;
  }
  const tree = doc.flags?.["cyberpunk-red-core"]?.cprInstallTree;
  if (Array.isArray(tree)) {
    const copy = foundry.utils.deepClone(tree);
    for (const item of copy) localizeIndex(item, rows);
    patch["flags.cyberpunk-red-core.cprInstallTree"] = copy;
  }
  // Update this cached client document only. Never write into a pack or world.
  doc.updateSource(patch);
}

export function localizeSystemPacks() {
  if (!game.i18n.lang.startsWith("ru")) return;
  for (const [key, rows] of Object.entries(packs)) {
    const pack = game.packs.get("cyberpunk-red-core." + key);
    if (!pack || installed.has(pack)) continue;
    installed.add(pack);
    // Foundry regenerates the IDs of changelog and credit journals at build time.
    // Their source names and version headings are stable across builds.
    if (pack.documentName === "JournalEntry") {
      const byTitle = new Map(
        Object.values(rows).map((row) => [row.original, row]),
      );
      for (const entry of pack.index.values()) {
        const row = byTitle.get(entry.name);
        if (row) rows[entry._id] = row;
      }
    }
    pack.metadata.label = labels[key];
    for (const folder of pack.folders.values()) {
      if (rows[folder.id]) folder.updateSource({ name: rows[folder.id].name });
    }
    const index = () => {
      for (const entry of pack.index.values()) localizeIndex(entry, rows);
      return pack.index;
    };
    const getIndex = pack.getIndex.bind(pack);
    const getDocuments = pack.getDocuments.bind(pack);
    const indexDocument = pack.indexDocument.bind(pack);
    pack.getIndex = async (...args) => {
      await getIndex(...args);
      return index();
    };
    pack.indexDocument = (doc) => {
      const result = indexDocument(doc);
      const entry = pack.index.get(doc.id);
      if (entry) localizeIndex(entry, rows);
      return result;
    };
    pack.getDocuments = async (...args) => {
      const docs = await getDocuments(...args);
      for (const doc of docs) localizeDocument(doc, rows, key);
      return docs;
    };
    for (const doc of pack.values()) localizeDocument(doc, rows, key);
    index();
  }
  for (const folder of game.packs.folders?.values() ?? []) {
    if (Object.hasOwn(folders, folder.name))
      folder.updateSource({ name: folders[folder.name] });
  }
}
