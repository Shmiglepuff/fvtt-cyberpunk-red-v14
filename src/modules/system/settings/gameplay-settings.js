import { registerCorgo } from "../corgo/menu.js";
import CPRCompendiaSettings from "../../apps/settings/cpr-compendia-settings.js";
import CPRBrowserCompendiaSettings from "../../apps/settings/cpr-browser-compendia-settings.js";
import CPRBrowserIndex from "../../apps/browser/cpr-browser-index.js";
import CPRDocumentBrowser from "../../apps/browser/cpr-document-browser.js";
import CPRHomebrewSettings from "../../apps/cpr-homebrew-settings.js";
import ModuleMigrationSettings from "../../apps/settings/module-migration-settings.js";
import LOGGER from "../../utils/cpr-logger.js";

/**
 * Compendium menus, homebrew rules, migration module preferences, and
 * combat/critical injury rules settings.
 */
export default function registerGameplaySettings() {
  registerCorgo();
  game.settings.registerMenu(game.system.id, "compendiumSettingsMenu", {
    name: "CPR.settings.compendiumMenu.name",
    label: "CPR.settings.compendiumMenu.button",
    hint: "CPR.settings.compendiumMenu.hint",
    icon: "fa-solid fa-book",
    type: CPRCompendiaSettings,
    restricted: true,
  });

  game.settings.registerMenu(game.system.id, "browserCompendiaMenu", {
    name: "CPR.settings.browserCompendiaMenu.name",
    label: "CPR.settings.browserCompendiaMenu.button",
    hint: "CPR.settings.browserCompendiaMenu.hint",
    icon: "fa-solid fa-book-open",
    type: CPRBrowserCompendiaSettings,
    restricted: true,
  });

  game.settings.register(game.system.id, "browserActiveCompendia", {
    scope: "world",
    config: false,
    type: Object,
    default: {},
    onChange: () => {
      CPRBrowserIndex.rebuild();
      for (const app of foundry.applications.instances.values()) {
        if (app instanceof CPRDocumentBrowser) app.render();
      }
    },
  });

  game.settings.registerMenu(game.system.id, "moduleMigrationMenu", {
    name: "CPR.settings.moduleMigrationMenu.name",
    label: "CPR.settings.moduleMigrationMenu.button",
    hint: "CPR.settings.moduleMigrationMenu.hint",
    icon: "fa-solid fa-diagram-next",
    type: ModuleMigrationSettings,
    restricted: true,
  });

  game.settings.registerMenu(game.system.id, "homebrewSettingsMenu", {
    name: "CPR.settings.homebrewMenu.name",
    label: "CPR.settings.homebrewMenu.button",
    hint: "CPR.settings.homebrewMenu.hint",
    icon: "fa-solid fa-flask",
    type: CPRHomebrewSettings,
    restricted: true,
  });

  game.settings.register(game.system.id, "homebrewLuckRoll", {
    name: "CPR.settings.homebrewLuckRoll.name",
    hint: "CPR.settings.homebrewLuckRoll.hint",
    scope: "world",
    config: false,
    type: Boolean,
    default: false,
    onChange: (value) => {
      LOGGER.log(`Changed homebrewLuckRoll to ${value}`);
    },
  });

  game.settings.register(game.system.id, "homebrewLuckRollVariant", {
    name: "CPR.settings.homebrewLuckRollVariant.name",
    hint: "CPR.settings.homebrewLuckRollVariant.hint",
    scope: "world",
    config: false,
    type: String,
    choices: {
      max: "CPR.settings.homebrewLuckRollVariant.max",
      current: "CPR.settings.homebrewLuckRollVariant.current",
    },
    default: "max",
    onChange: (value) => {
      LOGGER.log(`Changed homebrewLuckRollVariant to ${value}`);
    },
  });

  game.settings.register(game.system.id, "moduleMigrationIds", {
    scope: "world",
    config: false,
    type: Array,
    default: [],
  });

  game.settings.register(game.system.id, "eraMode", {
    name: "CPR.settings.eraMode.name",
    hint: "CPR.settings.eraMode.hint",
    scope: "world",
    config: true,
    type: String,
    choices: {
      2077: "CPR.settings.eraMode.2077",
      2045: "CPR.settings.eraMode.2045",
    },
    default: "2077",
    onChange: (value) => {
      LOGGER.log(`Changed eraMode to ${value}`);
      for (const app of foundry.applications.instances.values()) {
        if (app?.actor || app?.document) app.render();
      }
    },
  });

  game.settings.register(game.system.id, "autoOpenCharacterWizard", {
    name: "CPR.settings.autoOpenCharacterWizard.name",
    hint: "CPR.settings.autoOpenCharacterWizard.hint",
    scope: "world",
    config: true,
    type: Boolean,
    default: true,
    onChange: (value) => {
      LOGGER.log(`Changed autoOpenCharacterWizard to ${value}`);
    },
  });

  game.settings.register(game.system.id, "criticalInitiative", {
    name: "CPR.settings.criticalInitiative.name",
    hint: "CPR.settings.criticalInitiative.hint",
    scope: "world",
    config: true,
    type: Boolean,
    default: true,
    onChange: (value) => {
      LOGGER.log(`Changed criticalInitiative to ${value}`);
    },
  });

  game.settings.register(game.system.id, "preventDuplicateCriticalInjuries", {
    name: "CPR.settings.preventDuplicateCriticalInjuries.name",
    hint: "CPR.settings.preventDuplicateCriticalInjuries.hint",
    scope: "world",
    config: true,
    type: String,
    choices: {
      off: "CPR.settings.preventDuplicateCriticalInjuries.off",
      warn: "CPR.settings.preventDuplicateCriticalInjuries.warn",
      reroll: "CPR.settings.preventDuplicateCriticalInjuries.reroll",
    },
    default: "off",
    onChange: (value) => {
      LOGGER.log(`Changed preventDuplicateCriticalInjuries to ${value}`);
    },
  });
}
