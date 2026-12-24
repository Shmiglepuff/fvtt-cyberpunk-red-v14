import { approach, impact, corridor, action } from "./net-score.js";

const connect = (a, b) => {
  a.connect(b);
  return a;
};
const fade = (param, value, time, speed = 0.04) => {
  param.cancelScheduledValues(time);
  param.setTargetAtTime(value, time, speed);
};

// Own every scheduled source, including ones whose attack is still in the
// future. Cancelling a skipped animation releases the entire group together.
function channel(ctx, output) {
  const bus = connect(ctx.createGain(), output);
  const sources = new Set();
  let closed = false;
  return {
    bus,
    track(source) {
      sources.add(source);
      source.onended = () => {
        sources.delete(source);
        if (!sources.size) bus.disconnect();
      };
      return source;
    },
    stop(time, release = 0.024) {
      if (closed) return;
      closed = true;
      fade(bus.gain, 0, time, release / 4);
      for (const s of sources) s.stop(time + release);
    },
  };
}
function noiseBuffer(ctx) {
  const data = ctx.createBuffer(1, ctx.sampleRate * 3, ctx.sampleRate);
  const samples = data.getChannelData(0);
  let seed = 0x47af;
  for (let i = 0; i < samples.length; i++) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    samples[i] = seed / 2147483648 - 1;
  }
  return data;
}
// Sparse glass harmonics run on a different period from the air and bass.
// Render only the audible windows once. No interval needs to survive a tab switch.
function glassBuffer(ctx) {
  const rate = 12000;
  const sound = ctx.createBuffer(2, rate * 29, rate);
  const notes = [
    [0.57, 329.63],
    [1.2, 493.88],
    [3.3, 440],
    [6.58, 220],
    [9.1, 261.63],
    [10.49, 329.63],
    [14.12, 493.88],
    [16.4, 440],
    [19.9, 220],
    [21.12, 329.63],
    [24.76, 246.94],
  ];
  for (const [index, [at, hz]] of notes.entries()) {
    const ch = sound.getChannelData(index % 2);
    const echo = sound.getChannelData(1 - (index % 2));
    const offset = Math.floor(at * rate);
    for (let i = 0; i < rate * 3.4; i++) {
      const time = i / rate,
        angle = time * hz * 2 * Math.PI;
      const envelope =
        (1 - Math.exp(-time * 12)) * Math.exp(-time * 1.55) * (1 - time / 3.4);
      const note =
        envelope *
        (Math.sin(angle) +
          0.35 * Math.sin(2.007 * angle) +
          0.13 * Math.sin(3.017 * angle));
      ch[offset + i] += 0.041 * note;
      echo[offset + i + 2376] += 0.024 * note;
    }
  }
  return sound;
}
export class Soundscape {
  constructor(ctx, clock = () => ctx.currentTime) {
    this.ctx = ctx;
    this.clock = clock;
    this.noise = noiseBuffer(ctx);
    this.master = connect(ctx.createDynamicsCompressor(), ctx.destination);
    this.master.threshold.value = -14;
    this.master.knee.value = 9;
    this.master.ratio.value = 5;
    this.master.attack.value = 0.003;
    this.master.release.value = 0.24;
    this.effects = connect(ctx.createGain(), this.master);
    this.room = connect(ctx.createGain(), this.master);
    this.danger = false;
    this.bed = null;
    this.active = new Set();
    this.effects.gain.value = 0.75;
    this.room.gain.value = 0.55;
  }
  mix(effects, room) {
    const t = this.clock();
    fade(this.effects.gain, effects / 100, t);
    fade(this.room.gain, room / 100, t);
  }
  group() {
    const g = channel(this.ctx, this.effects);
    this.active.add(g);
    return g;
  }
  // A filtered stereo tail under the dry transients. Feed forward only, so
  // switching views can silence every tap without waiting for a feedback loop.
  play(notes, at = this.clock(), done) {
    const c = this.ctx,
      group = this.group();
    const send = connect(c.createBiquadFilter(), group.bus);
    send.type = "lowpass";
    send.frequency.value = 2400;
    const mix = connect(c.createGain(), group.bus);
    for (const [delay, pan, gain] of [
      [0.119, -0.66, 0.155],
      [0.257, 0.71, 0.092],
      [0.443, -0.21, 0.056],
    ]) {
      const p = connect(c.createStereoPanner(), send);
      p.pan.value = pan;
      const level = connect(c.createGain(), p);
      level.gain.value = gain;
      const d = connect(c.createDelay(1), level);
      d.delayTime.value = delay;
      mix.connect(d);
    }
    let end = at;
    for (const n of notes) {
      const t = at + n.at,
        until = t + n.length;
      end = Math.max(end, until);
      const stereo = connect(c.createStereoPanner(), mix);
      stereo.pan.value = n.pan;
      const envNode = connect(c.createGain(), stereo),
        env = envNode.gain;
      const peak = t + Math.min(n.length * 0.86, n.attack);
      env.setValueAtTime(0, t);
      env.linearRampToValueAtTime(n.volume, peak);
      env.exponentialRampToValueAtTime(0.0001, until);
      let source, pitch;
      if (n.wave === "noise") {
        source = group.track(c.createBufferSource());
        source.buffer = this.noise;
        source.loop = true;
        const filter = c.createBiquadFilter();
        filter.type = "bandpass";
        filter.Q.value = 0.74;
        source.connect(filter);
        filter.connect(envNode);
        pitch = filter.frequency;
      } else {
        source = group.track(c.createOscillator());
        source.type = n.wave === "growl" ? "sawtooth" : n.wave;
        pitch = source.frequency;
        if (n.wave === "growl") {
          const lp = connect(c.createBiquadFilter(), envNode);
          lp.frequency.value = Math.min(3700, n.from * 5 + 350);
          lp.Q.value = 1.6;
          source.connect(lp);
          const depth = connect(c.createGain(), pitch);
          depth.gain.value = n.from * 0.24;
          const mod = group.track(connect(c.createOscillator(), depth));
          mod.frequency.value = n.mod || 32;
          mod.start(t);
          mod.stop(until);
        } else source.connect(envNode);
      }
      pitch.setValueAtTime(n.from, t);
      pitch.exponentialRampToValueAtTime(n.to, until);
      if (n.wave === "noise")
        source.start(t, (n.at * 13.7 + n.from * 0.001 + 1 + n.pan) % 2.9);
      else source.start(t);
      source.stop(until + 0.006);
    }
    // The silent source keeps the delay taps alive until the last echo.
    const sentinel = group.track(c.createConstantSource());
    sentinel.offset.value = 0;
    sentinel.connect(mix);
    const finish = sentinel.onended;
    sentinel.onended = () => {
      finish();
      this.active.delete(group);
      done?.();
    };
    sentinel.start(at);
    sentinel.stop(end + 0.46);
    return () => group.stop(this.clock());
  }

