import { describe, it, expect } from "vitest";
import {
  route,
  sample,
  passage,
  radius,
  distance,
} from "../../src/modules/apps/netrunning/net-passage.js";
import { strike } from "../../src/modules/apps/netrunning/net-strike.js";
import { Scene, PerspectiveCamera } from "../../src/assets/three-net.js";
import {
  iceTypes,
  normalize,
  blankRun,
  projection,
} from "../../src/modules/apps/netrunning/site-engine.js";
import {
  bearings,
  spatialData,
  headingStep,
  turnDelta,
} from "../../src/modules/apps/netrunning/net-spatial.js";
import { studio } from "../../src/modules/apps/netrunning/net-sculpt.js";
import { construct } from "../../src/modules/apps/netrunning/net-room.js";
const net = normalize({
  id: "world",
  name: "LAB",
  range: 6,
  x: 0,
  y: 0,
  nodes: [
    { id: "a", kind: "password", secret: "key42", dv: 6 },
    { id: "b", kind: "controlnode", parent: "a", dv: 6, device: "door" },
    { id: "c", kind: "blackice", parent: "b", ice: "raven", dv: 6 },
    {
      id: "d",
      kind: "file",
      parent: "b",
      name: "secretRoom",
      text: "secretFile",
      dv: 6,
    },
  ],
});
const title = (n) => n.name || n.kind;
function session() {
  const r = blankRun(net);
  r.members.p = { seen: ["a"], loc: "a", read: [], used: [], copied: [] };
  return r;
}
const spatial = (r) => {
  const { nodes, loc, companions } = projection(net, r, "p");
  return spatialData(nodes, loc, companions, null, title);
};
describe("First-person NET branches", () => {
  it("tracks the server's allowed exits including the way back and never projects secrets", () => {
    const r = session();
    expect(bearings(spatial(r), "a")).toEqual([]);
    r.open.push("a");
    expect(bearings(spatial(r), "a").map((n) => n.id)).toEqual(["b"]);
    r.members.p.loc = "b";
    r.members.p.seen.push("b");
    const nodes = spatial(r);
    expect(JSON.stringify(nodes)).not.toMatch(
      /secretRoom|key42|secretFile|raven/,
    );
    const gates = bearings(nodes, "b");
    expect(gates.map((n) => n.id)).toEqual(["c", "d", "a"]);
    expect(gates[0].angle).toBe(-gates[1].angle);
    expect(gates[2].back).toBe(true);
    expect(headingStep(gates, 0, 1)).toBeCloseTo(gates[1].angle);
    expect(headingStep(gates, gates[1].angle, 1)).toBeCloseTo(Math.PI);
    expect(turnDelta(Math.PI - 0.01, -Math.PI + 0.01)).toBeCloseTo(0.02);
    expect(headingStep([], 0, -1)).toBeCloseTo(-Math.PI / 2);
    r.open = [];
    expect(bearings(spatial(r), "a")).toEqual([]);
  });
  it("keeps all exits selectable even on wide floors", () => {
    const nodes = [{ id: "a" }];
    for (let i = 1; i < 96; i++) {
      nodes.push({ id: String(i), parent: "a", near: true });
      const angles = bearings(nodes, "a").map((d) => d.angle);
      expect(new Set(angles).size).toBe(i);
      expect(angles.every((a) => a && Math.abs(a) < Math.PI)).toBe(true);
    }
  });
  it("moves active guards with their targets and hides defeated guards", () => {
    const r = session();
    r.members.p.loc = "b";
    r.members.p.seen.push("b", "c");
    Object.assign(r.guards[0], { loc: "b", target: "p" });
    expect(spatial(r)[1].ice).toEqual([
      { id: "c", kind: "raven", rez: 15, chase: true },
    ]);
    expect(spatial(r)[2].ice).toEqual([]);
    r.guards[0].rez = 0;
    expect(spatial(r)[1].ice).toEqual([]);
  });
  it("keeps ICE distortion off the avatar, floor and holograms, including after defeat", () => {
    const r = session();
    r.members.p.loc = "c";
    r.members.p.seen.push("b", "c");
    for (const rez of [9, 0]) {
      r.guards[0].rez = rez;
      const scene = new Scene(),
        kit = studio(scene);
      construct(
        kit,
        { first: true, loc: "c", accent: 0xbfefff, nodes: spatial(r) },
        () => {},
      );
      kit.build();
      const flags = new Set();
      for (const batch of scene.children) {
        const bits = batch.geometry.getAttribute("guard");
        expect(bits.count).toBe(batch.count);
        for (const value of bits.array) flags.add(value);
        if (batch.material.transparent)
          expect(bits.array.every((x) => x === 0)).toBe(true);
      }
      expect(flags).toEqual(new Set(rez ? [0, 1] : [0]));
      kit.dispose();
    }
  });
  it("aligns both thresholds and ends in the destination on each branch and in reverse", () => {
    for (const [from, to] of [
      ["a", "b"],
      ["b", "c"],
      ["b", "d"],
      ["d", "b"],
      ["c", "b"],
      ["b", "a"],
    ]) {
      const r = session(),
        scene = new Scene();
      r.open.push("a");
      r.members.p.seen.push("b", "c", "d");
      const room = (loc) => {
        r.members.p.loc = loc;
        const kit = studio(scene),
          level = construct(
            kit,
            { first: true, loc, accent: 0xbfefff, nodes: spatial(r) },
            () => {},
          );
        kit.build();
        return { level, kit };
      };
      const a = room(from),
        b = room(to);
      const view = { yaw: -0.34, pitch: 0.1, zoom: 1.13 };
      const fx = { key: "move", from, to };
      const plan = route(a.level, b.level, fx, view);
      expect(route(a.level, b.level, { ...fx, key: "miss" }, view)).toBeNull();
      expect(route(a.level, b.level, { ...fx, to: from }, view)).toBeNull();
      expect(
        route(a.level, b.level, { ...fx, key: "slide" }, view).duration,
      ).toBeLessThan(plan.duration);
      const trip = passage(scene, plan, a.kit);
      const first = sample(plan, 0),
        last = sample(plan, plan.duration);
      expect(turnDelta(first.yaw + plan.rotation, view.yaw)).toBeCloseTo(0);
      expect(first.zoom).toBeCloseTo(view.zoom);
      expect(first.pitch).toBeCloseTo(view.pitch);
      expect(last.done).toBe(true);
      for (const field of ["x", "z", "yaw", "roll"])
        expect(last[field]).toBeCloseTo(0);
      expect(last.travelled).toBeCloseTo(distance);
      expect(last.pitch).toBeCloseTo(-0.095);
      const entry = plan.entry.angle;
      const exit = plan.exit.angle - plan.rotation;
      expect(Math.sin(exit) * radius + plan.origin.x).toBeCloseTo(
        Math.sin(entry) * (distance - radius),
      );
      expect(-Math.cos(exit) * radius + plan.origin.z).toBeCloseTo(
        -Math.cos(entry) * (distance - radius),
      );
      let before = first;
      for (let ms = 16; ms < plan.duration; ms += 16) {
        const p = sample(plan, ms);
        expect(p.travelled).toBeGreaterThanOrEqual(before.travelled);
        expect(Math.hypot(p.x - before.x, p.z - before.z)).toBeLessThan(0.25);
        if (Math.abs(p.travelled - radius) < 0.3) expect(p.exitOpen).toBe(1);
        if (Math.abs(p.travelled - distance + radius) < 0.3)
          expect(p.entryOpen).toBe(1);
        before = p;
      }
      trip.update(sample(plan, plan.duration / 2), 1);
      trip.dispose();
      b.kit.dispose();
      expect(scene.children).toHaveLength(0);
    }
  });
  it("builds and animates every ICE type and the overview avatar, leaving the plan untouched", () => {
    const r = session();
    r.members.p.loc = "c";
    r.members.p.seen.push("b", "c");
    const before = JSON.stringify(r);
    for (const first of [true, false]) {
      for (const kind of Object.keys(iceTypes)) {
        const nodes = spatial(r);
        nodes.find((n) => n.id === "c").ice[0].kind = kind;
        const scene = new Scene(),
          kit = studio(scene),
          model = { nodes, loc: "c", first, accent: 0x00ffff };
        const labels = [];
        const level = construct(kit, model, (n) => labels.push(n.id));
        expect(labels).toContain("c");
        expect(first ? level.display : model.hero).toBeDefined();
        kit.build();
        expect(scene.children.length).toBeLessThan(18);
        const matrices = () =>
          scene.children.flatMap((m) => Array.from(m.instanceMatrix.array));
        kit.update(0);
        const a = matrices();
        kit.update(1.5);
        const b = matrices();
        expect(a.every(Number.isFinite) && b.every(Number.isFinite)).toBe(true);
        expect(b.some((v, i) => v !== a[i])).toBe(true);
        kit.dispose();
        expect(scene.children).toHaveLength(0);
      }
    }
    expect(JSON.stringify(r)).toBe(before);
  });
});

