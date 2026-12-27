import { citySettings } from "../../../../modules/night-city/registry.js";
/**
 * Floating Cyberpunk 2077 Push Notifications (HUD Toasts)
 * Built with Modern Web Guidance patterns:
 * - `popover="manual"` with graceful feature-detection fallback
 * - Dedicated accessible region + `ariaNotify()` / ARIA live region fallback
 * - Auto-dismiss pauses while hovered or keyboard-focused
 * - Clicking a toast opens the Agent phone directly to the target post / chat / N54 bulletin
 * - Every notification is also permanently archived inside the phone's Notifications Center
 */

import holoSynth from "../audio/holo-synth.js";
import { getActivePersona,getWorldState,pulsePersona } from "../state/socket-sync.js";
import { npcSide } from "../state/citi-dm.js";
import { escapeHtml, safeMediaUrl, resolveLang } from "../state/utils.js";

const SUPPORTS_POPOVER =
  typeof HTMLElement !== "undefined" && Object.hasOwn(HTMLElement.prototype, "popover");

class HudNotificationManager {
  constructor() {
    this.regionEl = null;
    this.liveEl = null;
    this.activeToasts = [];
    this.onNavigate = null;
  }

  init({ onNavigate }) {
    this.onNavigate = onNavigate;
    this.#ensureRegion();
  }

  #ensureRegion() {
    if (this.regionEl && document.body.contains(this.regionEl)) return;

    const region = document.createElement("div");
    region.className = "cpr-agent-toast-region";
    region.setAttribute("role", "region");
    region.setAttribute(
      "aria-label",
      globalThis.game?.i18n?.localize("CPR_AGENT.notifications.regionLabel") ||
        "Night City Agent Notifications",
    );

    const live = document.createElement("div");
    live.className = "cpr-agent-sr-only";
    live.setAttribute("aria-live", "polite");
    live.setAttribute("aria-atomic", "true");