  ambient(active, danger = false) {
    const c = this.ctx,
      now = this.clock();
    if (!active) {
      this.bed?.stop(now, 0.38);
      this.bed = null;
      return;
    }
    if (!this.bed) {
      const g = channel(c, this.room);
      this.bed = g;
      g.bus.gain.value = 0;
      g.bus.gain.setTargetAtTime(1, now, 0.45);
      const lfo = (param, rate, depth) => {
        const amount = connect(c.createGain(), param);
        amount.gain.value = depth;
        const osc = g.track(connect(c.createOscillator(), amount));
        osc.frequency.value = rate;
        osc.start(now);
      };
      const layer = (hz, gain, pan, rate, output = g.bus) => {
        const p = connect(c.createStereoPanner(), output);
        p.pan.value = pan;
        const swell = connect(c.createGain(), p);
        swell.gain.value = gain;
        lfo(swell.gain, rate, gain * 0.57);
        const osc = g.track(connect(c.createOscillator(), swell));
        osc.frequency.value = hz;
        lfo(osc.detune, 0.056 + rate * 0.24, 3.8);
        osc.start(now);
      };
      // Slow beating fifths, suspended high partials and independently drifting
      // air bands avoid a short identifiable loop, even under a long GM turn.
      const glass = g.track(connect(c.createBufferSource(), g.bus));
      this.glass ??= glassBuffer(c);
      glass.buffer = this.glass;
      glass.loop = true;
      glass.start(now);
      layer(55, 0.062, 0, 0.071);
      layer(82.407, 0.044, 0.28, 0.093);
      layer(109.79, 0.036, -0.61, 0.043);
      layer(110.2, 0.032, 0.64, 0.082);
      layer(164.8, 0.021, -0.45, 0.052);
      layer(246.94, 0.014, 0.39, 0.066);
      layer(329.9, 0.009, 0.72, 0.127);
      layer(440.55, 0.006, -0.78, 0.106);
      for (const side of [-1, 1]) {
        const p = connect(c.createStereoPanner(), g.bus);
        p.pan.value = side * 0.57;
        const level = connect(c.createGain(), p);
        level.gain.value = 0.066;
        const wind = connect(c.createBiquadFilter(), level);
        wind.type = "bandpass";
        wind.frequency.value = 480 + side * 112;
        wind.Q.value = 0.92;
        lfo(wind.frequency, 0.066 + side * 0.019, 230);
        const source = g.track(connect(c.createBufferSource(), wind));
        source.buffer = this.noise;
        source.loop = true;
        source.playbackRate.value = 0.79 + side * 0.137;
        source.start(now, 1 + side * 0.76);
      }
      this.threat = connect(c.createGain(), g.bus);
      this.threat.gain.value = 0;
      layer(58.27, 0.048, -0.31, 1.24, this.threat);
      layer(116.54, 0.032, 0.43, 1.24, this.threat);
      layer(233.08, 0.014, -0.32, 0.62, this.threat);
      this.danger = false;
    }
    if (this.danger !== danger) {
      this.danger = danger;
      fade(this.threat.gain, danger ? 1 : 0, now, 0.36);
    }
  }
  launch(event, done) {
    return this.play(approach(event, 1.86), this.clock(), done);
  }
  action(key, program, off) {
    return this.play(action(key, program, off));
  }
  walk(path) {
    return this.play(corridor(path));
  }
  strike(event, seconds, delay = 0) {
    const start = this.clock() + delay;
    const hitAt = seconds * 0.457;
    const voices = [
      ...approach(event, seconds),
      ...impact(event).map((n) => ({ ...n, at: n.at + hitAt })),
    ];
    return this.play(voices, start);
  }
  silence() {
    this.bed?.stop(this.clock());
    this.bed = null;
    for (const g of this.active) g.stop(this.clock());
  }
}
