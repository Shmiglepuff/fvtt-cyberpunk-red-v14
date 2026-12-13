import CPR from "../../../system/config.js";
import LOGGER from "../../../utils/cpr-logger.js";
import {
  ACTOR_INDEX_FIELDS,
  ITEM_INDEX_FIELDS,
  entryFromDocument,
  entryFromIndex,
} from "./browser-index-fields.js";

/**
 * Bounded-concurrency compendium/world scanner and visibility predicates for
 * CPRBrowserIndex.
 */

const PACK_INDEX_CONCURRENCY = 8;

async function mapWithConcurrency(items, limit, worker) {
  const results = new Array(items.length);
  let cursor = 0;
  const workerCount = Math.min(limit, items.length);
  const runners = Array.from({ length: workerCount }, async () => {
    while (cursor < items.length) {
      const idx = cursor;
      cursor += 1;
      results[idx] = await worker(items[idx]);
    }
  });
  await Promise.all(runners);
  return results;
}

export function isPackEligible(pack) {
  if (CPR.browserIgnoredPacks.includes(pack.metadata.id)) return false;
  if (pack.metadata.packageType === "world") return true;
  return pack.metadata.system === game.system.id;
}

export function isExcludedType(docClass, type) {
  return docClass === "Item" && CPR.browserExcludedItemTypes.includes(type);
}

export function isIgnoredByBrowser(source) {
  return foundry.utils.getProperty(source, "system.ignoredByBrowser") === true;
}

function isPackActive(pack, activeCompendia) {
  const active =
    activeCompendia ??
    game.settings.get(game.system.id, "browserActiveCompendia") ??
    {};
  return active[pack.metadata.id] !== false;
}

function canViewDoc(doc) {
  if (game.user.isGM) return true;
  if (doc.pack) return game.packs.get(doc.pack)?.visible ?? false;
  return doc.testUserPermission(game.user, "LIMITED");
}

export function shouldIndexDoc(doc, activeCompendia) {
  if (doc.isEmbedded || doc.parent) return false;
  if (!canViewDoc(doc)) return false;
  if (isExcludedType(doc.documentName, doc.type)) return false;
  if (isIgnoredByBrowser(doc)) return false;
  if (!doc.pack) return true;
  const pack = game.packs.get(doc.pack);
  return !!pack && isPackEligible(pack) && isPackActive(pack, activeCompendia);
}

export async function buildBrowserIndexEntries(docClass) {
  const isActor = docClass === "Actor";
  const fields = isActor ? ACTOR_INDEX_FIELDS : ITEM_INDEX_FIELDS;
  const worldCollection = isActor ? game.actors : game.items;
  const activeCompendia =
    game.settings.get(game.system.id, "browserActiveCompendia") ?? {};
  const entries = [];

  for (const doc of worldCollection) {
    if (shouldIndexDoc(doc, activeCompendia)) {
      entries.push(entryFromDocument(doc));
    }
  }

  const packs = game.packs.filter(
    (pack) =>
      pack.documentName === docClass &&
      isPackEligible(pack) &&
      activeCompendia[pack.metadata.id] !== false &&
      (game.user.isGM || pack.visible),
  );

  const results = await mapWithConcurrency(
    packs,
    PACK_INDEX_CONCURRENCY,
    async (pack) => {
      try {
        const index = await pack.getIndex({ fields });
        return { pack, index };
      } catch (error) {
        LOGGER.error(
          `Document browser failed to index pack ${pack.metadata.id}: ${error}`,
        );
        return null;
      }
    },
  );

  for (const result of results) {
    if (!result) continue;
    for (const indexEntry of result.index) {
      if (isExcludedType(docClass, indexEntry.type)) continue;
      if (isIgnoredByBrowser(indexEntry)) continue;
      entries.push(entryFromIndex(indexEntry, result.pack));
    }
  }

  return entries;
}
