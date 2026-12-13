import Progress from "../../../utils/Progress.js";
import CPR from "../../config.js";

/**
 * Static MigrationApp phase table and progress-bar factory.
 */

export const MIGRATION_PHASES = {
  init: {},
  userConfirm: {
    statusChange: true,
    addMessage: true,
    buttons: {
      confirmMigration: {
        label: "CPR.migration.buttons.confirmMigration",
        icon: "fa-solid fa-diagram-next",
      },
      returnToSetup: {
        label: "CPR.migration.buttons.rejectMigration",
        icon: "fas fa-house",
      },
    },
  },
  prepareDocuments: {
    statusChange: true,
    addMessage: true,
  },
  documentsReady: {},
  migrateMisc: {
    statusChange: true,
  },
  migrateItems: {
    statusChange: true,
    docType: "items",
  },
  applyChangesItems: {},
  migrateActors: {
    statusChange: true,
    docType: "actors",
  },
  applyChangesActors: {},
  migrateScenes: {
    statusChange: true,
    docType: "scenesTokens",
  },
  migrateCompendia: {
    statusChange: true,
    docType: "packsDocs",
  },
  migrationComplete: {
    statusChange: true,
    addMessage: true,
    buttons: {
      refresh: {
        label: "CPR.migration.buttons.refresh",
        iconPre: "fas fa-file-signature",
        iconPost: "fas fa-xmark",
      },
    },
  },
  end: {},
  error: {
    statusChange: true,
    addMessage: true,
    buttons: {
      returnToSetup: {
        label: "CPR.migration.buttons.returnToSetup",
        iconPre: "fas fa-bug",
        iconPost: "fas fa-house",
      },
    },
  },
  userPrevented: {
    statusChange: true,
    addMessage: true,
    buttons: {
      returnToSetup: {
        label: "GAME.ReturnSetup",
        iconPre: "fas fa-house",
      },
    },
  },
};

export function prepareProgressBars() {
  const progressBars = {};
  for (const [docType, label] of Object.entries(CPR.migrationDocTypes)) {
    const classes =
      docType === "tokens" || docType === "packDocuments"
        ? ["sub-category"]
        : [];
    progressBars[docType] = new Progress({
      id: `migration-progress-${docType}`,
      label,
      max: null,
      classes,
    });
  }
  return progressBars;
}
