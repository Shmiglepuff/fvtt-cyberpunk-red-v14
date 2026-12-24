import { describe, it, expect } from "vitest";
import {
  blankRun,
  normalize,
  play,
  projection,
  geometry,
  leave,
  newRound,
} from "../../src/modules/apps/netrunning/site-engine.js";

function setup() {
  const plan = normalize({
    id: "warehouse",
    name: "Lab",
    range: 6,
    x: 0,
    y: 0,
    nodes: [
      { id: "a", kind: "password", dv: 6, secret: "pin", note: "secret" },
      { id: "b", kind: "controlnode", dv: 8, target: "doorId", parent: "a" },
      { id: "c", kind: "blackice", dv: 8, ice: "raven", parent: "b" },
      { id: "d", kind: "file", dv: 8, text: "private-data", parent: "c" },
      { id: "e", kind: "file", dv: 8, parent: "b" },
    ],
  });
  const r = blankRun(plan),
    c = {
      key: "runner",
      ap: 3,
      rank: 4,
      mod: 0,
      luck: 0,
      log: () => {},
      damage: 0,
      effects: [],
      programs: [],
      roll: async () => 6,
    };
  const act = (op, id, params) => play(plan, r, c, { op, id, ...params });
  return { plan, r, c, act, view: () => projection(plan, r, c.key) };
}
describe("Site NET", () => {
  it("masks notes, passwords, targets, files and inaccessible branches", async () => {
    const { act, view } = setup();
    await act("in");
    expect(view().nodes.length).toBe(1);
    await act("scan");
    expect(view().nodes.length).toBe(5);
    const result = JSON.stringify(view());
    for (const hidden of ["pin", "secret", "doorId", "private-data"])
      expect(result).not.toContain(hidden);
  });
  it("rejects invalid graphs and foreign targets", async () => {
    const { plan } = setup();
    expect(() => normalize({ ...plan, nodes: plan.nodes.reverse() })).toThrow(
      "parent",
    );
    expect(() => normalize({ ...plan, id: "__proto__" })).toThrow();
    const test = setup();
    await test.act("in");
    await expect(test.act("move", "b")).rejects.toThrow("neighbor");
    await expect(test.act("use", "b")).rejects.toThrow("unavailable");
  });
  it("requires a separate control and command, permits free travel and copying", async () => {
    const { act, c, r } = setup();
    await act("in");
    await act("password", "", { text: "pin" });
    await act("move", "b");
    await act("control");
    expect(c.device).toBeUndefined();
    await act("use", "b");
    expect(c.device.target).toBe("doorId");
    expect(c.ap).toBe(0);
    await act("move", "e");
    await act("copy");
    expect(c.file.id).toBe("e");
    await expect(act("out")).rejects.toThrow("empty");
    c.ap = 2;
    await expect(act("use", "b")).rejects.toThrow("unavailable");
    newRound(r.members.runner);
    await act("use", "b");
  });
  it("ties fail and declared Luck only applies once", async () => {
    const { act, c, view } = setup();
    await act("in");
    c.roll = async () => 2;
    await act("breach");
    expect(view().nodes.length).toBe(1);
    c.luck = 1;
    await act("breach");
    expect(view().nodes.length).toBe(2);
    expect(c.spent).toBe(1);
  });
  it("shares cleared passwords and releases only the departing runner", async () => {
    const { act, c, r, view } = setup();
    await act("in");
    await act("breach");
    c.key = "other";
    await act("in");
    expect(view().nodes[0].passed).toBe(true);
    leave(r, "runner");
    expect(r.members.other).toBeTruthy();
  });
  it("pursues through floors and remains dangerous after Slide on a forced exit", async () => {
    const { act, c, r, view } = setup();
    await act("in");
    await act("breach");
    await act("move", "b");
    await act("move", "c");
    await act("move", "d");
    expect(r.guards[0].loc).toBe("d");
    c.luck = 5;
    await act("slide", "c", { to: "c" });
    expect(view().loc).toBe("c");
    expect(r.guards[0].target).toBe("");
    await act("unsafe");
    expect(c.damage).toBe(6);
    expect(c.exit).toBe(true);
  });
  it("lays out branching networks and forbids arbitrary virus commands", async () => {
    const { act, plan } = setup();
    expect(geometry(plan.nodes)).toMatchObject({ w: 2, h: 3 });
    await act("in");
    await expect(act("request", "", { text: "x" })).rejects.toThrow();
    await expect(act("virus")).rejects.toThrow();
  });
});

