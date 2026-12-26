import fs from "node:fs";
import { afterEach, describe, expect, it, vi } from "vitest";
import { UI_CUES } from "../../src/modules/hooks/foundry/ui/interface-sounds.js";

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.resetModules();
});

async function player() {
  const sources = [];
  const gainNode = { gain: { value: 1 } };
  const ctx = {
    currentTime: 0,
    state: "running",
    gainNode,
    decodeAudioData: vi.fn(async () => ({})),
    createBufferSource() {
      const source = {
        playbackRate: {},
        connect: vi.fn(),
        start: vi.fn(),
        stop: vi.fn(),
        disconnect: vi.fn(),
      };
      sources.push(source);
      return source;
    },
    createGain: () => ({
      gain: { setValueAtTime: vi.fn(), linearRampToValueAtTime: vi.fn() },
      connect: vi.fn(),
      disconnect: vi.fn(),
    }),
  };
  vi.stubGlobal("game", {
    system: { id: "cyberpunk-red-core" },
    settings: { get: vi.fn(() => 55) },
    audio: { unlock: Promise.resolve(), interface: ctx },
  });
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => ({
      ok: true,
      arrayBuffer: async () => new ArrayBuffer(8),
    })),
  );
  const clock = vi.spyOn(performance, "now").mockReturnValue(0);
  const { playInterfaceCue } =
    await import("../../src/modules/hooks/foundry/ui/interface-sounds.js");
  return { play: playInterfaceCue, ctx, sources, clock };
}

describe("Local interface audio", () => {
  it("ships a single VOLT bank with eleven separate cues", () => {
    const file = fs.readFileSync("src/sounds/ui-stereo.ogg");
    expect(file.toString("ascii", 0, 4)).toBe("OggS");
    const header = file.indexOf("vorbis");
    expect(header).toBeGreaterThan(0);
    expect(file[header + 10]).toBe(2);
    const rate = file.readUInt32LE(header + 11);
    expect(rate).toBe(48000);
    // The last page granule is the exact number of PCM frames.
    const last = file.lastIndexOf("OggS");
    const frames = file.readBigUInt64LE(last + 6);
    const durationMs = (Number(frames) * 1000) / rate;
    expect(durationMs).toBe(4860);
    let end = 0;
    expect(Object.keys(UI_CUES)).toHaveLength(11);
    for (const [offset, duration] of Object.values(UI_CUES)) {
      expect(offset).toBeGreaterThan(end);
      expect(duration).toBeGreaterThan(0);
      end = offset + duration;
    }
    expect(end).toBeLessThan(durationMs);
  });

  it("plays the same VOLT cue across themes and reads only the client volume", async () => {
    const { play, sources, clock } = await player();
    game.settings.get.mockReturnValue(35);
    await play("open", "nightcity");
    clock.mockReturnValue(210);
    await play("open", "silverhand");
    expect(sources).toHaveLength(2);
    for (const source of sources) {
      expect(source.start).toHaveBeenCalledWith(0, 1.81, 0.98);
      const gain = source.connect.mock.calls[0][0];
      expect(gain.gain.setValueAtTime).toHaveBeenCalledWith(0.35, 0);
    }
    for (const [, key] of game.settings.get.mock.calls)
      expect(key).toBe("interfaceSoundVolume");
  });

  it("reuses one decode, routes through the Foundry interface mixer and alternates tabs", async () => {
    const { play, ctx, sources, clock } = await player();
    await play("tab", "silverhand");
    await play("tap");
    expect(sources).toHaveLength(1);
    expect(sources[0].start).toHaveBeenCalledWith(0, 0.36, 0.465);
    expect(sources[0].playbackRate.value).toBeLessThan(1);
    const gain = sources[0].connect.mock.calls[0][0];
    expect(gain.connect).toHaveBeenCalledWith(ctx.gainNode);
    expect(gain.gain.setValueAtTime).toHaveBeenCalledWith(0.55, 0);
    clock.mockReturnValue(76);
    await play("tab", "kiroshi");
    expect(sources[0].stop).toHaveBeenCalled();
    expect(sources[1].start).toHaveBeenCalledWith(0, 0.87, 0.465);
    expect(sources[1].playbackRate.value).toBeGreaterThan(1);
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(ctx.decodeAudioData).toHaveBeenCalledTimes(1);
    sources[0].onended();
    expect(sources[0].disconnect).toHaveBeenCalled();
  });

  it("keeps clicks responsive during a hover without cutting off a tab sound", async () => {
    const { play, sources, clock } = await player();
    await play("hover");
    expect(fetch).not.toHaveBeenCalled();
    await play("tap");
    clock.mockReturnValue(70);
    await play("hover");
    expect(sources).toHaveLength(1);
    sources[0].onended();
    clock.mockReturnValue(100);
    await play("hover");
    expect(sources[1].start).toHaveBeenCalledWith(0, 0.02, 0.068);
    clock.mockReturnValue(108);
    await play("tab");
    expect(sources[1].stop).toHaveBeenCalled();
    expect(sources[2].start).toHaveBeenCalledWith(0, 0.36, 0.465);
    clock.mockReturnValue(380);
    await play("hover");
    expect(sources[2].stop).not.toHaveBeenCalled();
    expect(sources).toHaveLength(3);
  });

  it("suppresses hovering while suspended and keeps a distinct confirmation sound", async () => {
    const { play, sources, ctx, clock } = await player();
    await play("tap");
    sources[0].onended();
    clock.mockReturnValue(140);
    ctx.state = "suspended";
    ctx.resume = vi.fn();
    await play("hover");
    expect(ctx.resume).not.toHaveBeenCalled();
    ctx.state = "running";
    await play("press");
    expect(sources[1].start).toHaveBeenCalledWith(0, 4.705, 0.11);
  });

  it("honors both the client slider and Foundry mute", async () => {
    const { play, ctx, sources } = await player();
    game.settings.get.mockReturnValue(0);
    await play("open");
    expect(fetch).not.toHaveBeenCalled();
    game.settings.get.mockReturnValue(55);
    ctx.gainNode.gain.value = 0;
    await play("close");
    expect(sources).toHaveLength(0);
  });

  it("resumes a suspended interface on the first click without overriding a muted mixer", async () => {
    const { play, ctx, sources, clock } = await player();
    ctx.state = "suspended";
    ctx.resume = vi.fn(async () => {
      ctx.state = "running";
    });
    ctx.gainNode.gain.value = 0;
    await play("tab");
    expect(ctx.resume).not.toHaveBeenCalled();
    clock.mockReturnValue(70);
    ctx.gainNode.gain.value = 1;
    await play("tab");
    expect(ctx.resume).toHaveBeenCalledTimes(1);
    expect(sources).toHaveLength(1);
  });

  it("discards stale audio after an unlock or a slow download", async () => {
    const { play, sources, clock } = await player();
    const first = play("tap");
    clock.mockReturnValue(200);
    await first;
    expect(sources).toHaveLength(0);
    await play("tab");
    expect(sources).toHaveLength(1);
  });

  it("does not interrupt navigation if the bank cannot load", async () => {
    const { play, sources, clock } = await player();
    fetch.mockRejectedValueOnce(new Error("offline"));
    await expect(play("tap")).resolves.toBeUndefined();
    clock.mockReturnValue(1000);
    await play("tab");
    expect(sources).toHaveLength(0);
    expect(fetch).toHaveBeenCalledTimes(1);
    clock.mockReturnValue(16000);
    await play("tab");
    expect(sources).toHaveLength(1);
    expect(fetch).toHaveBeenCalledTimes(2);
  });
});
