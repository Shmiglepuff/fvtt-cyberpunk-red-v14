import * as Migrations from "./scripts/index.js";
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
import {
  classifyWorldStamp,
  executeMigrationPhases,
  orchestrateWorldMigration,
} from "./runner/migration-orchestrator.js";

/**
 * Orchestrates discovery and execution of all needed data model migrations.
 * Stamp classification, orchestration, collection, execution, and diagnostics
 * live in modular blocks under `src/modules/system/migrate/runner/`.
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

  /** @type {import("./migration-error.js").default} */
  error;

  /** @type {Array<typeof import("./base-migration-script.js").default>} */
  #migrationClasses;

  /** @type {import("./base-migration-script.js").default|null} */
  #currentMigration = null;

  get currentMigration() {
    return this.#currentMigration;
  }

  get stampClassification() {
    return classifyWorldStamp(this.currentDataModelVersion, {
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
    return orchestrateWorldMigration(this, MigrationRunner.#MINIMUM_VERSION);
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
    return executeMigrationPhases(this);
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
