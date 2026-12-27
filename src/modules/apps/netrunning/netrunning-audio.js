import { Soundscape } from "./net-sound.js";
import { interfaceVolume } from "../../hooks/foundry/ui/interface-sounds.js";

// A deck owns its mix and voices, never Foundry's shared interface context.
export default class NetrunningAudioSynth {
  constructor({ enabled = true } = {}) {
    this._enabled = enabled;
    this.ctx = null;
    this.onVolume = (level) => {
      if (this.space) {
        this.space.output.gain.value = level;
        if (!level) this.space.silence();
      }
      if (level && this.inside) this.network(true, this.danger);
    };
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
      const audio = globalThis.game?.audio;
      const ctx = audio?.interface;
      if (!ctx?.gainNode || audio.locked || ctx.state === "closed") return null;
      const level = interfaceVolume();
      if (!this.volumeHook)
        this.volumeHook = Hooks.on("cprInterfaceVolume", this.onVolume);
      if (!level) return null;
      if (ctx.state === "suspended") ctx.resume().catch(() => {});
      if (ctx !== this.ctx) {
        this.space?.destroy();
        this.space = null;
        this.ctx = ctx;
      }
      if (!this.space) {
        this.space = new Soundscape(ctx);
        this.space.output.gain.value = level;
        this.space.mix(this.mix.effects, this.mix.ambience);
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

  destroy() {
    this.inside = false;
    this._enabled = false;
    if (this.volumeHook) Hooks.off("cprInterfaceVolume", this.volumeHook);
    this.volumeHook = null;
    globalThis.document?.removeEventListener(
      "visibilitychange",
      this.onVisibility,
    );
    this.space?.destroy();
    this.space = null;
    this.ctx = null;
  }
}
