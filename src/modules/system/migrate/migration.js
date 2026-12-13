import * as Migrations from "./scripts/index.js";
import LOGGER from "../../utils/cpr-logger.js";
import MigrationApp from "./migration-app.js";
import DEV_MODE from "../devMode.js";
import MigrationError from "./migration-error.js";
import * as DataModelVersion from "./data-model-version.js";
import {
  computeTotalDocs,
  filterCompendia,
  filterDocuments,
  filterTokens,
  getAllowedDocTypes,
  prepareDocumentsForMigration,
} from "./runner/document-collector.js";
import {
  migrateActorData,
  migrateCompendiaCollection,
  migrateDocumentsBatch,
  migrateItemData,
  migrateMiscScripts,
  migrateScenesCollection,
  waitForCanvasReady,
} from "./runner/document-executor.js";
import {
  generateMigrationError,
  getDeprecatedDataModelFields,
  getDocumentProgressBar,
  isAlreadyMigrated,
  updateMigrationRecord,
} from "./runner/migration-diagnostics.js";

/**
 * Orchestrates discovery and execution of all needed data model migrations.
 * Collection, execution, and diagnostics live in modular blocks under
 * `src/modules/system/migrate/runner/`.
 */
export default class MigrationRunner {
  /** The latest data model version we want to migrate to. */
  static #LATEST_VERSION = 50;

