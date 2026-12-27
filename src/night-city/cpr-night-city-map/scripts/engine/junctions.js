// The road survey uses a 1500 unit sheet. Each new approach has two actual
// destinations below. The elevated orbital road connects at four quadrants.
export const slipRoads = [
  [0.79, 0.6, [673, 536, 669, 513, 662, 502, 653, 495, 640, 489]], // Downtown
  [0.79, 0.6, [817, 214, 793, 212, 766, 201, 738, 190, 711, 187]], // Watson
  [0.79, 0.6, [1011, 479, 1019, 502, 1031, 524, 1040, 545, 1043, 566]], // Charter Hill
  [0.79, 0.6, [742, 712, 714, 704, 690, 691, 685, 674, 685, 658]], // Wellsprings
  [0.75, 0, [734, 497, 726, 507, 714, 519, 707, 528]], // Memorial Park SW
  [0.75, 0, [777, 459, 786, 452, 795, 447, 805, 441, 813, 438]], // Memorial Park NE
  [0.69, 0, [717, 338, 717, 367, 717, 393, 718, 424]], // Watson to Downtown
  [0.72, 0, [778, 331, 783, 354, 798, 386, 801, 414, 800, 432, 798, 444]],
  [0.72, 0, [784, 454, 778, 465, 787, 479, 824, 477, 847, 479]], // park to Japantown
  [0.69, 0, [814, 438, 831, 433, 850, 421, 863, 403, 872, 383, 880, 368, 893, 347]],
];

// [approach, end (0=start, 1=finish), receiving road]. Do not attach to
// the nearest object in screen space: it is often a different elevation.
const ties = [
  [35, 1, 66],
  [36, 1, 66],
  [37, 0, 35],
  [37, 1, 40],
  [38, 0, 35],
  [40, 0, 65],
  [41, 1, 42],
  [42, 0, 37],
  [42, 1, 67],
  [43, 0, 66],
  [44, 0, 68],
  [44, 1, 72],
  [46, 0, 43],
  [48, 1, 53],
  [50, 1, 53],
  [52, 0, 51],
  [55, 1, 74],
  [56, 1, 74],
  [61, 1, 62],
  [63, 0, 78],
  [65, 1, 36],
  [67, 1, 42],
  [68, 1, 66],
  [70, 1, 79],
  [75, 1, 62],
  [1, 0, 41],
  [1, 1, 53],
  [2, 1, 70],
  [4, 0, 65],
  [4, 1, 66],
  [6, 1, 79],
  [7, 0, 70],
  [13, 0, 53],
  [8, 0, 79],
  [8, 1, 35],
  [19, 1, 48],
  [10, 0, 19],
  [9, 0, 10],
  [11, 1, 71],
  [13, 1, 74],
  [15, 1, 37],
  [16, 0, 54],
  [18, 1, 66],
  [20, 1, 6],
  [21, 1, 43],
  [22, 0, 72],
  [23, 1, 45],
  [25, 0, 35],
  [25, 1, 8],
  [29, 0, 73],
  [30, 0, 29],
  [31, 0, 29],
  [32, 0, 29],
  [80, 0, 0],
  [80, 1, 47],
  [81, 0, 0],
  [81, 1, 40],
  [82, 0, 0],
  [82, 1, 72],
  [83, 0, 0],
  [83, 1, 50],
  [84, 0, 79],
  [84, 1, 70],
  [85, 0, 79],
  [85, 1, 89],
  [86, 0, 35],
  [86, 1, 5],
  [87, 0, 35],
  [87, 1, 85],
  [88, 0, 85],
  [88, 1, 45],
  [89, 1, 43],
];

function nearest(points, p) {
  let best = Infinity,
    result;
  for (const q of points) {
    const d = (p.x - q.x) ** 2 + (p.z - q.z) ** 2;
    if (d < best) {
      best = d;
      result = q;
    }
  }
  return result;
}

const ease = (t) => t * t * (3 - 2 * t);
export function tieApproaches(routes, sites) {
  // Bend the final section before solving elevations and reserving the lots.
  // Curve points are in world units. The same join survives different terrain.
  for (const [id, end, host] of ties) {
    const road = routes[id],
      pts = road.curve.points;
    const p = pts.at(end ? -1 : 0);
    const q = nearest(routes[host].curve.points, p);
    const dx = q.x - p.x,
      dz = q.z - p.z;
    const n = Math.min(pts.length - 1, Math.max(4, Math.ceil(Math.hypot(dx, dz) * 2.8)));
    for (let i = 0; i < n; i++) {
      const t = pts.at(end ? -1 - i : i);
      const f = ease(1 - i / n);
      t.x += dx * f;
      t.z += dz * f;
      for (const [x, z, r] of sites) {
        const a = t.x - (x - 750) * 0.1792,
          b = t.z - (z - 460.875) * 0.1792;
        const d = Math.hypot(a, b),
          safe = r + road.width * 0.51 + 0.1;
        if (d < safe && d > 0) {
          t.x += a * (safe / d - 1);
          t.z += b * (safe / d - 1);
        }
      }
    }
  }
}

