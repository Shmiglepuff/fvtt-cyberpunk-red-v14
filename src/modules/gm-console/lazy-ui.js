import { openNexus, registerNexus } from "./nexus/index.js";
import { openRelations, registerRelations } from "./relations/index.js";
/**
 * Single lazy entrypoint for GM Console 2.0 inside `cyberpunk-red-core`.
 * - `registerGmConsoleInit()`: called in `Hooks.once("init")` after `registerSystemSettings()`
 * - `initGmConsoleReady()`: called in `Hooks.once("ready")` for ALL users (before `activeGM` early return!)
 *
 * Heavy apps load on demand via dynamic `import()` while keybindings, sidebar/HUD buttons,
 * chat actions, socket handlers, and broadcasts are ready immediately at 0ms startup cost.
 */

import { CSS_ROOT, SYSTEM_ID, setting } from "./core/util.js";
import {
  initSocket,
  registerBroadcast,
  registerLazyGMHandler,
} from "./core/sockets.js";
import { registerLazyChatAction } from "./core/chat-actions.js";
import { registerAppAction } from "./core/app-registry.js";
import { registerGmConsoleChatListeners } from "./core/chat-dispatcher.js";
import { registerGmConsoleSettings } from "./core/world-settings.js";
import {
  bindEnricherListeners,
  openEnricherCheatsheet,
  registerEnrichers,
} from "./core/enrichers.js";
import { registerCombatTracker } from "./apps/combat-tracker.js";

/* -------------------------------------------------------------------------- */
/*  Thenable Lazy Handle Proxy                                                */
/* -------------------------------------------------------------------------- */

export function lazyOpenHandle(loader, { queuedMethods = [] } = {}) {
  const state = { app: null, tail: null };
  const queuedSet = new Set(["render", "close", ...queuedMethods]);
  const ready = Promise.resolve()
    .then(loader)
    .then((app) => {
      state.app = app ?? null;
      return app;
    });
  state.tail = ready;

  return new Proxy(
    {},
    {
      get(_target, prop) {
        if (prop === "then") {
          return (onFulfilled, onRejected) =>
            state.tail.then(onFulfilled, onRejected);
        }
        if (prop === "catch") {
          return (onRejected) => state.tail.catch(onRejected);
        }
        if (prop === "finally") {
          return (onFinally) => state.tail.finally(onFinally);
        }
        if (state.app) {
          const val = state.app[prop];
          return typeof val === "function" ? val.bind(state.app) : val;
        }
        if (prop === "rendered") return false;
        if (queuedSet.has(prop)) {
          return (...args) => {
            const next = state.tail.then((app) => app?.[prop]?.(...args));
            state.tail = next.then(
              () => state.app,
              () => state.app,
            );
            return next;
          };
        }
        return undefined;
      },
      set(_target, prop, value) {
        if (state.app) {
          state.app[prop] = value;
          return true;
        }
        state.tail = state.tail.then((app) => {
          if (app) app[prop] = value;
          return app;
        });
        return true;
      },
    },
  );
}

/* -------------------------------------------------------------------------- */
/*  Lazy Module Loaders                                                       */
/* -------------------------------------------------------------------------- */

let gmScreenPromise = null;
const loadGmScreen = () => {
  gmScreenPromise ??= import("./apps/gm-screen.js");
  return gmScreenPromise;
};
const loadGmQuick = () => import("./apps/gm-quick-actions.js");
const loadHandouts = () => import("./apps/handouts-spotlight.js");
const loadClocks = () => import("./apps/clocks-timers.js");
const loadSoundboard = () => import("./apps/soundboard.js");
const loadCampaignHub = () => import("./apps/campaign-hub.js");
const loadPalette = () => import("./apps/command-palette.js");

export function openGmScreenLazy(tab = null) {
  if (!game.user?.isGM) return null;
  return lazyOpenHandle(() => loadGmScreen().then((m) => m.GmScreen.open(tab)));
}

export function toggleGmScreenLazy() {
  const existing = foundry.applications.instances?.get(
    `${SYSTEM_ID}-gm-screen`,
  );
  if (existing?.rendered) return existing.close();
  return openGmScreenLazy();
}

/* -------------------------------------------------------------------------- */
/*  Init Phase Registration (Hooks.once("init"))                              */
/* -------------------------------------------------------------------------- */

let initRegistered = false;

