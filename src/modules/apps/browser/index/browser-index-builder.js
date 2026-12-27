import { CORGO_PACK, packAvailable, isSelected } from "../pack-visibility.js";
import { moduleId } from "../../../system/corgo/rules.js";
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
  if (!packAvailable(pack.metadata.id)) return false;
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
  return isSelected(pack.metadata.id, active);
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
  if (!pack || !isPackEligible(pack) || !isPackActive(pack, activeCompendia))
    return false;
  if (!doc.pack.startsWith(moduleId + ".")) return true;
  const builtIn = game.packs.get(CORGO_PACK);
  return !(
    builtIn &&
    builtIn.visible &&
    isPackEligible(builtIn) &&
    isPackActive(builtIn, activeCompendia) &&
    builtIn.index.has(doc.id)
  );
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
      isPackActive(pack, activeCompendia) &&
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

  // Only deduplicate exact V3 IDs, and only if the built-in source actually
  // loaded. The module also contains independent equipment and programs.
  const corgoIndex = results.find(
    (result) => result?.pack.metadata.id === CORGO_PACK,
  )?.index;
  for (const result of results) {
    if (!result) continue;
    for (const indexEntry of result.index) {
      if (isExcludedType(docClass, indexEntry.type)) continue;
      if (isIgnoredByBrowser(indexEntry)) continue;
      if (
        corgoIndex &&
        result.pack.metadata.id.startsWith(moduleId + ".") &&
        corgoIndex.has(indexEntry._id)
      )
        continue;
      entries.push(entryFromIndex(indexEntry, result.pack));
    }
  }

  return entries;
}
