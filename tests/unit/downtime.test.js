import { narrativeDV } from "../../src/modules/gm-console/core/narrative.js";
import { describe, it, expect } from "vitest";
import {
  recordWound,
  woundFactor,
  repairQuote,
  pay,
  medicalRank,
  roles,
  planFor,
  quote,
  validate,
  monthly,
  suggestions,
  factors,
  humanity,
  recover,
} from "../../src/modules/gm-console/core/downtime.js";
const hero = (id = "a", balance = 2000) => ({
  id,
  system: {
    wealth: { value: balance },
    stats: { body: { value: 5 } },
    derivedStats: {
      hp: { value: 19, max: 30 },
      humanity: { value: 15, max: 40 },
    },
    lifestyle: {
      housing: { cost: 0, description: "Корпоративный конапт" },
      lifeStyle: { cost: 100, description: "Kibble" },
    },
  },
  itemTypes: { role: [{ name: "Соло", id: "role1", system: { rank: 4 } }] },
});
describe("Downtime • RED and CEMK", () => {
  it("selects the role and rank band for each complete week", () => {
    const a = hero();
    a.itemTypes.role.push({
      name: "renamed",
      flags: { babele: { originalName: "Rockerboy" } },
      id: "role2",
      system: { rank: 8 },
    });
    const p = planFor(a);
    expect(roles(a)[0].key).toBe("rockerboy");
    expect(quote(a, p, 13).weeks).toBe(1);
    expect(quote(a, p, 14).weeks).toBe(2);
    expect([4, 5, 7, 8, 10].map((r) => pay("rockerboy", r, 3))).toEqual([
      300, 500, 500, 800, 800,
    ]);
    expect(pay("solo", 4, 5)).toBe(0);
    expect(() => pay("unknown", 1, 2)).toThrow();
    expect(() => pay("solo", 0, 2)).toThrow();
    expect(() => pay("solo", 4, 7)).toThrow();
  });
  it("matches the weekly totals for all ten roles", () => {
    const expected = {
      rockerboy: 1300,
      solo: 700,
      netrunner: 900,
      tech: 600,
      medtech: 700,
      media: 1200,
      lawman: 800,
      exec: 1300,
      fixer: 1100,
      nomad: 600,
    };
    for (const [role, total] of Object.entries(expected))
      expect([1, 2, 3, 4, 5, 6].reduce((n, i) => n + pay(role, 1, i), 0)).toBe(
        total,
      );
  });
  it("keeps corporate housing free, suggests environmental factors, counts conditions rather than dice", () => {
    const a = hero();
    expect(monthly(a).total).toBe(100);
    expect(suggestions(a)).toMatchObject({ suite: true, kibble: true });
    const c = {
      friend: true,
      family: true,
      suite: true,
      war: true,
      hunger: true,
    };
    expect(factors(c)).toEqual({ gain: 4, loss: 5, bonus: false });
    expect(factors({ ...c, fresh: true })).toEqual({
      gain: 9,
      loss: 5,
      bonus: true,
    });
    expect(factors({ ...c, fresh: true, jail: true })).toEqual({
      gain: 6,
      loss: 7,
      bonus: false,
    });
  });
  it("limits healing and reports actual changes even at zero or negative Humanity", () => {
    expect(recover({ value: 0, max: 40 }, 5, 20)).toBe(0);
    expect(recover({ value: 32, max: 40 }, 5, 2)).toBe(8);
    expect(humanity(38, 40, 9)).toEqual({ value: 40, delta: 2, emp: 4 });
    expect(humanity(-2, 0, 9)).toEqual({ value: 0, delta: 2, emp: 0 });
    expect(humanity(1, 30, -2).emp).toBe(-1);
  });
  it("preflights the party and blocks duplicate months, short jobs, unsupported eras and overdraws", () => {
    const a = hero(),
      b = hero("b", 550),
      p = planFor(b);
    const check = (patch, days = 7, era = true) =>
      validate(
        [a, b],
        new Map([
          ["a", planFor(a)],
          ["b", { ...p, ...patch }],
        ]),
        days,
        "1-1",
        era,
      ).get("b");
    expect(check({ activity: "therapy", food: true })).toBe("broke");
    expect(check({ activity: "therapy" }, 6)).toBe("short");
    expect(check({ activity: "hustle" }, 1)).toBe("short");
    expect(check({ activity: "heal" })).toBe("needStable");
    expect(check({ activity: "heal", stable: true })).toBeUndefined();
    expect(check({ event: 1 }, 0, false)).toBe("invalid");
    expect(
      check({ month: true, conditions: { cube: true, suite: true } }),
    ).toBe("conflict");
    b.flags = { "cyberpunk-red-core": { downtime: { food: "1-1" } } };
    expect(check({ food: true })).toBe("duplicate");
    expect(check({ month: true }, 0)).toBeUndefined();
  });
  it("checks repair durations at each price threshold, including upgrades", () => {
    expect(
      [10, 20, 50, 100, 500, 1000, 5000, 10000, 20000].map(
        (price) => repairQuote(price).dv,
      ),
    ).toEqual([9, 9, 13, 17, 21, 24, 29, 29, 29]);
    expect(repairQuote(500, true).hours).toBe(84);
    expect(repairQuote(20000).hours).toBe(1440);
    const a = hero();
    const p = planFor(a);
    p.activity = "repair";
    const verify = (days) =>
      validate([a], new Map([[a.id, p]]), days, "1-1", true).get(a.id);
    expect(verify(1)).toBe("noArmor");
    a.itemTypes.armor = [
      {
        id: "vest",
        system: { bodyLocation: { ablation: 2 }, price: { market: 500 } },
      },
    ];
    p.armor = "vest";
    expect(verify(6)).toBe("tooShort");
    expect(verify(7)).toBeUndefined();
  });
  it("records distinct wound threshold crossings and retains the previous month", () => {
    const hit = (r, month, value, next) =>
      recordWound(r, month, { value, max: 40 }, next);
    let r = hit([], "1-1", 20, 19);
    expect(hit(r, "1-1", 19, 12)).toBeNull();
    expect(woundFactor(r, "1-1")).toBe(false);
    r = hit(hit(r, "1-1", 30, 10), "1-1", 28, 16);
    r = hit(r, "1-2", 2, 0);
    expect(woundFactor(r, "1-1")).toBe(true);
    expect(woundFactor(r, "1-2")).toBe(true);
    expect(hit(r, "1-3", 30, 19)).toHaveLength(2);
  });
  it("resolves narrative quickhacks, including the Kabuki window and zero codes", () => {
    expect(
      narrativeDV({
        task: "brief",
        securityCode: 2,
        utilityCode: 5,
        defender: true,
      }),
    ).toBe(9);
    expect(narrativeDV({ task: "simple", securityCode: "0" })).toBe(4);
    expect(narrativeDV({ task: "long", utilityCode: "0" })).toBe(16);
    expect(narrativeDV({ task: "power" })).toBe(10);
    expect(() => narrativeDV({ task: "brief", securityCode: "11" })).toThrow();
  });
  it("reserves the Medtech for one patient, forbids self-treatment and charges materials", () => {
    const a = hero(),
      b = hero("b"),
      c = hero("c");
    a.itemTypes.role.push({
      id: "doctor",
      name: "Medtech",
      system: {
        rank: 5,
        abilities: [
          { name: "Medical Tech Skill", rank: 4 },
          { name: "Medical Tech (Pharmaceuticals)", rank: 4 },
        ],
      },
    });
    const p = new Map([a, b, c].map((x) => [x.id, planFor(x)]));
    const check = () => validate([a, b, c], p, 7, "1-1", true);
    const job = { activity: "therapyHeavy", doctor: "a" };
    Object.assign(p.get("b"), job);
    expect(medicalRank(a)).toBe(4);
    expect(quote(b, p.get("b"), 7)).toMatchObject({
      dv: 17,
      cost: 500,
      dice: 4,
    });
    expect(check().size).toBe(0);
    Object.assign(p.get("c"), job);
    expect(check().get("c")).toBe("busyDoctor");
    Object.assign(p.get("a"), job);
    expect(check().get("a")).toBe("busyDoctor");
  });
});
