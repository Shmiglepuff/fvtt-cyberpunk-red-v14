import { describe, it, expect } from "vitest";
import data from "../../src/modules/kr45/data.js";
import {
  band,
  drive,
  position,
  service,
  convert,
  damage,
  cluePool,
  derby,
  weather,
  news,
  improve,
  revive,
  repair,
  matchScore,
} from "../../src/modules/kr45/rules.js";
describe("Interface / reference tables", () => {
  it("covers all 23 chapters", () => {
    expect(data.chapters).toHaveLength(23);
    expect(data.chapters.at(-1)[1]).toBe("232–243");
  });
  it("pairs two maneuvers per style", () => {
    expect(Object.keys(data.styles)).toHaveLength(23);
    for (const moves of Object.values(data.styles))
      expect(moves).toHaveLength(2);
  });
  it("keeps all 66 faults", () => {
    expect(Object.values(data.faults).flat()).toHaveLength(66);
    for (const table of Object.values(data.faults))
      expect(table).toHaveLength(6);
  });
  it("keeps each FBC inventory with its own chassis", () => {
    expect(data.shells).toHaveLength(13);
    expect(data.shells[10][6]).toContain("Кибердеки");
    expect(data.shells[11][0]).toBe("Класс Альфа");
  });
  it("has attacks for all eight companions", () => {
    expect(data.pets).toHaveLength(8);
    for (const pet of data.pets) {
      expect(pet[9]).toHaveLength(2);
      expect(pet[5]).toHaveLength(9);
      expect(pet[8].every(([, v]) => v <= 20)).toBe(true);
    }
  });
  it("links market entries and consumables", () => {
    expect(data.guide.length).toBeGreaterThan(1000);
    expect(data.drinks).toHaveLength(26);
  });
  it("keeps legends, outcomes and endings separate", () => {
    expect(data.news).toHaveLength(12);
    for (const row of data.news) expect(row).toHaveLength(6);
    for (let t = 0; t < 3; t++)
      for (let e = 0; e < 6; e++)
        for (let p = 0; p < 6; p++)
          expect(news(data.news, t, 2, 3, e, p).split("\n\n")).toHaveLength(4);
  });
});
describe("Interface / tabletop rules", () => {
  it("preserves accuracy separately from reliability", () => {
    expect(convert(2, true)).toBe("excellent");
    expect(convert(0, true)).toBe("poor");
    expect(convert(-1, false)).toBe("standard");
  });
  it("ties favor defense", () => expect(matchScore(15, 15)).toBe(false));
  it("uses the martial damage thresholds", () =>
    expect([4, 5, 6, 7, 10, 11].map(damage)).toEqual([1, 2, 2, 3, 3, 4]));
  it("rounds the average up", () => expect(cluePool(6, 7)).toBe(45));
  it("does not reduce HP on a failed repair", () => {
    expect(repair(30, 40, false)).toBe(30);
    expect(repair(2, 40, false)).toBe(20);
    expect(repair(20, 40, true)).toBe(40);
  });
  it("charges death tax or marks sickness", () => {
    const x = { gold: 1999 };
    revive(x);
    expect(x).toEqual({ gold: 1999, sick: true });
    x.gold++;
    revive(x);
    expect(x).toEqual({ gold: 0, sick: false });
  });
  it("rolls seasonal and unusual weather", () => {
    expect(weather(0, 6, 8, 2)).toContain("Похолодание");
    expect(weather(1, 6, 10, 4)).toContain("Блэкаут");
    expect(weather(2, 1, 1, 4)).toContain("дождь");
  });
  it("adjusts upkeep by tier and role", () => {
    expect(service(500, false, 0, 1).auto).toBe(true);
    expect(service(5000, false, 2, 0).dv).toBe(21);
    expect(service(19999, true, 0, 0).auto).toBe(true);
    expect(service(50000, true, 1, 0).minutes).toBe(180);
  });
  it("caps rent at twice the initial beds", () => {
    const h = { ip: 200, levels: [] };
    improve(h, 6, 1);
    improve(h, 6, 1);
    expect(() => improve(h, 6, 1)).toThrow();
    expect(h.ip).toBe(120);
  });
  it("enforces expenses even when no points remain", () =>
    expect(() => improve({ ip: 39, levels: [] }, 0, 1)).toThrow());
  it("protects the warm-up and ends the jam on ten fouls", () => {
    const t = { points: [0, 0], fouls: [9, 0], wins: [0, 0], round: 2 };
    expect(() => derby(t, 1, 0)).toThrow();
    derby(t, 0, 1);
    expect(t.winner).toBe(2);
    expect(t.wins).toEqual([0, 1]);
  });
  it("uses the far end of the range unless close", () => {
    expect(band({ x: 1 }, { x: 3 })).toContain("12 м · прыжок 12");
    expect(band({ x: 1, close: true }, { x: 3 })).toContain("прыжок 7");
    expect(band({ x: 9 }, { x: 0 })).toContain("Свыше");
  });
  it("combines PIT with low SDP", () => {
    const a = { speed: 20, x: 0, base: 13, low: false },
      b = { speed: 20, x: 1, low: true };
    drive(a, b, 5, true);
    expect(position(b)).toBe(24);
    expect(() => drive(a, b, 4, true)).toThrow();
  });
  it("crashes below speed 8", () => {
    const a = { speed: 8, low: true };
    drive(a, null, 0, true);
    expect(a.crash).toBe(true);
  });
  it("boosts even on a failed control check", () => {
    const a = { speed: 15, x: 1, base: 9 };
    drive(a, null, 3, false);
    expect(a.x).toBe(2);
  });
  it("forbids standard actions when below base 9", () =>
    expect(() => drive({ speed: 15, x: 1, base: 8 }, null, 3, true)).toThrow());
  it("prevents a second positioning roll", () => {
    const a = { speed: 15, x: 1, low: false };
    drive(a, null, 0, true);
    expect(() => drive(a, null, 0, true)).toThrow();
    expect(a.x).toBe(2);
  });
});
