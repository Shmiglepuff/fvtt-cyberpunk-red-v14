import LOGGER from "../../utils/cpr-logger.js";

/**
 * Character/mook sheet presentation, inventory confirmation, and client
 * per-sheet preference storage.
 */
export default function registerSheetInventorySettings() {
  game.settings.register(game.system.id, "playersCreateInventory", {
    name: "CPR.settings.playersCreateInventory.name",
    hint: "CPR.settings.playersCreateInventory.hint",
    scope: "world",
    config: true,
    type: Boolean,
    default: false,
    onChange: (value) => {
      LOGGER.log(`Changed playersCreateInventory to ${value}`);
    },
  });

  game.settings.register(game.system.id, "deleteItemConfirmation", {
    name: "CPR.settings.deleteConfirmation.name",
    hint: "CPR.settings.deleteConfirmation.hint",
    scope: "client",
    config: true,
    type: Boolean,
    default: true,
    onChange: (value) => {
      LOGGER.log(`Changed deleteItemConfirmation to ${value}`);
    },
  });

  game.settings.register(game.system.id, "mookSheetSkillDisplay", {
    name: "CPR.settings.mookSheetSkillDisplay.name",
    hint: "CPR.settings.mookSheetSkillDisplay.hint",
    scope: "client",
    config: true,
    type: String,
    choices: {
      level: "CPR.settings.mookSheetSkillDisplay.level",
      base: "CPR.settings.mookSheetSkillDisplay.base",
      total: "CPR.settings.mookSheetSkillDisplay.total",
    },
    default: "base",
    onChange: (value) => {
      LOGGER.log(`Changed mookSheetSkillDisplay to ${value}`);
    },
  });

  game.settings.register(game.system.id, "displayStatusAsActiveEffects", {
    name: "CPR.settings.displayStatusAsActiveEffects.name",
    hint: "CPR.settings.displayStatusAsActiveEffects.hint",
    scope: "world",
    config: true,
    type: Boolean,
    default: true,
    onChange: (value) => {
      LOGGER.log(`Changed displayStatusAsActiveEffects to ${value}`);
    },
  });

  game.settings.register(
    game.system.id,
    "warnAboutNoTargetsWhenRollingDamage",
    {
      name: "CPR.settings.warnAboutNoTargetsWhenRollingDamage.name",
      hint: "CPR.settings.warnAboutNoTargetsWhenRollingDamage.hint",
      scope: "world",
      config: true,
      type: Boolean,
      default: true,
      onChange: (value) => {
        LOGGER.log(`Changed warnAboutNoTargetsWhenRollingDamage to ${value}`);
      },
    },
  );

  game.settings.register(game.system.id, "deleteContainer", {
    name: "CPR.settings.deleteContainer.name",
    hint: "CPR.settings.deleteContainer.hint",
    scope: "client",
    config: true,
    type: Boolean,
    default: false,
    onChange: (value) => {
      LOGGER.log(`Changed deleteContainer to ${value}`);
    },
  });

  game.settings.register(game.system.id, "userSettings", {
    name: "User Settings",
    scope: "client",
    config: false,
    type: Object,
    default: {},
  });
}
