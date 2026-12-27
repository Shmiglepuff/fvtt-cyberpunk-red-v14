import { citySettings } from "../../../../modules/night-city/registry.js";
/**
 * Compact Vertical Agent OS Shell Controller v2 (`cpr-agent-net`):
 * - 4 switchable Cyberpunk Skins + Custom Wallpaper + Biometric Unlock pulse
 * - Free mouse dragging on top status bar + auto-snap beside `#sidebar` + Scale (`85/100/115%`)
 * - FX toggle & Do Not Disturb (DND) combat mode
 * - Blackwall Signal Jammer overlay + Live Humanity/Cyberpsychosis telemetry from Foundry sheet
 * - Fullscreen Lightbox for images/clues + Foundry Document Drag & Drop into chat
 * - Live @mention autocomplete + self-destruct burn timer countdown
 */

import { citiClick, citiInput, citiReact, citiSubmit, rememberCiti } from "./citi-actions.js";
import { socialProfile } from "../state/citinet.js";
import { dmDirectory, npcSide } from "../state/citi-dm.js";
import {
  AGENT_THEMES,
  APP_ROUTES,
  ASSET_VERSION,
  GIG_STATUSES,
  MODULE_ID,
  SETTINGS_KEYS,
} from "../data/constants.js";
import {
  dispatchAction,
  emitTyping,
  getActivePersona,
  getLiveDirectory,
  getReadState,
  getTypingNames,
  getUnreadSummary,
  getWorldState,
  markChatRead,
  markNotificationsRead,
  setActivePersona,
  startHoloCall,
} from "../state/socket-sync.js";
import { getNotificationsForPersona } from "../state/notification-store.js";
import { isPersonaJammed, normalizeJammer } from "../state/gm-tools-store.js";
import {
  listNightCityPins,
  mirrorToFoundryChat,
  openFoundryUuid,
  openPinOnNightCityMap,
} from "../state/integrations.js";
import { escapeHtml, formatEb, resolveLang, safeMediaUrl } from "../state/utils.js";
import { renderHomeView, renderAlbum, statusBar, switcher, previewApp, toggleHomeLayout } from "./views/home-view.js";
import { renderScanner } from "./scanner.js";
import { CityBrowser } from "./browser.js";
import { renderChatThreadView } from "./views/chats-view.js";
import { renderChatsListView, toggleStar } from "./views/messenger.js";
import { buildDmChatId, isMessageBurned } from "../state/chat-store.js";
import { renderCitiNetView, renderProfileView } from "./views/citinet-view.js";
import { renderNewsView } from "./views/news-view.js";
import { renderGigsView } from "./views/gigs-view.js";
import { renderGmDeckView } from "./views/gm-deck-view.js";
import { renderContactsView } from "./views/contacts-view.js";
import { renderWalletView } from "./views/wallet-view.js";
import { renderNotificationsView } from "./views/notifications-view.js";
import { renderModalSheet } from "./views/sheets-view.js";
import { syncTopBarButton } from "./top-bar.js";
import { bindPhotoControls } from "./agent-profile.js";
import { renderStory, forwardClue } from "./story.js";
import { renderDarknet, handleDarknet, submitDarknet, filterDarknet } from "./darknet.js";
import { tradeClick, tradeSubmit, updateSaleQuantity } from "./negotiation.js";
import { cityClick, citySubmit } from "./web-sites.js";
import holoSynth from "../audio/holo-synth.js";

function ensureStylesheetLoaded() {
  const id = "cpr-agent-runtime-css";
  if (document.getElementById(id)) return;
  const alreadyLinked = [...document.styleSheets].some((sheet) =>
    sheet.href?.includes("cpr-agent-net/styles/"),
  );
  if (alreadyLinked) return;
  const link = document.createElement("link");
  link.id = id;
  link.rel = "stylesheet";
  link.href = `systems/cyberpunk-red-core/night-city/${MODULE_ID}/styles/main.css?v=${ASSET_VERSION}`;
  document.head.appendChild(link);
}

class AgentPhoneApp {
  constructor() {
    this.isOpen = false;
    this.rootEl = null;
    this.lightboxEl = null;
    this.route = APP_ROUTES.HOME;
    this.browser = new CityBrowser();
    this.recentCalls = [];
    this.osPanel = "";
    this.scan = { zone: "all", type: "all" };
    this.osTarget = null;
    this.darknet = { page: "feed", category: "", alias: "" };
    this.history = [];
    this.activeChatId = "";
    this.foldedDeals = new Set();
    this.activeProfileId = "";
    this.chatFilter = "all";
    this.pulseQuery = "";
    this.hideBalance = false;
    this.feedTab = "all";
    this.citiTab = "posts";
    this.citiWriterId = "";
    this.citiComments = new Map();
    this.hashtagFilter = "";
    this.contactSearch = "";
    this.chatSearchOpen = false;
    this.chatSearchQuery = "";
    this.gmMonitorAll = false;
    this.expandedCommentsPostId = "";
    this.homeSlideIndex = 0;
    this.modal = null;
    this.chatDrafts = new Map();
    this.composer = this.#emptyDraft();
    this.stickerTrayOpen = false;
    this.mentionSuggestions = [];
    this._clockTimer = null;
    this._burnTickTimer = null;
    this._typingThrottle = 0;
    this._sidebarObserver = null;
    this._dragState = null;
    this._transferActive = false;
    this._onEscKey = this.#handleEscape.bind(this);
    this._onPointerMove = this.#handleDragMove.bind(this);
    this._onPointerUp = this.#handleDragEnd.bind(this);
  }

  t(key, fallback = "") {
    const loc = globalThis.game?.i18n?.localize?.(key);
    return loc && loc !== key ? loc : fallback || key;
  }

