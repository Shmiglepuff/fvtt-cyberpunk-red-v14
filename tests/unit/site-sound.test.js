import { describe, it, expect } from "vitest";
import {
  guardVoice,
  programVoice,
} from "../../src/modules/apps/netrunning/net-score.js";
import { iceTypes } from "../../src/modules/apps/netrunning/site-engine.js";
import {
  approach,
  impact,
  corridor,
} from "../../src/modules/apps/netrunning/net-score.js";
import { action } from "../../src/modules/apps/netrunning/net-volt.js";
import Synth from "../../src/modules/apps/netrunning/netrunning-audio.js";
function validate(notes) {
  expect(notes.length).toBeGreaterThan(0);
  for (const note of notes) {
    const { at, length, from, to, volume, attack, pan, mod } = note;
    expect(
      [at, length, from, to, volume, attack, pan, mod].every(Number.isFinite),
    ).toBe(true);
    expect(at).toBeGreaterThanOrEqual(0);
    expect(Math.min(length, from, to, volume, attack)).toBeGreaterThan(0);
    expect(Math.abs(pan)).toBeLessThanOrEqual(1);
  }
  return JSON.stringify(notes);
}
describe("SiteNET sound cues", () => {
  it("recognizes translated attack programs and ICE by stable names", () => {
    const keys = [
      "sword",
      "banhammer",
      "deckkrash",
      "hellbolt",
      "nervescrub",
      "poison_flatline",
      "superglue",
      "vrizzbolt",
    ];
    const cues = keys.map((key) =>
      programVoice({ name: "Перевод", img: "assets/" + key + ".svg" }),
    );
    expect(cues.some((e) => e.art === "custom")).toBe(false);
    expect(new Set(cues.map((e) => validate(approach(e, 1.86)))).size).toBe(
      keys.length,
    );
    for (const key of Object.keys(iceTypes)) expect(guardVoice(key)).toBe(key);
    expect(guardVoice("Адская Гончая")).toBe("hellhound");
    expect(guardVoice("Ворон")).toBe("raven");
  });
  it("has a distinct windup for every Black ICE, player weapon and custom program", () => {
    const entries = Object.keys(iceTypes).map((kind) => ({
      kind,
      phase: "strike",
    }));
    entries.push(
      { phase: "attack" },
      ...["sword", "hammer", "custom", "custom"].map((art, i) => ({
        phase: "attack",
        program: "program" + i,
        art,
      })),
    );
    const keys = entries.map((e) => validate(approach(e, 2)));
    expect(new Set(keys).size).toBe(entries.length);
  });
  it("distinguishes evasion, armor, hits and destruction without consulting dice", () => {
    const event = { phase: "attack", kind: "raven", art: "sword", hit: true };
    const results = [
      { hit: false },
      { blocked: true },
      { damage: 4, remaining: 11 },
      { damage: 4, remaining: 0 },
    ].map((outcome) => validate(impact({ ...event, ...outcome })));
    expect(new Set(results).size).toBe(4);
    expect(impact({ ...event, idle: true })).toEqual(
      impact({ ...event, hit: false }),
    );
  });
  it("keeps footsteps and door cues inside each traversal", () => {
    const lengths = [];
    for (const slide of [false, true]) {
      const path = { turnIn: 184, stride: slide ? 2100 : 3790, slide };
      const notes = corridor(path);
      validate(notes);
      lengths.push(notes.length);
      expect(Math.max(...notes.map((n) => n.at))).toBeLessThan(
        (path.turnIn + path.stride) / 1000,
      );
    }
    expect(lengths[0]).toBeGreaterThan(lengths[1]);
  });
  it("distinguishes activation and deactivation of each utility and defender", () => {
    const keys = [];
    for (const rule of [
      "speed",
      "scan",
      "cloak",
      "worm",
      "armor",
      "shield",
      "flak",
    ]) {
      for (const off of [false, true])
        keys.push(JSON.stringify(action("program", { rule }, off)));
    }
    expect(new Set(keys).size).toBe(14);
  });
  it("stays silent when muted and clamps local mixer settings", () => {
    const audio = new Synth({ enabled: false });
    audio.levels({ ambience: 120, effects: -3 });
    expect(audio.mix).toEqual({ ambience: 100, effects: 0 });
    audio.network(true, true);
    audio.walk({});
    audio.strike({}, 2);
    audio.cue("scan");
    expect(audio.ctx).toBeNull();
    audio.destroy();
  });
});
