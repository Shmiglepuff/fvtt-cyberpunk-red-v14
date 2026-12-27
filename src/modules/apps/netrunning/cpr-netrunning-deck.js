import { siteClick, paintSite, fetchSite, registerSite } from "./site-view.js";
import { t } from "./site-strings.js";
import { bindDeckScreen } from "../../actor/sheet/blocks/character/character-extensions.js";
import CPRMod from "../../rolls/cpr-modifiers.js";
import LOGGER from "../../utils/cpr-logger.js";
import SystemUtils from "../../utils/cpr-systemUtils.js";
import { computeNeuroportProfile } from "../../system/era-2077.js";
import NetrunningAudioSynth from "./netrunning-audio.js";
import { guardVoice, programVoice } from "./net-score.js";
import NetrunningDuelCanvas from "./netrunning-duel-canvas.js";
import {
  LOCKOUT_DURATION_SECONDS,
  NETRUNNING_ARCH_PRESETS,
  NETRUNNING_GM_PRESETS,
  NETRUNNING_QUICKHACKS,
  NET_CONNECTION_STATUS,
  canAccessNetrunningDeck,
  computeEffectiveNetActions,
  evaluateEjectAttempt,
  evaluateInterfaceCheck,
  evaluateJackIn,
  exportNetrunningSessionJSON,
  getLockoutRemainingMinutes,
  isTargetLockedOut,
  resolveD10RollData,
} from "./netrunning-engine.js";
import {
  postNetrunningChatCard,
  promptTargetItemSelection,
  resolveTargetActorDoc,
} from "./netrunning-effects.js";
import { buildScannedTargets } from "./netrunning-scanner.js";
import {
  broadcastNetrunningFx,
  dispatchBlackIceDamage,
  dispatchQuickhackMutation,
  subscribeNetrunningFx,
} from "./netrunning-socket.js";
import { refreshCanvasNetTethers } from "./netrunning-tethers.js";
import {
  renderArchitectureHtml,
  renderDeckShellHtml,
  renderDockHtml,
  renderHeaderHtml,
  renderModalsHtml,
  renderRibbonHtml,
} from "./netrunning-views.js";

const { ApplicationV2 } = foundry.applications.api;

