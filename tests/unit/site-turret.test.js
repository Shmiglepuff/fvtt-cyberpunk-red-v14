import { describe, it, expect, vi } from "vitest";
import {
  applyShot,
  fireRound,
  magazine,
  rollShot,
  shotLine,
  skillName,
  turretSetup,
  guns,
} from "../../src/modules/apps/netrunning/site-turret.js";
import {
  blankRun,
  play,
  normalize,
} from "../../src/modules/apps/netrunning/site-engine.js";
function fixture(x = 600) {
  const source = { x: 0, y: 0, width: 1, height: 1 };
  const target = {
    ...source,
    x,
    actor: { type: "mook", system: { derivedStats: { hp: { value: 20 } } } },
  };
  const scene = {
    tokens: new Map([
      ["source", source],
      ["target", target],
    ]),
    grid: { size: 100, distance: 1, units: "m" },
    walls: [],
  };
  const node = {
    target: "source",
    device: "turret",
    id: "a",
    kind: "controlnode",
    dv: 4,
  };
  const line = () => shotLine(scene, node, "target");
  return { scene, node, target, line };
}
describe("Site NET turret", () => {
  it("restricts targets and blocking walls to the turret level", () => {
    const { scene, target, line } = fixture();
    scene.tokens.get("source")._source = { level: "floor" };
    target._source = { level: "upper" };
    expect(line).toThrow("blockedShot");
    target._source.level = "floor";
    const levels = new Set(["upper"]);
    scene.walls.push({ c: [300, 0, 300, 200], move: 20, levels });
    expect(line().distance).toBe(6);
    levels.add("floor");
    expect(line).toThrow("blockedShot");
  });
  it("supports saved turrets without settings, guards profiles and bounds", () => {
    expect(turretSetup({})).toMatchObject({
      gun: "ar",
      capacity: 25,
      accuracy: 0,
    });
    for (const node of [
      { capacity: 0 },
      { capacity: 1000 },
      { accuracy: -11 },
      { gun: "__proto__" },
      { gun: "100d6" },
    ])
      expect(() => turretSetup(node)).toThrow();
    expect(
      skillName(
        { itemTypes: { skill: [{ name: "Длинноствольное оружие" }] } },
        "shoulderArms",
      ),
    ).toBe("Длинноствольное оружие");
  });
  it("measures from the device and respects bands, elevation, feet and maximum range", () => {
    const { scene, node, target, line } = fixture();
    expect(line().dv).toBe(17);
    target.x = 601;
    expect(line().dv).toBe(16);
    target.x = 0;
    target.elevation = 26;
    expect(line().dv).toBe(13);
    scene.grid.units = "ft";
    expect(line().dv).toBe(16);
    target.x = 1000000;
    expect(line).toThrow("beyond");
    scene.grid.units = "m";
    target.elevation = 0;
    node.gun = "pistol";
    target.x = 20100;
    expect(line).toThrow("beyond");
  });
  it("rejects walls, unavailable targets, and a turret targeting itself", () => {
    const { scene, node, target, line } = fixture();
    const wall = { c: [300, 0, 300, 150], move: 1, door: 1, ds: 0 };
    scene.walls.push(wall);
    expect(line).toThrow("blockedShot");
    wall.ds = 1;
    expect(line().dv).toBe(17);
    expect(() => shotLine(scene, node, "source")).toThrow("badTarget");
    target.hidden = true;
    expect(line).toThrow("badTarget");
    target.hidden = false;
    target.actor.type = "blackIce";
    expect(line).toThrow("badTarget");
    target.actor.type = "character";
    target.actor.system.derivedStats.hp.value = 0;
    expect(line).toThrow("badTarget");
  });
  it("shares ammo and round use between nodes on the same token, even on reconnect", () => {
    const db = {},
      plan = { scene: "s" },
      n = { target: "t", capacity: 2 };
    fireRound(db, plan, n, "combat1");
    expect(() => fireRound(db, plan, { ...n }, "combat1")).toThrow(
      "unavailable",
    );
    expect(magazine(db, plan, n, "combat2").ammo).toBe(1);
    fireRound(db, plan, n, "combat2");
    expect(() => fireRound(db, plan, n, "combat3")).toThrow("dry");
    expect(magazine(db, { scene: "other" }, n, null).ammo).toBe(2);
  });
  it("requires control and one separate NET action, rejects second use", async () => {
    const plan = normalize({
      id: "test",
      name: "Test",
      x: 0,
      y: 0,
      range: 6,
      nodes: [fixture().node],
    });
    const run = blankRun(plan),
      ctx = {
        key: "p",
        rank: 5,
        mod: 0,
        ap: 8,
        programs: [],
        luck: 0,
        roll: async () => 5,
        log: () => {},
      };
    const act = (op) => play(plan, run, ctx, { op, id: "a" });
    await act("in");
    await expect(act("use")).rejects.toThrow("unavailable");
    await act("control");
    const left = ctx.ap;
    await act("use");
    expect(ctx.ap).toBe(left - 1);
    expect(ctx.device.target).toBe("source");
    await expect(act("use")).rejects.toThrow("unavailable");
  });
  it("misses ties and never rolls damage or updates the actor on a miss", async () => {
    const actor = { _applyDamage: vi.fn() },
      die = vi.fn(async () => ({ total: 6 }));
    const shot = await rollShot({ base: 10, luck: 1, dv: 17 }, guns.ar, die);
    expect(shot.hit).toBe(false);
    expect(die).toHaveBeenCalledTimes(1);
    await applyShot(actor, shot, guns.ar);
    expect(actor._applyDamage).not.toHaveBeenCalled();
  });
  it("resolves optional evasion, critical bonus and AP through the system damage pipeline", async () => {
    const rolls = [
      { total: 7 },
      { total: 2 },
      {
        total: 17,
        dice: [{ results: [6, 6, 2, 3].map((result) => ({ result })) }],
      },
    ];
    const result = await rollShot(
      { base: 8, luck: 0, defense: 10, evade: true, dv: 20 },
      guns.pistol,
      async () => rolls.shift(),
    );
    const actor = { _applyDamage: vi.fn() };
    await applyShot(actor, result, guns.pistol);
    expect(result).toMatchObject({
      total: 15,
      dv: 12,
      damage: 17,
      bonus: 5,
      hit: true,
    });
    expect(actor._applyDamage).toHaveBeenCalledWith(
      17,
      5,
      "body",
      2,
      "armorPiercing",
      0,
      0,
      true,
      expect.objectContaining({ useShield: true, damageReductionAE: true }),
    );
  });
});
