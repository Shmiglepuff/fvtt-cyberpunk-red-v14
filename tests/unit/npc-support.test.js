import { describe, expect, it } from "vitest";
import { settings } from "../../src/modules/combat/npc-squad.js";
import { planTurn } from "../../src/modules/combat/npc-planner.js";
import {
  day,
  doseHealing,
  woundDV,
  kindOf,
  supportChoices,
} from "../../src/modules/combat/npc-triage.js";
import {
  installed,
  supplies,
  passiveRelief,
} from "../../src/modules/combat/npc-care.js";
const p = (x, y = 0) => ({ x, y });
const board = {
  distance: (a, b) => Math.hypot(a.x - b.x, a.y - b.y),
  step: () => 2,
  free: (_, q) => q.x >= 0 && q.x <= 14,
  neighbors: (q) => [p(q.x + 2), p(q.x - 2)],
  clear: () => true,
};
const actor = { id: "A", p: p(0), walk: 4, run: 8, hp: 21, max: 40 };
const patient = { id: "B", p: p(6), hp: 0, max: 35, body: 5, will: 6 };
const provider = {
  skill: "paramedic",
  base: 13,
  medtech: true,
  injector: true,
  stim: { id: "stim" },
  speedheal: { id: "med" },
  berserk: { id: "ber" },
  lace: { id: "lace" },
};
const all = settings({
  enabled: true,
  implants: true,
  firstAid: true,
  stims: true,
});
const choices = (patients, options = all, stock = provider) =>
  supportChoices(stock, patients, options);
const plan = (care, patch = {}, who = actor, foes = []) =>
  planTurn({ ...board, care, ...patch }, who, foes, [], "assault", "");