export function finishJunctions(routes, bins, nearby, key) {
  const index = new Map(routes.map((r) => [r.id, r]));
  // The receiving station is the authority for height. Fit a smooth ramp
  // with a short level apron and a bounded slope at either end.
  for (const [id, end, host] of ties) {
    const road = index.get(id),
      deck = road.deck,
      to = index.get(host);
    const p = deck.at(end ? -1 : 0);
    const q = nearest(to.deck, p);
    const rise = q.y - p.y;
    const elevated = host === 0;
    const span = Math.min(deck.at(-1).s * 0.61, Math.max(2.4, Math.abs(rise) * 7.4));
    for (let j = 0; j < deck.length; j++) {
      const a = deck.at(end ? -1 - j : j);
      const d = Math.abs(a.s - p.s);
      if (d >= span) break;
      const f = ease(d / span);
      const y = q.y + (a.land - p.land) * (elevated ? 0 : 1);
      const level = y + (a.y - y) * f;
      a.y = Math.max(a.land + 0.027, Math.min(q.y + 0.228 * d, Math.max(q.y - 0.228 * d, level)));
      if (elevated && d < 2.8) a.clear = false;
    }
    p.y = q.y;
    // Keep an explicit reference to the receiving station for navigation.
    p.join = q;
  }
  // A pair of successive merges (Japantown) may itself be on a ramp.
  // Solve the receiving grades first, then project the final constraints.
  for (const { deck, curve } of routes) {
    // Limit grades from both ends after the final height fit. The approaches
    // are short compared with the receiving deck and never change its grade.
    if (curve.closed) continue;
    const length = deck.at(-1).s;
    for (const a of deck) {
      const left = deck[0].y + 0.232 * a.s,
        right = deck.at(-1).y + 0.232 * (length - a.s);
      a.y = Math.max(a.land + 0.027, Math.min(a.y, left, right));
    }
    for (let i = 1; i < deck.length; i++) {
      const a = deck[i],
        b = deck[i - 1];
      a.y = Math.max(a.y, b.y - 0.232 * (a.s - b.s));
    }
    for (let i = deck.length - 2; i >= 0; i--) {
      const a = deck[i],
        b = deck[i + 1];
      a.y = Math.max(a.y, b.y - 0.232 * (b.s - a.s));
    }
  }
  for (const [id, end] of ties) {
    const deck = index.get(id).deck;
    const p = deck.at(end ? -1 : 0);
    p.y = p.join.y;
    for (let j = 1; j < deck.length - 1; j++) {
      const a = deck.at(end ? -1 - j : j),
        b = deck.at(end ? -j : j - 1);
      const rise = 0.234 * Math.abs(a.s - b.s);
      if (Math.abs(a.y - b.y) <= rise) break;
      a.y = Math.max(a.land + 0.027, b.y + Math.sign(a.y - b.y) * rise);
    }
  }
  // Snap to the same sampled cross section (not merely a nearby control
  // knot), distributing the sub-sample offset over the final approach.
  for (const [id, end] of ties) {
    const deck = index.get(id).deck,
      n = Math.min(5, deck.length - 1);
    const p = deck.at(end ? -1 : 0),
      dx = p.join.x - p.x,
      dz = p.join.z - p.z;
    for (let i = 0; i < n; i++) {
      const a = deck.at(end ? -1 - i : i),
        f = ease(1 - i / n);
      a.x += dx * f;
      a.z += dz * f;
    }
    for (let i = 0; i < n; i++) {
      const k = end ? deck.length - 1 - i : i;
      const a = deck[k],
        b = deck[Math.max(0, k - 1)],
        c = deck[Math.min(deck.length - 1, k + 1)];
      const l = Math.hypot(c.x - b.x, c.z - b.z);
      a.nx = (c.z - b.z) / l;
      a.nz = (b.x - c.x) / l;
    }
  }
  bins.clear();
  for (const { deck } of routes)
    for (const p of deck) {
      const k = key(p.x, p.z);
      if (!bins.has(k)) bins.set(k, []);
      bins.get(k).push(p);
    }
  for (const { deck, curve } of routes) {
    for (const a of deck) {
      a.left = a.right = 0;
      nearby(bins, a, (q) => {
        if (q.id === a.id || Math.abs(q.y - a.y) > 0.132) return;
        const dx = q.x - a.x,
          dz = q.z - a.z;
        const r = a.radius + q.radius;
        const f = ease(Math.min(1, Math.max(0, (r + 0.15 - Math.hypot(dx, dz)) / 0.38)));
        const side = dx * a.nx + dz * a.nz;
        if (side < 0.16) a.left = Math.max(a.left, f);
        if (side > -0.16) a.right = Math.max(a.right, f);
      });
      a.junction = Math.max(a.left, a.right) > 0.08;
      if (a.junction) a.clear = false;
    }
    if (curve.closed)
      Object.assign(deck.at(-1), { left: deck[0].left, right: deck[0].right, junction: deck[0].junction });
  }
}
