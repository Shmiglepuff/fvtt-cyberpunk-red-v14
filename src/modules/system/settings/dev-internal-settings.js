import CPR from "../config.js";
import LOGGER from "../../utils/cpr-logger.js";
import SystemUtils from "../../utils/cpr-systemUtils.js";

/**
 * Developer logging toggles, data-model migration tracking, compendium roll
 * table bindings, and internal world-lifecycle flags.
 */
export default function registerDevInternalSettings() {
  game.settings.register(game.system.id, "debugLogs", {
    name: "CPR.settings.debugLogs.name",
    hint: "CPR.settings.debugLogs.hint",
    scope: "client",
    config: true,
    type: Boolean,
    default: false,
    onChange: (value) => {
      LOGGER.setDebugEnabled(value);
      LOGGER.log(`Changed debugLogs to ${value}`);
    },
  });

  game.settings.register(game.system.id, "debugElements", {
    name: "CPR.settings.debugElements.name",
    hint: "CPR.settings.debugElements.hint",
    scope: "client",
    config: true,
    type: Boolean,
    default: false,
    onChange: (value) => {
      LOGGER.log(`Changed debugElements to ${value}`);
    },
  });

  game.settings.register(game.system.id, "traceLogs", {
    name: "CPR.settings.traceLogs.name",
    hint: "CPR.settings.traceLogs.hint",
    scope: "client",
    config: true,
    type: Boolean,
    default: false,
    onChange: (value) => {
      LOGGER.setTraceEnabled(value);
      LOGGER.log(`Changed traceLogs to ${value}`);
    },
  });

  // Seed LOGGER flags immediately from persisted client settings so debug/trace
  // logging works on startup before the user toggles the setting again.
  LOGGER.setDebugEnabled(
    Boolean(game.settings.get(game.system.id, "debugLogs")),
  );
  LOGGER.setTraceEnabled(
    Boolean(game.settings.get(game.system.id, "traceLogs")),
  );

  game.settings.register(game.system.id, "dataModelVersion", {
    name: "CPR.settings.systemDataModelVersion.name",
    hint: "CPR.settings.systemDataModelVersion.hint",
    scope: "world",
    config: true,
    type: String,
    default: "newCprWorld",
    onChange: (value) => {
      LOGGER.log(`Changed dataModelVersion to ${value}`);
      game.cpr?.MigrationRunner?.syncDataModelVersion?.(value);
    },
  });

  game.settings.register(game.system.id, "justMigrated", {
    scope: "world",
    config: false,
    type: Boolean,
    default: false,
  });

  game.settings.register(game.system.id, "criticalInjuryRollTableCompendium", {
    name: "CPR.settings.criticalInjuryRollTableCompendium.name",
    hint: "CPR.settings.criticalInjuryRollTableCompendium.hint",
    scope: "world",
    config: false,
    type: String,
    default: CPR.defaultCriticalInjuryTable,
    onChange: (value) => {
      LOGGER.log(`Changed criticalInjuryRollTableCompendium to ${value}`);
    },
  });

  game.settings.register(game.system.id, "netArchRollTableCompendium", {
    name: "CPR.settings.netArchRollTableCompendium.name",
    hint: "CPR.settings.netArchRollTableCompendium.hint",
    scope: "world",
    config: false,
    type: String,
    default: CPR.defaultNetArchTable,
    onChange: (value) => {
      LOGGER.log(`Changed netArchRollTableCompendium to ${value}`);
    },
  });

  game.settings.register(game.system.id, "dvRollTableCompendium", {
    name: "CPR.settings.dvRollTableCompendium.name",
    hint: "CPR.settings.dvRollTableCompendium.hint",
    scope: "world",
    config: false,
    type: String,
    default: CPR.defaultDvTable,
    onChange: (value) => {
      LOGGER.log(`Changed dvRollTableCompendium to ${value}`);
      SystemUtils.invalidateCompendiumCache();
    },
  });

  game.settings.register(game.system.id, "systemVersion", {
    name: "System Version",
    scope: "world",
    config: false,
    type: String,
    default: "newCprWorld",
    onChange: (value) => {
      LOGGER.log(`System Version persisted to ${value}`);
    },
  });

  game.settings.register(game.system.id, "firstRunCreateBlackIceActor", {
    name: "First Run: Create Black ICE Actor",
    scope: "world",
    config: false,
    type: Boolean,
    default: false,
  });

  game.settings.register(game.system.id, "customWardrobeTemplates", {
    name: "Custom Wardrobe 2077 Templates",
    scope: "world",
    config: false,
    type: Array,
    default: [],
  });

  game.settings.register(game.system.id, "wizardClothingPresets", {
    name: "Character Wizard Saved Clothing Presets",
    scope: "client",
    config: false,
    type: Array,
    default: [],
  });
}