describe("ICE choreography", () => {
  it("animates distinct guard strikes and all player attacks, then frees their batches", () => {
    const r = session(),
      scene = new Scene(),
      camera = new PerspectiveCamera();
    r.members.p.loc = "c";
    r.members.p.seen.push("b", "c");
    const arts = new Set();
    function check(event, existing) {
      r.guards[0].kind = event.kind;
      r.guards[0].rez = existing ? 15 : 0;
      const kit = studio(scene),
        level = construct(
          kit,
          { first: true, loc: "c", accent: 0xbfefff, nodes: spatial(r) },
          () => {},
        );
      kit.build();
      const count = scene.children.length;
      const clip = strike(scene, level, event);
      arts.add(clip.art);
      for (const u of [0, 0.28, 0.49, 0.59, 0.9, 1]) {
        camera.position.set(0, 1.72, 0);
        camera.rotation.set(-0.095, 0, 0, "YXZ");
        camera.fov = 65;
        const feedback = clip.update(u, u * 2, camera);
        kit.update(u * 2);
        expect(Number.isFinite(camera.fov + feedback)).toBe(true);
        if (u === 0.49) {
          if (existing && event.phase !== "attack")
            expect(level.actors.get("c").position.z).toBeGreaterThan(0.5);
          for (const batch of scene.children)
            expect(batch.instanceMatrix.array.every(Number.isFinite)).toBe(
              true,
            );
        }
      }
      clip.dispose();
      clip.dispose();
      expect(scene.children.length).toBe(count);
      if (existing) expect(level.actors.get("c").position.z).toBe(0);
      kit.dispose();
      expect(scene.children.length).toBe(0);
    }
    for (const kind of Object.keys(iceTypes))
      check({ phase: "strike", kind, id: "c", hit: true }, true);
    expect(arts.size).toBe(12);
    for (const art of ["sword", "hammer", "custom", null]) {
      check(
        {
          art,
          program: art,
          id: "c",
          kind: "raven",
          phase: "attack",
          hit: false,
        },
        true,
      );
      check(
        {
          art,
          program: art,
          id: "c",
          kind: "raven",
          phase: "attack",
          hit: true,
          remaining: 0,
        },
        false,
      );
    }
    expect(arts.size).toBe(16);
    check(
      { phase: "demon", id: "demon", kind: "imp", hit: true, blocked: true },
      false,
    );
  });
});
