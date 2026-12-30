import { it, expect, describe } from "vitest";
import {
  cards,
  injuries,
  skills,
  substances,
} from "../../src/modules/automation/data.js";
import {
  price,
  movement,
  sys,
  extra,
  card,
  skillName,
  substance,
  critical,
  choke,
  doses,
  cred,
  backup,
  hands,
  allow,
  prepare,
  free,
  limits,
} from "../../src/modules/automation/rules.js";
const actor = (six = {}, names = []) => ({
  flags: { [sys]: { six } },
  itemTypes: { criticalInjury: names.map((name) => ({ name })) },
  items: [],
  system: {
    stats: { move: { value: 0 }, int: { value: 5 }, ref: { value: 8 } },
    derivedStats: { hp: { max: 35 } },
  },
});
describe("CORGO", () => {
  it("tracks separate items", () => {
    expect(cards.length).toBe(137);
    expect(new Set(cards.map((t) => t.id)).size).toBe(137);
  });
  cards.forEach((v, j) =>
    it(v.name, () => {
      expect(card({ name: v.name })).toBe(j);
      expect(card({ name: v.ru })).toBe(j);
      expect(
        card({
          _stats: { compendiumSource: "Item." + v.id },
          name: "Переименован",
        }),
      ).toBe(j);
      expect(v.mode).toBeTruthy();
      expect(v.note.length).toBeGreaterThan(5);
    }),
  );
});
describe("Rules", () => {
  injuries.forEach((e, n) =>
    it(e.name, () => {
      expect(critical({ name: e.ru })).toBe(n);
      expect(critical({ img: e.img })).toBe(n);
      expect(
        [
          e.quickFix.dvFirstAid,
          e.quickFix.dvParamedic,
          e.treatment.dvParamedic,
          e.treatment.dvSurgery,
        ].some((v) => v > 0),
      ).toBe(true);
    }),
  );
  it("maps localized skills and drugs", () => {
    for (const r of skills) expect(skillName({ name: r.ru })).toBe(r.name);
    for (const r of substances)
      expect(substance({ type: "drug", name: r.ru })).toBe(r.name);
  });
  it("prices each step", () => {
    expect(price({ type: "skill", system: { level: 2 } }, 4)).toBe(140);
    expect(
      price(
        { type: "skill", system: { difficulty: "difficult", level: 2 } },
        4,
      ),
    ).toBe(280);
    expect(price({ type: "role", system: { rank: 3 } }, 6)).toBe(900);
  });
  it("rejects malformed or free raises", () => {
    for (const n of ["", 1, 0, 1.3, 11, NaN])
      expect(() => price({ type: "role", system: { rank: 1 } }, n)).toThrow();
  });
  it("choke is nonlethal", () => {
    expect(choke(12, 5, 3)).toEqual({ value: 7, out: true });
    expect(choke(5, 8, 1)).toEqual({ value: 1, out: true });
    expect(choke(18, 6, 2).out).toBe(false);
  });
  it("two hands unavailable", () => {
    const a = actor({ hold: { lead: true } });
    expect(extra(a)).toBe(-2);
    expect(free(a)).toBe(1);
    expect(allow(a, { type: "weapon", system: { handsReq: 2 } })).toBeTruthy();
  });
  it("combines limb injuries", () => {
    const a = actor({ lost: ["Dismembered Hand"] }, [
      "Broken Arm",
      "Dismembered Leg",
    ]);
    expect(hands(a)).toBe(0);
    limits(a);
    expect(a.system.stats.move.value).toBe(1);
    expect(allow(a, { name: "Evasion" })).toBeTruthy();
  });
  it("per injury after four metres", () => {
    const a = actor({}, ["Broken Ribs", "Foreign Object (H)", "Damaged Ear"]);
    expect(movement(a, 4)).toEqual({ damage: 0, skip: false });
    expect(movement(a, 6)).toEqual({ damage: 10, skip: true });
  });
  it("uses multiple stacks without overdrawing", () => {
    const rows = [1, 3].map((amount, id) => ({ id, system: { amount } }));
    expect(doses(rows, 2).map((i) => i["system.amount"])).toEqual([0, 2]);
    expect(() => doses(rows, 5)).toThrow();
    expect(rows[0].system.amount).toBe(1);
  });
  it("expires and stacks", () => {
    const a = actor({
      hold: {},
      crash: { end: 60 },
      courses: [
        { id: "Smash", end: 9 },
        { id: "Synthcoke", dependent: true, end: 0 },
        { id: "Boost", end: 45 },
      ],
    });
    expect(extra(a, "Dance")).toBe(-2);
    prepare(a);
    expect(a.system.stats.ref.value).toBe(6);
    expect(a.system.stats.int.value).toBe(7);
  });
  it("credibility", () => {
    expect(cred(10, true, 5)).toBe(10);
    expect(cred(9, false, 4)).toBe(6);
  });
  it("next tier and two teams", () => {
    expect(backup(2, 6).base).toBe(10);
    expect(backup(10, 6).count).toBe(4);
    expect(backup(10, 5).count).toBe(2);
  });
});
