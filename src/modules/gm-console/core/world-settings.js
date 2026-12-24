/**
 * World & client settings for GM Console 2.0 inside `cyberpunk-red-core`.
 * Every world-scoped setting here is also whitelisted in `SAFE_WORLD_SETTINGS`
 * in `core/sockets.js` so Assistant GMs can write via `setWorldSetting`.
 */

import { SYSTEM_ID } from "./util.js";
import { callAppAction } from "./app-registry.js";

export function registerGmConsoleSettings() {
  const refreshApp = (id) => foundry.applications.instances?.get(id)?.render();
  const refreshGmTab = (tabId) => {
    const app = foundry.applications.instances?.get(`${SYSTEM_ID}-gm-screen`);
    if (!app?.rendered) return;
    if (app.activeTab === tabId) app.render({ parts: ["head", "panel"] });
    else app.render({ parts: ["head"] });
  };

  // --- GM Screen (gm-screen.js) ---
  game.settings.register(SYSTEM_ID, "gmNotes", {
    scope: "world",
    config: false,
    type: String,
    default: "",
  });

  game.settings.register(SYSTEM_ID, "gmScreenPins", {
    scope: "world",
    config: false,
    type: Object,
    default: { list: [] },
    onChange: () => refreshApp(`${SYSTEM_ID}-gm-screen`),
  });

  game.settings.register(SYSTEM_ID, "gmGenFavorites", {
    scope: "client",
    config: false,
    type: Array,
    default: [],
  });

  // --- Progress Clocks & Synchronous Countdown Timer (clocks-timers.js) ---
  game.settings.register(SYSTEM_ID, "progressClocks", {
    scope: "world",
    config: false,
    type: Object,
    default: { v: 1, clocks: [] },
    onChange: () => {
      refreshApp(`${SYSTEM_ID}-clocks-timers`);
      refreshApp(`${SYSTEM_ID}-campaign-hub`);
      refreshGmTab("clocks");
      callAppAction("renderClocksHud").catch(() => {});
    },
  });

  // --- Handouts Archive (handouts-spotlight.js) ---
  game.settings.register(SYSTEM_ID, "handoutsArchive", {
    scope: "world",
    config: false,
    type: Object,
    default: { v: 1, items: [] },
    onChange: () => {
      refreshApp(`${SYSTEM_ID}-handouts`);
      refreshGmTab("handouts");
    },
  });

  // --- Soundboard, Custom SFX Pads & Combat Auto-Music (soundboard.js) ---
  game.settings.register(SYSTEM_ID, "combatAutoPlaylist", {
    scope: "world",
    config: false,
    type: Object,
    default: { enabled: false, combatPlaylistId: "", calmPlaylistId: "" },
    onChange: () => {
      refreshApp(`${SYSTEM_ID}-soundboard`);
      refreshGmTab("audio");
    },
  });

  game.settings.register(SYSTEM_ID, "gmSoundboardPads", {
    scope: "world",
    config: false,
    type: Object,
    default: { v: 1, pads: [] },
    onChange: () => {
      refreshApp(`${SYSTEM_ID}-soundboard`);
      refreshGmTab("audio");
    },
  });

  // --- Campaign Hub (campaign-hub.js) ---
  game.settings.register(SYSTEM_ID, "campaignHub", {
    scope: "world",
    config: false,
    type: Object,
    default: { v: 1 },
    onChange: () => {
      refreshApp(`${SYSTEM_ID}-campaign-hub`);
      refreshGmTab("campaign");
    },
  });

  // --- Night City Active Weather (linked to dlc_weather-effects) ---
  game.settings.register(SYSTEM_ID, "nightCityWeather", {
    scope: "world",
    config: false,
    type: String,
    default: "clear",
    onChange: () => refreshApp(`${SYSTEM_ID}-gm-screen`),
  });

  // --- Encounter Builder Presets (encounter-builder.js) ---
  game.settings.register(SYSTEM_ID, "encounterPresets", {
    scope: "world",
    config: false,
    type: Object,
    default: { list: [] },
    onChange: () => {
      refreshApp(`${SYSTEM_ID}-encounter-builder`);
      refreshGmTab("combat");
    },
  });

  // --- Combat Tracker Enhancements (combat-tracker.js) ---
  game.settings.register(SYSTEM_ID, "combatNextUpAlert", {
    name: "CPR.gmConsole.settings.combatNextUpAlert.name",
    hint: "CPR.gmConsole.settings.combatNextUpAlert.hint",
    scope: "client",
    config: true,
    type: Boolean,
    default: true,
  });

  game.settings.register(SYSTEM_ID, "combatFastMooks", {
    name: "CPR.gmConsole.settings.combatFastMooks.name",
    hint: "CPR.gmConsole.settings.combatFastMooks.hint",
    scope: "client",
    config: false,
    type: Boolean,
    default: false,
    onChange: () => {
      ui.combat?.render();
      refreshApp(`${SYSTEM_ID}-gm-screen`);
    },
  });

  game.settings.register(SYSTEM_ID, "combatFollowLevel", {
    name: "CPR.gmConsole.settings.combatFollowLevel.name",
    hint: "CPR.gmConsole.settings.combatFollowLevel.hint",
    scope: "client",
    config: true,
    type: Boolean,
    default: true,
    onChange: () => ui.combat?.render(),
  });

  game.settings.register(SYSTEM_ID, "combatFollowLevelMode", {
    name: "CPR.gmConsole.settings.combatFollowLevelMode.name",
    hint: "CPR.gmConsole.settings.combatFollowLevelMode.hint",
    scope: "client",
    config: true,
    type: String,
    default: "all",
    choices: {
      all: "CPR.gmConsole.settings.combatFollowLevelMode.all",
      own: "CPR.gmConsole.settings.combatFollowLevelMode.own",
    },
  });

  game.settings.register(SYSTEM_ID, "combatFollowPan", {
    name: "CPR.gmConsole.settings.combatFollowPan.name",
    hint: "CPR.gmConsole.settings.combatFollowPan.hint",
    scope: "client",
    config: true,
    type: Boolean,
    default: true,
  });
}
