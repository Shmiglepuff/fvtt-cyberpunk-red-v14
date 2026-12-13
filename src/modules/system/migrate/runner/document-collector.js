import LOGGER from "../../../utils/cpr-logger.js";
import CPR from "../../config.js";
import DEV_MODE from "../../devMode.js";

/**
 * Document collection, token/compendium filtering, and document-total
 * aggregation for MigrationRunner.
 */

export function filterTokens(tokens) {
  return tokens.filter((token) => {
    if (!game.actors.has(token.actorId)) {
      LOGGER.warn(
        `WARNING: Token "${token.name}" (${token.actorId}) on Scene "${token.parent?.name}" (${token.parent?.id})` +
          ` is missing the source Actor, so we will skip migrating it. Consider replacing or deleting it.`,
      );
      return false;
    }
    // Only unlinked tokens carry independent ActorDelta state; linked tokens share the world Actor.
    return !token.actorLink;
  });
}

export function filterCompendia(compendia, app) {
  const packTypes = ["Actor", "Item", "Scene"];
  const sourceTypes = ["world"];
  if (DEV_MODE.migrations.migrateSystemCompendia) sourceTypes.push("system");

  const modPackChoiceIds = app?.modPackChoiceIds ?? [];
  return compendia.filter(
    (p) =>
      !(
        p.metadata.packageType === "module" &&
        CPR.migrationIgnoredModules.includes(p.metadata.packageName)
      ) &&
      ((packTypes.includes(p.metadata.type) &&
        sourceTypes.includes(p.metadata.packageType)) ||
        modPackChoiceIds.includes(p.metadata.id)),
  );
}

export function getAllowedDocTypes(migrationInstances) {
  const docNames = ["Item", "Actor"];
  const finalTypes = { Item: null, Actor: null };
  for (const docName of docNames) {
    for (const migration of migrationInstances) {
      const allowedDocTypes = migration.allowedDocTypes[docName];
      if (!allowedDocTypes) continue;
      if (!allowedDocTypes.size) {
        finalTypes[docName] = new Set();
        break;
      }
      finalTypes[docName] = (finalTypes[docName] || new Set()).union(
        allowedDocTypes,
      );
    }
  }
  return finalTypes;
}

export function filterDocuments(runner, docList) {
  const docs = Array.isArray(docList) ? docList : Array.from(docList);
  if (!docs.length) return docs;

  const { documentName } = docs[0];
  if (documentName === "Token") {
    const filteredTokens = filterTokens(docs);
    const tokenActors = filteredTokens
      .map((token) => token.actor)
      .filter(Boolean);
    return filterDocuments(runner, tokenActors);
  }

  const { remigrateAlreadyMigrated } = DEV_MODE.migrations;
  const nonMigratedDocs = docs.filter(
    (doc) => !runner.alreadyMigrated(doc, remigrateAlreadyMigrated),
  );

  const documentTypes = runner.allowedDocTypes?.[documentName];
  if (!documentTypes) return [];
  if (!documentTypes.size) return nonMigratedDocs;

  return nonMigratedDocs.filter((doc) => documentTypes.has(doc.type));
}

/**
 * Collect the migratable documents from a single compendium pack.
 * Called during preparation (for progress counts) and re-called inside
 * `migrateCompendia` AFTER `await pack.migrate()` so Foundry's server-side
 * schema migration is never overwritten by stale pre-migrate snapshots.
 *
 * @param {MigrationRunner} runner
 * @param {CompendiumCollection} pack
 * @returns {Promise<Array<Document>>}
 */
export async function collectPackDocuments(runner, pack) {
  const { metadata } = pack;
  if (metadata.type === "Scene") {
    const sceneDocs = await pack.getDocuments();
    const tokenList = [];
    for (const scene of sceneDocs) {
      tokenList.push(...scene.tokens);
    }
    return filterDocuments(runner, tokenList);
  }

  const index = Array.from(await pack.getIndex({ fields: ["flags"] }));
  if (index.length === 0) return [];

  // Clone the first entry instead of mutating Foundry's cached index entry.
  const annotatedIndex = [
    { ...index[0], documentName: metadata.type },
    ...index.slice(1),
  ];
  const filteredIds = filterDocuments(runner, annotatedIndex).map(
    (docData) => docData._id,
  );
  if (filteredIds.length === 0) return [];

  return pack.getDocuments({ _id__in: filteredIds });
}

export async function prepareDocumentsForMigration(runner) {
  const worldItems = filterDocuments(runner, game.items);
  const worldActors = filterDocuments(runner, game.actors);

  const sceneMap = new Map();
  for (const scene of game.scenes) {
    const filteredTokens = filterDocuments(runner, scene.tokens);
    if (filteredTokens.length === 0) continue;
    sceneMap.set(scene, filteredTokens);
  }

  const packMap = new Map();
  for (const pack of filterCompendia(game.packs, runner.app)) {
    const filteredDocuments = await collectPackDocuments(runner, pack);
    if (filteredDocuments.length === 0) continue;
    packMap.set(pack, filteredDocuments);
  }

  return { worldItems, worldActors, sceneMap, packMap };
}

export function computeTotalDocs(documents) {
  const totals = {
    get total() {
      return this.items + this.actors + this.tokens + this.packDocuments;
    },
  };
  Object.keys(CPR.migrationDocTypes).forEach((key) => {
    totals[key] = null;
  });
  if (!documents) return totals;

  totals.items = documents.worldItems.length;
  totals.actors = documents.worldActors.length;
  totals.scenes = documents.sceneMap.size;
  totals.packs = documents.packMap.size;

  let tokens = 0;
  for (const actorList of documents.sceneMap.values()) {
    tokens += actorList.length;
  }

  let packDocuments = 0;
  for (const docList of documents.packMap.values()) {
    packDocuments += docList.length;
  }

  totals.tokens = tokens;
  totals.packDocuments = packDocuments;
  return totals;
}