  #getSetting(key, fallback) {
    try {
      const val = citySettings.get(MODULE_ID, key);
      return val !== undefined ? val : fallback;
    } catch {
      return fallback;
    }
  }

  open(route = null, params = {}) {
    if (params.dealId) return tradeClick(this, { trade: "resume", id: params.dealId });
    ensureStylesheetLoaded();
    const wasClosed = !this.isOpen;
    this.isOpen = true;
    if (route) {
      this.navigate(route, params, { skipRender: true });
    }
    this.#mountRoot();
    this.#updateDockPosition();
    this.render();
    if (params.chatId && this.rootEl?.querySelector(".pulse-identity"))
      this.rootEl.querySelector("[data-ime-chat-input]")?.focus({ preventScroll: true });
    if (wasClosed && this.#getSetting(SETTINGS_KEYS.ENABLE_FX, true)) {
      this.rootEl?.classList.remove("is-unlocking");
      void this.rootEl?.offsetWidth;
      this.rootEl?.classList.add("is-unlocking");
    }
    this.#startTimers();
    syncTopBarButton();
  }

  close() {
    this.isOpen = false;
    this.osPanel = "";
    this.modal = null;
    this.closeLightbox();
    this.#stopTimers();
    if (this.rootEl) {
      this.rootEl.classList.remove("is-open");
      this.rootEl.style.removeProperty("z-index");
      this.rootEl.hidden = true;
    }
    syncTopBarButton();
  }

  toggle() {
    if (this.isOpen) this.close();
    else this.open();
  }

  openLightbox(imgUrl) {
    const clean = safeMediaUrl(imgUrl);
    if (!clean) return;
    this.closeLightbox();
    const overlay = document.createElement("div");
    overlay.className = "cpr-lightbox-backdrop";
    overlay.setAttribute("role", "dialog");
    overlay.setAttribute("aria-modal", "true");
    overlay.innerHTML = `
      <div class="cpr-lightbox-frame">
        <img src="${escapeHtml(clean)}" alt="">
        <button type="button" class="cpr-lightbox-close" aria-label="Close"><i class="fa-solid fa-xmark"></i></button>
      </div>
    `;
    overlay.addEventListener("click", (e) => {
      if (e.target === overlay || e.target.closest(".cpr-lightbox-close")) {
        this.closeLightbox();
      }
    });
    document.body.append(overlay);
    this.lightboxEl = overlay;
  }

  closeLightbox() {
    this.lightboxEl?.remove();
    this.lightboxEl = null;
  }

  navigate(route, params = {}, { skipRender = false, pushHistory = true } = {}) {
    this.pulseMatch=params.match ? {id:params.match,chatId:params.chatId,until:Date.now()+2800} : null;
    const fromScan = this.route === APP_ROUTES.SCANNER && route === APP_ROUTES.BROWSER;
    this.osPanel = "";
    this.osTarget = params.newsId
      ? ["newsId", params.newsId]
      : params.postId
        ? ["postId", params.postId]
        : null;
    if (pushHistory && this.route && this.route !== route) {
      this.history.push({
        route: this.route,
        activeChatId: this.activeChatId,
        activeProfileId: this.activeProfileId,
      });
      if (this.history.length > 20) this.history.shift();
    }

    this.modal = null;
    this.stickerTrayOpen = false;
    this.mentionSuggestions = [];
    this.route = route || APP_ROUTES.HOME;
    if (this.route === APP_ROUTES.BROWSER && typeof params.url === "string") this.browser.visit(params.url);
    if (fromScan)
      this.scanEntry = {
        tab: this.browser.current,
        index: this.browser.current.index,
        url: this.browser.url,
      };
    if (this.route === APP_ROUTES.DARKNET && params.page)
      this.darknet = { page: params.page, category: "", alias: this.darknet.alias };

    if (params.chatId) {
      this.chatSearchOpen = false;
      this.chatSearchQuery = "";
      this.activeChatId = params.chatId;
      this.route = APP_ROUTES.CHAT_THREAD;
      markChatRead(params.chatId);
    }
    if (params.profileId) {
      this.citiTab = "posts";
      this.activeProfileId = params.profileId;
      this.route = APP_ROUTES.PROFILE;
    }
    if (params.postId) {
      this.route = APP_ROUTES.CITINET;
      this.hashtagFilter = "";
      this.feedTab = "all";
      this.expandedCommentsPostId = params.postId;
    }
    if (this.route === APP_ROUTES.NOTIFICATIONS) {
      markNotificationsRead();
    }
    if (!skipRender && this.isOpen) {
      this.render();
    }
  }

  goBack() {
    if (this.osPanel) {
      this.osPanel = "";
      this.render();
      return;
    }
    const atScanLink =
      this.history.at(-1)?.route === APP_ROUTES.SCANNER &&
      this.scanEntry?.tab === this.browser.current &&
      this.scanEntry.index === this.browser.current.index &&
      this.scanEntry.url === this.browser.url &&
      !this.browser.current.form &&
      !this.browser.panel;
    if (
      this.route === APP_ROUTES.BROWSER &&
      !this.modal &&
      !this.lightboxEl &&
      !atScanLink &&
      this.browser.goBack()
    ) {
      this.render();
      return;
    }
    if (this.route === APP_ROUTES.DARKNET && this.darknet.form && !this.modal && !this.lightboxEl) {
      this.darknet.form = null;
      this.render();
      return;
    }
    if (this.lightboxEl) {
      this.closeLightbox();
      return;
    }
    if (this.modal) {
      if(this.modal.choosing)this.modal.choosing=false;
      else this.modal = null;
      this.render();
      return;
    }
    if (this.route === APP_ROUTES.HOME) {
      this.close();
      return;
    }
    const prev = this.history.pop();
    if (prev) {
      this.route = prev.route;
      this.activeChatId = prev.activeChatId;
      this.activeProfileId = prev.activeProfileId;
    } else {
      this.route = APP_ROUTES.HOME;
    }
    this.render();
  }

  refresh() {
    syncTopBarButton();
    if (!this.isOpen || this._transferActive) return;
    const focused = document.activeElement;
    const isTypingInPhone =
      focused && this.rootEl?.contains(focused) && /^(INPUT|TEXTAREA)$/.test(focused.tagName);
    const savedInputName = isTypingInPhone ? focused.name || focused.id : null;
    const savedValue = isTypingInPhone ? focused.value : null;
    const savedSelStart = isTypingInPhone ? focused.selectionStart : null;

    this.#updateDockPosition();
    this.render();

    if (savedInputName && !focused.matches("[data-ime-chat-input]")) {
      const nextEl =
        this.rootEl?.querySelector(`.cn-dialog [name="${CSS.escape(savedInputName)}"]`) ||
        this.rootEl?.querySelector(`[name="${CSS.escape(savedInputName)}"]`) ||
        this.rootEl?.querySelector(`#${CSS.escape(savedInputName)}`);
      if (nextEl) {
        nextEl.value = savedValue;
        nextEl.focus({ preventScroll: true });
        if (typeof savedSelStart === "number" && typeof nextEl.setSelectionRange === "function") {
          nextEl.setSelectionRange(savedSelStart, savedSelStart);
        }
      }
    }
  }

  #mountRoot() {
    if (this.rootEl && document.body.contains(this.rootEl)) {
      this.rootEl.hidden = false;
      this.rootEl.classList.add("is-open");
      return;
    }
    const shell = document.createElement("aside");
    shell.className = "cpr-agent-phone is-open";
    shell.setAttribute("role", "complementary");
    shell.setAttribute("aria-label", "Night City Agent OS");

    shell.addEventListener("click", (e) => this.#handleClick(e));
    shell.addEventListener("submit", (e) => this.#handleSubmit(e));
    shell.addEventListener("input", (e) => this.#handleInput(e));
    shell.addEventListener("wheel", (event) => {
      const strip = event.target.closest(".cn-strip");
      if (!strip || event.ctrlKey || event.deltaX || strip.scrollWidth <= strip.clientWidth) return;
      const before = strip.scrollLeft;
      strip.scrollLeft += event.deltaY;
      if (before !== strip.scrollLeft) event.preventDefault();
    }, {passive:false});
    shell.addEventListener("keydown", (e) => this.#handleKeydown(e));
    for (const type of ["pointerover", "focusin", "keydown"])
      shell.addEventListener(type, (e) => previewApp(e, this));
    shell.addEventListener("pointerdown", (e) => this.#handleDragStart(e));
    shell.addEventListener("dragover", (e) => this.#handleDragOver(e));
    shell.addEventListener("dragleave", () => this.rootEl?.classList.remove("is-drag-target"));
    shell.addEventListener("drop", (e) => this.#handleDrop(e));

    document.body.append(shell);
    this.rootEl = shell;

    document.addEventListener("keydown", this._onEscKey, true);
    this.#watchSidebar();
  }

  #handleDragStart(event) {
    const handle = event.target.closest("[data-phone-drag-handle]");
    if (!handle || event.target.closest("button")) return;
    const rect = this.rootEl.getBoundingClientRect();
    this._dragState = {
      startX: event.clientX,
      startY: event.clientY,
      origLeft: rect.left,
      origTop: rect.top,
      moved: false,
    };
    window.addEventListener("pointermove", this._onPointerMove);
    window.addEventListener("pointerup", this._onPointerUp);
  }

  #handleDragMove(event) {
    if (!this._dragState || !this.rootEl) return;
    const dx = event.clientX - this._dragState.startX;
    const dy = event.clientY - this._dragState.startY;
    if (!this._dragState.moved && Math.hypot(dx, dy) < 5) return;
    this._dragState.moved = true;
    const left = Math.max(8, Math.min(window.innerWidth - 180, this._dragState.origLeft + dx));
    const top = Math.max(8, Math.min(window.innerHeight - 140, this._dragState.origTop + dy));
    this.rootEl.classList.add("is-free-pos");
    this.rootEl.style.left = `${Math.round(left)}px`;
    this.rootEl.style.top = `${Math.round(top)}px`;
    this.rootEl.style.right = "auto";
  }

  async #handleDragEnd() {
    window.removeEventListener("pointermove", this._onPointerMove);
    window.removeEventListener("pointerup", this._onPointerUp);
    if (this._dragState?.moved && this.rootEl) {
      const rect = this.rootEl.getBoundingClientRect();
      try {
        await citySettings.set(MODULE_ID, SETTINGS_KEYS.FREE_POSITION, {
          left: Math.round(rect.left),
          top: Math.round(rect.top),
        });
      } catch {
        // ignore
      }
    }
    this._dragState = null;
  }

  #handleDragOver(event) {
    if (this.route !== APP_ROUTES.CHAT_THREAD || !this.activeChatId) return;
    event.preventDefault();
    this.rootEl?.classList.add("is-drag-target");
  }

  /**
   * Handle Drag & Drop of Foundry VTT Items, Actors, or Journals directly into the active chat!
   */
  async #handleDrop(event) {
    this.rootEl?.classList.remove("is-drag-target");
    if (this.route !== APP_ROUTES.CHAT_THREAD || !this.activeChatId) return;
    const raw = event.dataTransfer?.getData("text/plain");
    if (!raw) return;
    let parsed;
    try {
      parsed = JSON.parse(raw);
    } catch {
      return;
    }
    if (!parsed?.uuid) return;
    event.preventDefault();

    let name = parsed.name || parsed.type || "Foundry Document";
    let img = "";
    if (typeof globalThis.fromUuid === "function") {
      try {
        const doc = await globalThis.fromUuid(parsed.uuid);
        if (doc) {
          name = doc.name || name;
          img = doc.img || "";
        }
      } catch {
        // keep fallback
      }
    }

    await dispatchAction("sendMessage", {
      chatId: this.activeChatId,
      text: "",
      foundryDoc: {
        uuid: parsed.uuid,
        type: parsed.type || "Document",
        name,
        img,
      },
    });
    this.render();
  }

  #watchSidebar() {
    if (this._sidebarObserver || typeof ResizeObserver === "undefined") return;
    const sidebar = document.getElementById("sidebar");
    if (!sidebar) return;
    this._sidebarObserver = new ResizeObserver(() => this.#updateDockPosition());
    this._sidebarObserver.observe(sidebar);
  }

  #updateDockPosition() {
    if (!this.rootEl) return;
    const theme = String(this.#getSetting(SETTINGS_KEYS.THEME, "crimson"));
    const scale = Number(this.#getSetting(SETTINGS_KEYS.PHONE_SCALE, 1)) || 1;
    const fx = Boolean(this.#getSetting(SETTINGS_KEYS.ENABLE_FX, true));
    const customWp = safeMediaUrl(this.#getSetting(SETTINGS_KEYS.CUSTOM_WALLPAPER, ""));
    const freePos = this.#getSetting(SETTINGS_KEYS.FREE_POSITION, {});
    const side = String(this.#getSetting(SETTINGS_KEYS.DOCK_SIDE, "right"));

    this.rootEl.dataset.agentTheme = AGENT_THEMES.some((t) => t.id === theme) ? theme : "crimson";
    this.rootEl.dataset.agentFx = fx ? "true" : "false";
    this.rootEl.dataset.dockSide = side;
    this.rootEl.style.setProperty("--cpr-phone-scale", String(scale));

    if (customWp) {
      this.rootEl.style.setProperty("--cpr-custom-wallpaper", `url("${customWp}")`);
      this.rootEl.classList.add("has-custom-wallpaper");
    } else {
      this.rootEl.style.removeProperty("--cpr-custom-wallpaper");
      this.rootEl.classList.remove("has-custom-wallpaper");
    }

    if (Number.isFinite(freePos?.left) && Number.isFinite(freePos?.top)) {
      this.rootEl.classList.add("is-free-pos");
      this.rootEl.style.left = `${Math.max(8, Math.min(window.innerWidth - 180, freePos.left))}px`;
      this.rootEl.style.top = `${Math.max(8, Math.min(window.innerHeight - 140, freePos.top))}px`;
      this.rootEl.style.right = "auto";
      return;
    }

    this.rootEl.classList.remove("is-free-pos");
    this.rootEl.style.left = "";
    this.rootEl.style.top = "";
    this.rootEl.style.right = "";

    if (side === "right") {
      const sidebar = document.getElementById("sidebar");
      const sbRect = sidebar?.getBoundingClientRect();
      const offset = sbRect && sbRect.width > 10 ? Math.round(sbRect.width + 14) : 18;
      this.rootEl.style.setProperty("--cpr-agent-dock-offset", `${offset}px`);
    } else {
      const uiLeft = document.getElementById("ui-left");
      const leftRect = uiLeft?.getBoundingClientRect();
      const offset = leftRect && leftRect.width > 10 ? Math.min(130, Math.round(leftRect.width + 10)) : 84;
      this.rootEl.style.setProperty("--cpr-agent-dock-offset", `${offset}px`);
    }
  }

  #startTimers() {
    this.#stopTimers();
    this._clockTimer = setInterval(() => {
      if (this.isOpen)
        for (const el of this.rootEl.querySelectorAll("[data-os-time]")) {
          const now = new Date();
          el.textContent = [now.getHours(), now.getMinutes()]
            .map((n) => String(n).padStart(2, "0"))
            .join(":");
        }
    }, 30_000);
    // Tick burn timers inside open thread if any active burn message exists
    this._burnTickTimer = setInterval(() => {
      if (!this.isOpen) return;
      if ([...this.rootEl.querySelectorAll("[data-cn-until]")].some(el=>Number(el.dataset.cnUntil)<=Date.now()))this.refresh();
      if (this.route === APP_ROUTES.CHATS) {
        const now = Date.now();
        if ([...this.rootEl.querySelectorAll("[data-pulse-burn]")].some(el=>Number(el.dataset.pulseBurn)<=now))this.refresh();
        return;
      }
      if (this.route !== APP_ROUTES.CHAT_THREAD) return;
      const chat = (getWorldState().chats ?? []).find((c) => c.id === this.activeChatId);
      const hasLiveBurn = chat?.messages?.some((m) => m.burnAt && m.burnAt > Date.now() - 2500);
      if (hasLiveBurn) this.refresh();
    }, 2000);
  }

  #stopTimers() {
    if (this._clockTimer) clearInterval(this._clockTimer);
    if (this._burnTickTimer) clearInterval(this._burnTickTimer);
    this._clockTimer = null;
    this._burnTickTimer = null;
  }

  #handleEscape(event) {
    if (event.target?.closest?.(".nw-director,.dn-broker,.ws-studio")) return;
    if (!this.isOpen || event.key !== "Escape") return;
    if (this.lightboxEl) {
      event.preventDefault();
      event.stopPropagation();
      this.closeLightbox();
      return;
    }
    if (this.modal) {
      event.preventDefault();
      event.stopPropagation();
      this.goBack();
      return;
    }
    if (this.rootEl?.contains(document.activeElement)) {
      event.preventDefault();
      event.stopPropagation();
      this.goBack();
    }
  }

  recordCall(event) {
    const me = getActivePersona().id;
    if (event.phase === "ring") {
      if (!event.isLocalInitiator && !event.targetAll && event.targetPersonaId !== me) return;
      const peer = event.isLocalInitiator ? event.targetPersonaId : event.caller?.id;
      if (!peer || peer === me || this.recentCalls.some((c) => c.callId === event.callId)) return;
      this.recentCalls.unshift({
        callId: event.callId,
        owner: me,
        peer,
        outgoing: !!event.isLocalInitiator,
        at: Date.now(),
        phase: "ring",
      });
      this.recentCalls.length = Math.min(this.recentCalls.length, 60);
    } else {
      if (!["accept", "decline", "hangup"].includes(event.phase)) return;
      const item = this.recentCalls.find((c) => c.callId === event.callId);
      if (!item || item.phase !== "ring") return;
      item.phase = event.phase;
    }
    if (this.isOpen && this.modal?.type === "holocall") this.render();
  }

  #emptyDraft() {
    return {
      text: "",
      draftReply: null,
      draftAttachment: { image: "", mapPin: null },
      burnTimerActive: false,
    };
  }

  draftFor(personaId,chatId) {
    const key=JSON.stringify([personaId,chatId]);
    const draft=this.chatDrafts.get(key)||this.#emptyDraft();
    this.chatDrafts.delete(key);
    this.chatDrafts.set(key,draft);
    if(this.chatDrafts.size>40)this.chatDrafts.delete(this.chatDrafts.keys().next().value);
    return draft;
  }

  #buildContext() {
    const lang = resolveLang();
    const worldState = getWorldState();
    const contacts = getLiveDirectory();
    let contactsById = new Map(contacts.map((c) => [c.id, c]));
    const activePersona = getActivePersona();
    const isGM = Boolean(globalThis.game?.user?.isGM);
    let threadPersona=activePersona;
    if (this.route === APP_ROUTES.CHAT_THREAD && this.activeChatId) {
      const room=worldState.chats.find(c=>c.id===this.activeChatId);
      if(npcSide(room)){
        contactsById=dmDirectory(worldState,room,contactsById);
        threadPersona=contactsById.get(isGM?room.citiNpcId:activePersona.id)||activePersona;
      }
      const draft = this.draftFor(threadPersona.id,this.activeChatId);
      if (draft !== this.composer) this.mentionSuggestions = [];
      this.composer = draft;
    }
    const readState = getReadState();
    const notifications = getNotificationsForPersona(worldState, activePersona.id, { isGM, contactsById, lang });
    const unreadSummary = getUnreadSummary(notifications);
    const jammed = isPersonaJammed(worldState, activePersona.id, { isGM });
    const jamInfo = normalizeJammer(worldState.jammer);

    return {
      lang,
      t: (k, fb) => this.t(k, fb),
      worldState,
      contacts,
      contactsById,
      recentCalls: this.recentCalls
        .filter((c) => c.owner === activePersona.id && contactsById.has(c.peer))
        .slice(0, 5),
      activePersona,
      threadPersona,
      tradeRoom: this.tradeRoom,
      tradeDraft: this.tradeDraft,
      foldedDeals: this.foldedDeals,
      isGM,
      readState,
      notifications,
      unreadSummary,
      jammed,
      jamInfo,
      inWorldYear: Number(this.#getSetting(SETTINGS_KEYS.IN_WORLD_YEAR, 2077)),
      soundsEnabled: Boolean(this.#getSetting(SETTINGS_KEYS.ENABLE_SOUNDS, true)),
      agentTheme: String(this.#getSetting(SETTINGS_KEYS.THEME, "crimson")),
      customWallpaper: String(this.#getSetting(SETTINGS_KEYS.CUSTOM_WALLPAPER, "")),
      phoneScale: Number(this.#getSetting(SETTINGS_KEYS.PHONE_SCALE, 1)) || 1,
      fxEnabled: Boolean(this.#getSetting(SETTINGS_KEYS.ENABLE_FX, true)),
      dndMode: Boolean(this.#getSetting(SETTINGS_KEYS.DND_MODE, false)),
      activeChatId: this.activeChatId,
      profileId: this.activeProfileId || activePersona.id,
      chatFilter: this.chatFilter,
      pulseQuery: this.pulseQuery,
      chatDrafts: this.chatDrafts,
      hideBalance:this.hideBalance,
      feedTab: this.feedTab,
      citiTab: this.citiTab,
      citiWriterId: this.citiWriterId,
      citiComments: this.citiComments,
      hashtagFilter: this.hashtagFilter,
      contactSearch: this.contactSearch,
      chatSearchOpen: this.chatSearchOpen,
      chatSearchQuery: this.chatSearchQuery,
      gmMonitorAll: this.gmMonitorAll,
      expandedCommentsPostId: this.expandedCommentsPostId,
      homeSlideIndex: this.homeSlideIndex,
      selectedApp: this.selectedApp,
      homeList: this.homeList,
      typingNames: this.activeChatId ? getTypingNames(this.activeChatId, threadPersona.id) : [],
      draftReply: this.composer.draftReply,
      draftAttachment: this.composer.draftAttachment,
      burnTimerActive: this.composer.burnTimerActive,
      stickerTrayOpen: this.stickerTrayOpen,
      mentionSuggestions: this.mentionSuggestions,
      modal: this.modal,
    };
  }

  render() {
    if (!this.rootEl) return;
    const previousDraft = this.composer;
    const oldThread = this.rootEl.querySelector("[data-active-chat-id]");
    const oldScroll = oldThread?.querySelector("[data-messages-scroll]");
    const previousTop = oldScroll?.scrollTop;
    const preservePosition = oldScroll && oldThread.dataset.activeChatId === this.activeChatId &&
      oldScroll.scrollHeight - previousTop - oldScroll.clientHeight > 60 && !this.chatSearchOpen;
    const focused = this.rootEl.querySelector("[data-ime-chat-input]:focus");
    const ctx = this.#buildContext();
    const isHome = this.route === APP_ROUTES.HOME;
    const psycho = Boolean(ctx.activePersona.humanity?.cyberpsychosis);

    const storyScroll = this.rootEl.querySelector(".nw-story")?.scrollTop || 0;
    const oldList = this.rootEl.querySelector(".scan-list");
    if (oldList) this.scanOffsets = { filter: oldList.dataset.filter, top: oldList.scrollTop };
    this.browser.rememberScroll();
    const restoreCiti = rememberCiti(this.rootEl);
    const oldChannel = this.rootEl.querySelector(".dn-scroll");
    const darkOffset = oldChannel?.scrollTop || 0;
    let screenHtml = "";
    switch (this.route) {
      case APP_ROUTES.BROWSER:
        screenHtml = this.browser.render(ctx);
        break;
      case APP_ROUTES.SCANNER:
        screenHtml = renderScanner(ctx, this.scan);
        break;
      case APP_ROUTES.GALLERY:
        screenHtml = renderAlbum(ctx);
        break;
      case APP_ROUTES.DARKNET:
        screenHtml = renderDarknet(ctx, this.darknet);
        break;
      case APP_ROUTES.STORY:
        screenHtml = renderStory(ctx);
        break;
      case APP_ROUTES.HOME:
        screenHtml = renderHomeView(ctx);
        break;
      case APP_ROUTES.CHATS:
        screenHtml = renderChatsListView(ctx);
        break;
      case APP_ROUTES.CHAT_THREAD:
        screenHtml = renderChatThreadView({...ctx,activePersona:ctx.threadPersona});
        break;
      case APP_ROUTES.CITINET:
        screenHtml = renderCitiNetView(ctx);
        break;
      case APP_ROUTES.PROFILE:
        screenHtml = renderProfileView(ctx);
        break;
      case APP_ROUTES.NEWS:
        screenHtml = renderNewsView(ctx);
        break;
      case APP_ROUTES.GIGS:
        screenHtml = renderGigsView(ctx);
        break;
      case APP_ROUTES.GM_DECK:
        screenHtml = ctx.isGM ? renderGmDeckView(ctx) : renderHomeView(ctx);
        break;
      case APP_ROUTES.CONTACTS:
        screenHtml = renderContactsView(ctx);
        break;
      case APP_ROUTES.WALLET:
        screenHtml = renderWalletView(ctx);
        break;
      case APP_ROUTES.NOTIFICATIONS:
        screenHtml = renderNotificationsView(ctx);
        break;
      default:
        screenHtml = renderHomeView(ctx);
    }

    const modalHtml = renderModalSheet(ctx);
    this.rootEl.dataset.screen = this.route;

    this.rootEl.classList.toggle("is-home", isHome);
    this.rootEl.classList.toggle("is-cyberpsychosis", psycho);
    this.rootEl.innerHTML = `
      <div class="cpr-phone-chassis">
        <span class="cpr-hw-shard-slot" aria-hidden="true"></span>
        <button type="button" class="cpr-hw-btn cpr-hw-vol-up" data-action="hw-vol-up" title="${escapeHtml(this.t("CPR_AGENT.settings.soundVolume.name", "Громкость +"))}" aria-label="Volume Up"></button>
        <button type="button" class="cpr-hw-btn cpr-hw-vol-down" data-action="hw-vol-down" title="${escapeHtml(this.t("CPR_AGENT.settings.soundVolume.name", "Громкость -"))}" aria-label="Volume Down"></button>
        <button type="button" class="cpr-hw-btn cpr-hw-power" data-action="close-phone" title="${escapeHtml(this.t("CPR_AGENT.shell.close", "Заблокировать / свернуть"))}" aria-label="Lock / Close"></button>
        <div class="cpr-phone-earpiece" aria-hidden="true"></div>
        <div class="cpr-phone-chin-port" aria-hidden="true"></div>

        <div class="cpr-phone-display">
          <div class="cpr-phone-wallpaper" aria-hidden="true"></div>
          <div class="cpr-phone-notch" aria-hidden="true"><span></span></div>

          ${statusBar(ctx, isHome)}
          ${psycho ? `<div class="cpr-psycho-strip">⚠ КИБЕРПСИХОЗ // ЧЛ ${ctx.activePersona.humanity.value}/${ctx.activePersona.humanity.max}</div>` : ""}

        <main class="cpr-phone-screen">
          ${screenHtml}
          ${
            ctx.jammed
              ? `<div class="cpr-jammer-overlay" role="alert">
                  <div class="cpr-jammer-box">
                    <i class="fa-solid fa-tower-cell"></i>
                    <h3>${escapeHtml(this.t("CPR_AGENT.jammer.headline", "⚠ СИГНАЛ ПОДАВЛЕН"))}</h3>
                    <p>${escapeHtml(ctx.jamInfo.reason || this.t("CPR_AGENT.jammer.defaultReason", "ЧЁРНЫЙ ЗАСЛОН // ГЛУШИЛКА СЕТИ АКТИВНА. СВЯЗЬ НЕДОСТУПНА."))}</p>
                  </div>
                </div>`
              : ""
          }
        </main>

        <footer class="os-nav">
          <button type="button" data-action="go-back" aria-label="Назад"><i class="fa-solid fa-chevron-left"></i></button>
          <button type="button" data-nav-route="home" aria-label="Домой"><span></span></button>
          <button type="button" data-os="recent" aria-label="Недавние приложения"><i class="fa-regular fa-clone"></i></button>
        </footer>
        ${this.osPanel ? switcher(this, ctx) : ""}
        ${modalHtml}
          <div class="cpr-phone-glass-sheen" aria-hidden="true"></div>
        </div>
      </div>
    `;

    bindPhotoControls(this.rootEl);
    if (this.route === APP_ROUTES.BROWSER) this.browser.restoreScroll(this.rootEl);
    const list = this.rootEl.querySelector(".scan-list");
    if (list && list.dataset.filter === this.scanOffsets?.filter) list.scrollTop = this.scanOffsets.top;
    const input = this.rootEl.querySelector("[data-ime-chat-input]");
    if (input) {
      input.value = this.composer.text;
      if (input.value) input.style.height = `${Math.min(input.scrollHeight, 92)}px`;
      if (focused && previousDraft === this.composer && !this.modal && !this.osPanel) {
        input.focus({ preventScroll: true });
        input.setSelectionRange(focused.selectionStart, focused.selectionEnd);
      }
    }
    restoreCiti();
    const directLog=this.rootEl.querySelector("[data-cn-log]");
    if(directLog)directLog.scrollTop=directLog.scrollHeight;
    if (this.osTarget) {
      const [k, v] = this.osTarget;
      const card = [...this.rootEl.querySelectorAll("[data-news-id],[data-post-id]")].find(
        (el) => el.dataset[k] === v,
      );
      if (card)
        card.closest(".cpr-scroll-body")?.scrollTo({ top: card.offsetTop - card.parentElement.offsetTop });
      this.osTarget = null;
    }
    const channel = this.rootEl.querySelector(".dn-scroll");
    if (channel) {
      const view = this.route === APP_ROUTES.BROWSER ? this.browser.current : this.darknet;
      filterDarknet(this.rootEl, view.term || "");
      if (view.listPosition && !view.form) {
        if (view.listPosition.key === channel.dataset.view) channel.scrollTop = view.listPosition.top;
        delete view.listPosition;
      }
    }
    if (channel && channel.dataset.view === oldChannel?.dataset.view) channel.scrollTop = darkOffset;
    if (storyScroll && this.route === APP_ROUTES.STORY)
      this.rootEl.querySelector(".nw-story").scrollTop = storyScroll;
    const msgScroll = this.rootEl.querySelector("[data-messages-scroll]");
    if (msgScroll) {
      msgScroll.scrollTop = preservePosition && previousDraft===this.composer ? previousTop : msgScroll.scrollHeight;
      const hit=this.pulseMatch;
      if(hit?.chatId===this.activeChatId && hit.until>Date.now()){
        const row=msgScroll.querySelector(`[data-msg-id="${CSS.escape(hit.id)}"]`);
        row?.classList.add("pulse-hit");
        if(row&&!hit.scrolled){
          row.scrollIntoView({block:"center"});
          hit.scrolled=true;
        }
      }
    }
  }

  async #handleClick(event) {
    // Fullscreen Lightbox on any image
    const lbImg = event.target.closest("[data-lightbox-img]");
    if (lbImg) {
      event.stopPropagation();
      this.openLightbox(lbImg.dataset.lightboxImg);
      return;
    }

    const target = event.target.closest(
      "button, [data-nav-route], [data-open-profile], [data-open-chat], [data-action], [data-stop-backdrop]",
    );
    if (!target) return;
    if (target.hasAttribute("data-stop-backdrop")) return;
    if (target.dataset.cn) return citiClick(this,target,this.#buildContext());
    if (target.hasAttribute("data-home-layout")) return toggleHomeLayout(this, target);
    if (target.hasAttribute("data-pulse-more")) {
      const actions=target.nextElementSibling;
      actions.hidden=!actions.hidden;
      target.setAttribute("aria-expanded",String(!actions.hidden));
      if(!actions.hidden)actions.scrollIntoView({block:"nearest"});
      return;
    }
    if (target.hasAttribute("data-pulse-tools")) {
      const tools=target.form.querySelector(".cpr-composer-tools");
      tools.hidden=!tools.hidden;
      target.setAttribute("aria-expanded",String(!tools.hidden));
      const scroller = this.rootEl.querySelector("[data-messages-scroll]");
      if (scroller && scroller.scrollHeight-scroller.clientHeight-scroller.scrollTop < 84) scroller.scrollTop=scroller.scrollHeight;
      return;
    }
    if (target.dataset.trade) return tradeClick(this, target.dataset, target.closest("[data-turn]")?.dataset);
    if (target.dataset.scan) {
      if (target.dataset.scan === "zone") this.scan = { zone: target.dataset.id, type: "all" };
      else if (target.dataset.scan === "type") this.scan.type = target.dataset.id;
      this.render();
      return;
    }
    if (target.dataset.city) return cityClick(this, target);
    if (target.dataset.web) return this.browser.handle(target, this);
    const os = target.dataset.os;
    if (os) {
      if (os === "search" || os === "bookmarks") {
        this.browser.panel = os === "search" ? "address" : "bookmarks";
        this.browser.query = "";
        this.navigate(APP_ROUTES.BROWSER);
        this.rootEl.querySelector("[name=ncQuery]")?.focus();
      } else if (os === "resume") {
        const route = target.dataset.id;
        const data = this.history
          .slice()
          .reverse()
          .find((rec) => rec.route === route);
        if (route === this.route) {
          this.osPanel = "";
          this.render();
        } else
          this.navigate(
            route,
            route === "chat-thread"
              ? { chatId: data?.activeChatId }
              : route === "profile"
                ? { profileId: data?.activeProfileId }
                : {},
          );
      } else {
        this.osPanel = os === "dismiss" || this.osPanel === os ? "" : os;
        this.render();
      }
      return;
    }
    if (this.osPanel && !["toggle-sound", "toggle-dnd", "toggle-dock-side"].includes(target.dataset.action))
      this.osPanel = "";
    if (target.dataset.dn) return handleDarknet(this, target);
    if (target.hasAttribute("data-nw-evidence")) {
      this.rootEl.querySelector(".nw-evidence")?.scrollIntoView({ block: "start", behavior: "smooth" });
      return;
    }
    if (target.hasAttribute("data-nw-share")) {
      target.disabled = true;
      try {
        await forwardClue(this.#buildContext());
        this.render();
      } catch (error) {
        console.error(error);
        ui.notifications.warn("Подсказка не отправлена.");
      } finally {
        target.disabled = false;
      }
      return;
    }
    if (target.hasAttribute("data-nw-open") || target.dataset.action === "open-netwatch") {
      if (game.user.isGM) (await import("./netwatch.js")).openNetwatch(this);
      return;
    }
    if (target.hasAttribute("data-nw-vote")) {
      await dispatchAction("sceneVote", {
        gigId: target.dataset.gig,
        phase: target.dataset.phase,
        index: Number(target.dataset.nwVote),
      });
      return;
    }

    // Open Foundry Document UUID from dropped chat card
    const uuidBtn = event.target.closest("[data-open-uuid]");
    if (uuidBtn) {
      event.stopPropagation();
      await openFoundryUuid(uuidBtn.dataset.openUuid);
      return;
    }

    // Focus 3D Night City Map Pin
    const focusPinBtn = event.target.closest("[data-focus-pin]");
    if (focusPinBtn) {
      event.stopPropagation();
      await openPinOnNightCityMap(focusPinBtn.dataset.focusPin);
      return;
    }

    // Jump to pinned message inside open thread
    const jumpMsgBtn = event.target.closest("[data-jump-msg]");
    if (jumpMsgBtn) {
      const el = this.rootEl.querySelector(`[data-msg-id="${CSS.escape(jumpMsgBtn.dataset.jumpMsg)}"]`);
      el?.scrollIntoView({ behavior: "smooth", block: "center" });
      return;
    }

    // Open profile / chat / DM
    const profileBtn = event.target.closest("[data-open-profile]");
    if (profileBtn) {
      event.stopPropagation();
      if (game.user.isGM && profileBtn.closest(".cpr-thread-view")) {
        const writer=npcSide(getWorldState().chats.find(c=>c.id===this.activeChatId));
        if(writer)this.citiWriterId=writer;
      }
      this.navigate(APP_ROUTES.PROFILE, { profileId: profileBtn.dataset.openProfile });
      return;
    }
    const openChatBtn = event.target.closest("[data-open-chat]");
    if (openChatBtn) {
      this.navigate(APP_ROUTES.CHAT_THREAD, { chatId: openChatBtn.dataset.openChat, match:openChatBtn.dataset.pulseMatch });
      return;
    }
    const dmBtn = event.target.closest("[data-start-dm]");
    if (dmBtn) {
      event.stopPropagation();
      const peer = dmBtn.dataset.startDm;
      const me = getActivePersona().id;
      const chatId = buildDmChatId(me, peer);
      if (!getWorldState().chats?.some(c=>c.id===chatId)) {
        const res = await dispatchAction("ensureDm", {targetId:peer});
        if (!res?.ok || me!==getActivePersona().id) return;
        this.tradeRoom={chatId,me,peer};
      }
      this.modal = null;
      this.navigate(APP_ROUTES.CHAT_THREAD, {chatId});
      return;
    }

    // Send 2077 Sticker immediately
    const stickerBtn = event.target.closest("[data-send-sticker]");
    if (stickerBtn) {
      const draft = this.composer;
      await dispatchAction("sendMessage", {
        chatId: this.activeChatId,
        stickerId: stickerBtn.dataset.sendSticker,
        burnSeconds: draft.burnTimerActive ? 60 : 0,
      });
      this.stickerTrayOpen = false;
      draft.burnTimerActive = false;
      this.render();
      return;
    }

    // Insert @mention from autocomplete popover
    const mentionBtn = event.target.closest("[data-insert-mention]");
    if (mentionBtn) {
      const handle = mentionBtn.dataset.insertMention;
      const input = this.rootEl.querySelector("[data-ime-chat-input]");
      if (input) {
        input.value = input.value.replace(/@[a-zA-Z0-9а-яА-ЯёЁ_.-]*$/, `${handle} `);
        this.composer.text = input.value;
        input.focus();
      }
      this.mentionSuggestions = [];
      this.render();
      return;
    }

    // Vote in poll
    const voteBtn = event.target.closest("[data-vote-poll]");
    if (voteBtn) {
      await dispatchAction("votePoll", {
        chatId: this.activeChatId,
        messageId: voteBtn.dataset.votePoll,
        optionId: voteBtn.dataset.voteOpt,
      });
      this.render();
      return;
    }

    // Pin / Unpin / Delete / Mirror chat message
    const pinMsgBtn = event.target.closest("[data-pin-msg]");
    if (pinMsgBtn) {
      await dispatchAction("togglePinMessage", {
        chatId: this.activeChatId,
        messageId: pinMsgBtn.dataset.pinMsg,
      });
      this.render();
      return;
    }
    const delMsgBtn = event.target.closest("[data-delete-msg]");
    if (delMsgBtn) {
      await dispatchAction("deleteMessage", {
        chatId: this.activeChatId,
        messageId: delMsgBtn.dataset.deleteMsg,
      });
      this.render();
      return;
    }
    const mirrorMsgBtn = event.target.closest("[data-mirror-msg]");
    if (mirrorMsgBtn) {
      const chat = (getWorldState().chats ?? []).find((c) => c.id === this.activeChatId);
      const msg = chat?.messages?.find((m) => m.id === mirrorMsgBtn.dataset.mirrorMsg);
      const sender = this.#buildContext().contactsById.get(msg?.senderId);
      if (msg) {
        await mirrorToFoundryChat({
          title: `AGENT // ${msg.breachAlias || sender?.name || "CHANNEL"}`,
          subtitle: chat?.title || "",
          body: msg.text || msg.mapPin?.name || "",
          accent: msg.breachAlias ? "#ff2844" : "#24f7e4",
        });
      }
      return;
    }

    // Mirror N54 / Gig to main Foundry tabletop chat
    const mirrorNewsBtn = event.target.closest("[data-mirror-news]");
    if (mirrorNewsBtn) {
      const item = (getWorldState().news ?? []).find((n) => n.id === mirrorNewsBtn.dataset.mirrorNews);
      if (item) {
        await mirrorToFoundryChat({
          title: item.authorLabel || "N54 NEWS",
          subtitle: item.headline,
          body: item.body,
          accent: item.priority === "breaking" ? "#ff2844" : "#fcee0a",
        });
      }
      return;
    }
    const mirrorGigBtn = event.target.closest("[data-mirror-gig]");
    if (mirrorGigBtn) {
      const gig = (getWorldState().gigs ?? []).find((g) => g.id === mirrorGigBtn.dataset.mirrorGig);
      if (gig) {
        await mirrorToFoundryChat({
          title: gig.title,
          subtitle: `${formatEb(gig.rewardEb)} · ${gig.district.toUpperCase()}`,
          body: gig.brief,
          accent: "#fcee0a",
        });
      }
      return;
    }

    // Gig controls
    const joinGigBtn = event.target.closest("[data-toggle-join-gig]");
    if (joinGigBtn) {
      await dispatchAction("toggleJoinGig", { gigId: joinGigBtn.dataset.toggleJoinGig });
      this.render();
      return;
    }
    const payoutGigBtn = event.target.closest("[data-payout-gig]");
    if (payoutGigBtn) {
      const gigId = payoutGigBtn.dataset.payoutGig;
      const gig = (getWorldState().gigs ?? []).find((g) => g.id === gigId);
      const dir = getLiveDirectory();
      const fixer = dir.find((c) => c.id === gig?.fixerId) || getActivePersona();
      const recCount = gig?.assignedIds?.length || dir.filter((c) => c.kind === "player").length || 1;
      const share = gig
        ? gig.splitReward
          ? Math.max(1, Math.floor((gig.rewardEb || 0) / recCount))
          : gig.rewardEb || 0
        : 0;
      await this.#runAnimatedTransfer({
        fromName: fixer?.name || "Fixer",
        toName:
          recCount > 1
            ? `${this.t("CPR_AGENT.gigs.crew", "Команда")} (×${recCount})`
            : dir.find((c) => c.id === gig?.assignedIds?.[0])?.name ||
              this.t("CPR_AGENT.gigs.crew", "Команда"),
        amount: share * recCount,
        reason: gig?.title || "",
        executeFn: () => dispatchAction("payoutGig", { gigId }),
        onSuccess: () => this.render(),
      });
      return;
    }
    const failGigBtn = event.target.closest("[data-fail-gig]");
    if (failGigBtn) {
      await dispatchAction("updateGigStatus", {
        gigId: failGigBtn.dataset.failGig,
        status: GIG_STATUSES.FAILED,
      });
      this.render();
      return;
    }
    const delGigBtn = event.target.closest("[data-delete-gig]");
    if (delGigBtn) {
      await dispatchAction("deleteGig", { gigId: delGigBtn.dataset.deleteGig });
      this.render();
      return;
    }

    // GM Deck controls (Jammer, Rumors, Drafts)
    const jamPersonaBtn = event.target.closest("[data-toggle-jam-persona]");
    if (jamPersonaBtn) {
      await dispatchAction("togglePersonaJam", { personaId: jamPersonaBtn.dataset.toggleJamPersona });
      this.render();
      return;
    }
    const rumorBtn = event.target.closest("[data-spawn-rumor]");
    if (rumorBtn) {
      const district = this.rootEl.querySelector("[data-rumor-district]")?.value || "";
      await dispatchAction("spawnRandomRumor", { mode: rumorBtn.dataset.spawnRumor, district });
      this.render();
      return;
    }
    const fireDraftBtn = event.target.closest("[data-fire-draft]");
    if (fireDraftBtn) {
      await dispatchAction("fireGmDraft", { draftId: fireDraftBtn.dataset.fireDraft });
      this.render();
      return;
    }
    const delDraftBtn = event.target.closest("[data-delete-draft]");
    if (delDraftBtn) {
      await dispatchAction("deleteGmDraft", { draftId: delDraftBtn.dataset.deleteDraft });
      this.render();
      return;
    }

    // Theme & Scale selection
    const themeBtn = event.target.closest("[data-select-theme]");
    if (themeBtn) {
      await citySettings.set(MODULE_ID, SETTINGS_KEYS.THEME, themeBtn.dataset.selectTheme);
      this.#updateDockPosition();
      this.render();
      return;
    }
    const scaleBtn = event.target.closest("[data-set-scale]");
    if (scaleBtn) {
      await citySettings.set(
        MODULE_ID,
        SETTINGS_KEYS.PHONE_SCALE,
        Number(scaleBtn.dataset.setScale) || 1,
      );
      this.#updateDockPosition();
      this.render();
      return;
    }

    // Follow / Like / Comments / Share / Hashtag
    const subBtn = event.target.closest("[data-toggle-sub]");
    if (subBtn) {
      event.stopPropagation();
      if(subBtn.closest(".cpr-citinet-view"))return citiReact(this,this.#buildContext(),subBtn,"toggleSubscribe",{targetId:subBtn.dataset.toggleSub});
      await dispatchAction("toggleSubscribe", { targetId: subBtn.dataset.toggleSub });
      this.render();
      return;
    }
    const likeBtn = event.target.closest("[data-like-post]");
    if (likeBtn) {
      return citiReact(this,this.#buildContext(),likeBtn,"toggleLike",{postId:likeBtn.dataset.likePost});
    }
    const cmtToggle = event.target.closest("[data-toggle-comments]");
    if (cmtToggle) {
      const pid = cmtToggle.dataset.toggleComments;
      this.expandedCommentsPostId = this.expandedCommentsPostId === pid ? "" : pid;
      this.render();
      this.rootEl.querySelector(".cpr-comment-form")?.scrollIntoView({block:"nearest"});
      return;
    }
    const shareBtn = event.target.closest("[data-share-post]");
    if (shareBtn) {
      this.modal = { type: "share-post", postId: shareBtn.dataset.sharePost,fromCiti:true };
      this.render();
      return;
    }
    if (target.hasAttribute("data-insert-site") && this.modal?.site) {
      const link = "nc://" + this.modal.site;
      this.navigate(APP_ROUTES.CHAT_THREAD, { chatId: target.dataset.shareChat });
      const input = this.rootEl.querySelector("[data-ime-chat-input]");
      if (input) {
        this.composer.text = [this.composer.text, link].filter(Boolean).join("\n");
        input.value = this.composer.text;
        input.style.height = `${Math.min(input.scrollHeight, 92)}px`;
        input.focus();
      }
      return;
    }
    const confirmShareBtn = event.target.closest("[data-confirm-share-post]");
    if (confirmShareBtn) {
      const postId = confirmShareBtn.dataset.confirmSharePost;
      const chatId = confirmShareBtn.dataset.shareChat;
      const post = (getWorldState().posts ?? []).find((p) => p.id === postId);
      const author = getLiveDirectory().find((c) => c.id === post?.authorId);
      if (post && chatId) {
        await dispatchAction("sendMessage", {
          chatId,
          text: "",
          sharedPost: {
            postId: post.id,
            authorName: socialProfile(getWorldState(),author || {id:post.authorId}).name || "CitiNet",
            excerpt: post.text.slice(0, 140),
          },
        });
        this.modal = null;
        this.navigate(APP_ROUTES.CHAT_THREAD, { chatId });
      }
      return;
    }
    const tagBtn = event.target.closest("[data-filter-hashtag]");
    if (tagBtn) {
      this.hashtagFilter = tagBtn.dataset.filterHashtag;
      if (this.route === APP_ROUTES.BROWSER) this.browser.visit("citinet.nc");
      else this.route = APP_ROUTES.CITINET;
      this.feedTab = "all";
      this.render();
      return;
    }

    // Deletes (post / news / chat / npc)
    const delPost = event.target.closest("[data-delete-post]");
    if (delPost) {
      await dispatchAction("deletePost", { postId: delPost.dataset.deletePost });
      this.render();
      return;
    }
    const delNews = event.target.closest("[data-delete-news]");
    if (delNews) {
      await dispatchAction("deleteNews", { newsId: delNews.dataset.deleteNews });
      this.render();
      return;
    }
    const delChat = event.target.closest("[data-delete-chat]");
    if (delChat) {
      await dispatchAction("deleteChat", { chatId: delChat.dataset.deleteChat });
      this.modal = null;
      this.navigate(APP_ROUTES.CHATS);
      return;
    }
    const delNpc = event.target.closest("[data-delete-npc]");
    if (delNpc) {
      await dispatchAction("deleteNpc", { contactId: delNpc.dataset.deleteNpc });
      this.modal = null;
      this.render();
      return;
    }

    // Reactions & Quote Reply
    const reactBtn = event.target.closest("[data-react-msg]");
    if (reactBtn) {
      await dispatchAction("toggleReaction", {
        chatId: this.activeChatId,
        messageId: reactBtn.dataset.reactMsg,
        emoji: reactBtn.dataset.reactEmoji,
      });
      this.render();
      return;
    }
    const replyBtn = event.target.closest("[data-reply-msg]");
    if (replyBtn) {
      const chat = (getWorldState().chats ?? []).find((c) => c.id === this.activeChatId);
      const msg = chat?.messages?.find((m) => m.id === replyBtn.dataset.replyMsg);
      const sender = getLiveDirectory().find((c) => c.id === msg?.senderId);
      if (msg && !isMessageBurned(msg)) {
        this.composer.draftReply = {
          id: msg.id,
          senderName: msg.breachAlias || sender?.name || "Netrunner",
          text: msg.text || (msg.mapPin ? `📍 ${msg.mapPin.name}` : "Media"),
        };
        this.render();
      }
      return;
    }

    // Persona switcher / NPC edit / Holo-Call / Pin Picker / FilePicker
    const switchPersonaBtn = event.target.closest("[data-switch-persona]");
    if (switchPersonaBtn) {
      event.stopPropagation();
      this.citiWriterId="";
      await setActivePersona(switchPersonaBtn.dataset.switchPersona);
      if (this.modal?.type === "persona-picker") this.modal = null;
      this.render();
      return;
    }
    const editNpcBtn = event.target.closest("[data-edit-npc]");
    if (editNpcBtn) {
      event.stopPropagation();
      this.modal = { type: "npc-editor", contactId: editNpcBtn.dataset.editNpc };
      this.render();
      return;
    }
    const callBtn = event.target.closest("[data-call-target]");
    if (callBtn) {
      event.stopPropagation();
      startHoloCall({ caller: getActivePersona(), targetPersonaId: callBtn.dataset.callTarget });
      this.modal = null;
      this.render();
      return;
    }
    if (event.target.closest("[data-call-all]")) {
      startHoloCall({ caller: getActivePersona(), targetAll: true });
      this.modal = null;
      this.render();
      return;
    }
    if (event.target.closest("[data-test-incoming-call]")) {
      const dir = getLiveDirectory();
      const active = getActivePersona();
      const caller = dir.find((c) => c.id === "npc-mrhands") || dir.find((c) => c.id !== active.id) || active;
      startHoloCall({ caller, simulateIncoming: true });
      this.modal = null;
      this.render();
      return;
    }
    const pickPinBtn = event.target.closest("[data-pick-pin]");
    if (pickPinBtn) {
      try {
        this.composer.draftAttachment.mapPin = JSON.parse(pickPinBtn.dataset.pickPin);
      } catch {
        // ignore
      }
      this.modal = null;
      this.render();
      return;
    }
    const fpBtn = event.target.closest("[data-filepicker-for]");
    if (fpBtn) {
      const dialog = this.modal;
      const fieldName = fpBtn.dataset.filepickerFor;
      const input = this.rootEl.querySelector(`.cpr-sheet-form [name="${CSS.escape(fieldName)}"]`);
      this.#openFilePicker((path) => {
        const field = input?.isConnected ? input : this.rootEl.querySelector(`.cn-dialog [name="${CSS.escape(fieldName)}"]`);
        if (field && field.form && (!dialog || dialog === this.modal)) {
          field.value = path;
          field.dispatchEvent(new Event("input",{bubbles:true}));
        }
      });
      return;
    }

    // Tabs
    const star=event.target.closest("[data-favorite]");
    if(star){
      toggleStar(getActivePersona().id,star.dataset.favorite,star.dataset.id);
      this.render();
      return;
    }
    if(event.target.closest("[data-pay-hide]")){
      this.hideBalance=!this.hideBalance;
      this.render();
      return;
    }
    const chatFilterBtn = event.target.closest("[data-chat-filter]");
    if (chatFilterBtn) {
      const filter=chatFilterBtn.dataset.chatFilter;
      this.chatFilter = filter==="inbox"?"all":filter;
      if(["inbox","people"].includes(filter))this.pulseQuery="";
      this.render();
      return;
    }
    const feedTabBtn = event.target.closest("[data-feed-tab]");
    if (feedTabBtn) {
      if (this.route === APP_ROUTES.BROWSER && this.browser.url.startsWith("citinet.nc/"))
        this.browser.visit("citinet.nc");
      this.feedTab = feedTabBtn.dataset.feedTab;
      this.hashtagFilter = "";
      this.citiTab = "posts";
      this.render();
      return;
    }
    const modalChatMode = event.target.closest("[data-modal-chat-mode]");
    if (modalChatMode && this.modal?.type === "new-chat") {
      this.modal = { ...this.modal, mode: modalChatMode.dataset.modalChatMode };
      this.render();
      return;
    }

    // Route navigation
    const navBtn = event.target.closest("[data-nav-route]");
    if (navBtn) {
      let params = {};
      if (navBtn.dataset.navParams) {
        try {
          params = JSON.parse(navBtn.dataset.navParams);
        } catch {
          params = {};
        }
      }
      this.navigate(navBtn.dataset.navRoute, params);
      if (params.chatId && this.rootEl.querySelector(".pulse-identity"))
        this.rootEl.querySelector("[data-ime-chat-input]")?.focus({ preventScroll: true });
      return;
    }

    const actionBtn = event.target.closest("[data-action]");
    if (!actionBtn) return;
    // Let the browser submit the form before a backdrop click can unmount it.
    if (actionBtn.classList.contains("cpr-sheet-backdrop") && target.closest("[data-stop-backdrop]")) return;

    switch (actionBtn.dataset.action) {
      case "close-phone":
        this.close();
        break;
      case "hw-vol-up":
      case "hw-vol-down": {
        const cur = Number(this.#getSetting(SETTINGS_KEYS.SOUND_VOLUME, 0.45));
        const delta = actionBtn.dataset.action === "hw-vol-up" ? 0.15 : -0.15;
        const next = Math.max(0, Math.min(1, Math.round((cur + delta) * 20) / 20));
        await citySettings.set(MODULE_ID, SETTINGS_KEYS.SOUND_VOLUME, next);
        holoSynth.syncVolume(next);
        globalThis.ui?.notifications?.info(`Agent Audio: ${Math.round(next * 100)}%`);
        break;
      }
      case "go-back":
        this.goBack();
        break;
      case "close-modal":
        if(this.modal?.choosing)this.modal.choosing=false;
        else this.modal = null;
        this.render();
        break;
      case "home-slide-prev":
        this.homeSlideIndex -= 1;
        this.render();
        break;
      case "home-slide-next":
        this.homeSlideIndex += 1;
        this.render();
        break;
      case "toggle-gm-monitor":
        this.gmMonitorAll = !this.gmMonitorAll;
        this.render();
        break;
      case "toggle-chat-search":
        this.chatSearchOpen = !this.chatSearchOpen;
        if (!this.chatSearchOpen) this.chatSearchQuery = "";
        this.render();
        break;
      case "toggle-sticker-tray":
        this.stickerTrayOpen = !this.stickerTrayOpen;
        this.render();
        break;
      case "toggle-burn-timer":
        this.composer.burnTimerActive = !this.composer.burnTimerActive;
        this.render();
        break;
      case "toggle-jam-all": {
        const cur = normalizeJammer(getWorldState().jammer);
        await dispatchAction("updateJammer", { allJammed: !cur.allJammed });
        this.render();
        break;
      }
      case "open-new-chat":
        this.modal = { type: "new-chat", mode: "dm" };
        this.render();
        break;
      case "open-group-members":
        this.modal = { type: "group-members", chatId: this.activeChatId };
        this.render();
        break;
      case "open-new-post":
        return citiClick(this, { dataset: { cn:"post" } }, this.#buildContext());
      case "open-new-news":
        this.modal = { type: "new-news" };
        this.render();
        break;
      case "open-new-gig":
        this.modal = { type: "new-gig" };
        this.render();
        break;
      case "open-poll-modal":
        this.modal = { type: "new-poll" };
        this.render();
        break;
      case "open-new-draft":
        this.modal = { type: "new-draft" };
        this.render();
        break;
      case "open-breach-modal":
        this.modal = { type: "send-breach" };
        this.render();
        break;
      case "open-settings-modal":
        this.modal = { type: "agent-settings" };
        this.render();
        break;
      case "open-transfer-modal":
        this.modal = {
          type: "transfer-eb",
          chatId: actionBtn.dataset.transferChat || "",
          targetId: actionBtn.dataset.transferTarget || "",
        };
        this.render();
        break;
      case "open-npc-editor":
        this.modal = { type: "npc-editor", contactId: "" };
        this.render();
        break;
      case "open-persona-picker":
        this.modal = { type: "persona-picker" };
        this.render();
        break;
      case "open-self-profile":
        this.navigate(APP_ROUTES.PROFILE, { profileId: getActivePersona().id });
        break;
      case "open-holocall-modal":
        this.modal = { type: "holocall" };
        this.render();
        break;
      case "open-night-city-map":
        await openPinOnNightCityMap("");
        break;
      case "mark-all-notifs-read":
        await markNotificationsRead();
        this.render();
        break;
      case "clear-hashtag":
        this.hashtagFilter = "";
        this.render();
        break;
      case "attach-chat-pin":
        this.modal = { type: "pin-picker", query: "" };
        this.render();
        break;
      case "attach-chat-image": {
        const draft = this.composer;
        this.#openFilePicker((path) => {
          draft.draftAttachment.image = path;
          this.render();
        });
        break;
      }
      case "clear-draft-reply":
        this.composer.draftReply = null;
        this.render();
        break;
      case "clear-draft-pin":
        this.composer.draftAttachment.mapPin = null;
        this.render();
        break;
      case "clear-draft-image":
        this.composer.draftAttachment.image = "";
        this.render();
        break;
      case "toggle-dock-side": {
        const cur = String(this.#getSetting(SETTINGS_KEYS.DOCK_SIDE, "right"));
        await citySettings.set(MODULE_ID, SETTINGS_KEYS.FREE_POSITION, {});
        await citySettings.set(
          MODULE_ID,
          SETTINGS_KEYS.DOCK_SIDE,
          cur === "right" ? "left" : "right",
        );
        this.#updateDockPosition();
        break;
      }
      case "reset-phone-pos":
        await citySettings.set(MODULE_ID, SETTINGS_KEYS.FREE_POSITION, {});
        this.#updateDockPosition();
        this.render();
        break;
      case "toggle-fx": {
        const cur = Boolean(this.#getSetting(SETTINGS_KEYS.ENABLE_FX, true));
        await citySettings.set(MODULE_ID, SETTINGS_KEYS.ENABLE_FX, !cur);
        this.#updateDockPosition();
        this.render();
        break;
      }
      case "toggle-dnd": {
        const cur = Boolean(this.#getSetting(SETTINGS_KEYS.DND_MODE, false));
        await citySettings.set(MODULE_ID, SETTINGS_KEYS.DND_MODE, !cur);
        this.render();
        break;
      }
      case "toggle-sound": {
        const cur = Boolean(this.#getSetting(SETTINGS_KEYS.ENABLE_SOUNDS, true));
        await citySettings.set(MODULE_ID, SETTINGS_KEYS.ENABLE_SOUNDS, !cur);
        this.render();
        break;
      }
      default:
        break;
    }
  }

  #openFilePicker(onSelect) {
    const FP = globalThis.foundry?.applications?.apps?.FilePicker?.implementation || globalThis.FilePicker;
    if (typeof FP === "function") {
      new FP({ type: "image", callback: (path) => onSelect(path) }).render(true);
    } else {
      const url = globalThis.prompt?.("Image URL:", "");
      if (url) onSelect(url);
    }
  }

  #handleInput(event) {
    const el = event.target;
    if (el.closest("[data-cn-form], [data-cn-search], [data-comment-form]")) return citiInput(this,el);
    if (el.matches("[data-deal-search]")) {
      const term = el.value.trim().toLowerCase();
      for (const row of el.closest(".deal-stock").querySelectorAll('[data-trade="sell"]'))
        row.hidden = !row.textContent.toLowerCase().includes(term);
      return;
    }
    if (el.closest("[data-deal-form]") && this.tradeDraft) {
      if (el.name === "dealPrice") {
        this.tradeDraft.price = el.value;
        this.tradeDraft.custom = true;
      }
      if (el.name === "dealQty") updateSaleQuantity(this.tradeDraft,el);
      if (el.name === "dealNote") this.tradeDraft.note = el.value;
      return;
    }
    if (el.matches("[data-dial-search]")) {
      this.modal.filter = el.value;
      const q = el.value.trim().toLowerCase();
      const rows = this.rootEl.querySelectorAll("[data-dial-name]");
      let found = false;
      for (const row of rows) {
        row.hidden = !row.dataset.dialName.includes(q);
        found ||= !row.hidden;
      }
      this.rootEl.querySelector("[data-no-numbers]").hidden = found;
      for(const row of this.rootEl.querySelectorAll("[data-recent-calls],[data-speed-dial]"))row.hidden=!!q;
      return;
    }
    if (el.closest("[data-city-form]") && this.browser.current.form?.city) {
      this.browser.current.form.text = el.value;
      return;
    }
    if (el.name === "ncQuery") {
      this.browser.query = el.value;
      this.rootEl.querySelector("[data-nc-results]").innerHTML = this.browser.results(el.value);
      return;
    }
    const dark = this.route === APP_ROUTES.BROWSER ? this.browser.current : this.darknet;
    if (el.matches("[data-ug-stall]")) {
      dark.stall = el.value;
      this.render();
      return;
    }
    if (el.matches("[data-ug-search]")) {
      dark.term = el.value;
      filterDarknet(this.rootEl, dark.term);
      this.rootEl.querySelector(".dn-scroll").scrollTop = 0;
      return;
    }
    if (el.closest("[data-dn-form]") && dark.form) {
      dark.form[el.name] = el.value;
      return;
    }
    if (el.matches("[data-contact-search],[data-pulse-search]")) {
      const pulse=el.matches("[data-pulse-search]");
      this[pulse?"pulseQuery":"contactSearch"]=el.value;
      const pos=el.selectionStart;
      this.render();
      const input = this.rootEl.querySelector(pulse?"[data-pulse-search]":"[data-contact-search]");
      if (input) {
        input.focus();
        input.setSelectionRange(pos,pos);
      }
      return;
    }
    if (el.matches("[data-chat-search-input]")) {
      this.chatSearchQuery = el.value;
      this.render();
      const input = this.rootEl.querySelector("[data-chat-search-input]");
      if (input) {
        input.focus();
        input.setSelectionRange(input.value.length, input.value.length);
      }
      return;
    }
    if (el.matches("[data-pin-picker-search]") && this.modal?.type === "pin-picker") {
      this.modal = { ...this.modal, query: el.value };
      this.render();
      const input = this.rootEl.querySelector("[data-pin-picker-search]");
      if (input) {
        input.focus();
        input.setSelectionRange(input.value.length, input.value.length);
      }
      return;
    }
    if (el.matches("[data-ime-chat-input]")) {
      this.composer.text = el.value;
      el.style.height = "auto";
      el.style.height = `${Math.min(el.scrollHeight, 92)}px`;
      const now = Date.now();
      if (now - this._typingThrottle > 1600 && this.activeChatId) {
        this._typingThrottle = now;
        emitTyping(this.activeChatId);
      }
      // Live @mention autocomplete detection
      const m = el.value.match(/@([a-zA-Z0-9а-яА-ЯёЁ_.-]{0,20})$/);
      const prevLen = this.mentionSuggestions.length;
      if (m) {
        const q = m[1].toLowerCase();
        this.mentionSuggestions = getLiveDirectory()
          .filter((c) => `${c.name} ${c.handle}`.toLowerCase().includes(q))
          .slice(0, 5);
        this.refresh();
      } else if (prevLen > 0) {
        this.mentionSuggestions = [];
        this.refresh();
      }
    }
  }

  #handleKeydown(event) {
    if (!event.target.matches("[data-ime-chat-input]")) return;
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      if (event.isComposing || event.keyCode === 229) return;
      event.target.form?.requestSubmit();
    }
  }

  async #handleSubmit(event) {
    const form = event.target;
    event.preventDefault();
    if (form.matches("[data-city-form]")) return citySubmit(this, form);
    if (form.matches("[data-nc-form]")) {
      this.browser.submit(form);
      this.render();
      return;
    }
    if (form.matches("[data-dn-form]")) return submitDarknet(this, form);
    if (form.matches("[data-deal-form]")) return tradeSubmit(this, form);
    const fd = new FormData(form);

    if (form.matches("[data-chat-composer]")) {
      const draft = this.composer;
      const chatId = this.activeChatId;
      const text = String(fd.get("text") || "").trim();
      const res = await dispatchAction("sendMessage", {
        chatId,
        text,
        image: draft.draftAttachment.image,
        mapPin: draft.draftAttachment.mapPin,
        replyTo: draft.draftReply,
        burnSeconds: draft.burnTimerActive ? 60 : 0,
      });
      if (!res?.ok && res?.reason==="permission")globalThis.ui?.notifications?.warn(resolveLang()==="ru"?"Автор переписки недоступен":"Chat author unavailable");
      if (res?.ok) {
        if (draft.text.trim() === text) Object.assign(draft, this.#emptyDraft());
        markChatRead(chatId);
        if (draft !== this.composer || this.route !== APP_ROUTES.CHAT_THREAD) return;
        this.mentionSuggestions = [];
        this.render();
        this.rootEl.querySelector("[data-ime-chat-input]")?.focus();
      }
      return;
    }

    if (form.matches("[data-form-create-group]")) {
      const res = await dispatchAction("createGroup", {
        title: String(fd.get("title") || ""),
        subtitle: String(fd.get("subtitle") || ""),
        isPublic: fd.get("isPublic") === "on",
        memberIds: fd.getAll("memberIds").map(String),
      });
      this.modal = null;
      if (res?.chatId) this.navigate(APP_ROUTES.CHAT_THREAD, { chatId: res.chatId });
      else this.navigate(APP_ROUTES.CHATS);
      return;
    }

    if (form.matches("[data-form-edit-group]")) {
      await dispatchAction("updateGroup", {
        chatId: form.dataset.formEditGroup,
        patch: {
          title: String(fd.get("title") || ""),
          subtitle: String(fd.get("subtitle") || ""),
          isPublic: fd.get("isPublic") === "on",
          memberIds: fd.getAll("memberIds").map(String),
        },
      });
      this.modal = null;
      this.render();
      return;
    }

    if (form.matches("[data-cn-form]")) return citiSubmit(this,form,this.#buildContext());

    if (form.matches("[data-comment-form]")) {
      return citiReact(this,this.#buildContext(),form,"addComment",{
        postId: form.dataset.commentForm,
        text: String(fd.get("text") || ""),
      });
    }

    if (form.matches("[data-form-create-news]")) {
      const pinId = String(fd.get("pinId") || "");
      const pin = pinId ? listNightCityPins(resolveLang()).find((p) => p.id === pinId) || null : null;
      const channelId = String(fd.get("channelId") || "n54");
      await dispatchAction("createNews", {
        channelId,
        priority: String(fd.get("priority") || "city"),
        headline: String(fd.get("headline") || ""),
        body: String(fd.get("body") || ""),
        district: String(fd.get("district") || "city-center"),
        image: String(fd.get("image") || ""),
        mapPin: pin,
        authorLabel: `${channelId.toUpperCase()} // LIVE`,
      });
      this.modal = null;
      if (this.route === APP_ROUTES.BROWSER) this.browser.visit("n54.nc");
      else this.route = APP_ROUTES.NEWS;
      this.render();
      return;
    }

    if (form.matches("[data-form-create-gig]")) {
      const pinId = String(fd.get("pinId") || "");
      const pin = pinId ? listNightCityPins(resolveLang()).find((p) => p.id === pinId) || null : null;
      await dispatchAction("createGig", {
        title: String(fd.get("title") || ""),
        fixerId: String(fd.get("fixerId") || "npc-rogue"),
        rewardEb: Number(fd.get("rewardEb") || 0),
        splitReward: fd.get("splitReward") === "on",
        brief: String(fd.get("brief") || ""),
        district: String(fd.get("district") || "watson"),
        mapPin: pin,
        postToChatId: String(fd.get("postToChatId") || ""),
      });
      this.modal = null;
      if (this.route === APP_ROUTES.BROWSER) this.browser.visit("fixers.nc");
      else this.route = APP_ROUTES.GIGS;
      this.render();
      return;
    }

    if (form.matches("[data-form-create-poll]")) {
      const options = String(fd.get("options") || "")
        .split(/\r?\n/)
        .map((s) => s.trim())
        .filter(Boolean);
      await dispatchAction("sendMessage", {
        chatId: this.activeChatId,
        poll: { question: String(fd.get("question") || ""), options },
      });
      this.modal = null;
      this.render();
      return;
    }

    if (form.matches("[data-form-save-draft]")) {
      await dispatchAction("saveGmDraft", {
        draft: {
          label: String(fd.get("label") || ""),
          kind: String(fd.get("kind") || "post"),
          senderId: String(fd.get("senderId") || "npc-rogue"),
          chatId: String(fd.get("chatId") || "chat-afterlife-lobby"),
          text: String(fd.get("text") || ""),
        },
      });
      this.modal = null;
      this.render();
      return;
    }

    if (form.matches("[data-form-send-breach]")) {
      const chatId = String(fd.get("chatId") || "chat-afterlife-lobby");
      await dispatchAction("sendMessage", {
        chatId,
        breachAlias: String(fd.get("breachAlias") || "0x4F9C // НЕИЗВЕСТНЫЙ"),
        text: String(fd.get("text") || ""),
      });
      this.modal = null;
      this.navigate(APP_ROUTES.CHAT_THREAD, { chatId });
      return;
    }

    if (form.matches("[data-form-custom-wallpaper]")) {
      await citySettings.set(
        MODULE_ID,
        SETTINGS_KEYS.CUSTOM_WALLPAPER,
        String(fd.get("customWallpaper") || "").trim(),
      );
      this.modal = null;
      this.#updateDockPosition();
      this.render();
      return;
    }

    if (form.matches("[data-form-transfer-eb]")) {
      const toId = String(fd.get("toId") || "");
      const amount = Math.floor(Number(fd.get("amount") || 0));
      const reason = String(fd.get("reason") || "");
      const chatId = String(fd.get("chatId") || "");
      const unlimitedNpcBudget = fd.get("unlimitedNpcBudget") === "on";
      const active = getActivePersona();
      const target = getLiveDirectory().find((c) => c.id === toId);

      await this.#runAnimatedTransfer({
        fromName: active?.name || "Agent",
        toName: target?.name || "Recipient",
        amount,
        reason,
        executeFn: () =>
          dispatchAction("transferEb", {
            chatId,
            toId,
            amount,
            reason,
            unlimitedNpcBudget,
          }),
        onSuccess: (res) => {
          this.modal = null;
          if (res?.chatId) this.navigate(APP_ROUTES.CHAT_THREAD, { chatId: res.chatId });
          else this.render();
        },
      });
      return;
    }

    if (form.matches("[data-form-save-npc]")) {
      const dialog=this.modal;
      const created=await dispatchAction("upsertNpc", {
        contact: {
          id: String(fd.get("id") || "") || undefined,
          name: String(fd.get("name") || ""),
          handle: String(fd.get("handle") || ""),
          role: String(fd.get("role") || "NPC"),
          tradeBase: Number(fd.get("tradeBase")),
          faction: String(fd.get("faction") || ""),
          district: String(fd.get("district") || "watson"),
          avatar: String(fd.get("avatar") || ""),
          bio: String(fd.get("bio") || ""),
          defaultSubscribed: fd.get("defaultSubscribed") === "on",
          verified: true,
        },
      });
      if(dialog?.fromCiti && created.ok && created.contactId && this.modal===dialog){
        this.citiWriterId=created.contactId;
        this.feedTab="me";
        this.citiTab="posts";
        this.navigate(APP_ROUTES.CITINET);
        return;
      }
      this.modal = null;
      this.render();
    }
  }

  /**
   * Cyberpunk 2077 animated Eurobucks transfer loading sequence (with live rolling
   * eb counter, 3-stage telemetry progress bar, rising audio ticks, and confirm/error burst).
   */
  async #runAnimatedTransfer({ fromName, toName, amount, reason = "", executeFn, onSuccess }) {
    if (this._transferActive) return;
    const host = this.rootEl?.querySelector(".cpr-phone-display");
    if (!host) {
      const res = await executeFn();
      if (res?.ok) onSuccess?.(res);
      return;
    }

    this._transferActive = true;
    const fxEnabled = Boolean(this.#getSetting(SETTINGS_KEYS.ENABLE_FX, true));
    const reduced =
      !fxEnabled ||
      (typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches);

    const txHex = `TX // 0x${Math.floor(0x1000 + Math.random() * 0xefff)
      .toString(16)
      .toUpperCase()}-${Math.floor(0x1000 + Math.random() * 0xefff)
      .toString(16)
      .toUpperCase()}`;

    const stage1 = this.t("CPR_AGENT.transferAnim.stageEncrypt", "ШИФРОВАНИЕ КАНАЛА И ПОДПИСЬ ХЭША...");
    const stage2 = this.t("CPR_AGENT.transferAnim.stageSync", "ОБНОВЛЕНИЕ БАЛАНСА...");
    const stage3 = this.t("CPR_AGENT.transferAnim.stageVerify", "ПОДТВЕРЖДЕНИЕ ТРАНЗАКЦИИ...");
    const doneLabel = this.t("CPR_AGENT.transferAnim.done", "ПЕРЕВОД ЗАВЕРШЁН");
    const failLabel = this.t("CPR_AGENT.transferAnim.failed", "ОТКАЗ ТРАНЗАКЦИИ");
    const titleLabel = this.t("CPR_AGENT.transferAnim.title", "ПРОТОКОЛ ПЕРЕВОДА // NC BANK");

    const overlay = document.createElement("div");
    overlay.className = "cpr-tx-overlay";
    overlay.setAttribute("role", "status");
    overlay.setAttribute("aria-live", "polite");
    overlay.innerHTML = `
      <div class="cpr-tx-card">
        <div class="cpr-tx-head">
          <span class="cpr-tx-title">${escapeHtml(titleLabel)}</span>
          <span class="cpr-tx-hash">${escapeHtml(txHex)}</span>
        </div>

        <div class="cpr-tx-ring" data-tx-ring>
          <span class="cpr-tx-ring-outer" aria-hidden="true"></span>
          <span class="cpr-tx-ring-inner" aria-hidden="true"></span>
          <span class="cpr-tx-emblem" data-tx-emblem>€$</span>
        </div>

        <div class="cpr-tx-amount" data-tx-amount>${escapeHtml(formatEb(0))}</div>

        <div class="cpr-tx-route">
          <span class="cpr-tx-peer">${escapeHtml(String(fromName || "").split(" ")[0])}</span>
          <span class="cpr-tx-chevrons" aria-hidden="true"><i></i><i></i><i></i></span>
          <span class="cpr-tx-peer is-to">${escapeHtml(String(toName || "").split(" ")[0])}</span>
        </div>

        ${reason ? `<div class="cpr-tx-reason">${escapeHtml(reason)}</div>` : ""}

        <div class="cpr-tx-bar-wrap">
          <div class="cpr-tx-bar-track">
            <div class="cpr-tx-bar-fill" data-tx-fill style="width: 0%"></div>
          </div>
          <span class="cpr-tx-pct" data-tx-pct>0%</span>
        </div>

        <div class="cpr-tx-stage" data-tx-stage>${escapeHtml(stage1)}</div>
      </div>
    `;
    host.append(overlay);

    const fillEl = overlay.querySelector("[data-tx-fill]");
    const pctEl = overlay.querySelector("[data-tx-pct]");
    const amtEl = overlay.querySelector("[data-tx-amount]");
    const stageEl = overlay.querySelector("[data-tx-stage]");
    const emblemEl = overlay.querySelector("[data-tx-emblem]");

    holoSynth.playTransferStart();
    const execPromise = Promise.resolve().then(() => executeFn());

    const duration = reduced ? 360 : 1520;
    const tickThresholds = [0.22, 0.5, 0.78];
    let nextTickIdx = 0;

    await new Promise((resolve) => {
      const started = performance.now();
      const step = (now) => {
        const raw = Math.min(1, (now - started) / duration);
        const eased = 1 - (1 - raw) ** 2.4;
        const pct = Math.min(94, Math.round(eased * 94));
        if (fillEl) fillEl.style.width = `${pct}%`;
        if (pctEl) pctEl.textContent = `${pct}%`;
        if (amtEl) amtEl.textContent = formatEb(Math.round((Math.max(0, amount) || 0) * (pct / 100)));
        if (stageEl) {
          stageEl.textContent = pct < 36 ? stage1 : pct < 72 ? stage2 : stage3;
        }
        if (nextTickIdx < tickThresholds.length && raw >= tickThresholds[nextTickIdx]) {
          holoSynth.playTransferTick(tickThresholds[nextTickIdx]);
          nextTickIdx += 1;
        }
        if (raw < 1) requestAnimationFrame(step);
        else resolve();
      };
      requestAnimationFrame(step);
    });

    const res = await execPromise;

    if (!res?.ok) {
      const msgKey =
        res?.reason === "insufficient-funds"
          ? "CPR_AGENT.errors.insufficientFunds"
          : res?.reason === "invalid-amount"
            ? "CPR_AGENT.errors.invalidAmount"
            : "CPR_AGENT.errors.permission";
      const errText = this.t(msgKey, "Transfer failed.");
      overlay.classList.add("is-error");
      if (emblemEl) emblemEl.innerHTML = `<i class="fa-solid fa-xmark"></i>`;
      if (stageEl) stageEl.textContent = `${failLabel} · ${errText}`;
      holoSynth.playErrorTone();
      globalThis.ui?.notifications?.error(errText);
      await new Promise((r) => setTimeout(r, reduced ? 500 : 1150));
      overlay.remove();
      this._transferActive = false;
      return;
    }

    if (fillEl) fillEl.style.width = "100%";
    if (pctEl) pctEl.textContent = "100%";
    if (amtEl) amtEl.textContent = formatEb(amount);
    if (emblemEl) emblemEl.innerHTML = `<i class="fa-solid fa-check"></i>`;
    if (stageEl) stageEl.textContent = `✓ ${doneLabel}`;
    overlay.classList.add("is-done");
    holoSynth.playEbTransfer();

    await new Promise((r) => setTimeout(r, reduced ? 320 : 820));
    overlay.classList.add("is-closing");
    await new Promise((r) => setTimeout(r, 180));
    overlay.remove();
    this._transferActive = false;
    onSuccess?.(res);
  }
}

const agentPhoneApp = new AgentPhoneApp();
export default agentPhoneApp;