  static #MINIMUM_VERSION = {
    dataModel: 34,
    system: "0.89.3",
  };

  static #ASSUMED_FLOOR_VERSION = 38;

  constructor() {
    const rawVersion = game.settings.get(game.system.id, "dataModelVersion");
    this.currentDataModelVersion =
      DataModelVersion.parseDataModelVersion(rawVersion);
    this.newDataModelVersion = MigrationRunner.#LATEST_VERSION;
    this.#migrationClasses = null;

    this.migrationInstances = null;
    this.allowedDocTypes = null;
    this.documents = null;
    this.migrationSuccessful = null;
  }

  static instantiate() {
    const MR = new MigrationRunner();
    game.cpr.MigrationRunner = MR;
  }

  /** @type {MigrationError} */
  error;

  /** @type {Array<typeof BaseMigrationScript>} */
  #migrationClasses;

  /** @type {BaseMigrationScript|null} */
  #currentMigration = null;

  get currentMigration() {
    return this.#currentMigration;
  }

  get stampClassification() {
    const version = this.currentDataModelVersion;
    // Fast-path: when a numeric stamp exists, `classifyMigration` never inspects
    // world counts or packs — avoiding an O(packs) scan on every `DataModel.validate()`.
    if (version !== null) {
      return DataModelVersion.classifyMigration({
        version,
        actorCount: 0,
        itemCount: 0,
        sceneCount: 0,
        worldPackCount: 0,
        latestVersion: MigrationRunner.#LATEST_VERSION,
        minimumVersion: MigrationRunner.#MINIMUM_VERSION.dataModel,
        assumedFloorVersion: MigrationRunner.#ASSUMED_FLOOR_VERSION,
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
      latestVersion: MigrationRunner.#LATEST_VERSION,
      minimumVersion: MigrationRunner.#MINIMUM_VERSION.dataModel,
      assumedFloorVersion: MigrationRunner.#ASSUMED_FLOOR_VERSION,
    });
  }

  get effectiveFromVersion() {
    const classification = this.stampClassification;
    if (classification.fromVersion !== undefined) {
      return classification.fromVersion;
    }
    if (classification.version !== undefined) return classification.version;
    return MigrationRunner.#LATEST_VERSION;
  }

  get migrationClasses() {
    if (this.#migrationClasses === null) {
      this.#migrationClasses = this.filterMigrationClasses();
    }
    return this.#migrationClasses;
  }

  static get app() {
    const app = foundry.applications.instances.get("cpr-migration");
    return app || null;
  }

  // eslint-disable-next-line class-methods-use-this
  get app() {
    return MigrationRunner.app;
  }

  get needsMigration() {
    const { action } = this.stampClassification;
    return (
      action === "migrate" ||
      action === "assume-floor" ||
      action === "below-minimum"
    );
  }

  get totalDocs() {
    return computeTotalDocs(this.documents);
  }

  filterMigrationClasses() {
    const { effectiveFromVersion, newDataModelVersion } = this;
    return Object.values(Migrations)
      .filter((Migration) => {
        const { version } = Migration;
        return version > effectiveFromVersion && version <= newDataModelVersion;
      })
      .sort((a, b) => a.version - b.version);
  }

  static getDeprecatedDataModelFields() {
    return getDeprecatedDataModelFields();
  }

  async migrateWorld() {
    const migrationApp = new MigrationApp({ migrationRunner: this });
    await migrationApp.render({ force: true });

    if (DEV_MODE.migrations.simulateMigrationError) {
      throw new Error("Simulated migration error");
    }

    const currentDataModelVersion = this.effectiveFromVersion;
    const MINIMUM_VERSION = MigrationRunner.#MINIMUM_VERSION;
    const belowMinimumVersion =
      currentDataModelVersion < MINIMUM_VERSION.dataModel;
    const { enforceMinimumVersion } = DEV_MODE.migrations;
    if (belowMinimumVersion && enforceMinimumVersion) {
      await migrationApp.setCurrentPhase("userPrevented", {
        messageData: {
          currentVersion: currentDataModelVersion,
          minimumVersion: MINIMUM_VERSION.system,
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
    this.migrationInstances = this.migrationClasses.map(
      (Migration) => new Migration(),
    );
    this.allowedDocTypes = this.getAllowedDocTypes();
    this.documents = await this.prepareDocumentsForMigration();
    await migrationApp.setCurrentPhase("documentsReady");

    this.migrationSuccessful = await this.runMigrations();

    if (this.migrationSuccessful) {
      await game.settings.set(game.system.id, "justMigrated", true);
      await game.settings.set(
        game.system.id,
        "dataModelVersion",
        String(this.newDataModelVersion),
      );
    }

    await migrationApp.setCurrentPhase("end");
    return this.migrationSuccessful;
  }

  syncDataModelVersion(rawVersion) {
    this.currentDataModelVersion =
      DataModelVersion.parseDataModelVersion(rawVersion);
    this.#migrationClasses = null;
  }

  async recordLatestDataModelVersion() {
    this.currentDataModelVersion = this.newDataModelVersion;
    this.#migrationClasses = null;
    await game.settings.set(
      game.system.id,
      "dataModelVersion",
      String(this.newDataModelVersion),
    );
  }

  async runMigrations() {
    const { app } = this;
    try {
      await app.setCurrentPhase("migrateMisc");
      await this.migrateMisc();
      await app.setCurrentPhase("migrateItems");
      await this.migrateDocuments(this.documents.worldItems);
      await app.setCurrentPhase("migrateActors");
      await this.waitForCanvasReady();
      await this.migrateDocuments(this.documents.worldActors);
      await app.setCurrentPhase("migrateScenes");
      await this.migrateScenes();
      await app.setCurrentPhase("migrateCompendia");
      await this.migrateCompendia();
    } catch (error) {
      if (!this.error) {
        this.error = new MigrationError(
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

  // eslint-disable-next-line class-methods-use-this
  async waitForCanvasReady() {
    return waitForCanvasReady();
  }

  async prepareDocumentsForMigration() {
    return prepareDocumentsForMigration(this);
  }

  filterDocuments(docList) {
    return filterDocuments(this, docList);
  }

  static filterTokens(tokens) {
    return filterTokens(tokens);
  }

  static filterCompendia(compendia) {
    return filterCompendia(compendia, this.app);
  }

  getAllowedDocTypes() {
    return getAllowedDocTypes(this.migrationInstances);
  }

  isMigratableType(docName, docType, migration = {}) {
    const allowedDocTypes = migration.allowedDocTypes || this.allowedDocTypes;
    if (!allowedDocTypes?.[docName]) return false;
    if (!allowedDocTypes[docName].size) return true;
    return allowedDocTypes[docName].has(docType);
  }

  async migrateDocuments(documents, options) {
    return migrateDocumentsBatch(this, documents, options);
  }

  async migrateItem(itemData) {
    return migrateItemData(this, itemData, (m) => {
      this.#currentMigration = m;
    });
  }

  async migrateActor(actorData) {
    return migrateActorData(this, actorData, (m) => {
      this.#currentMigration = m;
    });
  }

  async migrateScenes() {
    return migrateScenesCollection(this);
  }

  async migrateCompendia() {
    return migrateCompendiaCollection(this);
  }

  async migrateMisc() {
    return migrateMiscScripts(this, (m) => {
      this.#currentMigration = m;
    });
  }

  updateMigrationRecord(update, isToken = false) {
    return updateMigrationRecord(this, update, isToken);
  }

  alreadyMigrated(doc, ignore = false) {
    return isAlreadyMigrated(this, doc, ignore);
  }

  async generateError(uuid, error) {
    return generateMigrationError(this, uuid, error);
  }

  getProgressBar(document) {
    return getDocumentProgressBar(this, document);
  }
}
