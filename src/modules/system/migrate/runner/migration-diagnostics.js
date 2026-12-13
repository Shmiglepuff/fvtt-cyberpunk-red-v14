import MigrationError from "../migration-error.js";

/**
 * Migration diagnostics: deprecated DataModel field inspection, migration
 * stamps, progress-bar routing, and structured error generation.
 */

export function getDeprecatedDataModelFields() {
  const deprecatedKeys = new Set();

  function searchForDeprecated(schemaObj, key) {
    for (const [fieldName, fieldObj] of Object.entries(schemaObj.fields)) {
      const { deprecate } = fieldObj.options;
      const newPath = `${key}.${fieldName}`;
      if (deprecate) {
        const { path } = deprecate;
        const segments = newPath.split(".");
        const resolvedPath = path
          ? segments.toSpliced(1, 0, path).join(".")
          : newPath;
        deprecatedKeys.add(
          JSON.stringify({
            ...deprecate,
            path: resolvedPath,
          }),
        );
        continue;
      }

      if (fieldObj.fields) {
        searchForDeprecated(fieldObj, newPath);
      }
    }
  }

  for (const docType of ["Item", "Actor"]) {
    const documentDataModel = CONFIG[docType].dataModels;
    for (const DataModel of Object.values(documentDataModel)) {
      searchForDeprecated(DataModel.schema, docType);
    }
  }
  return Array.from(deprecatedKeys).map((key) => JSON.parse(key));
}

export function updateMigrationRecord(runner, update, isToken = false) {
  if (!update) return;
  update.flags ??= {};
  if (!update.flags[game.system.id]) update.flags[game.system.id] = {};
  const migrationData = {
    previous: runner.currentDataModelVersion,
    current: runner.newDataModelVersion,
  };
  if (isToken) migrationData.isToken = true;
  update.flags[game.system.id]._migration = migrationData;
}

export function isAlreadyMigrated(runner, doc, ignore = false) {
  if (ignore) return false;
  const systemFlags = doc?.flags?.[game.system.id];
  if (!systemFlags) return false;
  const migrationData = systemFlags._migration;
  const current = migrationData?.current === runner.newDataModelVersion;
  if (doc.isToken) return Boolean(current && migrationData.isToken);
  return current;
}

function capitalizeLabel(str) {
  return str ? str[0].toUpperCase() + str.slice(1) : "";
}

export async function generateMigrationError(runner, uuid, error) {
  const document = uuid
    ? await foundry.utils.fromUuid(uuid).catch(() => null)
    : null;
  const errorInfo = {
    pack: null,
    scene: null,
    token: null,
    actor: null,
    item: null,
  };

  const documentName = document?.documentName;
  switch (documentName) {
    case "Actor":
      errorInfo.actor = document;
      break;
    case "Item":
      errorInfo.item = document;
      if (document.isEmbedded) errorInfo.actor = document.actor;
      break;
    default:
      break;
  }

  const { actor } = errorInfo;
  if (actor?.isToken) {
    errorInfo.token = actor.token;
    errorInfo.scene = actor.token?.parent ?? null;
  }
  if (document?.pack) {
    errorInfo.pack = document.compendium?.metadata ?? {
      label: document.pack,
      id: document.pack,
    };
  }

  const docDisplayName = document?.name ?? "(Unknown Document)";
  const docDisplayUuid = document?.uuid ?? uuid ?? "(No UUID)";
  let dataStr = `\nFailed Document: ${docDisplayName}\nUUID: ${docDisplayUuid}`;
  for (const [key, value] of Object.entries(errorInfo)) {
    if (!value) continue;
    const label = value.label || value.name;
    dataStr += `\n${capitalizeLabel(key)}: ${label} (${value.id})`;
  }

  const Migration = runner.currentMigration;
  const migrationName = Migration?.name ?? "Unknown";
  const migrationVersion = Migration?.version ?? "Unknown";
  const migrationFailString = `Migration Script Failed: '${migrationName}' (Data Model Version: ${migrationVersion})`;

  const migrationError = new MigrationError(
    {
      migrationData: {
        Migration,
        currentVersion: runner.currentDataModelVersion,
        newVersion: runner.newDataModelVersion,
        errorPhase: runner.app?.errorPhase ?? null,
      },
      document,
      uuid,
    },
    `${migrationFailString}${dataStr}`,
    { cause: error },
  );
  runner.error = migrationError;
  return migrationError;
}

export function getDocumentProgressBar(runner, document) {
  if (!document) return null;
  const { collectionName } = document;
  const isEmbeddedItem = collectionName === "items" && document.isEmbedded;
  const progress = runner.app?.progress;
  if (isEmbeddedItem || !progress) return null;
  if (document.pack) return progress.packDocuments;
  if (document.isToken) return progress.tokens;
  return progress[collectionName] ?? null;
}
