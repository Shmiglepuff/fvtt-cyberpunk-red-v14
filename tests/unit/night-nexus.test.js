import { describe, it, expect } from "vitest";
import {
  accepts,
  permitted,
  requestIds,
  routes,
  arrange,
  moveBatch,
  fractionOfDay,
  environment,
} from "../../src/modules/gm-console/nexus/routing.js";

const owner = { id: "runner", isGM: false };
const observer = (_u, level) => level === "OBSERVER";
const scene = {
  testUserPermission: observer,
  grid: { size: 100 },
  initialLevel: { id: "ground" },
  width: 300,
  height: 200,
  dimensions: { sceneX: 100, sceneY: 100 },
  tokens: [{ x: 100, y: 100, width: 1, height: 1 }],
};
describe("Night City Nexus", () => {
  it("hides private destinations and honors Foundry permissions on open ones", () => {
    expect(permitted(owner, scene, {})).toBe(false);
    expect(permitted(owner, scene, { open: true })).toBe(true);
    expect(
      permitted(owner, { testUserPermission: () => false }, { open: true }),
    ).toBe(false);
    expect(permitted(owner, { active: true }, { open: true })).toBe(true);
    expect(permitted({ isGM: true }, scene, {})).toBe(true);
  });
  it("only lets players take unlocked, visible tokens they own", () => {
    const token = {
      actor: { testUserPermission: (_u, level) => level === "OWNER" },
    };
    expect(accepts(owner, token)).toBe(true);
    for (const override of [
      { locked: true },
      { hidden: true },
      { actor: { testUserPermission: observer } },
    ])
      expect(accepts(owner, { ...token, ...override })).toBe(false);
    expect(accepts(owner, null)).toBe(false);
  });
  it("checks input before resolving documents", () => {
    expect(requestIds(["id", "id"])).toEqual(["id"]);
    expect(requestIds(new Array(51).fill("a"))).toEqual([]);
    expect(requestIds([3])).toEqual([]);
    expect(
      routes({ districts: ["watson", "watson", "dogtown", "unknown"] }),
    ).toEqual(["watson", "dogtown"]);
    expect(routes({})).toEqual(["other"]);
  });
  it("keeps scene padding, actor overrides, levels and occupied tiles in mind", () => {
    const batch = arrange(scene, { x: 100, y: 100, elevation: 3 }, [
      { _id: "old", delta: { hp: 7 } },
      {},
      {},
    ]);
    const positions = batch.map((o) => [o.x, o.y].join());
    expect(new Set(positions).size).toBe(3);
    expect(positions).not.toContain("100,100");
    expect(batch[0]).toMatchObject({
      delta: { hp: 7 },
      level: "ground",
      elevation: 3,
    });
    expect(batch[0]).not.toHaveProperty("_id");
    expect(arrange(scene, null, [{ width: 3, height: 2 }])).toBeNull();
  });
  it("keeps the only remaining copy if the source deletion is partial", async () => {
    const tokens = ["a", "b"].map((id) => ({ id, toObject: () => ({}) }));
    const from = {
      tokens: new Map(tokens.map((t) => [t.id, t])),
      deleteEmbeddedDocuments: async () => from.tokens.delete("a"),
    };
    const removed = [];
    const dest = {
      ...scene,
      createEmbeddedDocuments: async () => [{ id: "A" }, { id: "B" }],
      deleteEmbeddedDocuments: async (_, ids) => removed.push(...ids),
    };
    await expect(moveBatch(from, dest, tokens)).rejects.toThrow(
      "partial deletion",
    );
    expect(removed).toEqual(["B"]);
  });
  it("rolls the clock forward past midnight and maps Night City weather", () => {
    expect(fractionOfDay(23 * 3600, 1)).toBe(7200);
    expect(fractionOfDay(0, 0)).toBe(0);
    expect(environment("heavyRain")).toBe("rainStorm");
    expect(environment("clear")).toBe("");
  });
});
