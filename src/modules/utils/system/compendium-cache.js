import LOGGER from "../cpr-logger.js";

/**
 * Cached compendium document loader and automatic Foundry hook cache eviction.
 */

/** @type {Map<string, Promise<Document[]>>} */
const packDocsCache = new Map();

export function invalidateCompendiumCache(packId) {
  if (packId) {
    packDocsCache.delete(packId);
  } else {
    packDocsCache.clear();
  }
}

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
