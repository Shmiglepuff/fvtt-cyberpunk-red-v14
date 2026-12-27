import { finishSteps } from "./stream-work.js";
import { bins, footprint } from "./site-fit.js";
import { createSeededRng } from "./city-textures.js";

const rect = (x, z, w, d, rotY = 0) => footprint({ x, z, w, d, rotY });
function swept(x, z, X, Z, width, extra) {
  return rect(
    (x + X) / 2,
    (z + Z) / 2,
    width,
    Math.hypot(X - x, Z - z) + 2 * extra,
    Math.atan2(X - x, Z - z),
  );
}
const promenades = [
  [23.1, -1.23, 23.1, 4.36, 0.084, 3],
  [23.37, 4.74, 23.37, 10.07, 0.084, 3],
  [22.86, -9.93, 22.86, -4.41, 1.165, 3],
  [23.67, 10, 24.93, 9.96, 0.08, 1],
  [12.51, -27.42, 14.48, -29.5, 0.04, 2],
  [-7.93, 22.64, -5.62, 22.64, 0.045, 2],
  [-22.2, 56.67, -19.58, 56.92, 0.046, 1],
  [6.78, 49.29, 8.35, 49.29, 0.042, 1],
  [-59.71, -6.12, -53.6, -5.14, 0.109, 4],
  [33.54, 40.86, 36.57, 40.86, 0.047, 2],
  [-1.39, -5.69, 1.36, -5.69, 0.06, 2],
];
const checkpoints = [
  [22.95, 0.087, 0.404],
  [23.25, 0.072, 9.14],
  [-7.17, 0.064, 22.91],
  [7.64, 0.046, 49.54],
  [-21.74, 0.06, 57.22],
  [11.3, 0.063, -27.1],
];
// Bounds include the Blender mesh overhangs, not just wheel contact points.
const shapes = {
  counter: [0.221, 0.097, 0.083],
  bollard: [0.052, 0.052, 0.203],
  coupe: [0.16, 0.332, 0.116],
  bike: [0.14, 0.314, 0.2],
  cart: [0.68, 0.407, 0.51],
  bistro: [0.49, 0.276, 0.198],
  visitor: [0.098, 0.072, 0.237],
  walker: [0.098, 0.11, 0.237],
  lantern: [0.15, 0.15, 0.207],
  palm: [0.189, 0.189, 1.71],
  kiosk: [0.303, 0.288, 0.56],
  cooler: [0.44, 0.329, 0.218],
};
function object([x, y, z, k, a], kind) {
  const [w, d, h] = shapes[kind];
  const boxes = [[rect(x, z, k * w + 0.008, k * d + 0.008, a), y + 0.008, y + h * k]];
  // Separate the trunk and the leaves to allow people to walk under a tall palm.
  if (kind === "palm") boxes.push([rect(x, z, 1.69 * k, 1.61 * k, a), y + 0.94 * k, y + 1.71 * k]);
  return boxes;
}
const colors = [0xff603a, 0x68e3ce, 0x8190cf, 0xffcb36, 0xe56489, 0xa6ccec, 0xe8c5a6, 0xcdaaee];
export function streetFlow(...args) {
  return finishSteps(flowSteps(...args));
}
export function* flowSteps(layout, roads, lots, reserve) {
  let work = 0;
  const grid = bins();
  const add = (p, l, h, name) => grid.add(p, name, l, h);
  const hit = (p, l, h, skip) => grid.hit(p, l, h, skip) ?? reserve?.hit(p, l, h, null, "landmark");
  const inspect = (boxes) => boxes.some((b) => hit(...b));
  const place = (boxes, name) => boxes.forEach((b) => add(...b, name));
  const counts = { adjusted: 0, skipped: 0, pedestrians: {}, traffic: 0 };
  for (const lot of lots) add(footprint(lot), lot.base - 0.04, lot.base + lot.h, "building");
  for (const [x, y, z, w, h, d, a, , , ,] of roads.parts ?? []) {
    if (typeof a === "number") add(rect(x, z, w, d, a), y - h / 2, y + h / 2, "support");
  }
  for (const [x, y, z, w, h, d, a, , , pitch = 0, roll = 0] of layout.details) {
    if (!(++work % 512)) yield;
    const H = h + Math.abs(d * Math.sin(pitch)) + Math.abs(w * Math.sin(roll));
    add(
      rect(x, z, w + h * Math.abs(Math.sin(roll)), d + h * Math.abs(Math.sin(pitch)), a),
      y - H / 2,
      y + H / 2,
      "fixture",
    );
  }
  for (const { x, z, angle, span, w, base, top } of layout.flights)
    add(
      rect(x + span * 0.5 * Math.sin(angle), z + span * 0.5 * Math.cos(angle), w, span, angle),
      base,
      top + 0.018,
      "stair",
    );
  for (const [name, list] of [
    ["kiosk", layout.kiosks],
    ["cooler", layout.vents],
  ])
    for (const p of list) place(object(p, name), name);
  for (const r of roads.routes) {
    yield;
    let last;
    for (const p of r.deck) {
      const u = r.width * 0.501;
      const edge = [-u, u].map((k) => [p.x + p.nx * k, p.z + p.nz * k]);
      if (last)
        add(
          [...last.edge, edge[1], edge[0]],
          Math.min(p.y, last.y) - (r.h ? 0.25 : 0.085),
          Math.max(p.y, last.y) + (r.h ? 0.09 : 0.015),
          r.id + 1,
        );
      last = { edge, y: p.y };
    }
  }
  // Keep both the train envelope and the areas below its elevated track usable.
  add(rect(22.2, 11.75, 1.13, 16.19, -0.63), 1.08, 1.8, "rail");
  const offsets = [
    [0, 0],
    [0.09, 0],
    [-0.09, 0],
    [0, 0.087],
    [0, -0.087],
    [0.165, 0],
    [-0.165, 0],
    [0.105, 0.096],
    [-0.105, 0.096],
  ];
  function sit(list, name, adjust) {
    if (!list) return;
    let n = 0;
    for (const a of list) {
      let ok = false;
      for (const [u, v] of offsets) {
        const c = Math.cos(a[4]),
          s = Math.sin(a[4]),
          p = a.slice();
        p[0] += u * c + v * s;
        p[2] += v * c - u * s;
        if (name === "palm" && a[3] > 0.3 && (u || v)) p[3] *= 0.72;
        const box = object(p, name);
        if (!inspect(box)) {
          place(box, name);
          list[n++] = p;
          ok = true;
          if (u || v) counts.adjusted++;
          break;
        }
        if (!adjust) break;
      }
      if (!ok) counts.skipped++;
    }
    list.length = n;
  }
  for (const key of ["counter", "bollard"])
    for (const p of layout.props[key] ?? []) place(object(p, key), key);
  for (const name of ["cart", "bistro", "coupe", "bike", "palm"])
    sit(layout.props[name], name, name === "cart" || name === "palm");
  for (const p of layout.props.foliage ?? [])
    place([[rect(p[0], p[2], 0.117 * p[3], 0.117 * p[3]), p[1] + 0.002, p[1] + 0.13 * p[3]]], "foliage");
  // Lanterns hang from authored fixtures, but are solid obstacles for actors.
  for (const a of layout.props.lantern ?? []) place(object(a, "lantern"), "lantern");
  const police = [];
  for (const [x, y, z] of checkpoints) {
    for (const [u, v] of offsets) {
      const car = [x + u, y, z + v, 1.38, 1.31, 0xc0e7f2],
        cop = [x + u + 0.34, y, z + v - 0.19, 1.17, 2.4, 0x407cab];
      const boxes = [...object(car, "coupe"), ...object(cop, "visitor")];
      if (inspect(boxes)) continue;
      place(boxes, "checkpoint");
      police.push({ car, cop });
      break;
    }
  }
  sit(layout.visitors, "visitor", true);
  sit(layout.walkers, "walker", true);
  const people = [],
    rng = createSeededRng(3071);
  // Reserve the entire swept volume, including a turning circle at either end.
  // A long promenade gets several disjoint return paths. No phase can cause
  // an oncoming pair to pass through one another.
  function walk(x, z, X, Z, y, zone) {
    const dx = X - x,
      dz = Z - z,
      L = Math.hypot(dx, dz);
    if (L < 0.275) return;
    const a = Math.atan2(-dx, -dz);
    for (const offset of zone === "plaza" ? [0, 0.21, -0.21, 0.38, -0.38] : [0]) {
      for (const [l, r] of [
        [0, 1],
        [0, 0.72],
        [0.28, 1],
        [0.18, 0.82],
        [0, 0.49],
        [0.51, 1],
        [0, 0.345],
        [0.655, 1],
      ]) {
        const len = L * (r - l);
        if (len < 0.263) continue;
        const px = x + l * dx + (offset * dz) / L,
          pz = z + l * dz - (offset * dx) / L;
        const qx = px + dx * (r - l),
          qz = pz + dz * (r - l);
        const poly = swept(px, pz, qx, qz, 0.19, 0.095);
        if (hit(poly, y + 0.008, y + 0.266)) continue;
        add(poly, y + 0.008, y + 0.266, "walking");
        people.push({
          x: px,
          y,
          z: pz,
          X: qx,
          Z: qz,
          a,
          zone,
          length: len,
          speed: 0.174 + rng() * 0.063,
          t: rng(),
          k: 0.94 + rng() * 0.145,
          c: colors[Math.floor(rng() * colors.length)],
        });
        counts.pedestrians[zone] = (counts.pedestrians[zone] ?? 0) + 1;
        return;
      }
    }
  }
  for (const [x, z, X, Z, y, n] of promenades) {
    const dx = (X - x) / n,
      dz = (Z - z) / n,
      s = 0.102 / Math.hypot(dx, dz);
    for (let i = 0; i < n; i++)
      walk(x + dx * (i + s), z + dz * (i + s), x + dx * (i + 1 - s), z + dz * (i + 1 - s), y, "plaza");
  }
  for (const p of layout.paths) {
    if (!(++work % 32)) yield;
    walk(p.x, p.z, p.X, p.Z, p.y, p.zone);
  }
  const cars = yield* trafficSteps(roads.routes, hit, add);
  counts.traffic = cars.length;
  return { people, cars, police, counts };
}