describe("support switches and equipment", () => {
  const self = { ...patient, id: "A", self: true, hp: 6, humanity: 34 };
  it("uses explicit opt-in independently of the older squad controls", () => {
    const old = settings({ enabled: true });
    expect(old.implants || old.stims || old.firstAid).toBe(false);
    expect(choices([self, patient], old)).toEqual([]);
    expect(choices([self, patient], { ...all, enabled: false })).toEqual([]);
    for (const [key, expected] of [
      ["implants", "berserk"],
      ["firstAid", "stabilize"],
      ["stims", "speedheal"],
    ]) {
      expect(
        plan(choices([self, patient], { ...old, [key]: true })).action,
      ).toBe(expected);
    }
  });
  it("never revives the dead, treats a player or spends stimulants on a mortal wound", () => {
    expect(
      choices([
        { ...patient, dead: true },
        { ...patient, player: true },
      ]),
    ).toEqual([]);
    expect(choices([patient]).map((i) => i.action)).toEqual(["stabilize"]);
    expect(doseHealing(patient)).toBe(0);
  });
  it("separates Medtech injections from street drugs and rejects duplicate doses", () => {
    const patient2 = { ...patient, hp: 1, stable: true };
    for (const k of ["injector", "medtech"])
      expect(choices([patient2], all, { ...provider, [k]: false })).toEqual([]);
    expect(choices([{ ...patient2, usedHeal: true, usedStim: true }])).toEqual(
      [],
    );
    expect(choices([{ ...patient2, relief: true, usedHeal: true }])).toEqual(
      [],
    );
    expect(choices([{ ...patient2, unconscious: true }])).toEqual([]);
    expect(
      choices(
        [self],
        { ...all, implants: false },
        { ...provider, medtech: false },
      )[0].action,
    ).toBe("lace");
    expect(
      choices(
        [{ ...self, humanity: 12 }],
        { ...all, implants: false },
        { ...provider, medtech: false },
      ),
    ).toEqual([]);
    expect(day).toBe(86400);
  });
  it("limits Speedheal to BODY + WILL and caps at max HP", () => {
    expect(doseHealing({ ...patient, hp: 1 })).toBe(11);
    expect(doseHealing({ ...patient, hp: 31 })).toBe(4);
  });
  it("recognizes compendium icons and leaves experimental speedware to the GM", () => {
    expect(kindOf({ type: "cyberware", name: "Berserk Implant" })).toBe(
      "berserk",
    );
    expect(
      kindOf({
        type: "cyberware",
        name: "Experimental Sandevistan (Apogee)",
        img: "path/sandevistan.svg",
      }),
    ).toBeNull();
    expect(kindOf({ type: "drug", name: "Стим" })).toBe("stim");
    expect(
      kindOf({ type: "drug", name: "Boost", img: "path/speedheal.svg" }),
    ).toBe("speedheal");
    expect(kindOf({ type: "gear", name: "Stim" })).toBeNull();
    expect(
      installed({ system: { isInstalledInActor: false, isInstalled: true } }),
    ).toBe(false);
  });
  it("requires a real role, medical equipment and nonempty drug stacks", () => {
    const gear = [{ name: "Airhypo", system: { amount: 1 } }];
    const role = [{ name: "Medtech", system: { rank: 3 } }];
    const drug = [{ type: "drug", name: "Stim", system: { amount: 0 } }];
    const medic = {
      itemTypes: { skill: [], gear, role, drug },
      flags: {},
      getStat: () => 6,
      getWoundStateMods: () => 0,
      getSkillLevel: (n) => (n === "Paramedic" ? 8 : 3),
    };
    const before = globalThis.game;
    try {
      globalThis.game = { time: { worldTime: 0 } };
      expect(supplies(medic)).toMatchObject({
        medtech: true,
        injector: true,
        skill: "paramedic",
        base: 12,
        stim: undefined,
      });
      drug[0].system.amount = 1;
      role[0].system.rank = 0;
      gear.push({ name: "Medtech Bag", system: { amount: 1 } });
      expect(supplies(medic)).toMatchObject({
        medtech: false,
        base: 14,
        stim: drug[0],
      });
    } finally {
      globalThis.game = before;
    }
  });
  it("never disables a player's existing passive bonuses", () => {
    expect(
      passiveRelief({
        hasPlayerOwner: true,
        bonuses: { hasPainSuppression: 1 },
        itemTypes: {
          cyberware: [{ type: "cyberware", name: "Berserk Implant" }],
        },
      }),
    ).toBe(true);
  });
});
describe("rescue routing and action costs", () => {
  it("uses stabilization thresholds, including the odd maximum HP boundary", () => {
    expect([35, 18, 17, 1, 0, -1].map((h) => woundDV(h, 35))).toEqual([
      null,
      10,
      13,
      13,
      15,
      15,
    ]);
  });
  it("prefers an emergency to a drug and stops within reach", () => {
    const order = plan(
      choices([{ ...patient, hp: 6, id: "C", p: p(2) }, patient]),
    );
    expect(order).toMatchObject({
      action: "stabilize",
      dv: 15,
      meters: 4,
      target: "B",
      move: [p(2), p(4)],
    });
  });
  it("does not both run and treat or pass through a wall", () => {
    expect(plan(choices([{ ...patient, p: p(10) }]))).toMatchObject({
      action: "rescueRun",
      meters: 8,
    });
    expect(plan(choices([{ ...patient, p: p(14) }]))).toMatchObject({
      action: "rescueRun",
      meters: 8,
    });
    expect(plan(choices([patient]), { free: () => false }).action).toBe("wait");
    expect(plan(choices([patient]), { clear: () => false }).action).toBe(
      "wait",
    );
  });
  it("prioritizes suppression and allows treatment only if the action is left", () => {
    const c = choices([patient]);
    const pinned = { ...actor, pinned: p(-4) };
    const clear = (a, b) => a.x >= 0 || b.x < 4;
    expect(plan(c, { clear }, pinned)).toMatchObject({
      action: "stabilize",
      meters: 4,
      forced: true,
    });
    expect(
      plan(c, { clear: (a, b) => a.x >= 0 || b.x < 6 }, pinned).action,
    ).toBe("run");
  });
  it("avoids healing loops and waits for safety before ordinary first aid", () => {
    const hurt = { ...patient, hp: 23 };
    const care = choices([hurt], { ...all, stims: false });
    expect(plan(care)).toMatchObject({ action: "stabilize", dv: 10 });
    expect(
      choices([{ ...hurt, stable: true }], { ...all, stims: false }),
    ).toEqual([]);
    expect(choices([{ ...patient, attempted: true }])).toEqual([]);
    expect(
      plan(care, {}, actor, [{ ...patient, id: "foe", hp: 33, p: p(12) }])
        .action,
    ).not.toBe("stabilize");
  });
});
