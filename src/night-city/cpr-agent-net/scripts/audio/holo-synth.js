import { citySettings } from "../../../../modules/night-city/registry.js";
/**
 * Cyberpunk 2077 Agent Audio Engine (`cpr-agent-net`):
 * - Plays the bundled authentic Cyberpunk 2077 Holophone MP3 ringtone on BOTH incoming
 *   and outgoing Holo-Calls using Foundry v14's native `game.audio.play()` (with HTML5
 *   Audio fallback & race-safe session guard).
 * - Synthesizes call accept/hangup chimes, live comm blips, Eurobucks transfer loading
 *   ticks & completion chimes, message pings, CitiNet alerts, and N54 breaking news alerts.
 */

import { MODULE_ID, SETTINGS_KEYS } from "../data/constants.js";

const RINGTONE_REL_PATH = `systems/cyberpunk-red-core/night-city/${MODULE_ID}/assets/audio/holocall-ringtone.mp3`;
const RINGTONE_FALLBACK_URL = new URL("../../assets/audio/holocall-ringtone.mp3", import.meta.url).href;

class HoloSynth {
  constructor() {
    this.ctx = null;
    this.ringTimer = null;
    this.ringAudio = null;
    this.foundrySound = null;
    this.ringMuted = false;
    this._ringSession = 0;
    this._ringVolumeScale = 1;
    this._unlockBound = false;
    this.#bindAutoUnlock();
  }

