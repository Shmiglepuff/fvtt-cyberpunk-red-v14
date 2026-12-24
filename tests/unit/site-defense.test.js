import { describe, it, expect } from "vitest";
import {
  blankRun,
  play,
  projection,
  newRound,
  leave,
} from "../../src/modules/apps/netrunning/site-engine.js";
import {
  canMeet,
  duelProgram,
  activePrograms,
} from "../../src/modules/apps/netrunning/site-duel.js";
import {
  defenseMove,
  chase,
} from "../../src/modules/combat/npc-net-defense.js";
import {
  settings,
  defenseSwitches,
} from "../../src/modules/combat/npc-squad.js";

const plan = {
  nodes: [
    { id: "start", kind: "password", dv: 6 },
    { id: "control", parent: "start", kind: "controlnode", dv: 6 },
    { id: "vault", kind: "file", parent: "control" },
  ],
};
const guard = (rule) => ({
  id: rule,
  rule,
  name: rule,
  toggle: true,
  defender: true,
  rez: 7,
  def: 0,
});
const program = (id) => ({ id, name: id, personnel: id, atk: 2 });
const ice = (id) => ({ id, name: id, ice: id });
const sword = {
  id: "sword",
  name: "Sword",
  attacker: true,
  atk: 1,
  damage: "3d6",
  standard: "2d6",
};
const deck = [
  guard("armor"),
  guard("shield"),
  guard("flak"),
  program("hellbolt"),
  program("vrizzbolt"),
  program("superglue"),
  program("deckkrash"),
  program("nervescrub"),
  program("poison"),
  sword,
  ice("raven"),
  ice("killer"),
];
async function setup() {
  const run = blankRun(plan);
  const ctx = (key) => ({
    key,
    token: key,
    name: key,
    rank: 4,
    mod: 0,
    programs: deck,
    ap: 12,
    damage: 0,
    effects: [],
    luck: 0,
    log: () => {},
    roll: async () => 4,
  });
  const a = ctx("A"),
    b = ctx("B");
  a.npcCombat = "combat";
  a.defender = true;
  const act = (c, op, q = {}) => play(plan, run, c, { op, ...q });
  await act(a, "in");
  await act(b, "in");
  a.opponent = b;
  a.rank = 5;
  const duel = (program, mark) =>
    act(a, "duel", { target: "B", program, mark });
  const launch = (program, mark) =>
    act(a, "launch", { target: "B", program, mark });
  const toggle = (id) => act(b, "program", { id });
  const m = run.members.A,
    v = run.members.B;
  const step = (options) =>
    defenseMove({
      key: "A",
      plan,
      run,
      deck,
      threats: [{ key: "B", member: v, enemy: {}, deck }],
      options,
      ap: a.ap,
    });
  return { a, b, m, v, run, act, duel, launch, toggle, step };
}
describe("Opposed NET actions", () => {
  it("keeps all new choices opt-in and separate", async () => {
    const { step } = await setup();
    expect(defenseSwitches).toHaveLength(4);
    for (const k of defenseSwitches)
      expect(settings({ enabled: true })[k]).toBe(false);
    expect(step({})).toBeNull();
    expect(step({ netDuel: true })).toMatchObject({ op: "duel", label: "Zap" });
    expect(step({ netIceAI: true })).toMatchObject({
      op: "launch",
      program: "raven",
    });
    expect(step({ netPrograms: true })).toMatchObject({
      op: "program",
      id: "armor",
    });
  });
  it("only contests an opposing runner on the same floor", async () => {
    const { a, b, m, v, duel } = await setup();
    expect(canMeet(m, v)).toBe(true);
    a.rank = b.rank;
    await duel();
    expect(b.damage).toBe(0);
    expect(a.ap).toBe(10);
    expect(b.ap).toBe(11);
    expect(a.bouts[0].hit).toBe(false);
    v.loc = "vault";
    await expect(duel()).rejects.toThrow("unavailable");
    v.loc = m.loc;
    v.npcCombat = "combat";
    await expect(duel()).rejects.toThrow();
  });
  it("prevents wrong targets, duplicate casts and overdraw", async () => {
    const { a, duel, toggle, act, m } = await setup();
    await toggle("shield");
    await expect(duel("sword")).rejects.toThrow();
    await expect(duel("hellbolt", "shield")).rejects.toThrow();
    await expect(duel("fake")).rejects.toThrow();
    await duel("hellbolt");
    await expect(duel("hellbolt")).rejects.toThrow();
    newRound(m);
    await duel("hellbolt");
    a.ap = 0;
    await expect(act(a, "duel")).rejects.toThrow("empty");
  });
  it("distinguishes attack programs, Zap and Armor", async () => {
    const { b, v, duel, toggle } = await setup();
    await toggle("shield");
    await duel("hellbolt");
    expect(v.active).not.toContain("shield");
    expect(b.damage).toBe(0);
    await toggle("flak");
    await duel("superglue");
    expect(v.lock).toBe(0);
    await duel();
    expect(b.damage).toBe(4);
    await toggle("armor");
    await duel();
    expect(b.damage).toBe(4);
  });
  it("drains REZ and leaves a derezzed defender unavailable this run", async () => {
    const { a, v, duel, toggle } = await setup();
    await toggle("armor");
    await duel("sword", "armor");
    expect(activePrograms(v, deck)[0].rez).toBe(3);
    await duel(undefined, "armor");
    expect(v.active).toEqual([]);
    newRound(v);
    await expect(toggle("armor")).rejects.toThrow();
    expect(a.bouts.at(-1).remaining).toBe(0);
  });
  it("applies control, stat penalties, fire and AP loss to the target, then forces unsafe exit", async () => {
    const { b, v, run, duel } = await setup();
    await duel("hellbolt");
    await duel("vrizzbolt");
    await duel("superglue");
    await duel("nervescrub");
    expect(v.fire).toBe(true);
    expect(v.slow).toBe(1);
    expect(v.lock).toBe(5);
    expect(b.effects.map((e) => e.key)).toEqual(["fire", "nervescrub"]);
    run.owners.control = { key: b.key, score: 8 };
    await duel("deckkrash");
    expect(b.exit).toBe(true);
    expect(run.members.B).toBeUndefined();
    expect(run.owners.control).toBeUndefined();
  });
  it("reclaims a stolen node by following the tree", async () => {
    const { run, m, step, a, act } = await setup();
    run.owners.control = { key: "B", score: 9 };
    expect(step({ netGuard: true }).op).toBe("breach");
    run.open.push("start");
    expect(step({ netGuard: true })).toMatchObject({
      op: "move",
      id: "control",
    });
    m.loc = "control";
    expect(step({ netGuard: true }).op).toBe("control");
    await act(a, "control");
    expect(a.takeover).toBeUndefined();
    expect(run.owners.control.key).toBe("B");
    a.rank = 6;
    await act(a, "control");
    expect(a.takeover).toMatchObject({ key: "B", score: 10, prior: 9 });
    expect(run.owners.control.key).toBe("A");
    m.loc = "vault";
    expect(chase(plan, run, m, "start").id).toBe("control");
  });
});
describe("Personal Black ICE", () => {
  it("reads actual program classes and rejects arbitrary names", () => {
    expect(duelProgram({ class: "blackice" }, "Ворон").ice).toBe("raven");
    expect(
      duelProgram({ class: "antipersonnelattacker" }, "DeckKRASH").personnel,
    ).toBe("deckkrash");
    expect(
      duelProgram({ class: "booster" }, "Hellbolt").personnel,
    ).toBeUndefined();
  });
  it("waits for network initiative, follows only the designated target and disappears with its owner", async () => {
    const { a, b, run, launch, act } = await setup();
    await launch("raven");
    expect(b.damage).toBe(0);
    expect(projection(plan, run, a.key).nodes[0].ice).toHaveLength(0);
    expect(projection(plan, run, b.key).nodes[0].ice).toHaveLength(1);
    await expect(launch("raven")).rejects.toThrow();
    b.rank = 1;
    await act(b, "round");
    expect(b.damage).toBe(4);
    run.open.push("start");
    await act(b, "move", { id: "control" });
    expect(run.guards[0].loc).toBe("control");
    leave(run, "A");
    expect(run.guards).toHaveLength(0);
  });
  it("never applies anti-program damage to a runner", async () => {
    const { b, v, act, launch, toggle } = await setup();
    await expect(launch("killer")).rejects.toThrow();
    await toggle("armor");
    await launch("killer", "armor");
    await act(b, "round");
    expect(v.rez.armor).toBe(3);
    expect(b.damage).toBe(0);
    await act(b, "round");
    expect(v.disabled).toContain("armor");
    expect(b.damage).toBe(0);
  });
  it("lets a rival deploy a counter-program against hostile personal ICE", async () => {
    const { a, b, run, launch, act, step } = await setup();
    await launch("raven");
    const target = run.guards[0];
    b.opponent = a;
    await act(b, "launch", { program: "killer", target: "A", mark: target.id });
    expect(step({ netDuel: true })).toMatchObject({
      op: "attack",
      id: run.guards[1].id,
    });
    await act(a, "round");
    expect(target.rez).toBe(11);
    expect(a.damage).toBe(0);
    expect(projection(plan, run, "A").companions).toHaveLength(0);
    expect(projection(plan, run, "B").nodes[0].ice).toHaveLength(1);
  });
  it("keeps waiting guards on their assigned floor until the opponent arrives", async () => {
    const { a, b, run, act } = await setup();
    run.open.push("start");
    await act(a, "move", { id: "control" });
    a.opponent = null;
    await act(a, "launch", { program: "raven" });
    await act(a, "move", { id: "vault" });
    expect(run.guards[0].waiting).toBe(true);
    await act(b, "move", { id: "control" });
    expect(run.guards[0].target).toBe("B");
    expect(run.guards[0].waiting).toBe(false);
    expect(b.bouts[0].phase).toBe("ambush");
  });
  it("recognizes a resident defender and leaves an outsider vulnerable", async () => {
    const { a, b, run, act } = await setup();
    run.open.push("start");
    run.guards.push({
      id: "wolf",
      loc: "control",
      kind: "hellhound",
      rez: 20,
      target: "",
    });
    await act(a, "move", { id: "control" });
    expect(run.guards[0].target).toBe("");
    await act(b, "move", { id: "control" });
    expect(run.guards[0].target).toBe("B");
  });
});
