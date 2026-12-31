import { feature } from "../../../modules/night-city/registry.js";
/**
 * Entrypoint for `cpr-npc-forge` — Night City NPC Forge & Pregen Registry (Foundry VTT v14).
 */

import { MODULE_ID } from "./data/corebook-rules.js";
import { ALL_PREGENS, buildScaledEncounter, ENCOUNTER_PRESETS } from "./data/encounters.js";
import { spawnNpcActor, spawnNpcSquad, syncNpcToAgentPhone, whisperBlueprintToGm } from "./engine/foundry-spawner.js";
import { generateCorebookNpc, hydrateNpcBlueprint } from "./engine/npc-generator.js";
import { registerForgeSettings } from "./settings.js";
import npcForgeApp from "./ui/forge-app.js";
import { configureForgeLaunchers, injectActorDirectoryButton, syncForgeTopBarButton } from "./ui/top-bar.js";

export function register() {
  registerForgeSettings();

  configureForgeLaunchers({
    onToggle: () => npcForgeApp.toggle(),
  });

  if (game.keybindings?.register) {
    game.keybindings.register(game.system.id, "toggleNpcForge", {
      name: "CPR_FORGE.keybindName",
      restricted: true,
      hint: "CPR_FORGE.keybindHint",
      editable: [
        {
          key: "KeyF",
          modifiers: [foundry.helpers.interaction.KeyboardManager.MODIFIER_KEYS.SHIFT],
        },
      ],
      onDown: () => {
        if (!game.user?.isGM) return false;
        npcForgeApp.toggle();
        return true;
      },
      precedence: CONST.KEYBINDING_PRECEDENCE.NORMAL,
    });
  }

  const mod = feature(MODULE_ID);
  if (mod) {
    mod.api = Object.freeze({
      open: (tab) => npcForgeApp.open(tab),
      close: () => npcForgeApp.close(),
      toggle: (tab) => npcForgeApp.toggle(tab),
      listPregens: () => ALL_PREGENS.map((p) => hydrateNpcBlueprint(p)),
      listEncounters: () => ENCOUNTER_PRESETS,
      generateNpc: (opts) => generateCorebookNpc(opts),
      buildEncounter: (presetId, opts) => buildScaledEncounter(presetId, opts),
      spawnNpc: (bp, opts) => spawnNpcActor(bp, opts),
      spawnSquad: (bp, count, opts) => spawnNpcSquad(bp, count, opts),
      whisperNpc: (bp) => whisperBlueprintToGm(bp),
      syncToAgentPhone: (bp, actor) => syncNpcToAgentPhone(bp, actor),
    });
  }


Hooks.once("ready", () => {
  syncForgeTopBarButton();
  setTimeout(() => syncForgeTopBarButton(), 500);
});

Hooks.on("cprForgeSyncTopBar", () => syncForgeTopBarButton());
Hooks.on("cprAgentSyncTopBar", () => setTimeout(() => syncForgeTopBarButton(), 80));
Hooks.on("cprNcmSyncTopBar", () => setTimeout(() => syncForgeTopBarButton(), 80));

Hooks.on("renderActorDirectory", (_app, html) => {
  injectActorDirectoryButton(html);
});

Hooks.on("getSceneControlButtons", (controls) => {
  if (!game.user?.isGM || !controls || typeof controls !== "object") return;
  if (controls.tokens?.tools) {
    controls.tokens.tools["cpr-npc-forge"] = {
      name: "cpr-npc-forge",
      order: 97,
      title: "CPR_FORGE.actorDirBtn",
      icon: "fa-solid fa-hammer",
      button: true,
      visible: true,
      onChange: () => npcForgeApp.toggle(),
    };
  }
});

}
