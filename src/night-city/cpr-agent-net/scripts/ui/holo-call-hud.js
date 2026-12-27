import { citySettings } from "../../../../modules/night-city/registry.js";
/**
 * Cyberpunk 2077 Iconic Corner Holo-Call HUD Widget (v2):
 * Features live hex-code telemetry (`0x7A // ENCRYPTED LINK`), chromatic scanline
 * portrait, animated equalizer bars, live call timer, Web Audio ringtone, AND an
 * expandable live in-call dialogue transcript box synced over Foundry sockets!
 */

import holoSynth from "../audio/holo-synth.js";
import { getActivePersona, respondHoloCall, sendHoloCallLine } from "../state/socket-sync.js";
import { escapeHtml, safeMediaUrl } from "../state/utils.js";
import hudNotifications from "./hud-notifications.js";

function randomHexTag() {
  return `0x${Math.floor(0x1000 + Math.random() * 0xefff)
    .toString(16)
    .toUpperCase()}`;
}

class HoloCallHud {
  constructor() {
    this.el = null;
    this.activeCall = null;
    this.timerInterval = null;
    this.connectedAt = 0;
    this.hexCode = "0x7A9C";
    this.lines = [];
  }

  handleCallEvent(evt) {
    if (!evt || !evt.callId) return;
    const persona = getActivePersona();
    const isGM = Boolean(globalThis.game?.user?.isGM);

    if (evt.phase === "ring") {
      const isRecipient =
        evt.isLocalInitiator ||
        evt.targetAll ||
        evt.targetPersonaId === persona.id ||
        (isGM && evt.callerUserId !== globalThis.game?.user?.id);
      if (!isRecipient) return;

      this.activeCall = {
        callId: evt.callId,
        caller: evt.caller,
        target: evt.target || null,
        direction: evt.isLocalInitiator ? "outgoing" : "incoming",
        status: "ringing",
        targetPersonaId: evt.targetPersonaId,
        targetAll: evt.targetAll,
      };
      this.hexCode = randomHexTag();
      this.lines = [];
      // Play authentic Cyberpunk 2077 MP3 ringtone on BOTH incoming and outgoing calls
      holoSynth.startRingtone({ volumeScale: evt.isLocalInitiator ? 0.85 : 1 });
      this.render();
      return;
    }

    if (!this.activeCall || this.activeCall.callId !== evt.callId) return;

    if (evt.phase === "accept") {
      this.activeCall.status = "connected";
      this.activeCall.responder = evt.responder;
      this.connectedAt = Date.now();
      holoSynth.playCallAccept();
      this.#startTimer();
      this.render();
      return;
    }

    if (evt.phase === "line") {
      this.lines.push({
        senderName: evt.senderName || "Netrunner",
        text: evt.text || "",
      });
      if (this.lines.length > 20) this.lines.shift();
      holoSynth.playCommBlip();
      this.#renderTranscriptOnly();
      return;
    }

    if (evt.phase === "decline" || evt.phase === "hangup") {
      holoSynth.playCallHangup();
      this.close();
    }
  }

