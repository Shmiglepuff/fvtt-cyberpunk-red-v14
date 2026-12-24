import { describe, it, expect } from "vitest";
import {
  difficulty,
  opponent,
  turnAllowed,
  planTurn,
  doctrine,
} from "../../src/modules/combat/npc-planner.js";
const p = (x, y = 0) => ({ x, y });
const board = {
  distance: (a, b) => Math.hypot(a.x - b.x, a.y - b.y),
  step: () => 1,
  neighbors: ({ x, y }) => [p(x + 1, y), p(x - 1, y), p(x, y - 1), p(x, y + 1)],
  clear: () => true,
  free: (_a, b) => b.x >= 0 && b.x <= 18 && b.y >= 0 && b.y <= 6,
};
const gun = { id: "gun", row: 0, base: 13, power: 4, shots: 1 };
const blade = { id: "blade", row: -1, base: 13, power: 3, shots: 2 };
const enemy = {
  id: "enemy",
  walk: 6,
  run: 12,
  p: p(0),
  team: -1,
  hp: 30,
  max: 30,
};
const pc = {
  id: "hero",
  p: p(9),
  team: 1,
  hp: 40,
  max: 40,
  threat: 3,
  evade: 8,
};
const plan = (
  tactic = "auto",
  weapons = [gun],
  grid = board,
  targets = [pc],
  focus = "",
  unit = enemy,
) => planTurn(grid, unit, targets, weapons, tactic, focus);
describe("NPC tactics", () => {
  it.each([
    [0, 6, 13],
    [0, 6.1, 15],
    [3, 40, 13],
    [4, 100, 15],
    [0, 201, null],
    [4, 801, null],
    [-1, 2, 0],
    [-1, 2.1, null],
  ])("uses the RED range table for %i at %f", (row, dist, dv) =>
    expect(difficulty(row, dist)).toBe(dv),
  );
  it.each([
    { hidden: true },
    { down: true },
    { defeated: true },
    { hp: 0 },
    { team: 0 },
    { team: -1 },
    { level: "roof" },
    { id: enemy.id },
  ])("excludes illegal targets %o", (data) =>
    expect(opponent(enemy, { ...pc, ...data })).toBe(false),
  );
  it("never repeats a claimed turn, even when initiative is rewound", () => {
    expect(turnAllowed(1)).toBe(true);
    expect(turnAllowed(1, { round: 1 })).toBe(false);
    expect(turnAllowed(1, { round: 2 })).toBe(false);
    expect(turnAllowed(2, { round: 1 })).toBe(true);
  });
  it("selects different approaches for assault, marksman, sentry and withdrawal", () => {
    expect(doctrine("auto", 0.2, [gun])).toBe("retreat");
    expect(doctrine("auto", 1, [{ ...gun, row: 4 }])).toBe("sniper");
    expect(plan("guard").meters).toBeLessThanOrEqual(2);
    expect(plan("assault").meters).toBeGreaterThan(2);
    expect(plan("flank").move.some((v) => v.y > 0)).toBe(true);
    expect(
      plan("retreat", [gun], board, [pc], "", { ...enemy, p: p(5) }).back
        .length,
    ).toBeGreaterThan(0);
  });
  it("uses a firing lane and returns behind cover on one movement budget", () => {
    const turn = plan("assault", [gun], { ...board, clear: (q) => q.y >= 1 });
    expect(turn.action).toBe("attack");
    expect(turn.move.at(-1).y).toBeGreaterThanOrEqual(1);
    expect(turn.back.at(-1).y).toBe(0);
    expect(turn.meters).toBeLessThanOrEqual(enemy.walk);
  });
  it("respects a wall and pivots around its end", () => {
    const turn = plan(
      "flank",
      [blade],
      { ...board, free: (a, b) => board.free(a, b) && !(b.x === 2 && b.y < 2) },
      [{ ...pc, p: p(5) }],
      "",
      { ...enemy, walk: 8 },
    );
    expect(turn.move).toContainEqual(p(2, 2));
    expect(turn.action).toBe("attack");
    expect(turn.range).toBeLessThanOrEqual(2);
  });
  it("cannot shoot through total cover, even with a GM target", () => {
    const turn = plan(
      "assault",
      [gun],
      { ...board, clear: () => false },
      [pc],
      pc.id,
    );
    expect(turn.action).not.toBe("attack");
  });
  it("does not cross an occupied corridor", () => {
    const turn = plan("brawler", [blade], {
      ...board,
      free: (a, b) => board.free(a, b) && b.x < 3,
    });
    expect(turn.move.at(-1).x).toBeLessThan(3);
    expect(turn.action).not.toBe("attack");
  });
  it("spends the action on running only when a melee strike cannot reach", () => {
    expect(plan("brawler", [blade]).action).toBe("run");
    expect(plan("brawler", [blade], board, [{ ...pc, p: p(7) }]).action).toBe(
      "attack",
    );
  });
  it("chooses a wounded opponent, allows a forced focus and never targets an absent unit", () => {
    const wounded = { ...pc, id: "low", hp: 4, p: p(10) };
    expect(plan("guard", [gun], board, [pc, wounded]).target).toBe("low");
    expect(plan("guard", [gun], board, [pc, wounded], pc.id).target).toBe(
      pc.id,
    );
    expect(plan("guard", [gun], board, [], pc.id).action).toBe("wait");
  });
  it.each(["unjam", "reload"])(
    "spends its action on %s if no shot is available",
    (service) => {
      const turn = plan("auto", [{ ...gun, service }, blade]);
      expect(turn.action).toBe(service);
    },
  );
});
it("closes on an opponent while shooting if a brawler cannot reach this turn", () => {
  const turn = plan("brawler", [gun, blade]);
  expect(turn.weapon.id).toBe("gun");
  expect(turn.range).toBe(3);
  expect(turn.meters).toBe(enemy.walk);
});
