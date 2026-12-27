import LOGGER from "../../../utils/cpr-logger.js";
import DEV_MODE from "../../devMode.js";
import MigrationApp from "../migration-app.js";
import MigrationError from "../migration-error.js";
import * as DataModelVersion from "../data-model-version.js";

/**
 * World-stamp classification and top-level migration wizard orchestration for
 * MigrationRunner.
 */

export function classifyWorldStamp(
  version,
  { latestVersion, minimumVersion, assumedFloorVersion },
) {
  // Fast-path: when a numeric stamp exists, `classifyMigration` never inspects
  // world counts or packs — avoiding an O(packs) scan on every `DataModel.validate()`.
  if (version !== null) {
    return DataModelVersion.classifyMigration({
      version,
      actorCount: 0,
      itemCount: 0,
      sceneCount: 0,
      worldPackCount: 0,
      latestVersion,
      minimumVersion,
      assumedFloorVersion,
    });
  }

  const worldPackCount = game.packs
    ? Array.from(game.packs).filter(
        (p) =>
          p.metadata?.packageType === "world" &&
          ["Actor", "Item", "Scene"].includes(p.metadata?.type),
      ).length
    : 0;
  const actorCount =
    (game.actors?.size ?? 0) + (game.actors?.invalidDocumentIds?.size ?? 0);
  const itemCount =
    (game.items?.size ?? 0) + (game.items?.invalidDocumentIds?.size ?? 0);
  const sceneCount =
    (game.scenes?.size ?? 0) + (game.scenes?.invalidDocumentIds?.size ?? 0);

  return DataModelVersion.classifyMigration({
    version,
    actorCount,
    itemCount,
    sceneCount,
    worldPackCount,
    latestVersion,
    minimumVersion,
    assumedFloorVersion,
  });
}

export async function orchestrateWorldMigration(runner, minimumVersion) {
  const migrationApp = new MigrationApp({ migrationRunner: runner });
  await migrationApp.render({ force: true });

  if (DEV_MODE.migrations.simulateMigrationError) {
    throw new Error("Simulated migration error");
  }

  const currentDataModelVersion = runner.effectiveFromVersion;
  const belowMinimumVersion =
    currentDataModelVersion < minimumVersion.dataModel;
  if (belowMinimumVersion && DEV_MODE.migrations.enforceMinimumVersion) {
    await migrationApp.setCurrentPhase("userPrevented", {
      messageData: {
        currentVersion: currentDataModelVersion,
        minimumVersion: minimumVersion.system,
      },
    });
    await migrationApp.setCurrentPhase("end");
    return false;
  }

  await migrationApp.setCurrentPhase("userConfirm");
  const userConfirm = await migrationApp.userConfirm();
  if (!userConfirm) {
    await migrationApp.setCurrentPhase("end");
    return false;
  }

  await migrationApp.setCurrentPhase("prepareDocuments");
  runner.migrationInstances = runner.migrationClasses.map(
    (Migration) => new Migration(),
  );
  runner.allowedDocTypes = runner.getAllowedDocTypes();
  runner.documents = await runner.prepareDocumentsForMigration();
  await migrationApp.setCurrentPhase("documentsReady");

  runner.migrationSuccessful = await runner.runMigrations();

  await migrationApp.setCurrentPhase("end");
  return runner.migrationSuccessful;
}

export async function executeMigrationPhases(runner) {
  const { app } = runner;
  try {
    await app.setCurrentPhase("migrateMisc");
    await runner.migrateMisc();
    await app.setCurrentPhase("migrateItems");
    await runner.migrateDocuments(runner.documents.worldItems);
    await app.setCurrentPhase("migrateActors");
    await runner.waitForCanvasReady();
    await runner.migrateDocuments(runner.documents.worldActors);
    await app.setCurrentPhase("migrateScenes");
    await runner.migrateScenes();
    await app.setCurrentPhase("migrateCompendia");
    await runner.migrateCompendia();

    // Persist the stamp before reporting success or allowing a reload.
    // Failed writes follow the same error path as document migrations.
    await game.settings.set(game.system.id, "justMigrated", true);
    await game.settings.set(
      game.system.id,
      "dataModelVersion",
      String(runner.newDataModelVersion),
    );
  } catch (error) {
    if (!runner.error) {
      runner.error = new MigrationError(
        {},
        `Unknown Migration Error: '${error.message}'`,
        { cause: error },
      );
    }
    await app.setCurrentPhase("error");
    LOGGER.error(error);
    return false;
  }

  await app.setCurrentPhase("migrationComplete");
  return true;
}