  #startTimer() {
    this.#stopTimer();
    this.timerInterval = setInterval(() => {
      const span = this.el?.querySelector("[data-call-timer]");
      if (!span || !this.connectedAt) return;
      const secs = Math.max(0, Math.floor((Date.now() - this.connectedAt) / 1000));
      const mm = String(Math.floor(secs / 60)).padStart(2, "0");
      const ss = String(secs % 60).padStart(2, "0");
      span.textContent = `${mm}:${ss}`;
    }, 500);
  }

  #stopTimer() {
    if (this.timerInterval) {
      clearInterval(this.timerInterval);
      this.timerInterval = null;
    }
  }

  #renderTranscriptOnly() {
    const box = this.el?.querySelector("[data-call-lines]");
    if (!box) {
      this.render();
      return;
    }
    box.innerHTML = this.lines
      .map(
        (l) =>
          `<div class="cpr-holocall-line"><strong>${escapeHtml(l.senderName)}:</strong> <span>${escapeHtml(l.text)}</span></div>`,
      )
      .join("");
    box.scrollTop = box.scrollHeight;
    requestAnimationFrame(() => hudNotifications.relayout());
  }

  syncDockSide() {
    if (!this.el) return;
    let side = "right";
    try {
      side = String(citySettings.get("cpr-agent-net", "dockSide") || "right");
    } catch {
      side = "right";
    }
    this.el.dataset.dockSide = side;
    requestAnimationFrame(() => hudNotifications.relayout());
  }

  render() {
    if (!this.activeCall) {
      this.close();
      return;
    }
    if (!this.el) {
      this.el = document.createElement("aside");
      this.el.className = "cpr-holocall-hud";
      this.el.setAttribute("role", "status");
      this.el.setAttribute("aria-live", "assertive");
      document.body.append(this.el);
    }

    const call = this.activeCall;
    const t = (k, fb) => globalThis.game?.i18n?.localize(k) || fb;
    const statusLabel =
      call.status === "connected"
        ? t("CPR_AGENT.holocall.connected", "HOLO-LINK ACTIVE")
        : call.direction === "outgoing"
          ? t("CPR_AGENT.holocall.outgoing", "DIALING...")
          : t("CPR_AGENT.holocall.incoming", "INCOMING HOLO-CALL");

    const displayPeer =
      call.direction === "outgoing"
        ? call.target || {
            name: call.targetAll ? t("CPR_AGENT.holocall.allParty", "Вся группа // Найт-Сити") : call.caller?.name,
            role: call.caller?.name || "",
            avatar: call.caller?.avatar || "",
          }
        : call.caller;

    const avatar = safeMediaUrl(displayPeer?.avatar);

    this.el.classList.toggle("is-connected", call.status === "connected");
    this.el.classList.toggle("is-ringing", call.status === "ringing");
    this.el.classList.toggle("has-portrait", Boolean(avatar));
    this.el.style.zIndex=String(Math.max(115,...[...document.querySelectorAll(".application,.cpr-agent-phone,.nw-director")].map(el=>parseInt(getComputedStyle(el).zIndex)||0))+1);
    this.syncDockSide();

    this.el.innerHTML = `
      <div class="cpr-holocall-top">
        <span class="cpr-holocall-dot" aria-hidden="true"></span>
        <span class="cpr-holocall-status">${escapeHtml(statusLabel)}</span>
        <span class="cpr-holocall-hex">${escapeHtml(this.hexCode)}</span>
        ${
          call.status === "ringing"
            ? `<button type="button" class="cpr-holocall-mute" data-call-mute title="${escapeHtml(t("CPR_AGENT.holocall.muteRing", "Без звука"))}">
                <i class="fa-solid ${holoSynth.ringMuted ? "fa-volume-xmark" : "fa-volume-high"}" aria-hidden="true"></i>
              </button>`
            : ""
        }
        <span class="cpr-holocall-timer" data-call-timer>${call.status === "connected" ? "00:00" : "HOLO"}</span>
      </div>
      <div class="cpr-holocall-body">
        <div class="cpr-holocall-portrait">
          ${avatar ? `<img src="${escapeHtml(avatar)}" alt="">` : `<i class="fa-solid fa-user-secret"></i>`}
          <div class="cpr-holocall-scanlines" aria-hidden="true"></div>
        </div>
        <div class="cpr-holocall-meta">
          <div class="cpr-holocall-name">${escapeHtml(displayPeer?.name || "Unknown")}</div>
          <div class="cpr-holocall-sub">${escapeHtml(displayPeer?.role || displayPeer?.handle || "")}</div>
          <div class="cpr-holocall-eq" aria-hidden="true">
            <span></span><span></span><span></span><span></span><span></span><span></span><span></span>
          </div>
        </div>
      </div>
      ${
        call.status === "connected"
          ? `
            <div class="cpr-holocall-transcript">
              <div class="cpr-holocall-lines" data-call-lines>
                ${this.lines
                  .map(
                    (l) =>
                      `<div class="cpr-holocall-line"><strong>${escapeHtml(l.senderName)}:</strong> <span>${escapeHtml(l.text)}</span></div>`,
                  )
                  .join("")}
              </div>
              <form class="cpr-holocall-input-form" data-call-line-form>
                <input type="text" name="line" maxlength="260" placeholder="${escapeHtml(t("CPR_AGENT.holocall.linePlaceholder", "Реплика в голо-эфир..."))}" autocomplete="off">
                <button type="submit" aria-label="Send"><i class="fa-solid fa-paper-plane"></i></button>
              </form>
            </div>
          `
          : ""
      }
      <div class="cpr-holocall-actions">
        ${
          call.status === "ringing" && call.direction === "incoming"
            ? `
              <button type="button" class="cpr-holocall-btn is-accept" data-call-accept>
                <i class="fa-solid fa-phone" aria-hidden="true"></i>
                <span>${escapeHtml(t("CPR_AGENT.holocall.accept", "ACCEPT"))}</span>
              </button>
              <button type="button" class="cpr-holocall-btn is-decline" data-call-decline>
                <i class="fa-solid fa-phone-slash" aria-hidden="true"></i>
                <span>${escapeHtml(t("CPR_AGENT.holocall.decline", "DECLINE"))}</span>
              </button>
            `
            : `
              <button type="button" class="cpr-holocall-btn is-decline" data-call-hangup>
                <i class="fa-solid fa-phone-slash" aria-hidden="true"></i>
                <span>${escapeHtml(t("CPR_AGENT.holocall.hangup", "END CALL"))}</span>
              </button>
            `
        }
      </div>
    `;

    this.el.querySelector("[data-call-mute]")?.addEventListener("click", (e) => {
      e.stopPropagation();
      const muted = holoSynth.toggleRingMute();
      const icon = e.currentTarget.querySelector("i");
      if (icon) icon.className = `fa-solid ${muted ? "fa-volume-xmark" : "fa-volume-high"}`;
    });
    this.el.querySelector("[data-call-accept]")?.addEventListener("click", () => {
      respondHoloCall(call.callId, "accept", getActivePersona());
    });
    this.el.querySelector("[data-call-decline]")?.addEventListener("click", () => {
      respondHoloCall(call.callId, "decline", getActivePersona());
    });
    this.el.querySelector("[data-call-hangup]")?.addEventListener("click", () => {
      respondHoloCall(call.callId, "hangup", getActivePersona());
    });
    this.el.querySelector("[data-call-line-form]")?.addEventListener("submit", (e) => {
      e.preventDefault();
      const input = e.currentTarget.querySelector('input[name="line"]');
      const text = input?.value?.trim();
      if (!text) return;
      sendHoloCallLine(call.callId, call.direction==="outgoing" ? call.caller.name : getActivePersona().name, text);
      input.value = "";
    });
    requestAnimationFrame(() => hudNotifications.relayout());
  }

  close() {
    this.#stopTimer();
    holoSynth.stopRingtone();
    this.activeCall = null;
    this.connectedAt = 0;
    this.lines = [];
    this.el?.remove();
    this.el = null;
    requestAnimationFrame(() => hudNotifications.relayout());
  }
}

const holoCallHud = new HoloCallHud();
export default holoCallHud;
