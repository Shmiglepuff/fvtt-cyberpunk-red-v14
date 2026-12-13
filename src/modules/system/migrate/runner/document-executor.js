import DEV_MODE from "../../devMode.js";
import MigrationError from "../migration-error.js";
import { collectPackDocuments } from "./document-collector.js";

/**
 * Document migration execution loops (items, actors, unlinked scene tokens,
 * compendia, misc scripts, and canvas-ready synchronization) for MigrationRunner.
 */

export async function waitForCanvasReady() {
  if (!game.scenes.current || game.settings.get("core", "noCanvas")) return;
  if (canvas.ready) return;
  if (!canvas.loading) return;

  let hookId = null;
  let timerId = null;
  try {
    await new Promise((resolve) => {
      const done = () => resolve();
      hookId = Hooks.once("canvasReady", done);
      timerId = setTimeout(done, 30_000);
    });
  } finally {
    if (timerId !== null) clearTimeout(timerId);
    if (hookId !== null) Hooks.off("canvasReady", hookId);
  }
}

export async function migrateItemData(runner, itemData, setCurrentMigration) {
  for (const migration of runner.migrationInstances) {
    setCurrentMigration(migration);
    if (!runner.isMigratableType("Item", itemData.type, migration)) continue;
    try {
      await migration.updateItem(itemData);
    } catch (err) {
      throw await runner.generateError(itemData.uuid, err);
    }
  }
  return itemData;
}

export async function migrateActorData(runner, actorData, setCurrentMigration) {
  for (const migration of runner.migrationInstances) {
    setCurrentMigration(migration);
    if (!runner.isMigratableType("Actor", actorData.type, migration)) continue;
    try {
      await migration.updateActor(actorData);
    } catch (err) {
      throw await runner.generateError(actorData.uuid, err);
    }
    if (!actorData.items?.length) continue;
    for (const itemData of actorData.items) {
      if (!runner.isMigratableType("Item", itemData.type, migration)) continue;
      try {
        itemData.uuid = `${actorData.uuid}.Item.${itemData._id}`;
        await migration.updateItem(itemData, actorData);
      } catch (err) {
        throw await runner.generateError(itemData.uuid, err);
      }
    }
  }
  return actorData;
}

export async function migrateDocumentsBatch(
  runner,
  documents,
  { batch = DEV_MODE.migrations.batchMigrations, pack = null } = {},
) {
  if (!documents.length) return;
  const [firstEntry] = documents;
  const { documentName, documentClass } = firstEntry.collection;
  const migrationFunction =
    documentName === "Item" ? "migrateItem" : "migrateActor";
  const progress = runner.getProgressBar(firstEntry);

  const updates = [];
  for (const doc of documents) {
    if (runner.error) throw runner.error;
    const docData = doc.toObject();
    docData.uuid = doc.uuid;
    const update = await runner[migrationFunction](docData);
    runner.updateMigrationRecord(update, doc.isToken);
    if (update && batch) updates.push(update);
    // Use `diff: true` for synthetic unlinked Token Actors so we only write delta
    // changes instead of materializing the full base Actor snapshot into ActorDelta.
    // Keep `diff: false` for world/pack documents so default SchemaFields persist.
    if (!batch) {
      try {
        await doc.update(update, { noHook: true, diff: Boolean(doc.isToken) });
      } catch (err) {
        throw await runner.generateError(doc.uuid, err);
      }
      if (progress) progress.advance();
    }
  }
  if (batch && updates.length > 0) {
    try {
      await documentClass.updateDocuments(updates, {
        noHook: true,
        pack,
        diff: false,
      });
    } catch (err) {
      const sampleUuid =
        documents[0]?.uuid ?? (pack ? `Compendium.${pack}` : null);
      throw await runner.generateError(sampleUuid, err);
    }
    if (progress) {
      for (let i = 0; i < documents.length; i += 1) {
        progress.advance();
      }
    }
  }
}

export async function migrateScenesCollection(runner) {
  const { progress } = runner.app;
  progress.scenes.render();
  for (const actorList of runner.documents.sceneMap.values()) {
    const filteredTokenActors = actorList.filter((actor) => {
      const { token } = actor;
      const deltaSource = token.delta?._source;
      if (!deltaSource) return false;
      return Boolean(
        deltaSource.flags?.[game.system.id] ||
          (deltaSource.items?.length ?? 0) > 0 ||
          (deltaSource.effects?.length ?? 0) > 0 ||
          deltaSource.img ||
          Object.keys(deltaSource.system ?? {}).length > 0,
      );
    });
    const skippedCount = actorList.length - filteredTokenActors.length;
    if (skippedCount > 0) {
      progress.tokens.max -= skippedCount;
      progress.tokens.render();
    }
    await runner.migrateDocuments(filteredTokenActors, { batch: false });
    progress.scenes.advance();
  }
}

export async function migrateCompendiaCollection(runner) {
  const { progress } = runner.app;
  progress.packs.render();
  for (const [pack, plannedDocs] of runner.documents.packMap) {
    const wasLocked = pack.locked;
    if (wasLocked) {
      await pack.configure({ locked: false });
    }

    try {
      // Perform Foundry server-side migration FIRST, then re-fetch documents so
      // CPR migration scripts operate on post-migrate data rather than stale snapshots.
      await pack.migrate();
      const freshDocs = await collectPackDocuments(runner, pack);
      const countDelta = freshDocs.length - plannedDocs.length;
      if (countDelta !== 0 && progress.packDocuments) {
        progress.packDocuments.max = Math.max(
          0,
          (progress.packDocuments.max ?? 0) + countDelta,
        );
        progress.packDocuments.render();
      }

      switch (pack.metadata.type) {
        case "Scene":
          await runner.migrateDocuments(freshDocs, { batch: false });
          break;
        case "Actor":
        case "Item":
          await runner.migrateDocuments(freshDocs, { pack: pack.metadata.id });
          break;
        default:
          break;
      }
      progress.packs.advance();
    } finally {
      if (wasLocked) {
        await pack.configure({ locked: true });
      }
    }
  }
}

export async function migrateMiscScripts(runner, setCurrentMigration) {
  for (const migration of runner.migrationInstances) {
    setCurrentMigration(migration);
    try {
      await migration.migrateMisc();
    } catch (error) {
      runner.error = new MigrationError(
        {},
        `Miscellaneous Migration Error: '${error.message}'`,
        { cause: error },
      );
      throw runner.error;
    }
  }
}
