/**
 * Foundry VTT v14 UI hooks & `Shift + M` keybinding for the 3D Night City Map.
 */

import { MODULE_ID } from "./data/constants.js";
import nightCityOverlay from "./ui/map-loader.js";
import { syncTopBarDock } from "./ui/top-bar.js";

export function registerKeybindings() {
  game.keybindings.register(game.system.id, "toggleNightCityMap", {
    name: "CPR_NCM.keybinding.toggleName",
    hint: "CPR_NCM.keybinding.toggleHint",
    editable: [
      {
        key: "KeyM",
        modifiers: [foundry.helpers.interaction.KeyboardManager.MODIFIER_KEYS.SHIFT],
      },
    ],
    onDown: () => {
      nightCityOverlay.toggle();
      return true;
    },
    precedence: CONST.KEYBINDING_PRECEDENCE.NORMAL,
  });
}

export function registerUiHooks() {
  Hooks.on("ready", () => {
    syncTopBarDock();
  });

  Hooks.on("cprNcmSyncTopBar", () => {
    syncTopBarDock();
  });

  Hooks.on("getSceneControlButtons", (controls) => {
    if (!controls || typeof controls !== "object") return;
    const tool = {
      name: "night-city-map",
      order: 99,
      title: "CPR_NCM.controls.openMap",
      icon: "fa-solid fa-cube",
      button: true,
      visible: true,
      onChange: () => {
        nightCityOverlay.toggle();
      },
    };
    if (controls.tokens?.tools) controls.tokens.tools["night-city-map"] = { ...tool };
    if (controls.notes?.tools) controls.notes.tools["night-city-map"] = { ...tool };
  });
}
