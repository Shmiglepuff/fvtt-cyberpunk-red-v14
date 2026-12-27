import { citySettings } from "../../../modules/night-city/registry.js";
/**
 * Foundry VTT v14 settings registration for Night City Agent OS v2 (`cpr-agent-net`).
 */

import { MODULE_ID, SETTINGS_KEYS } from "./data/constants.js";
import { notifyStateChange } from "./state/socket-sync.js";

export function registerModuleSettings() {
  citySettings.register(MODULE_ID, SETTINGS_KEYS.WORLD_STATE, {
    scope: "world",
    config: false,
    type: Object,
    default: {},
    onChange: () => notifyStateChange(),
  });

  citySettings.register(MODULE_ID, SETTINGS_KEYS.STARTER_VERSION, {
    scope: "world",
    config: false,
    type: Number,
    default: 0,
  });

  citySettings.register(MODULE_ID, SETTINGS_KEYS.ALLOW_PLAYER_GROUPS, {
    name: "CPR_AGENT.settings.allowPlayerGroups.name",
    hint: "CPR_AGENT.settings.allowPlayerGroups.hint",
    scope: "world",
    config: true,
    type: Boolean,
    default: true,
  });

  citySettings.register(MODULE_ID, SETTINGS_KEYS.ALLOW_PLAYER_POSTS, {
    name: "CPR_AGENT.settings.allowPlayerPosts.name",
    hint: "CPR_AGENT.settings.allowPlayerPosts.hint",
    scope: "world",
    config: true,
    type: Boolean,
    default: true,
  });

  citySettings.register(MODULE_ID, SETTINGS_KEYS.ALLOW_EB_TRANSFERS, {
    name: "CPR_AGENT.settings.allowEbTransfers.name",
    hint: "CPR_AGENT.settings.allowEbTransfers.hint",
    scope: "world",
    config: true,
    type: Boolean,
    default: true,
    onChange: () => notifyStateChange(),
  });

  citySettings.register(MODULE_ID, SETTINGS_KEYS.IN_WORLD_YEAR, {
    name: "CPR_AGENT.settings.inWorldYear.name",
    hint: "CPR_AGENT.settings.inWorldYear.hint",
    scope: "world",
    config: true,
    type: Number,
    default: 2077,
  });

  citySettings.register(MODULE_ID, SETTINGS_KEYS.SHOW_TOP_BAR_BUTTON, {
    name: "CPR_AGENT.settings.showTopBarButton.name",
    hint: "CPR_AGENT.settings.showTopBarButton.hint",
    scope: "client",
    config: true,
    type: Boolean,
    default: true,
    onChange: () => Hooks.callAll("cprAgentSyncTopBar"),
  });

  citySettings.register(MODULE_ID, SETTINGS_KEYS.ENABLE_SOUNDS, {
    name: "CPR_AGENT.settings.enableSounds.name",
    hint: "CPR_AGENT.settings.enableSounds.hint",
    scope: "client",
    config: true,
    type: Boolean,
    default: true,
  });

  citySettings.register(MODULE_ID, SETTINGS_KEYS.SOUND_VOLUME, {
    name: "CPR_AGENT.settings.soundVolume.name",
    hint: "CPR_AGENT.settings.soundVolume.hint",
    scope: "client",
    config: true,
    type: Number,
    range: { min: 0, max: 1, step: 0.05 },
    default: 0.45,
  });

  citySettings.register(MODULE_ID, SETTINGS_KEYS.DOCK_SIDE, {
    name: "CPR_AGENT.settings.dockSide.name",
    hint: "CPR_AGENT.settings.dockSide.hint",
    scope: "client",
    config: true,
    type: String,
    choices: {
      right: "CPR_AGENT.settings.dockSide.right",
      left: "CPR_AGENT.settings.dockSide.left",
    },
    default: "right",
    onChange: () => notifyStateChange(),
  });

  citySettings.register(MODULE_ID, SETTINGS_KEYS.THEME, {
    scope: "client",
    config: false,
    type: String,
    default: "crimson",
    onChange: () => notifyStateChange(),
  });

  citySettings.register(MODULE_ID, SETTINGS_KEYS.CUSTOM_WALLPAPER, {
    scope: "client",
    config: false,
    type: String,
    default: "",
    onChange: () => notifyStateChange(),
  });

  citySettings.register(MODULE_ID, SETTINGS_KEYS.PHONE_SCALE, {
    scope: "client",
    config: false,
    type: Number,
    default: 1,
    onChange: () => notifyStateChange(),
  });

  citySettings.register(MODULE_ID, SETTINGS_KEYS.ENABLE_FX, {
    scope: "client",
    config: false,
    type: Boolean,
    default: true,
    onChange: () => notifyStateChange(),
  });

  citySettings.register(MODULE_ID, SETTINGS_KEYS.DND_MODE, {
    scope: "client",
    config: false,
    type: Boolean,
    default: false,
    onChange: () => notifyStateChange(),
  });

  citySettings.register(MODULE_ID, SETTINGS_KEYS.FREE_POSITION, {
    scope: "client",
    config: false,
    type: Object,
    default: {},
  });

  citySettings.register(MODULE_ID, SETTINGS_KEYS.ACTIVE_PERSONA, {
    scope: "client",
    config: false,
    type: String,
    default: "",
    onChange: () => notifyStateChange(),
  });

  citySettings.register(MODULE_ID, SETTINGS_KEYS.READ_STATE, {
    scope: "client",
    config: false,
    type: Object,
    default: {},
  });
}
