/**
 * Foundry VTT v14 Hooks & Keybinding (`Shift + P`) for Night City Agent OS.
 */

import { MODULE_ID } from "./data/constants.js";
import agentPhoneApp from "./ui/phone-app.js";
import { syncTopBarButton } from "./ui/top-bar.js";
import { mountSheetAgent } from "./ui/agent-profile.js";

export function registerKeybindings() {
  game.keybindings.register(game.system.id, "toggleAgentPhone", {
    name: "CPR_AGENT.keybinding.toggleName",
    hint: "CPR_AGENT.keybinding.toggleHint",
    editable: [
      {
        key: "KeyP",
        modifiers: [foundry.helpers.interaction.KeyboardManager.MODIFIER_KEYS.SHIFT],
      },
    ],
    onDown: () => {
      agentPhoneApp.toggle();
      return true;
    },
    precedence: CONST.KEYBINDING_PRECEDENCE.NORMAL,
  });
}

export function registerUiHooks() {
  Hooks.on("renderCPRCharacterActorSheet", (sheet, element) => {
    mountSheetAgent(sheet, element, agentPhoneApp);
  });

  Hooks.on("ready", () => {
    syncTopBarButton();
    // Re-sync once after companion map module finishes mounting its dock
    setTimeout(() => syncTopBarButton(), 350);
  });

  Hooks.on("cprAgentSyncTopBar", () => {
    syncTopBarButton();
  });

  Hooks.on("cprNcmSyncTopBar", () => {
    syncTopBarButton();
  });

  Hooks.on("collapseSidebar", () => {
    agentPhoneApp.refresh();
  });

  // Live refresh contacts & Eurobucks balances when Foundry Actors change
  Hooks.on("createActor", () => agentPhoneApp.refresh());
  Hooks.on("updateActor", () => agentPhoneApp.refresh());
  Hooks.on("deleteActor", () => agentPhoneApp.refresh());

  Hooks.on("getSceneControlButtons", (controls) => {
    if (!controls || typeof controls !== "object") return;
    const tool = {
      name: "cpr-agent-net",
      order: 98,
      title: "CPR_AGENT.controls.sceneTool",
      icon: "fa-solid fa-mobile-screen-button",
      button: true,
      visible: true,
      onChange: () => {
        agentPhoneApp.toggle();
      },
    };
    if (controls.tokens?.tools) controls.tokens.tools["cpr-agent-net"] = { ...tool };
    if (controls.notes?.tools) controls.notes.tools["cpr-agent-net"] = { ...tool };
  });
}
