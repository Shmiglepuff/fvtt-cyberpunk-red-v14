import { describe, it, expect } from "vitest";
import {
  iceTypes,
  normalize,
  blankRun,
  projection,
} from "../../src/modules/apps/netrunning/site-engine.js";
import { iceModel } from "../../src/modules/apps/netrunning/site-ice.js";
import {
  introduction,
  layout,
  enemies,
  feedback,
} from "../../src/modules/apps/netrunning/site-layout.js";
const plan = () =>
  normalize({
    id: "vault",
    name: "Vault",
    range: 6,
    x: 0,
    y: 0,
    palette: "watch",
    nodes: [
      { id: "a", kind: "password", dv: 6, secret: "secret" },
      {
        id: "b",
        kind: "blackice",
        ice: "raven",
        dv: 4,
        parent: "a",
        pos: [101, 203],
      },
      {
        id: "c",
        kind: "file",
        name: "hidden-title",
        text: "hidden-body",
        dv: 8,
        parent: "b",
      },
      {
        id: "d",
        kind: "controlnode",
        device: "turret",
        target: "private-id",
        dv: 6,
        parent: "b",
      },
    ],
  });
describe("isometric architecture", () => {
  it("has a distinct silhouette for every supported ICE and rejects arbitrary markup", () => {
    const sprites = Object.keys(iceTypes).map((k) => iceModel(k));
    expect(
      sprites.every((v) => v.includes("<svg") && v.includes("<path")),
    ).toBe(true);
    expect(new Set(sprites.map((s) => s.slice(s.indexOf("<path")))).size).toBe(
      sprites.length,
    );
    expect(iceModel("__proto__")).toBe("");
    expect(iceModel("<div>")).toBe("");
  });
  it("normalizes legacy plans without access to untrusted CSS and coordinates", () => {
    const p = plan();
    expect(p.palette).toBe("watch");
    expect(p.nodes[1].pos).toEqual([101, 203]);
    p.palette = "bad";
    p.nodes[1].pos = ["calc(100%)", 1];
    expect(normalize(p).palette).toBe("neon");
    expect(normalize(p).nodes[1].pos).toBeUndefined();
  });
  it("previews only the entry and never forwards layout, file, device, or secret data", () => {
    const p = plan(),
      run = blankRun(p);
    expect(introduction(p).nodes.map((n) => n.id)).toEqual(["a"]);
    run.members.demo = {
      loc: "b",
      seen: ["a", "b"],
      read: [],
      copied: [],
      used: [],
    };
    const shown = projection(p, run, "demo");
    expect(shown.nodes.at(-1).kind).toBe("fog");
    expect(shown.palette).toBe("watch");
    for (const data of [
      "secret",
      "private-id",
      "hidden-title",
      "hidden-body",
      '"pos"',
    ])
      expect(JSON.stringify(shown)).not.toContain(data);
    expect(enemies(shown.nodes.at(-1), run.guards)).toEqual([]);
  });
  it("positions only visible branches and keeps independent GM coordinates", () => {
    const p = plan(),
      grid = layout(p.nodes),
      custom = layout(p.nodes, true);
    expect(custom.points.get("b").x + custom.left).toBe(101);
    expect(grid.points.get("b").x + grid.left).not.toBe(101);
    expect(grid.points.get("c").y).toBe(grid.points.get("d").y);
    expect(grid.points.get("c").x).not.toBe(grid.points.get("d").x);
    for (const g of [grid, custom])
      for (const point of g.points.values()) {
        expect(point.x).toBeGreaterThanOrEqual(75);
        expect(point.y).toBeGreaterThanOrEqual(78);
        expect(point.x + 185).toBeLessThanOrEqual(g.width);
      }
  });
  it("renders moving guards once at their current location and removes defeated ICE", () => {
    const p = plan(),
      r = blankRun(p);
    r.guards[0].loc = "c";
    expect(enemies(p.nodes[1], r.guards)).toEqual([]);
    expect(enemies(p.nodes[2], r.guards)).toHaveLength(1);
    r.guards[0].rez = 0;
    expect(enemies(p.nodes[2], r.guards)).toEqual([]);
  });
  it("derives effects from the confirmed result, distinguishing misses from destruction", () => {
    const snapshot = (rez) => ({
      connected: {
        id: "vault",
        loc: "b",
        nodes: [{ id: "b", ice: rez ? [{ id: "b", rez }] : [] }],
      },
    });
    const hit = (rez, program) =>
      feedback(snapshot(15), snapshot(rez), "attack", { id: "b", program });
    expect(hit(15)).toBe("miss");
    expect(hit(9)).toBe("zap");
    expect(hit(7, "sword")).toBe("blade");
    expect(hit(0)).toBe("destroy");
    expect(feedback(snapshot(12), snapshot(12), "view", {})).toBe("");
    expect(feedback(snapshot(12), null, "out", {})).toBe("exit");
  });
});