    document.body.append(region, live);
    this.regionEl = region;
    this.liveEl = live;
  }

  /**
   * Decide whether this client should receive a broadcast toast event.
   */
  handleIncomingToast(evt, { isPhoneOpen = false, activeChatId = "" } = {}) {
    if (!evt) return;
    if (evt.directorId && evt.directorId===globalThis.game?.user?.id && document.querySelector(".nw-director,.dn-broker")) return;
    const isGM = Boolean(globalThis.game?.user?.isGM);
    const roomId=evt.routeParams?.chatId;
    const linked = isGM && roomId && evt.kind==="chat" && npcSide(getWorldState().chats.find(c=>c.id===roomId));
    const persona = (linked && pulsePersona(roomId)) || getActivePersona();

    // Don't toast the author of their own message/post (except global breaking news preview)
    if (evt.actorId && evt.actorId === persona.id && evt.kind !== "news-breaking") {
      return;
    }

    const targets = Array.isArray(evt.targetIds) ? evt.targetIds : ["*"];
    const targeted =
      targets.includes("*") ||
      targets.includes(persona.id) ||
      (isGM && evt.kind === "news-breaking");
    if (!targeted) return;

    // Suppress redundant chat toast if the user is already viewing that exact open chat thread
    if (
      isPhoneOpen &&
      evt.kind === "chat" &&
      evt.routeParams?.chatId &&
      evt.routeParams.chatId === activeChatId
    ) {
      return;
    }

    // Suppress non-breaking popup toasts when player enabled Do Not Disturb (combat focus)
    let dnd = false;
    try {
      dnd = Boolean(citySettings.get("cpr-agent-net", "dndMode"));
    } catch {
      dnd = false;
    }
    if (dnd && evt.kind !== "news-breaking") {
      return;
    }

    // Play corresponding cyberpunk sound cue
    if (evt.kind === "news-breaking") holoSynth.playBreakingNews();
    else if (evt.kind === "eb-transfer") holoSynth.playEbTransfer();
    else if (evt.kind === "citinet-post") holoSynth.playCitiNetPing();
    else holoSynth.playMessage();

    this.showToast({ ...evt, replyAs: linked ? persona.name : "" });
  }

  showToast({ kind = "chat", title = "", body = "", avatar = "", route = "home", routeParams = {}, replyAs = "" }) {
    this.#ensureRegion();
    // Suppress popping background toasts over blocking modal dialogs
    if (document.querySelector("dialog[open]")) return;

    const toast = document.createElement("article");
    toast.className = `cpr-agent-toast is-${kind}`;
    if (replyAs) {
      for (const old of this.activeToasts.slice())
        if (old.el.dataset.npcChat === routeParams.chatId) this.#removeToast(old.el);
      toast.dataset.npcChat = routeParams.chatId;
    }
    if (SUPPORTS_POPOVER) {
      toast.setAttribute("popover", "manual");
    }

    const imgUrl = safeMediaUrl(avatar);
    const kindIcon =
      kind === "citinet-post"
        ? "fa-globe"
        : kind === "eb-transfer"
          ? "fa-coins"
          : kind === "news-breaking" || kind === "news"
            ? "fa-tower-broadcast"
            : "fa-comment-dots";

    const openLabel = replyAs
      ? (resolveLang() === "ru" ? "Ответить в Pulse" : "Reply in Pulse")
      : globalThis.game?.i18n?.localize("CPR_AGENT.notifications.open") || "Open";
    const heading = replyAs ? `${title} → ${replyAs}` : title;
    const closeLabel =
      globalThis.game?.i18n?.localize("CPR_AGENT.notifications.dismiss") || "Dismiss";

    toast.innerHTML = `
      <div class="cpr-agent-toast-accent" aria-hidden="true"></div>
      <div class="cpr-agent-toast-media">
        ${
          imgUrl
            ? `<img src="${escapeHtml(imgUrl)}" alt="" loading="lazy">`
            : `<span class="cpr-agent-toast-icon"><i class="fa-solid ${kindIcon}" aria-hidden="true"></i></span>`
        }
      </div>
      <div class="cpr-agent-toast-content">
        <div class="cpr-agent-toast-head">
          <span class="cpr-agent-toast-title">${escapeHtml(heading)}</span>
        </div>
        <p class="cpr-agent-toast-body">${escapeHtml(body)}</p>
        <div class="cpr-agent-toast-actions">
          <button type="button" class="cpr-agent-toast-open" data-toast-open>
            <i class="fa-solid ${replyAs ? "fa-reply" : "fa-arrow-up-right-from-square"}" aria-hidden="true"></i>
            <span>${escapeHtml(openLabel)}</span>
          </button>
        </div>
      </div>
      <button type="button" class="cpr-agent-toast-close" data-toast-close aria-label="${escapeHtml(closeLabel)}" title="${escapeHtml(closeLabel)}">
        <i class="fa-solid fa-xmark" aria-hidden="true"></i>
      </button>
    `;

    const dismiss = () => {
      this.#removeToast(toast);
    };

    toast.querySelector("[data-toast-close]")?.addEventListener("click", (e) => {
      e.stopPropagation();
      dismiss();
    });

    const openTarget = () => {
      dismiss();
      this.onNavigate?.(route, routeParams);
    };

    toast.querySelector("[data-toast-open]")?.addEventListener("click", (e) => {
      e.stopPropagation();
      openTarget();
    });
    toast.addEventListener("click", openTarget);

    this.regionEl.append(toast);
    if (SUPPORTS_POPOVER && typeof toast.showPopover === "function") {
      try {
        toast.showPopover();
      } catch {
        // Fallback to standard fixed stacking
      }
    }

    const duration = kind === "news-breaking" ? 11_000 : kind === "citinet-post" ? 8_500 : 6_800;
    const record = { el: toast, timer: null, paused: false, duration };
    this.activeToasts.push(record);
    this.#layoutToasts();

    // Limit visible stack to 4 crisp toasts
    while (this.activeToasts.length > 4) {
      this.#removeToast(this.activeToasts[0].el);
    }

    const scheduleClose = () => {
      if (record.timer) clearTimeout(record.timer);
      record.timer = setTimeout(() => {
        if (!record.paused) dismiss();
      }, record.duration);
    };

    toast.addEventListener("mouseenter", () => {
      record.paused = true;
      if (record.timer) clearTimeout(record.timer);
    });
    toast.addEventListener("mouseleave", () => {
      record.paused = false;
      scheduleClose();
    });
    toast.addEventListener("focusin", () => {
      record.paused = true;
      if (record.timer) clearTimeout(record.timer);
    });
    toast.addEventListener("focusout", () => {
      record.paused = false;
      scheduleClose();
    });
    scheduleClose();

    // Accessible announcement via ariaNotify() with ARIA live region fallback
    const announceText = `${heading}. ${body}. ${openLabel}.`;
    if (typeof document.ariaNotify === "function") {
      try {
        document.ariaNotify(announceText);
      } catch {
        // Fallback below
      }
    } else if (this.liveEl) {
      this.liveEl.textContent = "";
      requestAnimationFrame(() => {
        if (this.liveEl) this.liveEl.textContent = announceText;
      });
    }
  }

  relayout() {
    this.#layoutToasts();
  }

  #layoutToasts() {
    let side = "right";
    try {
      side = String(citySettings.get("cpr-agent-net", "dockSide") || "right");
    } catch {
      side = "right";
    }
    if (this.regionEl) this.regionEl.dataset.dockSide = side;

    const callHud = document.querySelector(".cpr-holocall-hud");
    const callBottom = callHud ? Math.round(callHud.getBoundingClientRect().bottom) : 0;
    let offsetY = callBottom > 0 ? callBottom + 14 : 58;
    for (let i = this.activeToasts.length - 1; i >= 0; i -= 1) {
      const el = this.activeToasts[i].el;
      el.style.setProperty("--cpr-toast-y", `${offsetY}px`);
      const h = el.getBoundingClientRect().height || 86;
      offsetY += h + 10;
    }
  }

  #removeToast(el) {
    const idx = this.activeToasts.findIndex((t) => t.el === el);
    if (idx < 0) return;
    const [rec] = this.activeToasts.splice(idx, 1);
    if (rec.timer) clearTimeout(rec.timer);
    if (SUPPORTS_POPOVER && typeof el.hidePopover === "function") {
      try {
        el.hidePopover();
      } catch {
        // ignore
      }
    }
    el.remove();
    this.#layoutToasts();
  }
}

const hudNotifications = new HudNotificationManager();
export default hudNotifications;