// Pause at a turn and swivel through 180 degrees before walking back.
// The return direction uses the same reserved corridor.
export function walkerPose(p, t, out) {
  const turn = 0.86,
    travel = p.length / p.speed,
    half = turn + travel;
  const u = (p.t * 2 * half + t) % (2 * half),
    v = u % half;
  const back = u >= half,
    dist = Math.min(1, v / travel),
    s = back ? 1 - dist : dist;
  const spin = Math.max(0, (v - travel) / turn);
  out.x = p.x + (p.X - p.x) * s;
  out.z = p.z + (p.Z - p.z) * s;
  out.y = p.y;
  // Lock the gait to distance, including the idle portion of a reversing turn.
  const blend = Math.max(0, Math.min(1, Math.min(v, travel - v) / 0.18));
  out.phase = Math.min(travel, v) * p.speed * 39;
  out.strength = blend * blend * (3 - 2 * blend);
  out.a = p.a + Math.PI * ((back ? 1 : 0) + spin * spin * (3 - 2 * spin));
  return out;
}

// Bake independent safe intervals in deck coordinates. Opposing directions
// have distinct lanes. A higher road only obstructs a car when its underside
// actually cuts into the height of that car.
export function trafficPlan(...args) {
  return finishSteps(trafficSteps(...args));
}
export function* trafficSteps(routes, hit, add) {
  const cars = [],
    rng = createSeededRng(70291);
  const body = [0xe8a543, 0x911d31, 0xb7e6ff, 0xf4ffff, 0x447daf, 0x67737c, 0x39b6aa];
  for (const { deck, width, h, id, curve } of [...routes].sort((a, b) => b.h - a.h || a.id - b.id)) {
    if (width < 0.642) continue;
    const N = deck.length - 1,
      offset = width * (h ? 0.231 : 0.219);
    for (const side of [-1, 1]) {
      let parts = [],
        last,
        intervals = [];
      const prior = bins();
      function flush() {
        if (parts.length && parts.at(-1).s - parts[0].s0 > (h ? 2.45 : 3.72)) intervals.push(parts);
        parts = [];
      }
      for (const [i, p] of deck.entries()) {
        if (!(i % 64)) yield;
        const x = p.x - side * p.nx * offset,
          z = p.z - side * p.nz * offset;
        if (i) {
          const L = Math.hypot(x - last.x, z - last.z),
            dy = p.y - last.y;
          const edge = swept(last.x, last.z, x, z, 0.178, 0.177);
          const pad = (Math.abs(dy) * 0.18) / Math.max(0.01, L);
          const lo = Math.min(last.y, p.y) - pad + 0.001,
            hi = Math.max(last.y, p.y) + pad + 0.139;
          // An individual ramp can fold over itself. Reject the later crossing
          // even when both branches carry the same route id. Adjacent deck
          // sections intentionally share their end caps.
          const crossing = prior.hit(edge, lo, hi, i - 1);
          const seam = curve.closed && i === N && crossing === 1;
          if (L < 0.214 || Math.abs(dy) > 0.29 * L || hit(edge, lo, hi, id + 1) || (crossing && !seam))
            flush();
          else {
            prior.add(edge, i, lo, hi);
            parts.push({ edge, lo, hi, i, s0: last.s, s: p.s });
          }
        }
        last = { x, y: p.y, z, s: p.s };
      }
      flush();
      // The seam on the ring is not a junction. Cars straddling zero
      // must keep the same headway, phase and speed through both intervals.
      if (
        curve.closed &&
        intervals.length > 1 &&
        intervals[0][0].i === 1 &&
        intervals.at(-1).at(-1).i === N
      ) {
        const start = intervals.shift();
        intervals.at(-1).push(...start);
      }
      for (const lane of intervals) {
        const first = lane[0].i - 1,
          segments = lane.length;
        const length = lane.reduce((sum, p) => sum + p.s - p.s0, 0);
        const count = Math.max(1, Math.floor(length / (h ? (id === 0 ? 3.62 : 5.09) : 6.72)));
        const speed = (h ? 0.96 + rng() * 0.4 : 0.42 + rng() * 0.21) / length,
          phase = rng();
        for (const { edge, lo, hi } of lane) add(edge, lo, hi, "lane");
        for (let j = 0; j < count; j++) {
          cars.push({
            deck,
            id,
            loop: curve.closed && segments === N,
            first: first / N,
            span: segments / N,
            length,
            side,
            offset,
            speed,
            t: phase + (j + rng() * 0.29) / count,
            color: body[Math.floor(rng() * body.length)],
          });
        }
      }
    }
  }
  return cars;
}
export function carTime(c, now) {
  const u = c.t + now * c.side * c.speed;
  return u - Math.floor(u);
}
