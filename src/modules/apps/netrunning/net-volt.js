import {
  UI_CUES,
  interfaceRate,
  loadInterfaceBank,
} from "../../hooks/foundry/ui/interface-sounds.js";

// Milliseconds relative to the action, in the same units as UI_CUES.
// Keep a single recognisable dry attack. Quieter side taps carry the result.
const clip = (cue, at = 0, gain = 1, rate = 1, pan = 0) => ({
  cue,
  at,
  gain,
  rate,
  pan,
});
const actions = {
  pick: [clip("tap")],
  connect: [clip("open", 0, 0.93), clip("enable", 533, 0.82, 1.07)],
  exit: [clip("close", 0, 0.84), clip("disable", 330, 0.8)],
  scan: [
    clip("close", 0, 0.72, 1.16),
    clip("tap", 100, 0.67, 1.08, -0.5),
    clip("tap-alt", 187, 0.69, 1.15, 0.5),
    clip("enable", 349, 0.85, 1.09),
  ],
  cloak: [clip("close", 0, 0.6, 0.86)],
  read: [clip("tap-alt"), clip("enable", 64, 0.72)],
  copy: [
    clip("tap", 0, 1, 1, -0.38),
    clip("tap-alt", 58, 1, 1, 0.38),
    clip("press", 123, 0.67),
  ],
  control: [clip("press"), clip("tab", 52, 0.76, 1.08)],
  breach: [clip("theme", 0, 0.85, 1.12), clip("press", 302, 0.78, 1.08)],
  password: [clip("press", 0, 0.91), clip("enable", 91, 1, 1.08)],
  virus: [
    clip("tab-alt", 0, 0.8, 0.83),
    clip("close", 153, 0.58, 1.15),
    clip("disable", 414, 0.91),
  ],
  use: [clip("press")],
  quickhack: [
    clip("press", 0, 0.9),
    clip("tab-alt", 48, 0.88, 1.18),
    clip("enable", 235, 1, 1.11),
  ],
  miss: [clip("disable", 0, 1, 0.9), clip("disable", 95, 0.67, 0.82)],
  alert: [
    clip("press", 0, 1, 0.8),
    clip("disable", 107, 1, 0.78),
    clip("tab-alt", 175, 0.78, 0.84),
  ],
  move: [clip("tab", 0, 0.75)],
  slide: [clip("tab-alt", 0, 0.72, 1.14)],
  shot: [clip("press", 0, 1, 0.73), clip("disable", 41, 0.73, 0.89)],
  zap: [clip("tab", 0, 0.78, 1.21)],
  blade: [clip("close", 0, 0.7, 1.25), clip("press", 90, 0.78)],
  destroy: [
    clip("open", 0, 0.8, 1.19),
    clip("disable", 120, 0.8, 0.88),
    clip("tap-alt", 233, 0.78),
  ],
};

const programs = {
  speed: clip("tap-alt", 42, 0.9, 1.16),
  scan: clip("close", 56, 0.48, 1.25),
  cloak: clip("close", 45, 0.46, 0.91),
  worm: clip("tab-alt", 64, 0.53, 1.13),
  armor: clip("press", 51, 0.77, 0.82),
  shield: clip("tab", 70, 0.56, 0.91),
  flak: clip("disable", 62, 0.69, 1.15),
};
export function action(key, program, off = false) {
  if (key === "program") {
    const layer = Object.hasOwn(programs, program?.rule)
      ? programs[program.rule]
      : clip("tap", 61, 0.78);
    return [clip(off ? "disable" : "enable"), layer];
  }
  if (Object.hasOwn(actions, key)) return actions[key];
  return [clip(Object.hasOwn(UI_CUES, key) ? key : "tap")];
}

export function passage({ turnIn, stride, slide }) {
  return [
    clip(
      slide ? "tab-alt" : "tab",
      turnIn + stride * 0.11,
      0.56,
      slide ? 1.13 : 1,
    ),
    clip("close", turnIn + stride * 0.55, 0.43, 1.08),
    clip("enable", turnIn + stride * 0.84, 0.73),
  ];
}

export function combat(event, hitAt) {
  const outgoing = event.phase === "attack";
  const start = outgoing
    ? clip("tab", 0, 0.67, 1.09)
    : clip("tab-alt", 0, 0.63, 0.83);
  if (hitAt === undefined) return [start]; // Unconfirmed roll from the sheet.
  if (!event.hit || event.idle) return [start, clip("disable", hitAt, 0.9)];
  if (event.blocked)
    return [start, clip("press", hitAt, 1, 0.94), clip("tap", hitAt + 70)];
  if (event.remaining === 0 || event.destroyed) {
    return [start, ...actions.destroy.map((c) => ({ ...c, at: c.at + hitAt }))];
  }
  return [
    start,
    clip("press", hitAt, 1, outgoing ? 1.06 : 0.78),
    clip(outgoing ? "enable" : "disable", hitAt + 71, 0.83),
  ];
}

// One decode shared with regular UI. Never queue a late gesture while waiting
// for a slow client, or resurrect an animation that has already been skipped.
export async function playClips(ctx, group, clips, start) {
  const requested = performance.now();
  const buffer = await loadInterfaceBank();
  if (!buffer || group.closed || performance.now() - requested > 100) return;
  const rate = interfaceRate(
    globalThis.document?.documentElement?.dataset.cprTheme,
  );
  for (const c of clips) {
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.playbackRate.value = rate * c.rate;
    const gain = ctx.createGain();
    gain.gain.value = c.gain;
    source.connect(gain);
    if (c.pan) {
      const pan = ctx.createStereoPanner();
      pan.pan.value = c.pan;
      gain.connect(pan);
      pan.connect(group.bus);
    } else gain.connect(group.bus);
    const [offset, length] = UI_CUES[c.cue];
    source.start(start + c.at / 1000, offset / 1000, length / 1000);
    group.track(source);
  }
}