  #bindAutoUnlock() {
    if (this._unlockBound || typeof window === "undefined") return;
    this._unlockBound = true;
    const unlock = () => {
      this.#ensureContext();
      window.removeEventListener("pointerdown", unlock, true);
      window.removeEventListener("keydown", unlock, true);
    };
    window.addEventListener("pointerdown", unlock, { capture: true, passive: true });
    window.addEventListener("keydown", unlock, { capture: true, passive: true });
  }

  preloadRingtone() {
    try {
      if (typeof globalThis.game?.audio?.preload === "function") {
        globalThis.game.audio.preload(RINGTONE_REL_PATH).catch(() => {});
      }
    } catch {
      // ignore outside Foundry
    }
  }

  #getSettings() {
    try {
      const enabled = citySettings.get(MODULE_ID, SETTINGS_KEYS.ENABLE_SOUNDS);
      const volume = Number(
        citySettings.get(MODULE_ID, SETTINGS_KEYS.SOUND_VOLUME) ?? 0.45,
      );
      return {
        enabled: enabled !== false,
        volume: Math.max(0, Math.min(1, Number.isFinite(volume) ? volume : 0.45)),
      };
    } catch {
      return { enabled: true, volume: 0.45 };
    }
  }

  #ensureContext() {
    const AudioCtx = globalThis.AudioContext || globalThis.webkitAudioContext;
    if (!AudioCtx) return null;
    try {
      if (!this.ctx) {
        this.ctx = new AudioCtx();
      }
      if (this.ctx.state === "suspended") {
        this.ctx.resume().catch(() => {});
      }
      return this.ctx;
    } catch {
      return null;
    }
  }

  #beep({ freq = 880, endFreq = null, duration = 0.12, type = "sine", delay = 0, gainMul = 1 }) {
    const { enabled, volume } = this.#getSettings();
    if (!enabled || volume <= 0.01) return;
    const ctx = this.#ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (endFreq !== null) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), now + duration);
    }

    const peak = Math.max(0.001, volume * 0.24 * gainMul);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(peak, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.025);
  }

  playMessage() {
    this.#beep({ freq: 720, endFreq: 980, duration: 0.08, type: "triangle", delay: 0, gainMul: 0.85 });
    this.#beep({ freq: 1180, endFreq: 1320, duration: 0.09, type: "sine", delay: 0.07, gainMul: 0.7 });
  }

  playCitiNetPing() {
    this.#beep({ freq: 640, endFreq: 860, duration: 0.07, type: "sine", delay: 0, gainMul: 0.9 });
    this.#beep({ freq: 960, endFreq: 1440, duration: 0.11, type: "triangle", delay: 0.08, gainMul: 0.95 });
    this.#beep({ freq: 1440, endFreq: 1280, duration: 0.09, type: "sine", delay: 0.19, gainMul: 0.65 });
  }

  playTransferStart() {
    this.#beep({ freq: 420, endFreq: 680, duration: 0.11, type: "triangle", delay: 0, gainMul: 0.75 });
    this.#beep({ freq: 680, endFreq: 920, duration: 0.09, type: "sine", delay: 0.08, gainMul: 0.65 });
  }

  playTransferTick(progress = 0.5) {
    const f = 560 + Math.round(Math.max(0, Math.min(1, progress)) * 680);
    this.#beep({ freq: f, endFreq: f + 60, duration: 0.045, type: "triangle", delay: 0, gainMul: 0.42 });
  }

  playEbTransfer() {
    this.#beep({ freq: 880, duration: 0.07, type: "triangle", delay: 0, gainMul: 0.9 });
    this.#beep({ freq: 1175, duration: 0.08, type: "triangle", delay: 0.075, gainMul: 0.95 });
    this.#beep({ freq: 1760, duration: 0.18, type: "sine", delay: 0.15, gainMul: 1.05 });
    this.#beep({ freq: 2349, duration: 0.14, type: "sine", delay: 0.22, gainMul: 0.55 });
  }

  playErrorTone() {
    this.#beep({ freq: 310, endFreq: 210, duration: 0.14, type: "sawtooth", delay: 0, gainMul: 0.65 });
    this.#beep({ freq: 220, endFreq: 140, duration: 0.2, type: "sawtooth", delay: 0.15, gainMul: 0.6 });
  }

  playBreakingNews() {
    this.#beep({ freq: 520, endFreq: 480, duration: 0.11, type: "sawtooth", delay: 0, gainMul: 0.65 });
    this.#beep({ freq: 780, endFreq: 740, duration: 0.11, type: "sawtooth", delay: 0.13, gainMul: 0.7 });
    this.#beep({ freq: 1040, endFreq: 960, duration: 0.22, type: "triangle", delay: 0.26, gainMul: 0.9 });
  }

  playCallPulse() {
    if (this.ringMuted) return;
    // Last-resort Web Audio fallback if MP3 playback fails completely
    this.#beep({ freq: 560, endFreq: 840, duration: 0.13, type: "sawtooth", delay: 0, gainMul: 0.52 });
    this.#beep({ freq: 840, endFreq: 1140, duration: 0.15, type: "triangle", delay: 0.13, gainMul: 0.75 });
    this.#beep({ freq: 560, endFreq: 840, duration: 0.13, type: "sawtooth", delay: 0.42, gainMul: 0.52 });
    this.#beep({ freq: 1140, endFreq: 680, duration: 0.22, type: "triangle", delay: 0.55, gainMul: 0.78 });
  }

  playCommBlip() {
    this.#beep({ freq: 1080, endFreq: 1360, duration: 0.055, type: "sine", delay: 0, gainMul: 0.45 });
  }

  /**
   * Play the authentic Cyberpunk 2077 Holophone MP3 ringtone (used for BOTH incoming and outgoing calls).
   */
  startRingtone({ volumeScale = 1 } = {}) {
    this.stopRingtone();
    this.ringMuted = false;
    this._ringVolumeScale = Math.max(0.1, Math.min(1, Number(volumeScale) || 1));

    const { enabled, volume } = this.#getSettings();
    if (!enabled || volume <= 0.01) return;

    const targetVol = Math.max(0.01, Math.min(1, volume * this._ringVolumeScale));
    const session = ++this._ringSession;

    // 1. Primary: Foundry VTT v14 native `game.audio.play()` on the interface channel
    if (typeof globalThis.game?.audio?.play === "function") {
      globalThis.game.audio
        .play(RINGTONE_REL_PATH, {
          volume: targetVol,
          loop: true,
          context: globalThis.game.audio.interface,
        })
        .then((sound) => {
          if (!sound) return;
          if (session !== this._ringSession) {
            try {
              sound.stop();
            } catch {
              // ignore
            }
            return;
          }
          this.foundrySound = sound;
          if (this.ringMuted) {
            try {
              sound.volume = 0;
            } catch {
              // ignore
            }
          }
        })
        .catch((err) => {
          console.warn(`[${MODULE_ID}] Foundry audio ringtone fallback:`, err);
          if (session === this._ringSession) {
            this.#startHtmlAudioRingtone(targetVol, session);
          }
        });
      return;
    }

    // 2. Fallback: direct HTML5 Audio element
    this.#startHtmlAudioRingtone(targetVol, session);
  }

  #startHtmlAudioRingtone(targetVol, session) {
    if (typeof Audio !== "undefined") {
      try {
        const audio = new Audio(RINGTONE_FALLBACK_URL);
        audio.loop = true;
        audio.volume = targetVol;
        this.ringAudio = audio;
        const p = audio.play();
        if (p && typeof p.catch === "function") {
          p.catch((err) => {
            console.warn(`[${MODULE_ID}] HTML5 ringtone playback blocked:`, err);
            if (session === this._ringSession && this.ringAudio === audio) {
              this.ringAudio = null;
              this.#startSynthRingFallback();
            }
          });
        }
        return;
      } catch {
        this.ringAudio = null;
      }
    }
    if (session === this._ringSession) {
      this.#startSynthRingFallback();
    }
  }

  #startSynthRingFallback() {
    this.playCallPulse();
    this.ringTimer = setInterval(() => this.playCallPulse(), 2100);
  }

  startDialTone() {
    // Play the same authentic Cyberpunk 2077 ringtone on outgoing calls (slightly softer)
    this.startRingtone({ volumeScale: 0.85 });
  }

  syncVolume(volume) {
    const clean = Math.max(0, Math.min(1, (Number(volume) || 0) * this._ringVolumeScale));
    if (this.foundrySound && !this.ringMuted) {
      try {
        this.foundrySound.volume = clean;
      } catch {
        // ignore
      }
    }
    if (this.ringAudio) {
      this.ringAudio.volume = clean;
    }
  }

  toggleRingMute() {
    this.ringMuted = !this.ringMuted;
    const { volume } = this.#getSettings();
    const targetVol = this.ringMuted ? 0 : Math.max(0, Math.min(1, volume * this._ringVolumeScale));
    if (this.foundrySound) {
      try {
        this.foundrySound.volume = targetVol;
      } catch {
        // ignore
      }
    }
    if (this.ringAudio) {
      this.ringAudio.muted = this.ringMuted;
    }
    return this.ringMuted;
  }

  stopRingtone() {
    this._ringSession += 1;
    this.ringMuted = false;
    if (this.foundrySound) {
      try {
        this.foundrySound.stop();
      } catch {
        // ignore
      }
      this.foundrySound = null;
    }
    if (this.ringAudio) {
      try {
        this.ringAudio.pause();
        this.ringAudio.currentTime = 0;
      } catch {
        // ignore
      }
      this.ringAudio = null;
    }
    if (this.ringTimer) {
      clearInterval(this.ringTimer);
      this.ringTimer = null;
    }
  }

  playCallAccept() {
    this.stopRingtone();
    // Clean, subtle Cyberpunk neural-link connect chime
    this.#beep({ freq: 587, endFreq: 880, duration: 0.085, type: "sine", delay: 0, gainMul: 0.72 });
    this.#beep({ freq: 1175, endFreq: 1318, duration: 0.11, type: "sine", delay: 0.07, gainMul: 0.6 });
  }

  playCallHangup() {
    this.stopRingtone();
    // Sleek, muted digital link-drop click & soft low sine fade (no harsh buzzer)
    this.#beep({ freq: 520, endFreq: 392, duration: 0.075, type: "sine", delay: 0, gainMul: 0.55 });
    this.#beep({ freq: 330, endFreq: 247, duration: 0.11, type: "sine", delay: 0.07, gainMul: 0.45 });
  }
}

const holoSynth = new HoloSynth();
export default holoSynth;