describe("Resolved first-person attacks", () => {
  async function duel(kind = "raven", rolls = [1, 1]) {
    const setupData = setup();
    const { c, r, act } = setupData;
    r.guards[0].kind = kind;
    c.roll = async (formula) => {
      if (!rolls.length) throw Error("Unexpected roll " + formula);
      return rolls.shift();
    };
    await act("in");
    await act("password", "", { text: "pin" });
    await act("move", "b");
    return setupData;
  }
  it("uses the actual defense, luck and damage totals, keeps ties as misses, and emits no extra rolls", async () => {
    const rolls = [1, 1, 6, 2, 1, 8, 17];
    const { c, act, r, view } = await duel("raven", rolls);
    await act("move", "c");
    expect(c.bouts[0]).toMatchObject({
      phase: "ambush",
      kind: "raven",
      attack: 5,
      defense: 5,
      hit: false,
    });
    c.programs = [
      {
        id: "b",
        name: "Banhammer",
        attacker: true,
        art: "hammer",
        atk: 1,
        damage: "2d6",
      },
      {
        id: "s",
        name: "Sword",
        art: "sword",
        attacker: true,
        atk: 1,
        damage: "3d6",
      },
    ];
    c.luck = 1;
    await act("attack", "c", { program: "b" });
    expect(c.bouts[1]).toMatchObject({
      hit: false,
      attack: 8,
      defense: 8,
      art: "hammer",
    });
    expect(c.bouts[1].damage).toBeUndefined();
    await expect(act("attack", "c", { program: "b" })).rejects.toThrow();
    c.ap = 1;
    c.luck = 0;
    await act("attack", "c", { program: "s" });
    expect(c.bouts[2]).toMatchObject({
      hit: true,
      attack: 13,
      defense: 3,
      art: "sword",
      before: 15,
      remaining: 0,
      damage: 17,
    });
    expect(r.guards[0].rez).toBe(0);
    expect(view().nodes.find((n) => n.id === "c").ice).toEqual([]);
    expect(JSON.stringify(r)).not.toContain("bouts");
    expect(rolls).toEqual([]);
  });
  it("distinguishes absorbed brain damage from a miss and preserves attack order", async () => {
    const { c, act, r } = await duel("hellhound", [9, 1, 3, 7, 2, 4, 8, 1, 5]);
    const m = r.members.runner;
    m.active.push("a");
    c.programs = [{ rule: "armor", id: "a", defender: true, name: "Armor" }];
    await act("move", "c");
    expect(c.bouts[0]).toMatchObject({
      blocked: true,
      hit: true,
      fire: true,
      raw: 3,
      damage: 0,
    });
    r.guards.push({
      id: "d",
      loc: "c",
      kind: "scorpion",
      target: "runner",
      rez: 15,
    });
    await act("round");
    expect(c.bouts.map((e) => e.kind)).toEqual([
      "hellhound",
      "hellhound",
      "scorpion",
    ]);
    expect(c.bouts[2]).toMatchObject({ phase: "strike", penalty: 5 });
    expect(c.damage).toBe(0);
  });
  it("targets a program only after activation and never counts program REZ as brain damage", async () => {
    const { c, act } = await duel("killer", [1, 9, 1, 16]);
    c.programs = [
      { id: "x", name: "Booster", rule: "worm", toggle: true, rez: 7, def: 0 },
    ];
    await act("move", "c");
    expect(c.bouts).toBeUndefined();
    await act("program", "x");
    expect(c.bouts).toBeUndefined();
    await act("round");
    expect(c.bouts[0]).toMatchObject({
      phase: "strike",
      program: "Booster",
      damage: 16,
      remaining: 0,
    });
    expect(c.damage).toBe(0);
  });
  it("shows unsafe disconnection damage without inventing a contested roll", async () => {
    const { c, act } = await duel("raven", [1, 9, 4]);
    await act("move", "c");
    await act("unsafe");
    expect(c.bouts[1]).toMatchObject({ phase: "cut", hit: true, damage: 4 });
    expect(c.bouts[1].attack).toBeUndefined();
    expect(c.exit).toBe(true);
  });
});
