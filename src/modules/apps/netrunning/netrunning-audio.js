import { Soundscape } from "./net-sound.js";

/**
 * Procedural WebAudio synthesizer for CYBERDECK OS // RED_DUEL 2D.
 * Zero external asset dependencies; gracefully degrades in muted or headless contexts.
 */
export default class NetrunningAudioSynth {
  constructor({ enabled = true } = {}) {
    this._enabled = enabled;
    this.ctx = null;
    this.mix = { effects: 75, ambience: 55 };
    this.onVisibility = () => {
      if (document.hidden) this.space?.silence();
      else if (this.inside) this.network(true, this.danger);
    };
  }
  get enabled() {
    return this._enabled;
  }
  set enabled(value) {
    this._enabled = value;
    if (!value) this.space?.silence();
    else if (this.inside) this.network(true, this.danger);
  }
  levels({ effects, ambience } = {}) {
    const percent = (n, fallback) =>
      Number.isFinite(n) ? Math.min(100, Math.max(0, n)) : fallback;
    this.mix = {
      effects: percent(effects, 75),
      ambience: percent(ambience, 55),
    };
    this.space?.mix(this.mix.effects, this.mix.ambience);
  }
  // An unavailable or locked output must never interrupt a NET action.
  sound() {
    if (!this.enabled || globalThis.document?.hidden) return null;
    try {
      const ctx = this._ensureContext();
      if (!ctx) return null;
      if (!this.space) {
        this.space = new Soundscape(ctx);
        this.levels(this.mix);
        globalThis.document?.addEventListener(
          "visibilitychange",
          this.onVisibility,
        );
      }
      return this.space;
    } catch {
      return null;
    }
  }
  network(active, danger = false) {
    this.inside = active;
    this.danger = danger;
    if (active) this.sound()?.ambient(true, danger);
    else this.space?.ambient(false);
  }
  leaveNetwork() {
    this.inside = false;
    this.space?.silence();
  }
  walk(path) {
    return this.sound()?.walk(path);
  }
  strike(event, seconds, delay) {
    return this.sound()?.strike(event, seconds, delay);
  }
  cue(key, program, off) {
    return this.sound()?.action(key, program, off);
  }

  _ensureContext() {
    if (!this.enabled) return null;
    const AudioCtx = globalThis.AudioContext || globalThis.webkitAudioContext;
    if (!AudioCtx) return null;
    if (!this.ctx) {
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === "suspended") {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  tone(freq, type, dur, vol = 0.06, slideTo = null) {
    if (!this.enabled) return;
    try {
      const ctx = this._ensureContext();
      if (!ctx) return;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, ctx.currentTime);
      if (slideTo) {
        osc.frequency.exponentialRampToValueAtTime(
          Math.max(10, slideTo),
          ctx.currentTime + dur,
        );
      }
      gain.gain.setValueAtTime(vol, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + dur);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + dur);
    } catch {
      // Ignore WebAudio policy restrictions before first gesture.
    }
  }

  click() {
    this.tone(920, "square", 0.03, 0.025, 580);
  }

  laser() {
    this.tone(740, "sawtooth", 0.14, 0.06, 220);
  }

  shatter() {
    this.tone(1200, "triangle", 0.07, 0.07, 420);
    setTimeout(() => this.tone(1650, "sine", 0.12, 0.06, 600), 50);
    setTimeout(() => this.tone(980, "square", 0.09, 0.04, 300), 95);
  }

  connect() {
    this.tone(300, "sine", 0.08, 0.06, 620);
    setTimeout(() => this.tone(620, "triangle", 0.12, 0.06, 980), 75);
  }

  quickhack() {
    this.tone(140, "sawtooth", 0.28, 0.09, 45);
    setTimeout(() => this.tone(520, "square", 0.12, 0.05, 1180), 50);
  }

  siren() {
    this.tone(210, "sawtooth", 0.22, 0.09, 95);
    setTimeout(() => this.tone(130, "square", 0.26, 0.09, 55), 115);
  }

  destroy() {
    this.leaveNetwork();
    this._enabled = false;
    globalThis.document?.removeEventListener(
      "visibilitychange",
      this.onVisibility,
    );
    this.space = null;
    if (this.ctx && typeof this.ctx.close === "function") {
      this.ctx.close().catch(() => {});
    }
    this.ctx = null;
  }
}
