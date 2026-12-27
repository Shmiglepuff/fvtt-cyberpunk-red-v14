import { registerNightCity } from "./modules/night-city/index.js";
import "./modules/everyday/index.js";
import { registerOperations, readyOperations } from "./modules/ops/index.js";
import LOGGER from "./modules/utils/cpr-logger.js";
import MigrationRunner from "./modules/system/migrate/migration.js";
import MigrationApp from "./modules/system/migrate/migration-app.js";
import MigrationError from "./modules/system/migrate/migration-error.js";

import registerDocumentsAndSheets from "./modules/system/register-documents.js";
import registerFonts from "./modules/system/register-fonts.js";
import registerHooks from "./modules/system/hooks.js";
import preloadHandlebarsTemplates from "./modules/system/preload-templates.js";
import registerHandlebarsHelpers from "./modules/system/register-helpers.js";
import overrideRulerFunctions from "./modules/system/overrides.js";
import registerSystemSettings from "./modules/system/settings.js";
import { ensureDefaultBlackIceActor } from "./modules/hooks/setup/create-black-ice-actor.js";
import {
  initGmConsoleReady,
  registerGmConsoleInit,
} from "./modules/gm-console/lazy-ui.js";

Hooks.once("init", () => {
  LOGGER.log("THANK YOU TO EVERYONE WHO HELPED!!!!");
  LOGGER.credits();

  registerDocumentsAndSheets(game.system.id);
  registerFonts(game.system.id);

  game.cpr.templatesReady = preloadHandlebarsTemplates();
  registerHandlebarsHelpers();
  registerSystemSettings();
  registerNightCity();
  registerGmConsoleInit();
  registerOperations();

  // Register a default CPR Turn Marker based on the user's selection after system settings have been loaded.
  CONFIG.Combat.fallbackTurnMarker = `systems/${game.system.id}/icons/hud/turn-marker_${game.settings.get(game.system.id, "tokenMarker")}.svg`;

  // This MUST occur after templates, helpers, and system settings are loaded or registered.
  MigrationRunner.instantiate();
});

/**
 * Perform system ready-phase initialization and migration checks sequentially
 * on the single active GM so first-run actor creation can never race against
 * new-world stamp classification.
 */
Hooks.once("ready", async () => {
  overrideRulerFunctions();
  // Set the waypoint label template on the ruler class directly — reading it from
  // `canvas.controls.ruler` threw when launching into a world with no active scene.
  CONFIG.Canvas.rulerClass.WAYPOINT_LABEL_TEMPLATE = `systems/${game.system.id}/templates/hud/waypoint-label-dv.hbs`;

  await game.cpr?.templatesReady;

  // Initialize GM Console sockets, body GM class, and pinned HUD for ALL users
  // before the activeGM-only migration guard below.
  initGmConsoleReady();
  readyOperations();

  // Only the single active full GM should mutate world settings, run world migrations,
  // or seed first-run world documents.
  if (game.users.activeGM !== game.user) return;
  const { settings } = game;

  // If the world was just migrated, pop up the relevant Changelog from the Compendium.
  if (settings.get(game.system.id, "justMigrated")) {
    await settings.set(game.system.id, "justMigrated", false);
    MigrationApp.showChangelog().catch((err) => LOGGER.error(err));
  }

  // Handle Migration BEFORE seeding any first-run world documents.
  // Stamp brand-new worlds BEFORE updating systemVersion so nothing can insert
  // actors in between and flip classification from "stamp-latest" to "assume-floor".
  const MR = game.cpr.MigrationRunner;
  if (MR.stampClassification.action === "stamp-latest") {
    await MR.recordLatestDataModelVersion();
    if (game.system.version !== settings.get(game.system.id, "systemVersion")) {
      await settings.set(game.system.id, "systemVersion", game.system.version);
    }
    await ensureDefaultBlackIceActor();
    return;
  }

  if (game.system.version !== settings.get(game.system.id, "systemVersion")) {
    await settings.set(game.system.id, "systemVersion", game.system.version);
  }

  if (!MR.needsMigration) {
    await ensureDefaultBlackIceActor();
    return;
  }

  try {
    await MR.migrateWorld();
  } catch (error) {
    LOGGER.error(error);
    MR.error = new MigrationError(
      {},
      `Error occurred outside of migration scripts: '${error.message}'`,
      { cause: error, type: "NonMigrationScriptError" },
    );
    if (MR.app) {
      await MR.app.setCurrentPhase("error");
      await MR.app.setCurrentPhase("end");
    }
  }
});

registerHooks();
