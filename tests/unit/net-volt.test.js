import { afterEach, describe, expect, it, vi } from "vitest";
import { UI_CUES } from "../../src/modules/hooks/foundry/ui/interface-sounds.js";
import {
  action,
  combat,
  passage,
} from "../../src/modules/apps/netrunning/net-volt.js";

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.resetModules();
});

function checkClips(clips) {
  expect(clips.length).toBeGreaterThan(0);
  for (const { cue, at, gain, rate, pan } of clips) {
    expect(Object.hasOwn(UI_CUES, cue)).toBe(true);
    expect([at, gain, rate, pan].every(Number.isFinite)).toBe(true);
    expect(at).toBeGreaterThanOrEqual(0);
    expect(Math.abs(pan)).toBeLessThanOrEqual(1);
    expect(gain).toBeGreaterThan(0);
    expect(gain).toBeLessThanOrEqual(1);
    expect(rate).toBeGreaterThan(0);
  }
  return JSON.stringify(clips);
}

describe("VOLT in the cyberdeck", () => {
  it("uses the interface bank for all NET actions and separates results", () => {
    const keys = [
      "tap",
      "tab",
      "press",
      "enable",
      "disable",
      "theme",
      "open",
      "pick",
      "connect",
      "exit",
      "scan",
      "cloak",
      "read",
      "copy",
      "control",
      "breach",
      "password",
      "virus",
      "use",
      "move",
      "slide",
      "shot",
      "zap",
      "blade",
      "destroy",
      "alert",
      "miss",
      "quickhack",
    ];
    for (const key of keys) checkClips(action(key));
    expect(action("pick")).toEqual(action("tap"));
    expect(action("quickhack")).not.toEqual(action("miss"));
    expect(action("breach")).not.toEqual(action("miss"));
    for (const rule of [
      "speed",
      "cloak",
      "scan",
      "worm",
      "armor",
      "shield",
      "flak",
      "custom",
    ]) {
      for (const off of [true, false]) {
        const clips = action("program", { rule }, off);
        checkClips(clips);
        expect(clips[0].cue).toBe(off ? "disable" : "enable");
      }
    }
  });

  it("keeps door and impact markers synchronized and skips the result of an unconfirmed roll", () => {
    const path = { turnIn: 184, stride: 2100, slide: true };
    const walk = passage(path);
    checkClips(walk);
    expect(walk.map((c) => c.at)).toEqual(
      [0.11, 0.55, 0.84].map((t) => 184 + t * 2100),
    );
    const attack = { phase: "attack", hit: true };
    expect(combat(attack)).toHaveLength(1);
    const results = [
      { hit: false },
      { blocked: true },
      { remaining: 0 },
      { remaining: 3 },
    ].map((outcome) => {
      const clips = combat({ ...attack, ...outcome }, 914);
      expect(clips[1].at).toBe(914);
      return checkClips(clips);
    });
    expect(new Set(results).size).toBe(4);
  });

  it("shares the exact decoded UI samples and drops stale or cancelled clips", async () => {
    const clock = vi.spyOn(performance, "now").mockReturnValue(0);
    const start = vi.fn();
    const source = { start, playbackRate: {}, connect: vi.fn() };
    const ctx = {
      createBufferSource: vi.fn(() => source),
      createGain: () => ({ gain: {}, connect: vi.fn() }),
      decodeAudioData: vi.fn(async () => ({})),
    };
    vi.stubGlobal("game", {
      audio: { interface: ctx, unlock: Promise.resolve() },
    });
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => ({
        ok: true,
        arrayBuffer: async () => new ArrayBuffer(8),
      })),
    );
    const { loadInterfaceBank } =
      await import("../../src/modules/hooks/foundry/ui/interface-sounds.js");
    const { playClips } =
      await import("../../src/modules/apps/netrunning/net-volt.js");
    const group = { closed: false, track: vi.fn(), bus: {} };
    const pending = playClips(ctx, group, action("tap"), 0);
    clock.mockReturnValue(160);
    await pending;
    const cancelled = playClips(ctx, group, action("scan"), 1);
    group.closed = true;
    await cancelled;
    expect(ctx.createBufferSource).not.toHaveBeenCalled();
    group.closed = false;
    await playClips(ctx, group, action("tab"), 2);
    expect(group.track).toHaveBeenCalledWith(source);
    expect(source.buffer).toBe(await loadInterfaceBank());
    expect(start).toHaveBeenCalledWith(2, 0.36, 0.465);
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(ctx.decodeAudioData).toHaveBeenCalledTimes(1);
  });
});