export function registerGmConsoleInit() {
  if (initRegistered) return;
  initRegistered = true;
  registerNexus();
  registerRelations();

  registerGmConsoleSettings();
  registerEnrichers();
  registerGmConsoleChatListeners();
  registerCombatTracker();

  // 0. Register cross-app openers/actions in zero-dep registry (acyclic DAG)
  registerAppAction("renderClocksHud", () =>
    loadClocks().then((m) => m.renderClocksHud()),
  );
  registerAppAction("openClocksTimers", () =>
    loadClocks().then((m) => m.ClocksTimersApp.open()),
  );
  registerAppAction("startCountdownTimer", (sec, label) =>
    loadClocks().then((m) => m.startCountdownTimer(sec, label)),
  );
  registerAppAction("openSoundboard", () =>
    loadSoundboard().then((m) => m.SoundboardApp.open()),
  );
  registerAppAction("openHandouts", () =>
    loadHandouts().then((m) => m.HandoutsSpotlightApp.open()),
  );
  registerAppAction("openCampaignHub", (tab) =>
    loadCampaignHub().then((m) => m.CampaignHubApp.open(tab)),
  );
  registerAppAction("openEndSessionWizard", () =>
    loadCampaignHub().then((m) => m.openEndSessionWizard()),
  );
  registerAppAction("openCommandPalette", (q) =>
    loadPalette().then((m) => m.openCommandPalette(q)),
  );
  registerAppAction("openQuickNpcPicker", () =>
    loadGmQuick().then((m) => m.openQuickNpcPicker()),
  );
  registerAppAction("openShareLootDialog", (opts) =>
    loadGmQuick().then((m) => m.openShareLootDialog(opts)),
  );
  registerAppAction("openQuickCheckPrompt", (opts) =>
    loadGmQuick().then((m) => m.openQuickCheckPrompt(opts)),
  );
  registerAppAction("postLiveCheckPrompt", (opts) =>
    loadGmQuick().then((m) => m.postLiveCheckPrompt(opts)),
  );
  registerAppAction("rollTableToGm", (uuid) =>
    loadGmScreen().then((m) => m.rollTableToGm(uuid)),
  );
  registerAppAction("grantPartyReward", (heroes, opts) =>
    loadGmScreen().then((m) => m.grantPartyReward(heroes, opts)),
  );
  registerAppAction("openSwarmAttackDialog", () =>
    import("./apps/combat-tracker.js").then((m) => m.openSwarmAttackDialog()),
  );
  registerAppAction("openBatchTokenDialog", () =>
    import("./apps/combat-tracker.js").then((m) => m.openBatchTokenDialog()),
  );
  registerAppAction("openEncounterBuilder", () =>
    import("./apps/encounter-builder.js").then((m) =>
      m.EncounterBuilderApp.open(),
    ),
  );
  registerAppAction("openChaseStealth", () =>
    import("./apps/chase-stealth.js").then((m) => m.ChaseStealthApp.open()),
  );
  registerAppAction("openDowntime", () =>
    import("./apps/downtime-app.js").then((m) => m.DowntimeApp.open()),
  );
  registerAppAction("openGmGenerators", (tab) =>
    import("./apps/gm-generators.js").then((m) => m.GmGeneratorsApp.open(tab)),
  );
  registerAppAction("openNpcForge", (opts) =>
    import("./apps/npc-forge.js").then((m) => m.NpcForgeApp.open(opts)),
  );
  registerAppAction("openEnricherCheatsheet", () => openEnricherCheatsheet());

  // 1. Keybindings (Shift+G for GM Screen; Ctrl+K for GM + Player Palette)
  game.keybindings.register(SYSTEM_ID, "gmScreen", {
    name: "CPR.gmConsole.keybindings.gmScreen.name",
    hint: "CPR.gmConsole.keybindings.gmScreen.hint",
    editable: [{ key: "KeyG", modifiers: ["Shift"] }],
    restricted: true,
    onDown: () => {
      toggleGmScreenLazy();
      return true;
    },
  });

  game.keybindings.register(SYSTEM_ID, "commandPalette", {
    name: "CPR.gmConsole.keybindings.commandPalette.name",
    hint: "CPR.gmConsole.keybindings.commandPalette.hint",
    editable: [{ key: "KeyK", modifiers: ["Control"] }],
    restricted: false,
    onDown: () => {
      loadPalette().then((m) => m.toggleCommandPalette());
      return true;
    },
  });

  // 2. Lazy Chat Actions & GM Socket Handlers
  registerLazyChatAction("gmRevealTable", loadGmScreen);
  registerLazyChatAction("gmCopyToSceneNotes", loadGmScreen);
  for (const act of [
    "gmPromptCheck",
    "quickNpcSpawn",
    "quickNpcSave",
    "quickNpcReroll",
    "claimTableLootShare",
    "claimTableLootItem",
    "distributeAllTableLoot",
  ]) {
    registerLazyChatAction(act, loadGmQuick);
  }
  registerLazyGMHandler("tableLootClaim", loadGmQuick);
  registerLazyGMHandler("recordPromptCheck", loadGmQuick);
  registerLazyGMHandler("decodeHandoutSecret", loadHandouts);

  // 3. All 5 GM-verified Broadcasts (ALWAYS verify senderId is GM!)
  registerBroadcast("gmSound", (data, senderId) => {
    if (!game.users?.get(senderId)?.isGM) return;
    if (data?.key) {
      loadSoundboard()
        .then((m) => m.playLocalSfx?.(data.key))
        .catch(() => {});
    }
  });

  registerBroadcast("combatNextUp", (data, senderId) => {
    if (!game.users?.get(senderId)?.isGM) return;
    if (!data?.userIds?.includes?.(game.user?.id)) return;
    if (!setting("combatNextUpAlert", true)) return;
    const who = data.name ? ` (${data.name})` : "";
    ui.notifications?.info(
      data.nudge
        ? `Ведущий напоминает: сейчас ваш ход${who}!`
        : `Приготовьтесь: ваш ход следующий${who}!`,
    );
  });

  registerBroadcast("gmTimer", (data, senderId) => {
    if (!game.users?.get(senderId)?.isGM) return;
    loadClocks()
      .then((m) => m.handleTimerBroadcast(data, senderId))
      .catch(() => {});
  });

  registerBroadcast("artSpotlight", (data, senderId) => {
    if (!game.users?.get(senderId)?.isGM) return;
    loadHandouts()
      .then((m) => m.renderArtSpotlightOverlay(data))
      .catch(() => {});
  });

  registerBroadcast("gmHandout", (data, senderId) => {
    if (!game.users?.get(senderId)?.isGM) return;
    loadHandouts()
      .then((m) => m.renderHandoutOverlay(data))
      .catch(() => {});
  });

  // 4. Scene Control button (Token Controls — GM only)
  Hooks.on("getSceneControlButtons", (controls) => {
    const tokens = controls.tokens ?? controls.token;
    if (!tokens?.tools || !game.user?.isGM) return;
    tokens.tools.cprGmScreen = {
      name: "cprGmScreen",
      title: "Экран ведущего (Shift+G)",
      icon: "fa-solid fa-display",
      order: 98,
      button: true,
      visible: true,
      onChange: () => toggleGmScreenLazy(),
    };
  });

  // 5. Actor Directory header button «Экран ведущего» (GM only)
  Hooks.on("renderActorDirectory", (_app, html) => {
    if (!game.user?.isGM) return;
    const root = html instanceof HTMLElement ? html : html?.[0];
    const header =
      root?.querySelector(".directory-header .header-actions") ??
      root?.querySelector(".directory-header");
    if (!header || header.querySelector(".cpr-gmc-dir-btn")) return;
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "cpr-gmc-dir-btn";
    btn.dataset.tooltip = "Открыть Экран ведущего (Shift+G)";
    btn.innerHTML =
      '<i class="fa-solid fa-display" aria-hidden="true"></i> Экран ГМ';
    btn.addEventListener("click", () => toggleGmScreenLazy());
    header.append(btn);
  });

  // 6. Journal Directory header button «Теги» (GM only)
  Hooks.on("renderJournalDirectory", (_app, html) => {
    if (!game.user?.isGM) return;
    const root = html instanceof HTMLElement ? html : html?.[0];
    const header =
      root?.querySelector(".directory-header .header-actions") ??
      root?.querySelector(".directory-header");
    if (!header || header.querySelector(".cpr-gmc-tags-btn")) return;
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "cpr-gmc-tags-btn";
    btn.dataset.tooltip =
      "Шпаргалка инлайн-тегов ([[/check]], [[/damage]], [[/scene]]...)";
    btn.innerHTML = '<i class="fa-solid fa-tags" aria-hidden="true"></i> Теги';
    btn.addEventListener("click", () => openEnricherCheatsheet());
    header.append(btn);
  });

  // 7. TokenHUD Art Spotlight button in `.col.right` (GM only, respects `hiddenName`)
  Hooks.on("renderTokenHUD", (hud, html) => {
    if (!game.user?.isGM) return;
    const root = html instanceof HTMLElement ? html : html?.[0];
    const col = root?.querySelector(".col.right");
    if (!col || col.querySelector(".cpr-gmc-spotlight-hud")) return;
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "control-icon cpr-gmc-spotlight-hud";
    btn.dataset.tooltip = "Показать портрет игрокам (Арт-спотлайт)";
    btn.innerHTML = '<i class="fa-solid fa-image" aria-hidden="true"></i>';
    btn.addEventListener("click", (ev) => {
      ev.preventDefault();
      ev.stopPropagation();
      const tok = hud?.object;
      const actor = tok?.actor;
      if (!actor) return;
      const alias = String(actor.getFlag(SYSTEM_ID, "hiddenName") || "").trim();
      loadHandouts().then((m) =>
        m.showArtSpotlight({
          img: actor.img || tok.document?.texture?.src,
          title: alias || tok.name,
          subtitle: "",
          actorUuid: actor.uuid,
        }),
      );
    });
    col.append(btn);
  });

  // 8. Firefox / Foundry v14 wheel scroll isolation for GM Console ApplicationV2 windows
  Hooks.on("renderApplicationV2", (app, element) => {
    if (!element?.classList?.contains(CSS_ROOT)) return;
    if (element.dataset.gmcWheelBound) return;
    element.dataset.gmcWheelBound = "1";
    element.addEventListener(
      "wheel",
      (ev) => {
        ev.stopPropagation();
      },
      { passive: true },
    );
  });

  // 9. rAF-debounced `party`-only re-render of GM Screen (never disturbs ref/gen input focus!)
  let partyQueued = false;
  const refreshPartyColumn = () => {
    const app = foundry.applications.instances?.get(`${SYSTEM_ID}-gm-screen`);
    if (!app?.rendered || partyQueued) return;
    partyQueued = true;
    requestAnimationFrame(() => {
      partyQueued = false;
      if (app.activeTab === "desk") app.render({ parts: ["head", "party"] });
      else app.render({ parts: ["head"] });
    });
  };
  Hooks.on("canvasReady", () => {
    const app = foundry.applications.instances.get(SYSTEM_ID + "-gm-screen");
    if (app?.rendered)
      app.render({
        parts: app.activeTab === "desk" ? ["head", "ref"] : ["head"],
      });
  });
  Hooks.on("updateWorldTime", refreshPartyColumn);
  Hooks.on("updateSetting", (s) => {
    if (
      ["nexusParty", "nightCityWeather"].some(
        (key) => s.key === SYSTEM_ID + "." + key,
      )
    )
      refreshPartyColumn();
  });
  Hooks.on("updateScene", (scene, changes) => {
    if (
      scene.id === canvas.scene?.id &&
      (changes.flags?.[SYSTEM_ID]?.nightNexus || changes.name)
    )
      refreshPartyColumn();
  });
  for (const h of ["updateActor", "createActor", "deleteActor"]) {
    Hooks.on(h, (doc) => {
      if (doc?.type === "character") refreshPartyColumn();
    });
  }
  for (const h of [
    "createItem",
    "updateItem",
    "deleteItem",
    "createActiveEffect",
    "updateActiveEffect",
    "deleteActiveEffect",
  ]) {
    Hooks.on(h, (doc) => {
      if (doc?.parent?.type === "character") refreshPartyColumn();
    });
  }

  // 10. Auto-playlist on combatStart & Auto-chronicle on deleteCombat / reward ChatMessage
  Hooks.on("combatStart", (combat) => {
    if (!game.users?.activeGM?.isSelf) return;
    const ap = setting("combatAutoPlaylist", null);
    if (ap?.enabled) {
      loadSoundboard()
        .then((m) => {
          const newlyBound = m.registerCombatAudioHooks();
          if (newlyBound && ap.combatPlaylistId) {
            m.playMoodPlaylist(ap.combatPlaylistId);
          }
        })
        .catch(() => {});
    }
    const foes = [...(combat?.combatants ?? [])]
      .filter((c) => c.actor && !c.actor.hasPlayerOwner)
      .map((c) => c.name);
    if (foes.length) {
      loadCampaignHub()
        .then((m) =>
          m.appendSessionLog(
            `Начался бой: ${foes.slice(0, 6).join(", ")}${foes.length > 6 ? " и др." : ""}`,
            "combat",
          ),
        )
        .catch(() => {});
    }
  });

  Hooks.on("deleteCombat", (combat) => {
    if (
      !game.users?.activeGM?.isSelf ||
      !combat?.started ||
      !(combat.round >= 1)
    ) {
      return;
    }
    const foes = [...(combat.combatants ?? [])]
      .filter((c) => c.actor && !c.actor.hasPlayerOwner && c.isDefeated)
      .map((c) => c.name);
    const text = `Завершён бой (${combat.round} р.)${foes.length ? ` — повержены: ${foes.slice(0, 6).join(", ")}` : ""}`;
    loadCampaignHub()
      .then((m) => m.appendSessionLog(text, "combat"))
      .catch(() => {});
  });

  Hooks.on("createChatMessage", (msg) => {
    if (!game.users?.activeGM?.isSelf) return;
    const rw = msg?.flags?.[SYSTEM_ID]?.reward;
    if (!rw) return;
    const bits = [
      rw.totalIp ? `${rw.totalIp} IP` : "",
      rw.coins ? `${rw.coins} eb` : "",
    ].filter(Boolean);
    if (!bits.length) return;
    loadCampaignHub()
      .then((m) =>
        m.appendSessionLog(
          `Выдана награда отряду: ${bits.join(", ")}${rw.reason ? ` (${rw.reason})` : ""}`,
          "reward",
        ),
      )
      .catch(() => {});
  });

  // 11. Publish public API on `game.cpr.gmConsole` for macros & debugging
  game.cpr ??= {};
  game.cpr.gmConsole = {
    openRelations,
    openNexus,
    openGmScreen: openGmScreenLazy,
    toggleGmScreen: toggleGmScreenLazy,
    openCommandPalette: (q = "") =>
      loadPalette().then((m) => m.openCommandPalette(q)),
    toggleCommandPalette: () =>
      loadPalette().then((m) => m.toggleCommandPalette()),
    openCampaignHub: (tab = null) =>
      loadCampaignHub().then((m) => m.CampaignHubApp.open(tab)),
    openEndSessionWizard: () =>
      loadCampaignHub().then((m) => m.openEndSessionWizard()),
    openClocksTimers: () => loadClocks().then((m) => m.ClocksTimersApp.open()),
    startTimer: (sec = 30, label = "Время на решение!") =>
      loadClocks().then((m) => m.startCountdownTimer(sec, label)),
    openSoundboard: () => loadSoundboard().then((m) => m.SoundboardApp.open()),
    playSound: (key) => loadSoundboard().then((m) => m.broadcastGmSound(key)),
    openHandouts: () =>
      loadHandouts().then((m) => m.HandoutsSpotlightApp.open()),
    showSpotlight: (opts) =>
      loadHandouts().then((m) => m.showArtSpotlight(opts)),
    openQuickNpc: () => loadGmQuick().then((m) => m.openQuickNpcPicker()),
    openShareLoot: (opts) =>
      loadGmQuick().then((m) => m.openShareLootDialog(opts)),
    openCheckPrompt: (opts) =>
      loadGmQuick().then((m) => m.openQuickCheckPrompt(opts)),
    openChaseStealth: () =>
      import("./apps/chase-stealth.js").then((m) => m.ChaseStealthApp.open()),
    openDowntime: () =>
      import("./apps/downtime-app.js").then((m) => m.DowntimeApp.open()),
    openEncounterBuilder: () =>
      import("./apps/encounter-builder.js").then((m) =>
        m.EncounterBuilderApp.open(),
      ),
    openGmGenerators: (tab = null) =>
      import("./apps/gm-generators.js").then((m) =>
        m.GmGeneratorsApp.open(tab),
      ),
    openNpcForge: (opts = null) =>
      import("./apps/npc-forge.js").then((m) => m.NpcForgeApp.open(opts)),
    openEnricherCheatsheet,
  };
}

