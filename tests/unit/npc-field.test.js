import { it, expect, describe } from "vitest";
import {
  planTurn,
  barrierBetween,
} from "../../src/modules/combat/npc-planner.js";
import {
  electronics,
  smokePenalty,
} from "../../src/modules/combat/npc-field.js";
import { settings } from "../../src/modules/combat/npc-squad.js";
import {
  crosses,
  expired,
  intersect,
  preference,
  fits,
  payloadScore,
} from "../../src/modules/combat/npc-doctrine.js";
const p = (x, y = 0) => ({ x, y });
const board = {
  scale: 1,
  step: () => 1,
  distance: (a, b) => Math.hypot(a.x - b.x, a.y - b.y),
  neighbors: ({ x, y }) => [p(x + 1, y), p(x - 1, y), p(x, y + 1), p(x, y - 1)],
  free: (_a, b) => b.x >= 0 && b.x <= 16 && b.y >= 0 && b.y <= 6,
  clear: () => true,
  snap: (q) => q,
};
const target = { id: "player", p: p(14), hp: 30, max: 30, evade: 6, threat: 3 };
const self = { p: p(0), walk: 4, run: 8, hp: 30, max: 30 };
const gun = { row: 3, base: 12, power: 5, shots: 1 };
const wall = { c: [8, -10, 8, 10], id: "wall", hp: 5 };
const orders = (b, a = self) =>
  planTurn({ ...board, ...b }, a, [target], [gun], "assault", "");
describe("field tactics", () => {
  it("requires opt-in for each new action and never enables unrelated ammunition", () => {
    const opts = settings({ enabled: true });
    for (const type of ["smoke", "flashbang", "emp"]) {
      expect(fits(type, opts)).toBe(false);
      expect(fits(type, { ...opts, [type]: true })).toBe(true);
    }
    expect(opts.breach).toBe(false);
    expect(opts.escape).toBe(false);
    expect(fits("armorPiercing", opts)).toBe(true);
    expect(fits("incendiary", opts)).toBe(false);
  });
  it("does not treat internal slot groups as electronics, or disable protected implants", () => {
    const implant = (id, type) => ({
      id,
      name: id,
      type: "cyberware",
      system: { isInstalled: true, isFoundational: true, type },
    });
    const deck = { type: "cyberdeck", name: "Deck", id: "deck", system: {} };
    const leg = implant("leg", "cyberLeg");
    const shield = { ...implant("Hardened Shielding", "cyberLeg") };
    shield.system.installedIn = ["leg"];
    const items = [
      deck,
      leg,
      shield,
      implant("eye", "cyberEye"),
      ...["cyberwareInternal", "cyberwareExternal", "fashionware"].map((type) =>
        implant("slot", type),
      ),
    ];
    expect(electronics({ items }).map((i) => i.id)).toEqual(["deck", "eye"]);
  });
  it("does not stack smoke or penalize IR optics and other scene levels", () => {
    const zone = { x: 4, y: 0, r: 1, level: "roof" };
    const ray = (level, optics) =>
      smokePenalty([zone, zone], p(1), p(8), level, optics);
    expect(ray("roof", false)).toBe(-4);
    expect(ray("street", false)).toBe(0);
    expect(ray("roof", true)).toBe(0);
  });
  it("chooses a special throw based on the targets and mission", () => {
    expect(payloadScore("emp", [target], "guard", [])).toBe(-Infinity);
    expect(
      payloadScore("emp", [{ electronics: 2 }], "guard", []),
    ).toBeGreaterThan(payloadScore("armorPiercing", [target], "guard", []));
    expect(payloadScore("flashbang", [{ flashSafe: true }], "guard", [])).toBe(
      -Infinity,
    );
    expect(payloadScore("smoke", [target], "retreat", [])).toBeGreaterThan(
      payloadScore("flashbang", [target], "retreat", []),
    );
    expect(payloadScore("smoke", [{ optics: true }], "guard", [])).toBe(
      -Infinity,
    );
  });
  it("correctly clips smoke rays, wall segments and stationary points", () => {
    const zone = { x: 5, y: 1, r: 2 };
    expect(crosses(p(1), p(10), zone)).toBe(true);
    expect(crosses(p(10, 6), p(1, 6), zone)).toBe(false);
    expect(crosses(p(4), p(4), zone)).toBe(true);
    expect(crosses(p(4, 8), p(4, 4), zone)).toBe(false);
    expect(intersect(p(1), p(12), wall.c).x).toBe(8);
    expect(intersect(p(1), p(4), wall.c)).toBeNull();
  });
  it("only attacks a marked, exposed section and never shoots through an unmarked wall", () => {
    const clear = (a, b) => !intersect(a, b, wall.c);
    expect(orders({ clear }).action).not.toBe("breach");
    expect(orders({ clear, walls: [wall] }).action).toBe("breach");
    expect(orders({ clear, walls: [wall] }).dv).toBe(16);
    expect(
      barrierBetween({ clear: () => false, walls: [wall] }, p(1), p(14)),
    ).toBeNull();
  });
  it.each([
    [3, "hide", 3],
    [6, "run", 6],
    [11, "run", 8],
  ])("seeks cover at %i m with the correct action cost", (n, type, m) => {
    const turn = orders(
      { clear: (a, b) => a.x < n || b.x < n },
      { ...self, pinned: target.p },
    );
    expect(turn.action).toBe(type);
    expect(turn.meters).toBe(m);
    expect(turn.forced).toBe(true);
    expect(turn.weapon).toBeUndefined();
  });
  it("only uses a remaining action after reaching cover within MOVE", () => {
    const other = { ...target, id: "flanker", p: p(7, 4) };
    const turn = planTurn(
      {
        ...board,
        clear: (a, b) => a.y > 0 || b.y > 0 || a.x < 2 || b.x < 2,
        free: (_, q) => q.y === 0 && q.x >= 0,
      },
      { ...self, pinned: target.p },
      [target, other],
      [gun],
      "guard",
      "",
    );
    expect(turn.action).toBe("attack");
    expect(turn.target).toBe("flanker");
    expect(turn.meters).toBe(2);
  });
  it("keeps all difficulties on the same DV and budgets", () => {
    for (const level of ["easy", "normal", "hard"]) {
      const turn = orders({ difficulty: level });
      expect(turn.meters).toBeLessThanOrEqual(4);
      expect(turn.weapon.base).toBe(12);
      expect(turn.dv).toBe(15);
    }
    expect(preference("hard", { ...target, hp: 3 }, 3)).toBeGreaterThan(
      preference("hard", target, 3),
    );
    expect(preference("easy", target, 3)).toBeGreaterThan(
      preference("easy", target, 20),
    );
  });
  it("expires at the original initiative after twenty rounds", () => {
    const timer = { end: 22, turn: 3, combat: "id", until: 100 },
      combat = { id: "id", started: true, round: 22, turn: 2 };
    expect(expired(timer, combat, 70)).toBe(false);
    expect(expired(timer, { ...combat, turn: 3 }, 70)).toBe(true);
    expect(expired(timer, null, 101)).toBe(true);
  });
});
