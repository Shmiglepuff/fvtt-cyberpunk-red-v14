import MigrationError from "../migration-error.js";
import { collectPackDocuments } from "./document-collector.js";

/**
 * Collection-level migration loops (unlinked scene tokens, world/module
 * compendia, and miscellaneous migration scripts) for MigrationRunner.
 */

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