/* -------------------------------------------------------------------------- */
/*  Ready Phase Initialization (ALL users — before activeGM guard!)           */
/* -------------------------------------------------------------------------- */

export function initGmConsoleReady() {
  // Attach `system.cyberpunk-red-core` socket listener for ALL clients (GM + Players!)
  initSocket();
  bindEnricherListeners();

  // Body GM class controls CSS visibility of GM-only inline enrichers
  document.body.classList.toggle("cpr-gmc-gm", Boolean(game.user?.isGM));

  // Render pinned Progress Clocks HUD if any visible clock exists
  const store = setting("progressClocks", null);
  const hasVisiblePinned = store?.clocks?.some(
    (c) => c.pinned && (game.user?.isGM || c.visibleToPlayers),
  );
  if (hasVisiblePinned) {
    loadClocks()
      .then((m) => m.renderClocksHud())
      .catch(() => {});
  }

  // Register auto-day clock ticks & combat auto-playlist hooks for GM
  if (game.user?.isGM) {
    loadClocks()
      .then((m) => m.registerClocksHooks())
      .catch(() => {});
    const ap = setting("combatAutoPlaylist", null);
    if (ap?.enabled) {
      loadSoundboard()
        .then((m) => m.registerCombatAudioHooks())
        .catch(() => {});
    }
  }
}

export default { registerGmConsoleInit, initGmConsoleReady };
