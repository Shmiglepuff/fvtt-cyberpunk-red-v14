import {
  compareTie,
  resolveTies,
} from "../../src/modules/combat/initiative-ties.js";
import { describe, it, expect } from "vitest";
import {
  draw,
  architecture,
  missions,
  rosterFor,
  placeTokens,
} from "../../src/modules/gm-console/apps/encounter-plan.js";
import {
  normalize,
  blankRun,
  play,
  projection,
  geometry,
  newRound,
  endedTurn,
} from "../../src/modules/apps/netrunning/site-engine.js";
import { enemies } from "../../src/modules/apps/netrunning/site-layout.js";
const site = { id: "lab", name: "Lab", range: 6, x: 0, y: 0 };
describe("GM encounters", () => {
  it("exhausts choices before repeating and avoids a repeat at cycle boundaries", () => {
    const history = [],
      pool = [1, 2, 3, 4, 5, 6];
    const results = Array.from({ length: 12 }, () =>
      draw(pool, history, () => 0.5),
    );
    expect(new Set(results.slice(0, 6)).size).toBe(6);
    expect(new Set(results.slice(6)).size).toBe(6);
    expect(results[6]).not.toBe(results[5]);
  });
  it("respects filtered actor pools and caps individual stacks", () => {
    const pool = ["a", "b", "c"].map((key) => ({ key, weight: 1 }));
    const h = [];
    const first = rosterFor(pool, 1, 1, h, () => 0);
    const second = rosterFor(pool, 1, 1, h, () => 0);
    expect([...first.keys()]).not.toEqual([...second.keys()]);
    expect(rosterFor(pool.slice(0, 1), 20, 3, h).get("a").count).toBe(20);
    expect(rosterFor([], 4, 1, h).size).toBe(0);
  });
  it.each([0, 1, 2, 3])(
    "places formation %i within the scene without covering occupied or large tokens",
    (formation) => {
      const tokens = [
        { width: 2, height: 2 },
        ...Array(5).fill({ width: 1, height: 1 }),
      ];
      const fixed = { x: 100, y: 100, width: 20, height: 20 };
      const used = [fixed];
      const placed = placeTokens(
        tokens,
        formation,
        { x: 100, y: 100 },
        10,
        { x: 100, y: 100, width: 80, height: 70 },
        used,
        (p) => p,
      );
      for (const token of placed) {
        const { x, y } = token,
          width = token.width * 10,
          height = token.height * 10;
        expect(
          x >= 100 && x + width <= 180 && y >= 100 && y + height <= 170,
        ).toBe(true);
        expect(
          used.some(
            (r) =>
              x < r.x + r.width &&
              x + width > r.x &&
              y < r.y + r.height &&
              y + height > r.y,
          ),
        ).toBe(false);
        used.push({ x, y, width, height });
      }
    },
  );
  it("aborts full scenes", () => {
    expect(() =>
      placeTokens(
        [{ width: 2, height: 2 }],
        0,
        { x: 0, y: 0 },
        10,
        { x: 0, y: 0, width: 10, height: 10 },
        [],
        (p) => p,
      ),
    ).toThrow();
  });
  it.each([0, 1, 2, 3])(
    "builds a shared lobby, a fork, an objective and one root at tier %i",
    (rating) => {
      const h = {};
      for (let i = 0; i < 60; i++) {
        const raw = architecture(i % missions.length, rating, h, () => i / 60);
        const plan = normalize({ ...site, ...raw });
        const { nodes } = plan;
        const { levels, h: bottom } = geometry(nodes);
        expect(nodes.filter((n) => n.parent === nodes[0].id)).toHaveLength(1);
        expect(nodes.filter((n) => n.parent === nodes[1].id)).toHaveLength(2);
        expect(nodes.filter((n) => levels[n.id] === bottom)).toHaveLength(1);
        expect(
          nodes.some(
            (n) => n.kind === "controlnode" && n.dv === 6 + rating * 2,
          ),
        ).toBe(true);
        const guards = blankRun(plan).guards;
        expect(new Set(guards.map((g) => g.id)).size).toBe(guards.length);
        expect(guards.some((g) => g.id.startsWith("support:"))).toBe(
          rating >= 2,
        );
        expect(nodes.flatMap((n) => enemies(n))).toEqual(guards);
      }
    },
  );
  it("recognizes forward turns including the round boundary but ignores rewinds and start", () => {
    const prev = { round: 1, turn: 2, combatantId: "x" };
    expect(endedTurn(prev, { round: 2, turn: 0 }, 1)).toBe("x");
    expect(endedTurn(prev, { round: 1, turn: 3 }, 1)).toBe("x");
    expect(endedTurn(prev, prev, 1)).toBeNull();
    expect(endedTurn(prev, { round: 1, turn: 1 }, -1)).toBeNull();
    expect(endedTurn({ ...prev, round: 0 }, prev, 1)).toBeNull();
  });
});
async function fight(ice, support, dice) {
  const plan = normalize({
    ...site,
    nodes: [
      { id: "lobby", kind: "blackice", ice, support, dv: 6 },
      { id: "data", kind: "file", parent: "lobby", dv: 6 },
    ],
  });
  const r = blankRun(plan);
  const c = {
    key: "runner",
    ap: 4,
    rank: 4,
    mod: 0,
    luck: 0,
    log: () => {},
    damage: 0,
    effects: [],
    programs: [],
    roll: async () => {
      if (!dice.length) throw Error("unexpected roll");
      return dice.shift();
    },
  };
  const act = (op, id) => play(plan, r, c, { op, id });
  await act("in");
  return {
    r,
    c,
    act,
    m: r.members.runner,
    view: () => projection(plan, r, "runner"),
  };
}
describe("Black ICE groups", () => {
  it("rolls both ambushes, resolves a tie for the defender and targets the second guard independently", async () => {
    const { r, c, act, view } = await fight(
      "raven",
      "wisp",
      [5, 5, 8, 2, 4, 1, 9, 6],
    );
    expect(c.damage).toBe(4);
    expect(view().nodes[0].ice).toHaveLength(2);
    await act("attack", "support:lobby");
    expect(r.guards.map((g) => g.rez)).toEqual([15, 9]);
    expect(c.ap).toBe(2);
    expect(c.bouts.map((e) => e.hit)).toEqual([false, true, true]);
  });
  it("tracks a runner across floors with no active programs and waits for its next turn", async () => {
    const { c, act, r } = await fight("killer", "", [1, 8, 2, 12]);
    await act("move", "data");
    await act("round");
    expect(r.guards[0]).toMatchObject({ loc: "data", target: "runner" });
    c.programs.push({
      id: "a",
      toggle: true,
      rule: "speed",
      name: "A",
      def: 0,
      rez: 7,
    });
    await act("program", "a");
    expect(c.bouts).toBeUndefined();
    await act("round");
    expect(c.bouts[0]).toMatchObject({ phase: "strike", damage: 12 });
    expect(c.damage).toBe(0);
  });
  it("counts two locked turns after a Kraken strike before the player acts", async () => {
    const { m, act } = await fight("kraken", "", [1, 9, 10, 1, 8]);
    await act("round");
    for (let i = 0; i < 2; i++) {
      newRound(m);
      await expect(act("move", "data")).rejects.toThrow("locked");
    }
    newRound(m);
    await act("move", "data");
    expect(m.loc).toBe("data");
  });
  it("does not stack fire from two Hellhounds", async () => {
    const { c } = await fight("hellhound", "hellhound", [9, 1, 6, 9, 1, 7]);
    expect(c.effects).toEqual([{ key: "fire" }]);
    expect(c.damage).toBe(13);
  });
});
describe("initiative", () => {
  it("rerolls only remaining ties without replacing the original initiative", async () => {
    const rows = [{ dice: [] }, { dice: [] }, { dice: [] }],
      rolls = [7, 7, 8, 2, 9];
    await resolveTies(rows, async () => rolls.shift());
    expect(rows.map((r) => r.dice)).toEqual([[7, 2], [7, 9], [8]]);
    const previous = structuredClone(rows);
    rows.push({ dice: [] });
    const extra = [7, 5];
    await resolveTies(rows, async () => extra.shift());
    expect(rows.slice(0, 3)).toEqual(previous);
    expect(
      rows.sort((a, b) => compareTie(a.dice, b.dice)).map((r) => r.dice),
    ).toEqual([[8], [7, 9], [7, 5], [7, 2]]);
  });
});
