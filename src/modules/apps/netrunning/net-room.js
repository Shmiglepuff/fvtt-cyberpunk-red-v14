import * as T from "../../../assets/three-net.js";
import { crimson, beast, runner, pivot, V, TAU, PI } from "./net-sculpt.js";
import { rivalModel } from "./net-strike.js";
import { radius } from "./net-passage.js";
import { bearings } from "./net-spatial.js";
const ink = 0x101827,
  dark = 0x182439,
  steel = 0x334762,
  red = crimson,
  yellow = 0xbdfaff,
  ghost = 0x8c9daa;
const sides = [-1, 1];
const tint = (node, base) =>
  node.ice.length ? red : node.kind === "fog" ? ghost : base;
function station(kit, p, node, c) {
  const { part, bar, animate } = kit;
  const ob = pivot(p, 0, 1.45, 0);
  const box = (...args) => part(ob, "block", ...args);
  if (node.kind === "password") {
    box(steel, 0, -0.17, 0, 1.31, 0.96, 0.58);
    box(ink, 0, -0.17, 0.304, 1.2, 0.83, 0.052);
    for (const s of sides)
      box(c, s * 0.57, -0.17, 0.342, 0.04, 0.79, 0.05, true);
    part(ob, "disk", c, 0, -0.04, 0.37, 0.22, 0.07, 0.22, true).rotation.x =
      PI / 2;
    box(c, 0, -0.25, 0.36, 0.078, 0.3, 0.06, true);
    const arc = pivot(ob, node.active ? 0.31 : 0, 0.51, 0);
    for (const s of sides)
      part(arc, "rod", c, s * 0.421, -0.02, 0, 0.108, 0.41, 0.108, true);
    for (let i = 0; i < 10; i++) {
      const pt = (a) => [
        0.42 * Math.cos((a * PI) / 10),
        0.42 * Math.sin((a * PI) / 10) + 0.17,
        0,
      ];
      bar(arc, pt(i), pt(i + 1), 0.108, c, true);
    }
  } else if (node.kind === "file") {
    for (let i = 0; i < 3; i++) {
      box(
        i === 2 ? steel : dark,
        (i - 1) * 0.14,
        (1 - i) * 0.08,
        i * 0.145,
        1.1,
        1.44,
        0.075,
      );
      box(
        c,
        (i - 1) * 0.14 - 0.54,
        (1 - i) * 0.08,
        i * 0.145 + 0.02,
        0.05,
        1.42,
        0.05,
        true,
      );
    }
    for (let i = 0; i < 5; i++)
      box(
        c,
        0.1,
        0.36 - i * 0.19,
        0.34,
        i === 4 ? 0.44 : 0.79,
        0.055,
        0.024,
        true,
      );
  } else if (node.kind === "controlnode") {
    if (node.device === "turret" || node.device === "camera") {
      part(ob, "rod", steel, 0, -0.49, 0, 0.4, 0.75, 0.4);
      box(steel, 0, 0.11, 0, 1.15, 0.85, 1.3);
      const gun = node.device === "turret";
      for (const s of gun ? sides : [0]) {
        bar(
          ob,
          [0.28 * s, 0.12, 0.58],
          [0.28 * s, 0.12, gun ? 1.67 : 0.87],
          gun ? 0.33 : 0.71,
          ink,
        );
        bar(
          ob,
          [0.28 * s, 0.12, gun ? 1.67 : 0.87],
          [0.28 * s, 0.12, gun ? 1.73 : 0.92],
          gun ? 0.23 : 0.5,
          c,
          true,
        );
      }
      box(c, 0, 0.44, 0.67, 1, 0.04, 0.05, true);
    } else if (node.device === "door") {
      for (const s of sides) {
        box(steel, s * 0.36, 0, 0, 0.67, 1.92, 0.26);
        box(c, s * 0.13, 0, 0.16, 0.053, 1.91, 0.05, true);
        box(c, s * 0.73, 0, 0.15, 0.06, 2, 0.08, true);
      }
      box(c, 0, 1, 0, 1.53, 0.1, 0.13, true);
    } else {
      dataCore(kit, ob, c);
    }
  } else {
    part(ob, "triangular", c, 0, 0, 0, 0.84, 1.48, 0.84, true);
  }
  animate((t) => {
    ob.position.y = 1.48 + 0.071 * Math.sin(t * 1.8);
    ob.rotation.y = 0.27 * Math.sin(t * 1.1);
  });
}
function beacon(kit, p, c, r = 1) {
  const { part, ring } = kit;
  part(p, "disk", ink, 0, -0.092, 0, r * 1.65, 0.115, r * 1.65);
  ring(p, r, -0.024, c, 0.36);
  ring(p, r * 0.72, -0.03, c, 0.3);
  for (let i = 0; i < 32; i++) {
    const tick = pivot(p);
    tick.rotation.y = (TAU * i) / 32;
    part(
      tick,
      "block",
      c,
      0,
      -0.018,
      0.916 * r,
      0.015,
      0.014,
      (i % 4 ? 0.04 : 0.12) * r,
      true,
    );
  }
}
function dataCore(kit, p, c) {
  const { part, ring, bar, animate } = kit;
  const shell = pivot(p);
  const points = [
    [0.63, 0, 0],
    [0, 0, 0.63],
    [-0.63, 0, 0],
    [0, 0, -0.63],
  ];
  part(shell, "crystal", c, 0, 0, 0, 0.63, 0.94, 0.63, true);
  for (let i = 0; i < 4; i++) {
    bar(shell, points[i], points[(i + 1) % 4], 0.014, c, true, "block");
    for (const s of sides)
      bar(shell, points[i], [0, s * 0.94, 0], 0.017, c, true, "block");
  }
  part(shell, "triangular", c, 0, 0, 0, 0.37, 0.69, 0.37, true);
  part(shell, "triangular", 0xdfffff, 0, 0, 0, 0.21, 0.4, 0.21, true);
  animate((t) => {
    shell.rotation.y = t * 0.66;
    shell.rotation.z = 0.12 * Math.sin(t * 0.61);
  });
  const dial = pivot(p);
  dial.rotation.x = 0.16;
  for (let j = 0; j < 3; j++) {
    const r = 0.81 + j * 0.142;
    const layer = pivot(dial);
    ring(layer, r, 0, j === 1 ? 0x347483 : c, 0.43).rotation.x = 0;
    const count = j === 2 ? 64 : 24;
    for (let i = 0; i < count; i++) {
      if (j === 0 && i % 6) continue;
      const tick = pivot(layer);
      tick.rotation.z = (i * TAU) / count;
      part(
        tick,
        "block",
        i % 4 ? 0x408798 : c,
        0,
        r + 0.056,
        0,
        j === 1 ? 0.036 : 0.016,
        i % 4 ? 0.052 : 0.112,
        0.012,
        true,
      );
    }
    animate((t) => {
      layer.rotation.z = t * (j === 1 ? -0.3 : 0.12);
    });
  }
  for (let i = 0; i < 41; i++) {
    const orbit = pivot(p);
    orbit.rotation.x = i * 0.66;
    const dot = part(
      orbit,
      "block",
      i % 4 ? c : 0xedffff,
      0,
      0,
      0,
      0.023,
      0.023,
      0.023,
      true,
    );
    animate((t) => {
      const angle = i * 2.39 + t * (0.3 + (i % 4) * 0.11);
      const r = 1.04 + 0.087 * (i % 5);
      dot.position.set(Math.sin(angle) * r, Math.cos(angle) * r, 0);
    });
  }
}
function portal(kit, p, c, depth) {
  const { part, bar } = kit;
  // The inset jambs form a tunnel. Only the leading edges carry full light.
  const vertices = [
    [-1.88, 0],
    [-1.88, 4.52],
    [1.16, 4.52],
    [1.88, 3.8],
    [1.88, 0],
    [-1.88, 0],
  ];
  for (let k = 0; k < depth; k++) {
    const frame = pivot(p, 0, 0, -k * 1.83);
    for (let i = 1; i < vertices.length; i++) {
      const a = vertices[i - 1],
        b = vertices[i];
      const tone = k ? new T.Color(c).multiplyScalar(0.57 / k) : c;
      bar(frame, [...a, 0], [...b, 0], k ? 0.023 : 0.043, tone, true, "block");
      if (!k) {
        bar(
          frame,
          [a[0] * 1.09, a[1] * 1.04, -0.085],
          [b[0] * 1.09, b[1] * 1.04, -0.085],
          0.021,
          tone,
          true,
          "block",
        );
        bar(
          frame,
          [...a, 0],
          [...a, -depth * 1.83],
          0.023,
          tone,
          true,
          "block",
        );
      }
    }
  }
  const leaves = [-1, 1].map((side) => {
    const panel = pivot(p);
    // Recessed doors hide the distant end until the passage has been confirmed.
    part(panel, "block", ink, side * 0.94, 2.1, -4.7, 1.88, 4.2, 0.09);
    for (const direction of [-1, 1]) {
      part(
        panel,
        "block",
        new T.Color(c).multiplyScalar(0.32),
        side * 0.044,
        1.96,
        -4.7 + direction * 0.06,
        0.018,
        3.8,
        0.019,
        true,
      );
    }
    part(panel, "veil", c, side * 0.925, 1.9, -0.03, 1.85, 3.8, 1, true);
    for (const v of sides)
      bar(
        panel,
        [0, 1.85 + v * 0.49, -0.28],
        [side * 0.39, 1.85, -0.28],
        0.036,
        c,
        true,
        "block",
      );
    part(
      panel,
      "triangular",
      c,
      side * 0.048,
      1.85,
      -0.28,
      0.116,
      0.39,
      0.21,
      true,
    );
    return panel;
  });
  for (const side of sides) {
    const glass = part(
      p,
      "veil",
      c,
      side * 1.87,
      1.88,
      -1.85,
      3.7,
      3.76,
      1,
      true,
    );
    glass.rotation.y = PI / 2;
    for (let i = 0; i < 25; i++) {
      part(
        p,
        "block",
        c,
        side * 2.18,
        0.36 + i * 0.121,
        0.03,
        i % 6 ? 0.084 : 0.24,
        0.022,
        0.03,
        true,
      );
    }
    for (const y of [0.04, 3.75]) {
      part(p, "block", c, side * 1.86, y, 0.045, 0.36, 0.065, 0.044, true);
      part(
        p,
        "block",
        c,
        side * 1.86,
        y < 1 ? 0.29 : 3.55,
        0.045,
        0.068,
        0.51,
        0.044,
        true,
      );
    }
  }
  for (const s of sides) {
    bar(
      p,
      [s * 0.76, 0.005, 0],
      [s * 0.76, 0.005, -6.8],
      0.026,
      c,
      true,
      "block",
    );
  }
  const width = p.scale.x;
  return (amount) => {
    p.scale.x = width + (1 - width) * amount;
    leaves.forEach((leaf, i) => {
      leaf.position.x = (i ? 1 : -1) * amount * 1.83;
      leaf.scale.x = 1 - amount * 0.98;
    });
  };
}
function chamber(kit, model, register) {
  const { root, part, bar, animate } = kit;
  const { nodes, loc, accent } = model;
  const here = nodes.find((n) => n.id === loc);
  const doors = bearings(nodes, loc);
  const gates = [];
  // Sparse pillars are separated by air. There is no perimeter wall or sky dome.
  for (let i = 0; i < 112; i++) {
    const a = (TAU * i) / 112;
    const sector = pivot(root);
    sector.rotation.y = -a;
    const z = -12.5 - 9 * Math.abs(Math.sin(i * 17.73)),
      h = 1.5 + 6.4 * Math.abs(Math.cos(i * 13.9));
    const width = 0.4 + 0.65 * Math.sin(i * 39) ** 2;
    const opening = doors.some((d) => Math.cos(d.angle - a) > 0.954);
    if (!opening) {
      part(
        sector,
        "block",
        i % 3 ? 0x17242e : 0x253743,
        0,
        h * 0.5,
        z,
        width,
        h,
        0.85,
      );
      part(
        sector,
        "block",
        i % 5 ? 0x315e6d : accent,
        width * 0.5,
        h * 0.5,
        z + 0.43,
        0.019,
        h,
        0.019,
        true,
      );
      for (let j = 0; j < 6; j++) {
        part(
          sector,
          "block",
          j === 1 && i % 5 === 0 ? accent : 0x386677,
          -width * 0.15,
          1 + (i % 4) * 0.73 + j * 0.126,
          z + 0.44,
          0.34 + 0.21 * Math.cos(i * j),
          0.027,
          0.023,
          true,
        );
      }
    }
    const line = part(
      sector,
      "block",
      i % 7 ? 0x56808c : accent,
      0,
      0,
      z + 2.6,
      0.019,
      0.13 + 0.046 * (i % 7),
      0.015,
      true,
    );
    animate((t) => {
      line.position.y = (t * (0.33 + 0.14 * (i % 4)) + i * 3.643) % 8.4;
    });
  }
  for (const door of doors) {
    const f = nodes.find((n) => n.id === door.id),
      color = door.back ? 0x879aab : tint(f, accent);
    const ray = pivot(root);
    ray.rotation.y = -door.angle;
    const gate = pivot(ray, 0, 0, -radius);
    if (doors.length > 10) gate.scale.x = 10 / doors.length;
    const open = portal(kit, gate, color, doors.length > 10 ? 1 : 4);
    gates.push({ ...door, color, open });
    const trace = pivot(ray);
    for (const s of sides)
      for (let k = 0; k < 3; k++) {
        bar(
          trace,
          [0, 0.037, k * 0.35],
          [s * 0.21, 0.037, 0.14 + k * 0.35],
          0.031,
          color,
          true,
          "block",
        );
      }
    animate((time) => {
      const active = model.pick === door.id;
      trace.position.z = -3.1 - ((time * 2.7) % 5.5);
      trace.scale.setScalar(
        active ? 0.72 + 0.28 * Math.sin(time * 3.1) : 0.0001,
      );
    });
    register(
      f,
      V(Math.sin(door.angle) * radius, 3.47, -Math.cos(door.angle) * radius),
      door.angle,
      door.back,
    );
    for (const s of sides) {
      bar(
        ray,
        [s * 0.11, 0.001, -1.68],
        [s * 0.85, 0.001, -radius],
        0.015,
        new T.Color(color).multiplyScalar(0.53),
        true,
        "block",
      );
      for (let j = 0; j < 5; j++) {
        part(
          ray,
          "block",
          color,
          s * (0.42 + 0.086 * j),
          0.016,
          -5.24 - j * 0.95,
          0.115,
          0.013,
          0.024,
          true,
        );
      }
    }
  }
  const offset = doors.filter((d) => !d.back).length === 1 ? -0.345 : 0;
  for (let i = 0; i < 64; i++) {
    const a = (TAU * i) / 64,
      r = 4 + 4.4 * Math.abs(Math.sin(i * 12.7));
    const mote = part(
      root,
      "block",
      i % 4 ? 0x4d899b : accent,
      Math.sin(a) * r,
      0,
      Math.cos(a) * r,
      0.017,
      i % 3 ? 0.025 : 0.135,
      0.017,
      true,
    );
    animate((t) => {
      mote.position.y = (i * 8.179 + t * (0.21 + (i % 4) * 0.09)) % 6;
    });
  }
  const display = pivot(
    root,
    Math.sin(offset) * 4.95,
    0.16,
    -Math.cos(offset) * 4.95,
  );
  display.rotation.y = -offset;
  const c = tint(here, accent);
  beacon(kit, display, c, 1.45);
  register(
    here,
    display.position.clone().add(V(0, -0.01, 0)),
    offset,
    false,
    display,
  );
  const actors = new Map();
  const consoleModel = pivot(display);
  if (here.ice.length) {
    here.ice.forEach((g, i) => {
      const anchor = pivot(
        display,
        (i - (here.ice.length - 1) / 2) * 1.49,
        0,
        0,
      );
      anchor.scale.setScalar(here.ice.length > 1 ? 0.69 : 0.99);
      actors.set(g.id, anchor);
      beast(kit, anchor, g.kind, i);
    });
  } else station(kit, consoleModel, here, c);
  (here.rivals ?? []).forEach((id, i) => {
    const x =
      (i % 2 === 0 ? -1 : 1) *
      ((here.ice.length ? 2.36 : 1.88) +
        Math.floor(i / 2) * 0.82 +
        Math.max(0, here.ice.length - 1) * 0.42);
    const anchor = pivot(display, x, 0, 0.12);
    anchor.rotation.y = -Math.sign(x) * 0.25;
    anchor.scale.setScalar(1.11);
    actors.set(id, anchor);
    rivalModel(kit, anchor);
  });
  here.crew.forEach((name, i) => {
    const other = pivot(root, -2.36 - i * 0.97, 0, -2.42);
    other.rotation.y = 0.65;
    runner(kit, other, accent);
  });
  return {
    first: true,
    loc,
    doors: gates,
    display,
    actors,
    consoleModel,
    offset,
    color: c,
  };
}
function overview(kit, model, register) {
  const { part, root, bar, ring, animate } = kit;
  const { nodes, loc, accent } = model;
  const positions = new Map(nodes.map((n) => [n.id, V(...n.position)]));
  const bottom = Math.min(...nodes.map((n) => n.position[1])) - 2.2;
  const x0 = nodes[0].position[0],
    z0 = nodes[0].position[2];
  for (let i = -16; i <= 16; i++) {
    const color = i % 4 ? 0x101f31 : 0x183149;
    part(root, "block", color, x0 + i * 2, bottom, z0, 0.018, 0.02, 64, true);
    part(root, "block", color, x0, bottom, z0 + i * 2, 64, 0.02, 0.018, true);
  }
  for (const n of nodes) {
    const pos = positions.get(n.id),
      start = positions.get(n.parent);
    const tile = pivot(root, ...pos.toArray()),
      c = tint(n, accent);
    register(n, pos.clone().add(V(0, -0.85, 0)), 0, false, tile);
    beacon(kit, tile, c, 1.32);
    if (start) {
      bar(root, start.toArray(), pos.toArray(), 0.028, c, true);
      const signal = part(root, "gem", yellow, 0, 0, 0, 0.18, 0.18, 0.18, true);
      animate((t) => signal.position.lerpVectors(start, pos, (t * 0.42) % 1));
    }
    if (n.id === loc) ring(tile, 1.46, 0.01, yellow, 2);
    const occupied = n.id === loc || n.crew.length;
    const feature = pivot(tile, occupied ? 0.63 : 0, 0, 0);
    feature.scale.setScalar(0.66);
    if (n.kind === "fog") {
      part(feature, "triangular", ghost, 0, 0.77, 0, 0.79, 1.32, 0.79, true);
    } else if (n.ice.length) {
      n.ice.forEach((g, i) => {
        const group = pivot(feature, i * 0.57, 0, -i * 0.45);
        beast(kit, group, g.kind, i);
      });
    } else station(kit, feature, n, c);
    if (occupied) {
      const runnerRoot = pivot(tile, -0.84, 0.01, 0.12);
      runnerRoot.rotation.y = -0.67;
      runnerRoot.scale.setScalar(1.09);
      runner(kit, runnerRoot, n.id === loc ? yellow : accent);
      if (n.id === loc) model.hero = runnerRoot;
    }
  }
  return { positions };
}
export function construct(kit, model, register) {
  return model.first
    ? chamber(kit, model, register)
    : overview(kit, model, register);
}
