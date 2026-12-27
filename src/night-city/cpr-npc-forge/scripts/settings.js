import { citySettings } from "../../../modules/night-city/registry.js";
/**
 * Module settings registration for Night City NPC Forge (`cpr-npc-forge`).
 */

import { MODULE_ID, SETTINGS_KEYS } from "./data/corebook-rules.js";

export function registerForgeSettings() {
  citySettings.register(MODULE_ID, SETTINGS_KEYS.DEFAULT_ERA, {
    name: "CPR_FORGE.settings.defaultEra.name",
    hint: "CPR_FORGE.settings.defaultEra.hint",
    scope: "world",
    config: true,
    type: String,
    choices: {
      2077: "Cyberpunk 2077 (CEMK + Core)",
      red2045: "Cyberpunk RED 2045 (Corebook)",
    },
    default: "2077",
  });

  citySettings.register(MODULE_ID, SETTINGS_KEYS.DEFAULT_ACTOR_TYPE, {
    name: "CPR_FORGE.settings.defaultActorType.name",
    hint: "CPR_FORGE.settings.defaultActorType.hint",
    scope: "client",
    config: true,
    type: String,
    choices: {
      auto: "CPR_FORGE.settings.defaultActorType.auto",
      mook: "CPR_FORGE.settings.defaultActorType.mook",
      character: "CPR_FORGE.settings.defaultActorType.character",
    },
    default: "auto",
  });

  citySettings.register(MODULE_ID, SETTINGS_KEYS.AUTO_FOLDER, {
    name: "CPR_FORGE.settings.autoFolder.name",
    hint: "CPR_FORGE.settings.autoFolder.hint",
    scope: "world",
    config: true,
    type: Boolean,
    default: true,
  });

  citySettings.register(MODULE_ID, SETTINGS_KEYS.SHOW_TOP_BAR, {
    name: "CPR_FORGE.settings.showTopBar.name",
    hint: "CPR_FORGE.settings.showTopBar.hint",
    scope: "client",
    config: true,
    type: Boolean,
    default: true,
    onChange: () => Hooks.callAll("cprForgeSyncTopBar"),
  });

  citySettings.register(MODULE_ID, SETTINGS_KEYS.AUTO_SYNC_AGENT, {
    name: "CPR_FORGE.settings.autoSyncAgent.name",
    hint: "CPR_FORGE.settings.autoSyncAgent.hint",
    scope: "world",
    config: true,
    type: Boolean,
    default: false,
  });
}
