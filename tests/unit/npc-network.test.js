import { describe, it, expect } from "vitest";
import { computeNeuroportProfile } from "../../src/modules/system/era-2077.js";
import { settings, netSwitches } from "../../src/modules/combat/npc-squad.js";
import {
  scriptFor,
  exposedIce,
  intrusionStep,
  siteStep,
  withinTurn,
} from "../../src/modules/combat/npc-network.js";
import {
  filterShortCircuitCandidates,
  filterMalfunctionCandidates,
  buildNeuroportFloors,
} from "../../src/modules/apps/netrunning/netrunning-engine.js";
const target = {
  hp: 33,
  effects: [],
  distanceMeters: 6,
  hasNeuroport: true,
  status: "OFFLINE",
  floors: [],
};
const kit = [
  "Neuroport",
  "Cyberarm",
  "Blade",
  "Berserk",
  "Cybereye",
  "Sandevistan",
  "Optics",
].map((name, i) => ({
  id: String(i),
  name,
  type: "cyberware",
  system: {
    isInstalledInActor: true,
    isFoundational: [1, 4].includes(i),
    type: i === 1 ? "cyberArm" : i === 4 ? "cyberEye" : "other",
  },
}));
const actor = { itemTypes: { cyberware: kit } };
const short = filterShortCircuitCandidates(actor),
  one = filterMalfunctionCandidates(actor);
describe("Enemy network tactics", () => {
  it("disabled Self-ICE stays fitted and recovers after the outage", () => {
    const ice = {
      id: "test",
      name: "Self-ICE",
      system: { isInstalledInActor: true },
    };
    const defender = {
      itemTypes: { cyberware: [ice] },
      effects: [
        {
          flags: {
            "cyberpunk-red-core": {
              quickhack2077: { disabledCyberwareIds: ["test"] },
            },
          },
        },
      ],
    };
    expect(computeNeuroportProfile(defender).selfIceCount).toBe(0);
    defender.effects[0].disabled = true;
    expect(computeNeuroportProfile(defender).selfIceCount).toBe(1);
  });
  it("migrates existing encounters with four opt-in switches", () => {
    expect(netSwitches).toEqual(["hacks", "disrupt", "cameras", "turrets"]);
    for (const k of netSwitches) {
      expect(settings({ enabled: true })[k]).toBe(false);
      expect(
        netSwitches.filter((x) => settings({ enabled: true, [k]: true })[x]),
      ).toEqual([k]);
    }
  });
  it("does not grant scripts to a camera operator", () => {
    expect(
      scriptFor(4, { cameras: true, turrets: true }, target, short, one),
    ).toBeNull();
    expect(scriptFor(1, { disrupt: true }, target, short, one)).toBeNull();
    expect(scriptFor(1, { hacks: true }, target, short, one).script.id).toBe(
      "impairMovement",
    );
    expect(
      scriptFor(3, { hacks: true }, { ...target, hp: 8 }, short, one).script.id,
    ).toBe("synapseBurnout");
  });
  it("protects the neuroport and foundational implants from Short Circuit", () => {
    const choice = scriptFor(2, { disrupt: true }, target, short, one);
    expect(choice.script.id).toBe("shortCircuit");
    expect(choice.selection.ids).toHaveLength(3);
    expect(
      choice.selection.ids.some((id) => ["0", "1", "4"].includes(id)),
    ).toBe(false);
    expect(one.some((i) => i.id === "0")).toBe(false);
    const aimed = scriptFor(
      3,
      { disrupt: true },
      target,
      [],
      one.filter((i) => i.id === "1"),
    );
    expect(aimed.script.id).toBe("cyberwareMalfunction");
    expect(aimed.selection.limbKind).toBe("arm");
  });
  it("does not replace an existing outage or recast on a burning target", () => {
    expect(
      scriptFor(
        2,
        { disrupt: true },
        { ...target, effects: [{ id: "shortCircuit" }] },
        short,
        one,
      ),
    ).toBeNull();
    expect(
      scriptFor(
        3,
        { hacks: true },
        { ...target, effects: [{ id: "overheat" }] },
      ).script.id,
    ).toBe("synapseBurnout");
  });
  it("allows personal Black ICE to react only once its floor is reached", () => {
    const blackIceList = [{ id: "raven", atk: 4, damage: "1d6" }];
    const floors = buildNeuroportFloors({
      intraIceCount: 2,
      preset: "ice2_deck",
      blackIceList,
    });
    const v = { ...target, blackIceList, floors };
    expect(intrusionStep(v)).toBe("jack");
    v.status = "DETECTED";
    expect(exposedIce(v)).toEqual([]);
    floors[0].breached = true;
    expect(exposedIce(v)).toEqual(blackIceList);
    expect(intrusionStep(v)).toBe("breach");
  });
  it("obeys target state, lockouts, personal ICE and per-target attempts", () => {
    for (const patch of [
      { hasNeuroport: false },
      { isUnconscious: true },
      { hp: 0 },
      { quickhackUsedThisTurn: true },
      { status: "LOCKED" },
      { floors: buildNeuroportFloors({ hasBlackIce: true }) },
    ])
      expect(intrusionStep({ ...target, ...patch })).toBeNull();
    expect(intrusionStep(target)).toBe("jack");
    const wall = {
      ...target,
      status: "DETECTED",
      floors: buildNeuroportFloors({ intraIceCount: 2, breachedIds: ["pw_1"] }),
    };
    expect(intrusionStep(wall)).toBe("breach");
    wall.floors[1].breached = true;
    expect(intrusionStep(wall)).toBe("script");
  });
});
describe("Control node path", () => {
  const gun = { id: "gun", parent: "pass", kind: "controlnode" };
  const plan = {
    nodes: [
      { id: "root", kind: "file" },
      { id: "pass", kind: "password", parent: "root" },
      gun,
      { id: "cam", kind: "controlnode", parent: "root" },
    ],
  };
  function state(loc) {
    return {
      members: { runner: { loc, used: [] } },
      guards: [],
      open: [],
      owners: {},
    };
  }
  const step = (run) => siteStep(plan, run, "runner", gun);
  it("walks up and then down, opens a password and contests an existing owner", () => {
    expect(step(null).op).toBe("in");
    expect(step(state("cam"))).toEqual({ op: "move", id: "root" });
    expect(step(state("root"))).toEqual({ op: "move", id: "pass" });
    const run = state("pass");
    expect(step(run).op).toBe("breach");
    run.open.push("pass");
    expect(step(run)).toEqual({ op: "move", id: "gun" });
    run.members.runner.loc = "gun";
    run.owners.gun = { key: "opponent", score: 13 };
    expect(step(run).op).toBe("control");
    run.owners.gun.key = "runner";
    expect(step(run).op).toBe("use");
    run.members.runner.used.push("gun");
    expect(step(run)).toBeNull();
  });
  it("fights active ICE and respects lock", () => {
    const run = state("root");
    run.members.runner.lock = 1;
    expect(step(run)).toBeNull();
    run.guards.push({ target: "runner", id: "raven", loc: "root", rez: 4 });
    expect(step(run)).toEqual({ op: "attack", id: "raven" });
  });
  it("rejects free or repeated paid actions", () => {
    expect(withinTurn(2, 2, "move")).toBe(true);
    expect(withinTurn(2, 2, "control")).toBe(false);
    expect(withinTurn(1, 2, "script")).toBe(true);
    expect(withinTurn(-1, 0, "use")).toBe(false);
  });
});