function readClientPrefs() {
  try {
    const raw = globalThis.localStorage?.getItem("cpr.netrunning2070.prefs");
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

function getSysId() {
  return game?.system?.id || "cyberpunk-red-core";
}

function escapeHtml(value) {
  if (typeof foundry?.utils?.escapeHTML === "function") {
    return foundry.utils.escapeHTML(String(value ?? ""));
  }
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function createFoundryRoll(formula, data = {}) {
  const RollClass = foundry?.dice?.Roll ?? globalThis.Roll;
  return new RollClass(formula, data);
}

function isRuLocale() {
  return String(game?.i18n?.lang || "ru")
    .toLowerCase()
    .startsWith("ru");
}

function formatModPart(checkMod) {
  if (!checkMod) return "";
  return checkMod > 0 ? ` + ${checkMod}` : ` - ${Math.abs(checkMod)}`;
}

function formatD10RollHtml(rollData) {
  if (rollData.type === "crit") {
    return `10 + ${rollData.second} (<span class="cpr-nd-crit-txt">CRIT!</span>)`;
  }
  if (rollData.type === "fumble") {
    return `1 - ${rollData.second} (<span class="cpr-nd-fumble-txt">FUMBLE!</span>)`;
  }
  return `${rollData.first}`;
}

function extractD10MetaFromRoll(roll) {
  const die = roll?.dice?.[0];
  const results = die?.results ?? [];
  const first = Number(results[0]?.result ?? roll?.total ?? 1);
  if (results.length > 1) {
    const second = Number(results[1]?.result ?? 1);
    return resolveD10RollData(first, second);
  }
  return resolveD10RollData(first, null);
}

function computeActorInterfaceMod(actor) {
  const woundMod =
    typeof actor?.getWoundStateMods === "function"
      ? Number(actor.getWoundStateMods()) || 0
      : 0;
  let aeMod = 0;
  if (typeof actor?.allApplicableEffects === "function") {
    const effects = Array.from(actor.allApplicableEffects());
    const allMods = CPRMod.getAllModifiers(effects).filter(
      (m) => !m.isSituational || (m.isSituational && m.onByDefault),
    );
    for (const key of ["interface", "allActions"]) {
      for (const mod of CPRMod.getRelevantMods(allMods, key)) {
        aeMod += Number(mod.value) || 0;
      }
    }
  }
  return woundMod + aeMod;
}

/**
 * CYBERDECK OS // NETRUNNING 2070s — Foundry VTT v14 ApplicationV2.
 * Accessible ONLY from a Netrunner's character sheet by the owning Netrunner or GM.
 * Combines:
 *  - Live 2D Cyber-Duel Canvas Arena (RED_DUEL 2D)
 *  - Vertical Neuroport Architecture Graph (Passwalls / Black ICE / Holophone Control Node / Virus)
 *  - Dual palettes (BLACKWALL RED & BLUEPRINT CYAN)
 *  - Live 50m scene scanner + GM virtual enemy presets
 *  - Full automation of all 11 CEMK Quickhacks, Active Effects V2, sockets & WebAudio
 */
export default class CPRNetrunningDeckApp extends ApplicationV2 {
  static DEFAULT_OPTIONS = {
    id: "cpr-netrunning-deck",
    classes: ["cpr", "cpr-netrunning-deck-app"],
    tag: "div",
    position: {
      width: 1180,
      height: 760,
    },
    window: {
      icon: "fa-solid fa-microchip",
      title: "CPR.cp2077.netDeck.windowTitle",
      resizable: true,
      contentClasses: ["cpr-nd-window-content"],
    },
  };

  /**
   * Open or focus the Netrunning 2070s Cyberdeck window for a specific Actor.
   * Enforces strict ownership + Netrunner access control (Owner Netrunner or GM only).
   *
   * @param {Actor} actor
   * @returns {CPRNetrunningDeckApp|null}
   */
  static open(actor) {
    if (!actor) return null;
    if (!canAccessNetrunningDeck(actor, game?.user)) {
      SystemUtils.DisplayMessage(
        "warn",
        SystemUtils.Localize("CPR.cp2077.netDeck.accessDenied"),
      );
      return null;
    }

    const appId = `cpr-netrunning-deck-${actor.id}`;
    const existing = foundry.applications.instances?.get?.(appId);
    if (existing) {
      if (existing.rendered) {
        if (existing.minimized && typeof existing.maximize === "function") {
          existing.maximize().then(() => existing.bringToFront());
        } else {
          existing.bringToFront();
        }
        existing.refreshUi();
      } else {
        existing.render({ force: true });
      }
      return existing;
    }

    const app = new CPRNetrunningDeckApp({ actor, id: appId });
    app.render({ force: true }).catch((err) => {
      LOGGER.error("CPRNetrunningDeckApp: failed to render", err);
    });
    return app;
  }

  /**
   * Refresh any currently open Cyberdeck windows (called by combat/token/actor hooks).
   *
   * @param {string|null} [actorId=null]
   */
  static refreshAllOpen(actorId = null) {
    const instances = foundry?.applications?.instances;
    if (!instances) return;
    for (const app of instances.values()) {
      if (!(app instanceof CPRNetrunningDeckApp)) continue;
      if (actorId && app.actor?.id !== actorId) continue;
      app.refreshUi();
    }
  }

  /**
   * Mirror a Netrunning ChatMessage log entry into all matching open Cyberdeck windows
   * so GM ejects, Black ICE strikes, Overheat ticks, and auto-disconnects appear live
   * in both GM and Netrunner HUD logs without duplication.
   *
   * @param {{ title: string, status?: string, bodyHtml: string, runnerActorId?: string, timestamp?: number }} logMeta
   */
  static ingestChatLog(logMeta) {
    const instances = foundry?.applications?.instances;
    if (!instances || !logMeta) return;
    for (const app of instances.values()) {
      if (!(app instanceof CPRNetrunningDeckApp)) continue;
      if (logMeta.runnerActorId && app.actor?.id !== logMeta.runnerActorId) {
        continue;
      }
      app._pushLog({
        title: logMeta.title,
        status: logMeta.status || "info",
        bodyHtml: logMeta.bodyHtml,
        dedupeKey: `${logMeta.timestamp || ""}:${logMeta.title}`,
      });
      app.refreshUi();
    }
  }

  constructor(options = {}) {
    const { actor, ...appOptions } = options;
    super(appOptions);
    this.actor = actor;
    this.audio = new NetrunningAudioSynth({ enabled: true });
    this.duelCanvas = null;

    const savedPrefs = readClientPrefs();
    this.viewMode = ["site", "arch"].includes(savedPrefs.viewMode)
      ? savedPrefs.viewMode
      : "duel";
    this.theme = savedPrefs.theme === "cyan" ? "cyan" : "red";
    this.soundEnabled = savedPrefs.soundEnabled !== false;
    this.audio.enabled = this.soundEnabled;
    this.audio.levels(savedPrefs.netMix);

    this.manualDice = false;
    this.luckSpend = 0;
    this.activeTargetId = null;
    this.gmModalOpen = false;
    this.manualDicePrompt = null;
    this._manualDiceResolver = null;
    this._actionBusy = false;
    this._seenLogKeys = new Set();
    this.logs = [];
    this._boundRoot = null;
    this._unsubFx = null;
    this._boundKeydown = (e) => this._onKeydown(e);
    this._toastTimer = null;
  }

  get title() {
    const base =
      game?.i18n?.localize?.("CPR.cp2077.netDeck.windowTitle") ||
      "CYBERDECK OS // NETRUNNING 2070s";
    return this.actor?.name ? `${base} — ${this.actor.name}` : base;
  }

  _saveClientPrefs() {
    try {
      globalThis.localStorage?.setItem(
        "cpr.netrunning2070.prefs",
        JSON.stringify({
          viewMode: this.viewMode,
          theme: this.theme,
          soundEnabled: this.soundEnabled,
          netMix: this.audio.mix,
        }),
      );
    } catch {
      // Ignore storage quota / private mode issues.
    }
  }

  _getPersistedState() {
    const sysId = getSysId();
    const raw = this.actor?.getFlag?.(sysId, "netrunning2070") ?? {};
    const profile = computeNeuroportProfile(this.actor);
    const directConnection = Boolean(raw.directConnection);
    const maxNetActions = computeEffectiveNetActions({
      interfaceRank: profile.interfaceRank,
      directConnection,
      megadriveCount: profile.megadriveCount,
    });
    const netActions =
      typeof raw.netActions === "number"
        ? Math.max(0, Math.min(maxNetActions, raw.netActions))
        : maxNetActions;

    return {
      round: Number(game?.combat?.round || raw.round || 1),
      directConnection,
      netActions,
      maxNetActions,
      connections: foundry.utils.deepClone(raw.connections ?? {}),
      virtualTargets: foundry.utils.deepClone(raw.virtualTargets ?? []),
    };
  }

  async _savePersistedState(nextState) {
    const sysId = getSysId();
    await this.actor.update({
      [`flags.${sysId}.netrunning2070`]:
        foundry.data.operators.ForcedReplacement.create({
          round: nextState.round,
          directConnection: Boolean(nextState.directConnection),
          netActions: nextState.netActions,
          connections: nextState.connections ?? {},
          virtualTargets: nextState.virtualTargets ?? [],
        }),
    });
    refreshCanvasNetTethers();
  }

  _buildViewModel() {
    const sysId = getSysId();
    const profile = computeNeuroportProfile(this.actor);
    const persisted = this._getPersistedState();
    const worldTime = Number(game?.time?.worldTime) || 0;
    const isGM = Boolean(game?.user?.isGM);

    const targets = buildScannedTargets({
      runnerActor: this.actor,
      runnerProfile: profile,
      persistedConnections: persisted.connections,
      virtualTargets: persisted.virtualTargets,
      worldTime,
      sysId,
      isGM,
    });

    if (
      !this.activeTargetId ||
      !targets.some((t) => t.id === this.activeTargetId)
    ) {
      const connectedTarget = targets.find(
        (t) =>
          t.status === NET_CONNECTION_STATUS.STEALTH ||
          t.status === NET_CONNECTION_STATUS.DETECTED,
      );
      this.activeTargetId = connectedTarget?.id ?? targets[0]?.id ?? null;
    }

    const activeTarget =
      targets.find((t) => t.id === this.activeTargetId) ?? null;

    const luckCurrent = Math.max(
      0,
      Number(this.actor?.system?.stats?.luck?.value) || 0,
    );
    const luckMax = Math.max(
      luckCurrent,
      Number(this.actor?.system?.stats?.luck?.max) || 0,
    );
    if (this.luckSpend > luckCurrent) {
      this.luckSpend = luckCurrent;
    }

    return {
      actorId: this.actor.id,
      callsign: this.actor.name || "NETRUNNER",
      interfaceRank: profile.interfaceRank,
      hasCyberdeck: profile.hasCyberdeck,
      equippedDeckName: profile.equippedDeckName,
      quickhackRange: profile.quickhackRange,
      megadriveCount: profile.megadriveCount,
      checkMod: computeActorInterfaceMod(this.actor),
      round: persisted.round,
      netActions: persisted.netActions,
      maxNetActions: persisted.maxNetActions,
      directConnection: persisted.directConnection,
      luckCurrent,
      luckMax,
      luckSpend: this.luckSpend,
      viewMode: this.viewMode,
      theme: this.theme,
      soundEnabled: this.soundEnabled,
      manualDice: this.manualDice,
      isGM,
      inCombat: this.inSiteCombat(),
      directLocked:
        !!this.siteData?.connected ||
        persisted.netActions < persisted.maxNetActions,
      worldTime,
      targets,
      activeTargetId: this.activeTargetId,
      activeTarget,
      logs: this.logs,
      gmModalOpen: this.gmModalOpen,
      manualDicePrompt: this.manualDicePrompt,
    };
  }

  /** @override */
  async _renderHTML() {
    const vm = this._buildViewModel();
    return renderDeckShellHtml(vm);
  }

  /** @override */
  _replaceHTML(result, content) {
    // Only mount full DOM once so the 2D <canvas> never resets mid-animation.
    if (!content.querySelector(".cpr-nd-root")) {
      content.innerHTML = result;
    } else {
      this.refreshUi();
    }
  }

  /** @override */
  _onRender() {
    if (!this.element) return;
    bindDeckScreen(this);
    const content =
      this.element.querySelector(".window-content") || this.element;
    const root = content.querySelector(".cpr-nd-root");
    if (!root) return;

    if (this._boundRoot !== root) {
      this._boundRoot = root;
      root.addEventListener("click", (e) => this._handleClick(e));
      root.addEventListener("change", (e) => this._handleChange(e));

      const win = root.ownerDocument?.defaultView ?? globalThis;
      win.addEventListener("keydown", this._boundKeydown);

      const canvasEl = root.querySelector("[data-nd-canvas]");
      const canvasWrap = root.querySelector("[data-nd-canvas-wrap]");
      const hoverHintEl = root.querySelector("[data-nd-hover-hint]");
      if (canvasEl && canvasWrap) {
        this.duelCanvas?.stop();
        this.duelCanvas = new NetrunningDuelCanvas({
          canvas: canvasEl,
          container: canvasWrap,
          hoverHintEl,
          getSnapshot: () => this._buildViewModel(),
          onWallClick: (wallId, wallIdx) =>
            this._runGuarded(() => this._handleBreach(wallId, wallIdx)),
          onTargetClick: () => {
            const vm = this._buildViewModel();
            if (vm.activeTarget?.status === NET_CONNECTION_STATUS.OFFLINE) {
              this._runGuarded(() => this._handleJackIn());
            }
          },
        });
        this.duelCanvas.start();
      }
    }

    if (this.viewMode === "site") this.refreshSite();
    if (!this._unsubFx) {
      this._unsubFx = subscribeNetrunningFx((msg) => this._onRemoteFx(msg));
    }
    refreshCanvasNetTethers();
  }

  /** @override */
  async _onClose(options) {
    this.duelCanvas?.stop();
    this.duelCanvas = null;
    if (this._unsubFx) {
      this._unsubFx();
      this._unsubFx = null;
    }
    const win = this._boundRoot?.ownerDocument?.defaultView ?? globalThis;
    win.removeEventListener("keydown", this._boundKeydown);
    this._boundRoot = null;
    this.netView?.viewport?.dispose();
    this.audio.destroy();
    return super._onClose(options);
  }

  /** Patch UI regions in place without touching the 60 FPS `<canvas>`. */
  refreshUi() {
    const root = this._boundRoot;
    if (!root) return;
    const vm = this._buildViewModel();
    root.dataset.netTheme = vm.theme;
    root.dataset.netView = vm.viewMode;

    const headerEl = root.querySelector('[data-nd-part="header"]');
    const ribbonEl = root.querySelector('[data-nd-part="ribbon"]');
    const archEl = root.querySelector('[data-nd-part="arch"]');
    const dockEl = root.querySelector('[data-nd-part="dock"]');
    const modalsEl = root.querySelector('[data-nd-part="modals"]');
    const canvasWrap = root.querySelector("[data-nd-canvas-wrap]");

    if (vm.viewMode === "site") paintSite(this);
    if (headerEl) headerEl.innerHTML = renderHeaderHtml(vm);
    if (ribbonEl) ribbonEl.innerHTML = renderRibbonHtml(vm);
    if (archEl) {
      archEl.innerHTML = renderArchitectureHtml(vm);
      archEl.classList.toggle("is-hidden", vm.viewMode !== "arch");
    }
    if (canvasWrap) {
      canvasWrap.classList.toggle("is-hidden", vm.viewMode !== "duel");
      if (vm.viewMode === "duel") {
        this.duelCanvas?.resize();
      }
    }
    if (dockEl) dockEl.innerHTML = renderDockHtml(vm);
    if (modalsEl) modalsEl.innerHTML = renderModalsHtml(vm);
  }

  refreshSite() {
    if (this.viewMode === "site") void fetchSite(this);
  }
  inSiteCombat() {
    return (
      !!game.combat?.started &&
      game.combat.combatants.some((c) => c.actor?.uuid === this.actor.uuid)
    );
  }
  _triggerGlitch() {
    const target = this._boundRoot?.querySelector("[data-nd-glitch-target]");
    if (!target) return;
    target.classList.remove("is-glitching");
    void target.offsetWidth;
    target.classList.add("is-glitching");
  }

  _showToast(msg) {
    const el = this._boundRoot?.querySelector("[data-nd-toast]");
    if (!el) {
      ui?.notifications?.info?.(msg);
      return;
    }
    el.textContent = msg;
    el.classList.remove("is-hidden");
    clearTimeout(this._toastTimer);
    this._toastTimer = setTimeout(() => {
      el.classList.add("is-hidden");
    }, 2400);
  }

  _pushLog({ title, status = "info", bodyHtml, dedupeKey = "" }) {
    if (dedupeKey) {
      if (this._seenLogKeys.has(dedupeKey)) return;
      this._seenLogKeys.add(dedupeKey);
      if (this._seenLogKeys.size > 100) {
        const firstKey = this._seenLogKeys.values().next().value;
        this._seenLogKeys.delete(firstKey);
      }
    }
    const time = new Date().toLocaleTimeString(
      isRuLocale() ? "ru-RU" : "en-US",
      {
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
      },
    );
    this.logs.unshift({ title, status, bodyHtml, time });
    if (this.logs.length > 50) this.logs.length = 50;
  }

  _onRemoteFx(msg) {
    if (!msg || msg.runnerActorId !== this.actor?.id) return;
    this.duelCanvas?.triggerEffect(msg.fxType, msg.payload ?? {});
    if (msg.fxType === "counter" || msg.fxType === "blackIce") {
      this._triggerGlitch();
      const kind = msg.fxType === "blackIce" && guardVoice(msg.payload?.voice);
      if (kind)
        this.audio.strike(
          { phase: "strike", kind, hit: msg.payload.hit },
          1.95,
        );
      else this.audio.cue("alert");
    } else if (msg.fxType === "breach") {
      if (msg.payload?.success) this.audio.cue("breach");
      else this.audio.cue("miss");
    } else if (msg.fxType === "quickhack") {
      if (msg.payload?.success) this.audio.cue("quickhack");
      else this.audio.cue("miss");
    } else if (msg.fxType === "jackIn") {
      this.audio.cue("connect");
    }
    this.refreshUi();
  }

  _onKeydown(event) {
    if (event.key === "Escape") {
      if (this.manualDicePrompt) {
        this._resolveManualDice(null);
      } else if (this.gmModalOpen) {
        this.gmModalOpen = false;
        this.refreshUi();
      }
      return;
    }
    if (event.shiftKey && event.key.toLowerCase() === "g" && game?.user?.isGM) {
      event.preventDefault();
      this.gmModalOpen = !this.gmModalOpen;
      this.refreshUi();
    }
  }

  async _rollD10(title, desc = "", { allowLuck = true } = {}) {
    if (!this.manualDice) {
      const roll = await createFoundryRoll("1d10red").evaluate();
      return {
        roll,
        meta: extractD10MetaFromRoll(roll),
      };
    }

    const ru = isRuLocale();
    const first = await this._promptManualDie(
      title,
      desc ||
        (ru
          ? "Выберите число на физическом 1d10:"
          : "Pick the number rolled on your physical 1d10:"),
      ru ? "РУЧНОЙ ВВОД 1d10" : "MANUAL 1d10 INPUT",
      allowLuck,
    );
    if (first === null) return null;

    let second = null;
    if (first === 10) {
      second = await this._promptManualDie(
        `${title} — ${ru ? "ВЗРЫВ КУБА!" : "CRIT EXPLODE!"}`,
        ru
          ? "Выпала 10! Бросьте дополнительный 1d10 (+):"
          : "Natural 10! Roll bonus 1d10 (+):",
        ru ? "ВЗРЫВ КУБА (+1d10)" : "CRIT EXPLODE (+1d10)",
        false,
      );
      if (second === null) return null;
    } else if (first === 1) {
      second = await this._promptManualDie(
        `${title} — ${ru ? "ВСПЫШКА!" : "FUMBLE!"}`,
        ru
          ? "Выпала 1! Бросьте 1d10 для вычитания (-):"
          : "Natural 1! Roll penalty 1d10 (-):",
        ru ? "ВСПЫШКА (-1d10)" : "FUMBLE (-1d10)",
        false,
      );
      if (second === null) return null;
    }

    const meta = resolveD10RollData(first, second);
    const formula =
      meta.type === "crit"
        ? `10 + ${meta.second}`
        : meta.type === "fumble"
          ? `1 - ${meta.second}`
          : String(meta.first);
    const roll = await createFoundryRoll(formula).evaluate();
    return { roll, meta };
  }

  _promptManualDie(title, desc, stageLabel, allowLuck = false) {
    return new Promise((resolve) => {
      this._manualDiceResolver = resolve;
      this.manualDicePrompt = { title, desc, stageLabel, allowLuck };
      this.refreshUi();
    });
  }

  _resolveManualDice(value) {
    const res = this._manualDiceResolver;
    this._manualDiceResolver = null;
    this.manualDicePrompt = null;
    this.refreshUi();
    if (typeof res === "function") res(value);
  }

  async _consumePendingLuck() {
    const spend = Math.max(0, Math.floor(Number(this.luckSpend) || 0));
    if (spend <= 0) return 0;
    const current = Number(this.actor?.system?.stats?.luck?.value) || 0;
    const actual = Math.min(current, spend);
    this.luckSpend = 0;
    if (actual > 0 && this.actor.isOwner) {
      await this.actor.update({
        "system.stats.luck.value": current - actual,
      });
    }
    return actual;
  }

  async _handleChange(event) {
    const el = event.target;
    const changeKey = el?.dataset?.change;
    if (!changeKey) return;

    if (changeKey === "directConnection") {
      if (this._buildViewModel().directLocked) return;
      const persisted = this._getPersistedState();
      const profile = computeNeuroportProfile(this.actor);
      const nextDirect = Boolean(el.checked);
      const nextMax = computeEffectiveNetActions({
        interfaceRank: profile.interfaceRank,
        directConnection: nextDirect,
        megadriveCount: profile.megadriveCount,
      });
      const delta = nextMax - persisted.maxNetActions;
      persisted.directConnection = nextDirect;
      persisted.netActions = Math.max(
        0,
        Math.min(nextMax, persisted.netActions + Math.max(0, delta)),
      );
      await this._savePersistedState(persisted);
      this.audio.cue("tap");
      this.refreshUi();
    }
  }

  async _runGuarded(fn) {
    if (this._actionBusy || this.siteBusy) return;
    if (
      this.inSiteCombat() &&
      game.combat.combatant?.actor?.uuid !== this.actor.uuid &&
      !game.user.isGM
    ) {
      ui.notifications.warn(t("otherTurn"));
      return;
    }
    this._actionBusy = true;
    try {
      await fn();
    } finally {
      this._actionBusy = false;
    }
  }

  async _handleClick(event) {
    const site = event.target?.closest?.("[data-site]");
    if (site && this.viewMode === "site") {
      this.audio.sound();
      const op = site.dataset.site;
      if (op === "page" && (this.sitePage || "map") !== site.dataset.id)
        this.audio.cue("tab");
      if (op === "refresh" || op === "radar") this.audio.cue("scan");
      if (op === "mix" || op === "editor") this.audio.cue("open");
      try {
        await siteClick(this, site);
      } catch (e) {
        ui.notifications.warn(t(e.message) || e.message);
      }
      return;
    }
    const btn = event.target?.closest?.("[data-action]");
    if (!btn) return;
    const action = btn.dataset.action;
    if (!action) return;
    if (this.siteBusy && action === "setView") return;
    if (action === "newTurn" && this.inSiteCombat()) return;
    if (action === "luckRestore" && this.inSiteCombat() && !game.user.isGM)
      return;

    if (action === "closeGmBackdrop" && event.target !== btn) return;

    switch (action) {
      case "setView": {
        const previous = this.viewMode;
        this.viewMode = ["site", "arch"].includes(btn.dataset.view)
          ? btn.dataset.view
          : "duel";
        if (this.viewMode !== previous) {
          this.audio.leaveNetwork();
          this.audio.cue("tab");
        }
        if (this.viewMode !== "site") this.netView?.viewport?.dispose();
        this._saveClientPrefs();
        this.refreshUi();
        this.refreshSite();
        break;
      }
      case "toggleTheme": {
        this.audio.cue("theme");
        this.theme = this.theme === "red" ? "cyan" : "red";
        this._saveClientPrefs();
        this.refreshUi();
        break;
      }
      case "toggleDiceMode": {
        this.audio.cue(this.manualDice ? "disable" : "enable");
        this.manualDice = !this.manualDice;
        this.refreshUi();
        break;
      }
      case "toggleSound": {
        this.soundEnabled = !this.soundEnabled;
        this.audio.enabled = this.soundEnabled;
        this._saveClientPrefs();
        if (this.soundEnabled) this.audio.cue("enable");
        this.refreshUi();
        break;
      }
      case "luckMinus": {
        this.audio.cue("tap");
        this.luckSpend = Math.max(0, this.luckSpend - 1);
        this.refreshUi();
        break;
      }
      case "luckPlus": {
        this.audio.cue("tap");
        const cur = Number(this.actor?.system?.stats?.luck?.value) || 0;
        this.luckSpend = Math.min(cur, this.luckSpend + 1);
        this.refreshUi();
        break;
      }
      case "luckRestore": {
        this.audio.cue("tap");
        const maxLuck = Number(this.actor?.system?.stats?.luck?.max) || 0;
        if (this.actor.isOwner) {
          await this.actor.update({ "system.stats.luck.value": maxLuck });
        }
        this._showToast(`Удача восстановлена (${maxLuck}/${maxLuck})`);
        this.refreshUi();
        break;
      }
      case "selectTarget": {
        this.audio.cue("tap");
        this.activeTargetId = btn.dataset.targetId || null;
        this.refreshUi();
        break;
      }
      case "rescanTargets": {
        this.audio.cue("scan");
        this.refreshUi();
        break;
      }
      case "jackIn": {
        await this._runGuarded(() => this._handleJackIn());
        break;
      }
      case "breachNext": {
        await this._runGuarded(() => this._handleBreach(null, null));
        break;
      }
      case "breachFloor": {
        const idx = Number.parseInt(btn.dataset.floorIndex ?? "0", 10);
        await this._runGuarded(() =>
          this._handleBreach(btn.dataset.floorId || null, idx),
        );
        break;
      }
      case "jackOut": {
        await this._runGuarded(() => this._handleJackOut());
        break;
      }
      case "runQuickhack": {
        await this._runGuarded(() =>
          this._handleQuickhack(btn.dataset.quickhackId),
        );
        break;
      }
      case "controlHolophone": {
        await this._runGuarded(() => this._handleControlNode("holophone"));
        break;
      }
      case "plantVirus": {
        await this._runGuarded(() => this._handleControlNode("virus"));
        break;
      }
      case "newTurn": {
        await this._runGuarded(() => this._handleNewTurn());
        break;
      }
      case "clearLog": {
        this.logs = [];
        this.refreshUi();
        break;
      }
      case "copyJson": {
        await this._handleCopyJson();
        break;
      }
      case "manualDiePick": {
        this.audio.cue("tap");
        const val = Number.parseInt(btn.dataset.die ?? "5", 10);
        this._resolveManualDice(val);
        break;
      }
      case "manualDieCancel": {
        this._resolveManualDice(null);
        break;
      }
      case "openGm": {
        if (!game?.user?.isGM) return;
        this.audio.cue("open");
        this.gmModalOpen = true;
        this.refreshUi();
        break;
      }
      case "closeGm":
      case "closeGmBackdrop": {
        this.gmModalOpen = false;
        this.refreshUi();
        break;
      }
      case "gmEject": {
        if (!game?.user?.isGM) return;
        await this._runGuarded(() => this._handleGmEject());
        break;
      }
      case "gmBlackIceAttack": {
        if (!game?.user?.isGM) return;
        await this._runGuarded(() => this._handleGmBlackIceAttack());
        break;
      }
      case "gmClearLockout": {
        if (!game?.user?.isGM) return;
        await this._handleGmClearLockout();
        break;
      }
      case "gmToggleShardCover": {
        if (!game?.user?.isGM) return;
        await this._handleGmToggleShardCover();
        break;
      }
      case "gmSpawnPreset": {
        if (!game?.user?.isGM) return;
        await this._handleGmSpawnPreset(btn.dataset.presetId);
        break;
      }
      case "gmCreateCustom": {
        if (!game?.user?.isGM) return;
        await this._handleGmCreateCustom();
        break;
      }
      case "gmDeleteVirtual": {
        if (!game?.user?.isGM) return;
        await this._handleGmDeleteVirtual();
        break;
      }
      case "applyArchPreset": {
        if (!game?.user?.isGM) return;
        await this._handleApplyArchPreset(btn.dataset.preset);
        break;
      }
      default:
        break;
    }
  }

  async _handleJackIn() {
    const vm = this._buildViewModel();
    const target = vm.activeTarget;
    if (!target) return;

    if (!vm.hasCyberdeck) {
      this._showToast("Необходима экипированная кибердека!");
      return;
    }
    if (!target.hasNeuroport) {
      this._showToast(`У ${target.name} нет Нейропорта — взлом невозможен.`);
      return;
    }
    if (
      target.status === NET_CONNECTION_STATUS.LOCKED &&
      isTargetLockedOut(target.lockedUntil, vm.worldTime)
    ) {
      const rem = getLockoutRemainingMinutes(target.lockedUntil, vm.worldTime);
      this._showToast(`Блокировка доступа ещё ${rem} мин.`);
      return;
    }
    if (vm.netActions <= 0) {
      this._showToast("Нет СЕТевых Действий! Нажмите «Новый ход».");
      return;
    }
    if (!target.isVirtual && vm.directConnection && !target.canDirectLink) {
      this._showToast(
        "Для прямого подключения цель должна быть в пределах 2 м!",
      );
      return;
    }
    if (!target.isVirtual && !vm.directConnection && !target.inRange) {
      this._showToast(`Цель вне радиуса (${vm.quickhackRange} м)!`);
      return;
    }
    if (!target.isVirtual && !target.hasLoS) {
      this._showToast("Нет прямой видимости (Line of Sight) до цели!");
      return;
    }

    const modText = formatModPart(vm.checkMod);
    const rolls = [];

    // 1. Base Firewall DV 6 for Interface Rank 1-2 (Luck applies only to this check if spent here)
    let fwRollData = null;
    let firewallLuckSpent = 0;
    let stealthLuckSpent = 0;

    if (vm.interfaceRank <= 2) {
      fwRollData = await this._rollD10("Фаервол Нейропорта (СЛ 6)");
      if (!fwRollData) return;
      firewallLuckSpent = await this._consumePendingLuck();
      rolls.push(fwRollData.roll);
    }

    // 2. Contested Stealth Check: Interface + 1d10 vs WILL + 1d10
    let atkData = null;
    let defData = null;
    if (
      !fwRollData ||
      vm.interfaceRank +
        fwRollData.meta.total +
        firewallLuckSpent +
        vm.checkMod >
        6
    ) {
      atkData = await this._rollD10(`Подключение → ${target.name}`, "", {
        allowLuck: vm.interfaceRank >= 3,
      });
      if (!atkData) return;
      if (vm.interfaceRank >= 3) {
        stealthLuckSpent = await this._consumePendingLuck();
      }
      rolls.push(atkData.roll);
      const defRoll = await createFoundryRoll("1d10red").evaluate();
      rolls.push(defRoll);
      defData = { roll: defRoll, meta: extractD10MetaFromRoll(defRoll) };
    }

    const outcome = evaluateJackIn({
      interfaceRank: vm.interfaceRank,
      firewallLuckSpent,
      stealthLuckSpent,
      checkMod: vm.checkMod,
      firewallRollTotal: fwRollData?.meta.total ?? null,
      atkRollTotal: atkData?.meta.total ?? 0,
      defWill: target.will,
      defRollTotal: defData?.meta.total ?? 0,
      directConnection: vm.directConnection,
      targetIsNetrunner: target.isNetrunner,
      targetUnconscious: target.isUnconscious,
    });

    const persisted = this._getPersistedState();
    persisted.netActions = Math.max(0, persisted.netActions - 1);

    if (outcome.firewallBlocked) {
      await this._savePersistedState(persisted);
      const fwLuckText =
        firewallLuckSpent > 0 ? ` + УДЧ(${firewallLuckSpent})` : "";
      const bodyHtml = `
        <div>Интерфейс(${vm.interfaceRank}) + 1d10[${formatD10RollHtml(fwRollData.meta)}]${fwLuckText}${modText} = <b>${outcome.firewallTotal}</b> vs СЛ 6</div>
        <div class="cpr-nd-txt-fail">[ПРОВАЛ] Встроенный фаервол Нейропорта остановил подключение. Цель НЕ предупреждена.</div>
      `;
      await postNetrunningChatCard({
        actor: this.actor,
        rolls,
        gmOnly: !!this.npc,
        title: `${vm.callsign} — Фаервол ${target.name} (СЛ 6)`,
        status: "fail",
        bodyHtml,
        runnerActorId: this.actor.id,
        targetId: target.id,
      });
      this.audio.cue("miss");
      this.refreshUi();
      return;
    }

    const prevConn = persisted.connections[target.id] ?? {};
    persisted.connections[target.id] = {
      ...prevConn,
      status: outcome.status,
      npcCombat: this.npc ? game.combat?.id : null,
      isDirect: Boolean(vm.directConnection),
      breachedIds: [],
      quickhackUsedThisTurn: Boolean(prevConn.quickhackUsedThisTurn),
      lockedUntil: null,
    };
    await this._savePersistedState(persisted);

    const stLuckText =
      stealthLuckSpent > 0 ? ` + УДЧ(${stealthLuckSpent})` : "";
    const statusLine = outcome.stealth
      ? `<div class="cpr-nd-txt-ok">[СКРЫТОЕ ПОДКЛЮЧЕНИЕ] Цель не подозревает о вторжении.</div>`
      : `<div class="cpr-nd-txt-warn">[ПОДКЛЮЧЕН — ОБНАРУЖЕН!] Вы в Нейропорте, но цель осознала взлом!</div>`;

    const bodyHtml = `
      <div>${outcome.autoBypassFirewall ? "✓ Фаервол СЛ 6 пройден автоматически (Ранг 3+)" : "✓ Фаервол СЛ 6 пройден"}</div>
      <div>Атака: Интерфейс(${vm.interfaceRank}) + 1d10[${formatD10RollHtml(atkData.meta)}]${stLuckText}${modText} = <b>${outcome.atkTotal}</b></div>
      <div>Защита (${escapeHtml(target.name)}): ВОЛЯ(${target.will}) + 1d10[${formatD10RollHtml(defData.meta)}] = <b>${outcome.defTotal}</b></div>
      ${statusLine}
    `;

    await postNetrunningChatCard({
      actor: this.actor,
      rolls,
      title: `${vm.callsign} — Подключение: ${target.name}`,
      gmOnly: !!this.npc && outcome.stealth,
      status: outcome.stealth ? "success" : "warn",
      bodyHtml,
      runnerActorId: this.actor.id,
      targetId: target.id,
    });

    if (!this.npc || !outcome.stealth)
      broadcastNetrunningFx({
        runnerActorId: this.actor.id,
        targetId: target.id,
        fxType: "jackIn",
        payload: {
          stealth: outcome.stealth,
          label: outcome.stealth ? "STEALTH LINK" : "DETECTED!",
        },
      });
    this.refreshUi();
  }

  async _handleBreach(specificFloorId = null, specificWallIndex = null) {
    const vm = this._buildViewModel();
    const target = vm.activeTarget;
    if (!target) return;

    const connected =
      target.status === NET_CONNECTION_STATUS.STEALTH ||
      target.status === NET_CONNECTION_STATUS.DETECTED;
    if (!connected) {
      this._showToast("Сначала подключитесь к Нейропорту цели!");
      return;
    }
    if (target.isDirectConnection) {
      this._showToast("Прямое подключение автоматически обходит все Заслоны!");
      return;
    }
    if (vm.netActions <= 0) {
      this._showToast("Нет СЕТевых Действий! Нажмите «Новый ход».");
      return;
    }

    const passwalls = (target.floors ?? []).filter(
      (f) => f.type === "passwall",
    );
    const targetWall = specificFloorId
      ? passwalls.find((w) => w.id === specificFloorId && !w.breached)
      : passwalls.find((w) => !w.breached);
    if (!targetWall) {
      this._showToast("Все Заслоны уже взломаны!");
      return;
    }
    const wallIdx =
      specificWallIndex !== null && specificWallIndex >= 0
        ? Math.min(passwalls.length - 1, specificWallIndex)
        : passwalls.indexOf(targetWall);

    const rolled = await this._rollD10(
      `Взлом Заслона #${targetWall.idx} (СЛ ${targetWall.dv})`,
    );
    if (!rolled) return;
    const luckSpent = await this._consumePendingLuck();

    const res = evaluateInterfaceCheck({
      interfaceRank: vm.interfaceRank,
      rollTotal: rolled.meta.total,
      luckSpent,
      checkMod: vm.checkMod,
      dv: targetWall.dv,
    });

    const persisted = this._getPersistedState();
    persisted.netActions = Math.max(0, persisted.netActions - 1);
    const conn = persisted.connections[target.id] ?? {
      status: target.status,
      breachedIds: [],
    };
    if (res.success && !conn.breachedIds.includes(targetWall.id)) {
      conn.breachedIds = [...(conn.breachedIds ?? []), targetWall.id];
    }
    persisted.connections[target.id] = conn;
    await this._savePersistedState(persisted);

    const luckText = luckSpent > 0 ? ` + УДЧ(${luckSpent})` : "";
    const modText = formatModPart(vm.checkMod);
    const bodyHtml = `
      <div>Интерфейс(${vm.interfaceRank}) + 1d10[${formatD10RollHtml(rolled.meta)}]${luckText}${modText} = <b>${res.total}</b> vs СЛ ${targetWall.dv}</div>
      <div class="${res.success ? "cpr-nd-txt-ok" : "cpr-nd-txt-fail"}">
        ${res.success ? "[ЗАСЛОН ВЗЛОМАН] Линия защиты пробита." : "[ПРОВАЛ] Заслон устоял (нужно строго выше СЛ)."}
      </div>
    `;

    await postNetrunningChatCard({
      actor: this.actor,
      rolls: [rolled.roll],
      gmOnly: !!this.npc && target.status === NET_CONNECTION_STATUS.STEALTH,
      title: `${vm.callsign} — Взлом Заслона #${targetWall.idx} (${target.name})`,
      status: res.success ? "success" : "fail",
      bodyHtml,
      runnerActorId: this.actor.id,
      targetId: target.id,
    });

    if (!this.npc || target.status !== NET_CONNECTION_STATUS.STEALTH)
      broadcastNetrunningFx({
        runnerActorId: this.actor.id,
        targetId: target.id,
        fxType: "breach",
        payload: {
          success: res.success,
          wallIndex: wallIdx,
          totalWalls: passwalls.length,
          label: res.success ? "BREACHED!" : "BLOCKED",
        },
      });
    this.refreshUi();
  }

  async _handleQuickhack(quickhackId, selection = null) {
    const vm = this._buildViewModel();
    const target = vm.activeTarget;
    const qh = NETRUNNING_QUICKHACKS.find((q) => q.id === quickhackId);
    if (!target || !qh) return;

    const connected =
      target.status === NET_CONNECTION_STATUS.STEALTH ||
      target.status === NET_CONNECTION_STATUS.DETECTED;
    if (!connected) {
      this._showToast("Сначала подключитесь к Нейропорту!");
      return;
    }
    const passwalls = (target.floors ?? []).filter(
      (f) => f.type === "passwall",
    );
    if (!target.isDirectConnection && !passwalls.every((p) => p.breached)) {
      this._showToast("Сначала взломайте все Заслоны (Интра-ЛЁД)!");
      return;
    }
    if (vm.interfaceRank < qh.minRank) {
      this._showToast(`Требуется Ранг Интерфейса ${qh.minRank}+!`);
      return;
    }
    if (target.quickhackUsedThisTurn) {
      this._showToast("Лимит: только 1 попытка Скрипта на цель за ход!");
      return;
    }
    if (vm.netActions <= 0) {
      this._showToast("Нет СЕТевых Действий! Нажмите «Новый ход».");
      return;
    }
    if (qh.stealthOnly && target.status === NET_CONNECTION_STATUS.DETECTED) {
      this._showToast(
        "«Приманка» работает только если цель не знает о взломе!",
      );
      return;
    }

    const qhName = SystemUtils.Localize(qh.nameKey);
    const qhEffect = SystemUtils.Localize(qh.effectKey);
    const rolled = await this._rollD10(`${qhName} (СЛ ${qh.dv})`);
    if (!rolled) return;
    const luckSpent = await this._consumePendingLuck();

    const res = evaluateInterfaceCheck({
      interfaceRank: vm.interfaceRank,
      rollTotal: rolled.meta.total,
      luckSpent,
      checkMod: vm.checkMod,
      dv: qh.dv,
    });
    const rolls = [rolled.roll];

    let extraValue = null;
    let extraHtml = "";
    let effectTag = isRuLocale() ? qh.tagRu : qh.tagEn;
    let selectedCyberwareIds = [];
    let selectedCyberwareNames = [];
    let limbKind = null;
    let shardId = null;

    const realTargetActor = !target.isVirtual
      ? resolveTargetActorDoc({
          tokenId: target.tokenId,
          actorUuid: target.actorUuid,
          actorId: target.actorId,
        })
      : null;

    if (res.success) {
      if (qh.rollExtra) {
        const extraRoll = await createFoundryRoll(
          qh.rollExtra.formula,
        ).evaluate();
        rolls.push(extraRoll);
        extraValue = extraRoll.total;
        if (qh.rollExtra.kind === "slowMove") {
          effectTag = `СКО -${extraValue} (20р)`;
          extraHtml = `<div class="cpr-nd-txt-warn">🎲 Снижение СКО: ${qh.rollExtra.formula} = <b>-${extraValue}</b></div>`;
        } else if (qh.rollExtra.kind === "directDamage") {
          effectTag = `Выгорание: -${extraValue} ПЗ`;
          extraHtml = `<div class="cpr-nd-txt-warn">🎲 Урон напрямую в ПЗ (игнор брони, без крит. травм): ${qh.rollExtra.formula} = <b>${extraValue}</b></div>`;
        }
      }

      if (realTargetActor) {
        if (qh.id === "cyberwareMalfunction") {
          const picked =
            selection ??
            (await promptTargetItemSelection({
              mode: "malfunction",
              targetActor: realTargetActor,
            }));
          selectedCyberwareIds = picked?.ids ?? [];
          selectedCyberwareNames = picked?.names ?? [];
          limbKind = picked?.limbKind ?? null;
          if (selectedCyberwareNames.length > 0) {
            extraHtml += `<div>⚙ Отключено: <b>${escapeHtml(selectedCyberwareNames.join(", "))}</b>${limbKind === "arm" ? " (Перелом Руки)" : limbKind === "leg" ? " (Перелом Ноги: -4 СКО)" : ""}</div>`;
          }
        } else if (qh.id === "shortCircuit" && realTargetActor.isOwner) {
          const picked =
            selection ??
            (await promptTargetItemSelection({
              mode: "shortCircuit",
              targetActor: realTargetActor,
            }));
          selectedCyberwareIds = picked?.ids ?? [];
          selectedCyberwareNames = picked?.names ?? [];
          if (selectedCyberwareNames.length > 0) {
            extraHtml += `<div>⚡ Отключено: <b>${escapeHtml(selectedCyberwareNames.join(", "))}</b></div>`;
          }
        } else if (qh.id === "shardEject") {
          if (target.shardSlotCovered) {
            extraHtml += `<div class="cpr-nd-txt-fail">⛔ Слот щепок физически закрыт (крышка/скотч) — скрипт заблокирован!</div>`;
          } else {
            const picked = await promptTargetItemSelection({
              mode: "shardEject",
              targetActor: realTargetActor,
            });
            shardId = picked?.ids?.[0] ?? null;
            if (picked?.names?.[0]) {
              extraHtml += `<div>💾 Выброшена щепка: <b>${escapeHtml(picked.names[0])}</b></div>`;
            }
          }
        }

        // Dispatch real Foundry ActiveEffect V2 / Direct Damage (locally or via GM socket)
        await dispatchQuickhackMutation({
          tokenId: target.tokenId,
          actorUuid: target.actorUuid,
          actorId: target.actorId,
          quickhackId: qh.id,
          runnerActorId: this.actor.id,
          extraValue,
          selectedCyberwareIds,
          selectedCyberwareNames,
          limbKind,
          shardId,
        });
      }
    }

    const persisted = this._getPersistedState();
    persisted.netActions = Math.max(0, persisted.netActions - 1);
    const conn = persisted.connections[target.id] ?? {
      status: target.status,
      breachedIds: [],
      effects: [],
    };
    conn.quickhackUsedThisTurn = true;
    if (res.success) {
      if (qh.alertsOnSuccess) {
        conn.status = NET_CONNECTION_STATUS.DETECTED;
      }
      if (target.isVirtual) {
        if (qh.id === "synapseBurnout" && extraValue) {
          conn.virtualHp = Math.max(0, target.hp - extraValue);
        }
        const curEffects = Array.isArray(conn.effects) ? [...conn.effects] : [];
        if (qh.durationRounds > 0) {
          curEffects.push({
            id: qh.id,
            label: effectTag,
            remaining: `${qh.durationRounds}r`,
            isFire: Boolean(qh.isFire),
            isKO: Boolean(qh.isKO),
          });
          conn.effects = curEffects;
        }
      }
    }
    persisted.connections[target.id] = conn;
    await this._savePersistedState(persisted);

    const luckText = luckSpent > 0 ? ` + УДЧ(${luckSpent})` : "";
    const modText = formatModPart(vm.checkMod);
    const alertNote = res.success
      ? qh.alertsOnSuccess
        ? `<div class="cpr-nd-txt-warn">⚠ Цель осознала компрометацию Нейропорта!</div>`
        : `<div class="cpr-nd-txt-ok">✓ Скрытный скрипт: цель не предупреждена.</div>`
      : "";

    const extinguishBtn =
      res.success && qh.isFire && realTargetActor
        ? `<div class="cpr-2077-chat-dmg-row">
             <span>Огонь: 4 ПЗ в конце хода цели</span>
             <a class="clickable cpr-2077-chat-btn" data-action="extinguishOverheat" data-actor-id="${escapeHtml(realTargetActor.id)}" data-token-id="${escapeHtml(target.tokenId || "")}">
               <i class="fa-solid fa-fire-extinguisher" aria-hidden="true"></i> Потушить (СКА1)
             </a>
           </div>`
        : "";

    const bodyHtml = `
      <div>Интерфейс(${vm.interfaceRank}) + 1d10[${formatD10RollHtml(rolled.meta)}]${luckText}${modText} = <b>${res.total}</b> vs СЛ ${qh.dv}</div>
      <div class="${res.success ? "cpr-nd-txt-ok" : "cpr-nd-txt-fail"}">
        ${res.success ? `[УСПЕХ] ${escapeHtml(qhEffect)}` : "[ПРОВАЛ] Скрипт заблокирован. Лимит 1/ход на цель исчерпан."}
      </div>
      ${extraHtml}
      ${alertNote}
      ${extinguishBtn}
    `;

    await postNetrunningChatCard({
      actor: this.actor,
      rolls,
      gmOnly:
        !!this.npc &&
        !res.success &&
        target.status === NET_CONNECTION_STATUS.STEALTH,
      title: `${vm.callsign} — ${qhName} (СЛ ${qh.dv}) → ${target.name}`,
      status: res.success ? "success" : "fail",
      bodyHtml,
      runnerActorId: this.actor.id,
      targetId: target.id,
    });

    if (
      !this.npc ||
      res.success ||
      target.status !== NET_CONNECTION_STATUS.STEALTH
    )
      broadcastNetrunningFx({
        runnerActorId: this.actor.id,
        targetId: target.id,
        fxType: "quickhack",
        payload: {
          success: res.success,
          fx: qh.fx,
          label: res.success
            ? extraValue && qh.id === "synapseBurnout"
              ? `-${extraValue} HP!`
              : qhName.toUpperCase()
            : "BLOCKED",
        },
      });
    this.refreshUi();
  }

  async _handleJackOut() {
    const vm = this._buildViewModel();
    const target = vm.activeTarget;
    if (!target || vm.netActions <= 0) return;

    const persisted = this._getPersistedState();
    persisted.netActions = Math.max(0, persisted.netActions - 1);
    const conn = persisted.connections[target.id] ?? {};
    persisted.connections[target.id] = {
      ...conn,
      status: NET_CONNECTION_STATUS.OFFLINE,
      isDirect: false,
      breachedIds: [],
    };
    await this._savePersistedState(persisted);

    const bodyHtml = `<div>Нетраннер безопасно отключился от Нейропорта <b>${escapeHtml(target.name)}</b>.</div>`;
    await postNetrunningChatCard({
      actor: this.actor,
      title: `${vm.callsign} — Безопасное отключение (${target.name})`,
      status: "info",
      bodyHtml,
      runnerActorId: this.actor.id,
      targetId: target.id,
    });
    this.audio.cue("exit");
    this.refreshUi();
  }

  async _handleControlNode(actionType) {
    const vm = this._buildViewModel();
    const target = vm.activeTarget;
    if (!target || vm.netActions <= 0) return;

    const persisted = this._getPersistedState();
    persisted.netActions = Math.max(0, persisted.netActions - 1);
    const conn = persisted.connections[target.id] ?? {};

    if (actionType === "virus") {
      conn.virusPlanted = true;
      persisted.connections[target.id] = conn;
      await this._savePersistedState(persisted);
      const bodyHtml = `<div class="cpr-nd-txt-ok">[ВИРУС ЗАГРУЖЕН] На нижнем этаже Нейропорта ${escapeHtml(target.name)} оставлен Вирус.</div>`;
      await postNetrunningChatCard({
        actor: this.actor,
        title: `${vm.callsign} — Вирус в Нейропорте (${target.name})`,
        status: "success",
        bodyHtml,
        runnerActorId: this.actor.id,
        targetId: target.id,
      });
      this.audio.cue("virus");
      this.refreshUi();
      return;
    }

    const rolled = await this._rollD10("Перехват Голофона (СЛ 10)");
    if (!rolled) return;
    const luckSpent = await this._consumePendingLuck();
    const res = evaluateInterfaceCheck({
      interfaceRank: vm.interfaceRank,
      rollTotal: rolled.meta.total,
      luckSpent,
      checkMod: vm.checkMod,
      dv: 10,
    });
    if (res.success) conn.holophoneHijacked = true;
    persisted.connections[target.id] = conn;
    await this._savePersistedState(persisted);

    const luckText = luckSpent > 0 ? ` + УДЧ(${luckSpent})` : "";
    const modText = formatModPart(vm.checkMod);
    const bodyHtml = `
      <div>Интерфейс(${vm.interfaceRank}) + 1d10[${formatD10RollHtml(rolled.meta)}]${luckText}${modText} = <b>${res.total}</b> vs СЛ 10</div>
      <div class="${res.success ? "cpr-nd-txt-ok" : "cpr-nd-txt-fail"}">
        ${res.success ? "[КОНТРОЛЬ ПОЛУЧЕН] Голофон цели перехвачен." : "[ПРОВАЛ] Узел Управления не поддался."}
      </div>
    `;
    await postNetrunningChatCard({
      actor: this.actor,
      rolls: [rolled.roll],
      title: `${vm.callsign} — Перехват Голофона (${target.name})`,
      status: res.success ? "success" : "fail",
      bodyHtml,
      runnerActorId: this.actor.id,
      targetId: target.id,
    });
    this.audio.cue(res.success ? "control" : "miss");
    this.refreshUi();
  }

  async _handleNewTurn() {
    const combat = game.combat,
      current = combat?.combatant;
    if (
      combat?.started &&
      current?.actor?.uuid === this.actor.uuid &&
      current.getFlag(getSysId(), "npcEjectedTurn") ===
        [combat.id, combat.round, current.id].join("-")
    ) {
      this._showToast(SystemUtils.Localize("CPR.npcAI.spent"));
      return;
    }
    if (this.actor.getFlag(getSysId(), "siteRunning")) {
      this.viewMode = "site";
      this.refreshUi();
      await fetchSite(this, "next");
      return;
    }
    const persisted = this._getPersistedState();
    const profile = computeNeuroportProfile(this.actor);
    const maxActions = computeEffectiveNetActions({
      interfaceRank: profile.interfaceRank,
      directConnection: persisted.directConnection,
      megadriveCount: profile.megadriveCount,
    });
    persisted.round = (persisted.round || 1) + 1;
    persisted.netActions = maxActions;
    for (const key of Object.keys(persisted.connections)) {
      persisted.connections[key].quickhackUsedThisTurn = false;
      // Virtual Overheat tick (4 HP) for theater-of-the-mind duels
      const vConn = persisted.connections[key];
      if (
        key.startsWith("virt:") &&
        Array.isArray(vConn.effects) &&
        vConn.effects.some((e) => e.isFire)
      ) {
        const vt = persisted.virtualTargets.find((v) => v.id === key);
        const curHp = Number(vConn.virtualHp ?? vt?.hp ?? 35);
        vConn.virtualHp = Math.max(0, curHp - 4);
      }
    }
    await this._savePersistedState(persisted);
    this._pushLog({
      title: `СИСТЕМА — Новый Ход (#${persisted.round})`,
      status: "info",
      bodyHtml: `<div>СЕТевые Действия восстановлены (${maxActions}/${maxActions}). Лимиты Скриптов сброшены.</div>`,
    });
    this.audio.cue("press");
    this.refreshUi();
  }

  async _handleGmEject() {
    const vm = this._buildViewModel();
    const target = vm.activeTarget;
    if (!target) return;

    const targetRoll = await createFoundryRoll("1d10red").evaluate();
    const runnerRoll = await createFoundryRoll("1d10red").evaluate();
    const tMeta = extractD10MetaFromRoll(targetRoll);
    const rMeta = extractD10MetaFromRoll(runnerRoll);

    const res = evaluateEjectAttempt({
      targetWill: target.will,
      targetConc: target.conc,
      targetRollTotal: tMeta.total,
      runnerInterface: vm.interfaceRank,
      runnerRollTotal: rMeta.total,
      runnerMod: vm.checkMod,
    });

    if (res.ejected) {
      const persisted = this._getPersistedState();
      const conn = persisted.connections[target.id] ?? {};
      persisted.connections[target.id] = {
        ...conn,
        status: NET_CONNECTION_STATUS.LOCKED,
        isDirect: false,
        breachedIds: [],
        lockedUntil:
          (Number(game?.time?.worldTime) || 0) + LOCKOUT_DURATION_SECONDS,
      };
      await this._savePersistedState(persisted);
    }

    const modText = formatModPart(vm.checkMod);
    const bodyHtml = `
      <div>${escapeHtml(target.name)}: ВОЛЯ(${target.will}) + Конц(${target.conc}) + 1d10[${formatD10RollHtml(tMeta)}] = <b>${res.targetTotal}</b></div>
      <div>${escapeHtml(vm.callsign)}: Интерфейс(${vm.interfaceRank}) + 1d10[${formatD10RollHtml(rMeta)}]${modText} = <b>${res.runnerTotal}</b></div>
      <div class="${res.ejected ? "cpr-nd-txt-fail" : "cpr-nd-txt-ok"}">
        ${res.ejected ? "[ВЫТЕСНЕН!] Небезопасное отключение! Блокировка доступа на 60 минут." : "[УДЕРЖАЛСЯ] Нетраннер остался в Нейропорте."}
      </div>
    `;
    await postNetrunningChatCard({
      actor: this.actor,
      rolls: [targetRoll, runnerRoll],
      title: `${target.name} — Попытка вытеснения (СКА1)`,
      status: res.ejected ? "fail" : "success",
      bodyHtml,
      runnerActorId: this.actor.id,
      targetId: target.id,
    });

    if (res.ejected) {
      broadcastNetrunningFx({
        runnerActorId: this.actor.id,
        targetId: target.id,
        fxType: "counter",
        payload: { label: "EJECTED! 60m LOCK" },
      });
    }
    this.gmModalOpen = false;
    this.refreshUi();
  }

  async _handleGmBlackIceAttack(programId = null) {
    const vm = this._buildViewModel();
    const target = vm.activeTarget;
    if (!target || !target.blackIce) return;

    const bi = target.blackIceList?.find((p) => p.id === programId) ??
      target.blackIceList?.[0] ?? {
        name: "Адская Гончая",
        atk: 6,
        damage: "2d6",
      };
    const atkRoll = await createFoundryRoll("1d10red").evaluate();
    const defRoll = await createFoundryRoll("1d10red").evaluate();
    const aMeta = extractD10MetaFromRoll(atkRoll);
    const dMeta = extractD10MetaFromRoll(defRoll);
    const atkTotal = (Number(bi.atk) || 6) + aMeta.total;
    const defTotal = vm.interfaceRank + dMeta.total + vm.checkMod;
    const hit = atkTotal > defTotal;
    const rolls = [atkRoll, defRoll];
    let dmgHtml = "";

    if (hit) {
      const dmgRoll = await createFoundryRoll(bi.damage || "2d6").evaluate();
      rolls.push(dmgRoll);
      await dispatchBlackIceDamage({
        runnerActorUuid: this.actor.uuid,
        damage: dmgRoll.total,
      });
      dmgHtml = `<div class="cpr-nd-txt-fail">☠ Прямой урон мозгу (${escapeHtml(bi.damage || "2d6")}): <b>-${dmgRoll.total} ПЗ</b> (игнор брони)!</div>`;
    }

    const modText = formatModPart(vm.checkMod);
    const bodyHtml = `
      <div>${escapeHtml(bi.name)}: ATK(${bi.atk}) + 1d10[${formatD10RollHtml(aMeta)}] = <b>${atkTotal}</b></div>
      <div>${escapeHtml(vm.callsign)}: Интерфейс(${vm.interfaceRank}) + 1d10[${formatD10RollHtml(dMeta)}]${modText} = <b>${defTotal}</b></div>
      ${hit ? dmgHtml : `<div class="cpr-nd-txt-ok">[УКЛОНИЛСЯ] Атака Чёрного ЛЁДа отражена.</div>`}
    `;
    await postNetrunningChatCard({
      actor: this.actor,
      rolls,
      title: `☠ Чёрный ЛЁД (${bi.name}) → ${vm.callsign}`,
      status: hit ? "fail" : "success",
      bodyHtml,
      runnerActorId: this.actor.id,
      targetId: target.id,
    });

    broadcastNetrunningFx({
      runnerActorId: this.actor.id,
      targetId: target.id,
      fxType: "blackIce",
      payload: {
        voice: guardVoice(bi.name),
        hit,
        label: hit ? `${bi.name.toUpperCase()} HIT!` : "DODGED!",
      },
    });
    this.gmModalOpen = false;
    this.refreshUi();
  }

  async _handleGmClearLockout() {
    const vm = this._buildViewModel();
    const target = vm.activeTarget;
    if (!target) return;
    const persisted = this._getPersistedState();
    const conn = persisted.connections[target.id] ?? {};
    persisted.connections[target.id] = {
      ...conn,
      status: NET_CONNECTION_STATUS.OFFLINE,
      lockedUntil: null,
    };
    await this._savePersistedState(persisted);
    this._showToast(`Блокировка 60 мин снята для ${target.name}`);
    this.refreshUi();
  }

  async _handleGmToggleShardCover() {
    const vm = this._buildViewModel();
    const target = vm.activeTarget;
    if (!target) return;
    const sysId = getSysId();
    if (!target.isVirtual) {
      const targetActor = resolveTargetActorDoc({
        tokenId: target.tokenId,
        actorUuid: target.actorUuid,
        actorId: target.actorId,
      });
      if (targetActor?.isOwner) {
        await targetActor.setFlag(
          sysId,
          "shardSlotCovered",
          !target.shardSlotCovered,
        );
      }
    } else {
      const persisted = this._getPersistedState();
      const vt = persisted.virtualTargets.find((v) => v.id === target.id);
      if (vt) {
        vt.shardSlotCovered = !vt.shardSlotCovered;
        await this._savePersistedState(persisted);
      }
    }
    this.refreshUi();
  }

  async _handleGmSpawnPreset(presetId) {
    const pr = NETRUNNING_GM_PRESETS.find((p) => p.id === presetId);
    if (!pr) return;
    const isRu = String(game?.i18n?.lang || "ru")
      .toLowerCase()
      .startsWith("ru");
    const newId = `virt:${foundry.utils.randomID(8)}`;
    const persisted = this._getPersistedState();
    persisted.virtualTargets.push({
      id: newId,
      name: isRu ? pr.nameRu : pr.nameEn,
      role: pr.role,
      hp: pr.hp,
      maxHp: pr.hp,
      will: pr.will,
      conc: pr.conc,
      intraIce: pr.intraIce,
      blackIce: pr.blackIce,
      preset: pr.preset,
      shardSlotCovered: false,
    });
    this.activeTargetId = newId;
    await this._savePersistedState(persisted);
    this.gmModalOpen = false;
    this.audio.cue("tap");
    this.refreshUi();
  }

  async _handleGmCreateCustom() {
    const form = this._boundRoot?.querySelector("[data-gm-custom-form]");
    if (!form) return;
    const fd = new FormData(form);
    const name = String(fd.get("name") || "").trim() || "Цель";
    const hp = Math.max(5, Number.parseInt(fd.get("hp"), 10) || 35);
    const will = Math.max(1, Number.parseInt(fd.get("will"), 10) || 6);
    const conc = Math.max(0, Number.parseInt(fd.get("conc"), 10) || 2);
    const intraIce = Math.max(
      0,
      Math.min(3, Number.parseInt(fd.get("intraIce"), 10) || 0),
    );
    const blackIce = fd.get("blackIce") === "on";

    const newId = `virt:${foundry.utils.randomID(8)}`;
    const persisted = this._getPersistedState();
    persisted.virtualTargets.push({
      id: newId,
      name,
      role: blackIce ? "netrunner" : "corpo",
      hp,
      maxHp: hp,
      will,
      conc,
      intraIce,
      blackIce,
      preset: intraIce === 2 && blackIce ? "ice2_deck" : "custom",
      shardSlotCovered: false,
    });
    this.activeTargetId = newId;
    await this._savePersistedState(persisted);
    this.gmModalOpen = false;
    this.audio.cue("tap");
    this.refreshUi();
  }

  async _handleGmDeleteVirtual() {
    const vm = this._buildViewModel();
    const target = vm.activeTarget;
    if (!target?.isVirtual) return;
    const persisted = this._getPersistedState();
    persisted.virtualTargets = persisted.virtualTargets.filter(
      (v) => v.id !== target.id,
    );
    delete persisted.connections[target.id];
    this.activeTargetId = null;
    await this._savePersistedState(persisted);
    this.gmModalOpen = false;
    this.refreshUi();
  }

  async _handleApplyArchPreset(presetKey) {
    const cfg = NETRUNNING_ARCH_PRESETS[presetKey];
    const vm = this._buildViewModel();
    const target = vm.activeTarget;
    if (!cfg || !target?.isVirtual) return;

    const persisted = this._getPersistedState();
    const vt = persisted.virtualTargets.find((v) => v.id === target.id);
    if (!vt) return;
    vt.preset = presetKey;
    vt.intraIce = cfg.intraIceCount;
    vt.blackIce = cfg.hasBlackIce;
    persisted.connections[target.id] = {
      status: NET_CONNECTION_STATUS.OFFLINE,
      breachedIds: [],
      quickhackUsedThisTurn: false,
    };
    await this._savePersistedState(persisted);
    this.audio.cue("tap");
    this.refreshUi();
  }

  async _handleCopyJson() {
    const vm = this._buildViewModel();
    const json = exportNetrunningSessionJSON(vm, vm.activeTarget);
    try {
      await navigator.clipboard.writeText(json);
      this._showToast("JSON сессии скопирован в буфер обмена");
    } catch {
      this._showToast("Не удалось скопировать JSON");
    }
  }
}

export function registerSiteNet() {
  Hooks.on("cprNetProgramAttack", (actor, program) => {
    const existing = [...foundry.applications.instances.values()].find(
      (app) => app instanceof CPRNetrunningDeckApp && app.actor === actor,
    );
    const prefs = readClientPrefs();
    if (!existing && prefs.soundEnabled === false) return;
    const audio = existing?.audio ?? new NetrunningAudioSynth();
    if (!existing) audio.levels(prefs.netMix);
    const space = audio.sound();
    if (!space) {
      if (!existing) audio.destroy();
      return;
    }
    const kind =
      program.system.class === "blackice" &&
      guardVoice(program.flags?.babele?.originalName || program.name);
    space.launch(
      kind ? { phase: "strike", kind } : programVoice(program),
      existing ? null : () => audio.destroy(),
    );
  });
  registerSite(computeActorInterfaceMod, (actor) =>
    CPRNetrunningDeckApp.open(actor),
  );
}
