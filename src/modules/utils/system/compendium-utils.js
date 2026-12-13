import LOGGER from "../cpr-logger.js";
import { DisplayMessage, Localize } from "./i18n-text-utils.js";

/** @type {Map<string, Promise<Document[]>>} */
const packDocsCache = new Map();

/**
 * Invalidate cached compendium document lists.
 *
 * @param {string} [packId] - Specific pack id to evict, or omit to clear all.
 */
export function invalidateCompendiumCache(packId) {
  if (packId) {
    packDocsCache.delete(packId);
  } else {
    packDocsCache.clear();
  }
}

/**
 * Register Foundry hooks once to keep the compendium cache consistent when
 * compendium documents or compendium-pointer settings change.
 */
let cacheHooksRegistered = false;
function ensureCacheHooks() {
  if (cacheHooksRegistered || typeof Hooks === "undefined") return;
  cacheHooksRegistered = true;

  const evictDocPack = (doc) => {
    if (doc?.pack && packDocsCache.has(doc.pack)) {
      packDocsCache.delete(doc.pack);
    }
  };
  for (const hook of [
    "createActor",
    "updateActor",
    "deleteActor",
    "createItem",
    "updateItem",
    "deleteItem",
    "createRollTable",
    "updateRollTable",
    "deleteRollTable",
    "createJournalEntry",
    "updateJournalEntry",
    "deleteJournalEntry",
    "createScene",
    "updateScene",
    "deleteScene",
  ]) {
    Hooks.on(hook, evictDocPack);
  }
}

export function GetCompendiaByType(ptype, ctype = null) {
  if (!game.packs) return [];
  const packs = game.packs.filter((p) => p.metadata.packageType === ptype);
  if (ctype) {
    return packs.filter((p) => p.metadata.type === ctype);
  }
  return packs;
}

/**
 * Retrieve a specific document in a compendium by name.
 *
 * @param {string} cname - Compendium id (e.g. "cyberpunk-red-core.other_scenes")
 * @param {string} dname - Document name to look for
 * @returns {Promise<Document|null>}
 */
export async function GetCompendiumDoc(cname, dname) {
  const comp = game.packs?.get(cname);
  if (!comp) {
    LOGGER.warn(`GetCompendiumDoc: Compendium "${cname}" not found.`);
    return null;
  }
  if (comp.index.size === 0) {
    await comp.getIndex();
  }
  const entry = comp.index.find((i) => i.name === dname);
  if (!entry) {
    LOGGER.warn(
      `GetCompendiumDoc: Document "${dname}" not found in "${cname}".`,
    );
    return null;
  }
  return comp.getDocument(entry._id);
}

/**
 * Retrieve all documents in a compendium (cached per pack ID; returns a shallow
 * copy so callers sorting or mutating the returned array never corrupt the cache).
 *
 * @param {string} cname - Compendium pack ID
 * @returns {Promise<Array<Document>>}
 */
export async function GetCompendiumDocs(cname) {
  const comp = game.packs?.get(cname);
  if (!comp) {
    LOGGER.warn(`GetCompendiumDocs: Compendium "${cname}" not found.`);
    return [];
  }
  ensureCacheHooks();
  let promise = packDocsCache.get(cname);
  if (!promise) {
    promise = comp.getDocuments().catch((err) => {
      packDocsCache.delete(cname);
      throw err;
    });
    packDocsCache.set(cname, promise);
  }
  const docs = await promise;
  return [...docs];
}

/**
 * Given a compendium label, return its ID.
 *
 * @param {string} label - Compendium label to look up
 * @returns {string|null}
 */
export function GetCompendiumIdByLabel(label) {
  if (!game.packs) return null;
  const comps = game.packs.filter((p) => p.metadata.label === label);
  if (comps.length > 1) {
    DisplayMessage(
      "warn",
      `${Localize("CPR.messages.duplicateCompendiumLabel")} "${label}"`,
    );
  } else if (comps.length === 0) {
    DisplayMessage(
      "error",
      `${Localize("CPR.messages.noCompendiumLabel")} "${label}"`,
    );
    return null;
  }
  return comps[0].metadata.id;
}

export async function GetCoreSkills() {
  return GetCompendiumDocs(`${game.system.id}.internal_skills`);
}

export async function GetCoreCyberware() {
  return GetCompendiumDocs(`${game.system.id}.internal_cyberware-core`);
}

export async function GetDvTables() {
  const packId = game.settings.get(game.system.id, "dvRollTableCompendium");
  const tableList = await GetCompendiumDocs(packId);
  tableList.sort((a, b) => a.name.localeCompare(b.name, game.i18n?.lang));
  return tableList;
}

/**
 * Persist the selected DV range table on a TokenDocument in a single atomic update.
 *
 * @param {Token|TokenDocument} token - Target token or token document
 * @param {string|null} tableName - DV RollTable name, or null/empty to clear
 */
export async function SetDvTable(token, tableName) {
  const tokenDoc = token?.document ?? token;
  if (!tokenDoc) return;

  const dvTables = tableName ? await GetDvTables() : [];
  const selectedTable = tableName
    ? dvTables.find((table) => table.name === tableName)
    : null;

  if (!selectedTable) {
    await tokenDoc.update({ [`flags.${game.system.id}.-=cprDvTable`]: null });
    return;
  }

  const dvSetting = { name: selectedTable.name, table: {} };
  for (const result of selectedTable.results) {
    if (result.type === "text") {
      const [start, end] = result.range;
      dvSetting.table[`${start}_${end}`] =
        result.description || result.name || "";
    }
  }

  // Use Foundry's forced-replacement `==` operator so object replacement is atomic
  // in a single database update instead of unsetFlag + setFlag.
  await tokenDoc.update({
    [`flags.${game.system.id}.==cprDvTable`]: dvSetting,
  });
}

export function GetRollTables(tableName, useRegExp) {
  if (!game.tables) return [];
  if (useRegExp) {
    const searchString = new RegExp(tableName);
    return game.tables.filter((t) => searchString.test(t.name));
  }
  return game.tables.filter((t) => t.name === tableName);
}

export async function GetFolder(
  type,
  name,
  { parent = null, forceCreate = false } = {},
) {
  const folderList = game.folders.filter(
    (folder) => folder.name === name && folder.type === type,
  );
  return folderList.length === 1 && !forceCreate
    ? folderList[0]
    : Folder.create({ name, type, folder: parent });
}
