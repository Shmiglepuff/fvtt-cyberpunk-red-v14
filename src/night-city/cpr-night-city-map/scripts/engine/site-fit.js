import * as T from "../../vendor/three.module.min.js";

// These extra lots are placed explicitly. No random buildings on the runways,
// the desert hills, turbine pads or solar fields.
export function outposts() {
  const lots = [];
  function add(district, px, py, w, d, h, rotY, index) {
    lots.push({ x: (px - 1344) / 10, z: (py - 756) / 10, w, d, h, rotY, index, district });
  }
  for (let i = 0; i < 3; i++)
    add("morro-rock", 719 + i * 43, 551 - i * 6, 3.98, 4.7, 1.97 + i * 0.263, 0.15, i);
  for (let i = 0; i < 4; i++)
    add("morro-rock", 705 + i * 27, 601 - i * 3.8, 2.38, 1.94, 1.18 + (i % 3) * 0.51, 0.14, i + 3);
  for (let i = 0; i < 8; i++) {
    const j = i % 4,
      row = i >> 2;
    add(
      "badlands",
      2202 + j * 22 + row * 6,
      877 - j * 4 + row * 26,
      1.93,
      1.758,
      0.826 + 0.115 * (i % 3),
      0.18,
      i,
    );
  }
  for (let i = 0; i < 4; i++)
    add("badlands", 2343 + 18 * i, 974 + i * 6, 1.744, 1.58, 0.871 + 0.164 * (i % 2), -0.32, i + 8);
  return lots;
}

export function footprint(l, pad = 0) {
  const c = Math.cos(l.rotY),
    s = Math.sin(l.rotY),
    u = l.w / 2 + pad,
    v = l.d / 2 + pad;
  return [
    [-u, -v],
    [u, -v],
    [u, v],
    [-u, v],
  ].map(([x, z]) => [l.x + c * x + s * z, l.z - s * x + c * z]);
}

// Convex polygon test in the horizontal plane. Also handles vertical walls,
// whose projected triangles are line segments.
export function intersects(a, b, epsilon = 1e-7) {
  for (const poly of [a, b])
    for (let i = 0; i < poly.length; i++) {
      const p = poly[i],
        q = poly[(i + 1) % poly.length],
        x = p[1] - q[1],
        z = q[0] - p[0];
      if (Math.abs(x) + Math.abs(z) < 1e-9) continue;
      let min = Infinity,
        max = -Infinity,
        lo = Infinity,
        hi = -Infinity;
      for (const v of a) {
        const t = v[0] * x + v[1] * z;
        min = Math.min(min, t);
        max = Math.max(max, t);
      }
      for (const v of b) {
        const t = v[0] * x + v[1] * z;
        lo = Math.min(lo, t);
        hi = Math.max(hi, t);
      }
      if (max < lo - epsilon || hi < min - epsilon) return false;
    }
  return true;
}
function bounds(poly) {
  let l = Infinity,
    r = -Infinity,
    b = Infinity,
    t = -Infinity;
  for (const [x, z] of poly) {
    l = Math.min(l, x);
    r = Math.max(r, x);
    b = Math.min(b, z);
    t = Math.max(t, z);
  }
  return { l, r, b, t, poly };
}
export function bins() {
  const cells = new Map();
  function visit({ l, r, b, t }, f) {
    for (let i = Math.floor(l / 2); i <= Math.floor(r / 2); i++)
      for (let j = Math.floor(b / 2); j <= Math.floor(t / 2); j++) if (f(i + j * 256)) return true;
    return false;
  }
  return {
    add(poly, tag, low = -Infinity, high = Infinity) {
      const obj = { ...bounds(poly), tag, low, high };
      visit(obj, (k) => {
        if (!cells.has(k)) cells.set(k, []);
        cells.get(k).push(obj);
      });
    },
    hit(poly, low = -Infinity, high = Infinity, skip = null, only = null) {
      const a = bounds(poly);
      let hit;
      visit(a, (k) => {
        const list = cells.get(k);
        if (!list) return false;
        for (const q of list)
          if (
            (only === null || q.tag === only) &&
            q.tag !== skip &&
            q.low < high &&
            q.high > low &&
            q.l <= a.r &&
            q.r >= a.l &&
            q.b <= a.t &&
            q.t >= a.b &&
            intersects(poly, q.poly)
          ) {
            hit = q.tag;
            return true;
          }
      });
      return hit;
    },
  };
}
export function barriers(roads, landmarks, fixed) {
  const index = bins();
  for (const { deck, width } of roads.routes) {
    let last;
    for (const p of deck) {
      const edge = [-1, 1].map((s) => [p.x + p.nx * s * width * 0.51, p.z + p.nz * s * width * 0.51]);
      if (last) index.add([last[0], last[1], edge[1], edge[0]], "road");
      last = edge;
    }
  }
  // Include both raised stairs and the full NCART right of way.
  index.add(footprint({ x: 22.2, z: 11.75, w: 1.75, d: 16.19, rotY: -0.63 }), "rail");
  for (const [x, y, z, w, h, d, rotY, , , pitch, roll] of fixed.details) {
    index.add(
      footprint({ x, z, w: w + Math.abs(h * Math.sin(roll)), d: d + Math.abs(h * Math.sin(pitch)), rotY }),
      "fixture",
    );
  }
  for (const f of fixed.flights)
    index.add(
      footprint({
        x: f.x + (Math.sin(f.angle) * f.span) / 2,
        z: f.z + (Math.cos(f.angle) * f.span) / 2,
        w: f.w,
        d: f.span,
        rotY: f.angle,
      }),
      "steps",
    );
  for (const [type, list] of Object.entries(fixed.props)) {
    const size =
      { palm: 1.57, coupe: 0.37, cart: 0.595, bistro: 0.61, bike: 0.36, lantern: 0.19 }[type] ?? 0.36;
    for (const [x, , z, k, rotY] of list)
      index.add(footprint({ x, z, w: k * size, d: k * size, rotY }), "prop");
  }
  for (const [list, size] of [
    [fixed.vents, 0.49],
    [fixed.kiosks, 0.44],
    [fixed.walkers, 0.186],
    [fixed.visitors, 0.186],
  ]) {
    for (const [x, , z, k, rotY] of list)
      index.add(footprint({ x, z, w: k * size, d: k * size, rotY }), "prop");
  }
  // Use actual mesh footprints, including scenery outside the old guide circles.
  landmarks.updateMatrixWorld(true);
  const v = new T.Vector3();
  landmarks.traverse((m) => {
    if (!m.isMesh) return;
    const g = m.geometry,
      a = g.attributes.position,
      idx = g.index?.array;
    const verts = Array.from({ length: a.count }, (_, i) => {
      v.fromBufferAttribute(a, i).applyMatrix4(m.matrixWorld);
      return [v.x, v.z, v.y];
    });
    for (let i = 0; i < (idx?.length ?? a.count); i += 3) {
      const tri = idx
        ? [verts[idx[i]], verts[idx[i + 1]], verts[idx[i + 2]]]
        : [verts[i], verts[i + 1], verts[i + 2]];
      index.add(
        tri,
        "landmark",
        Math.min(tri[0][2], tri[1][2], tri[2][2]),
        Math.max(tri[0][2], tri[1][2], tri[2][2]),
      );
    }
  });
  return index;
}

// The entire plot including all fittings is reserved, independent of the
// current LOD or viewing direction. Shorten in one direction before reducing
// both dimensions, to keep urban density and the original plot centre.
export function fitSites(lots, obstacles, heightAt) {
  const accepted = [],
    stats = { input: lots.length, conflicts: {}, resized: 0, omitted: 0, stepped: 0 };
  for (const lot of lots) {
    const { w, d } = lot;
    const hit = obstacles.hit(footprint(lot, 0.037));
    if (hit) {
      stats.conflicts[hit] = (stats.conflicts[hit] ?? 0) + 1;
      let ok = false;
      for (const f of [0.947, 0.875, 0.782, 0.696]) {
        for (const [u, v] of [
          [1, f],
          [f, 1],
          [f, f],
        ]) {
          lot.w = w * u;
          lot.d = d * v;
          if (Math.min(lot.w, lot.d) < 0.56 || obstacles.hit(footprint(lot, 0.037))) continue;
          ok = true;
          break;
        }
        if (ok) break;
      }
      if (!ok) {
        stats.omitted++;
        continue;
      }
      stats.resized++;
    }
    const heights = [],
      c = Math.cos(lot.rotY),
      s = Math.sin(lot.rotY);
    for (let u = -3; u <= 3; u++)
      for (let v = -3; v <= 3; v++) {
        const x = (u * lot.w) / 6,
          z = (v * lot.d) / 6;
        heights.push(heightAt(lot.x + c * x + s * z, lot.z - s * x + c * z));
      }
    lot.base = Math.max(...heights) + 0.006;
    lot.depth = lot.base - Math.min(...heights) + 0.053;
    if (lot.depth > 0.089) stats.stepped++;
    obstacles.add(footprint(lot, 0.018), "neighbour");
    accepted.push(lot);
  }
  lots.splice(0, lots.length, ...accepted);
  // Reserve secondary spaces only after *every* building has a footprint.
  // This keeps a driveway on one lot from pushing the neighbour off its site.
  let yards = 0;
  for (const lot of lots) {
    const { w, d, x, z, rotY: a, base } = lot,
      c = Math.cos(a),
      s = Math.sin(a);
    const max = lot.street
      ? Math.min(lot.street.clearance, 0.912)
      : lot.district === "morro-rock"
        ? 1.43
        : 0.521;
    if (lot.infill) continue;
    for (let D = max; D > 0.212; D -= 0.067) {
      const t = d * 0.5 + 0.027 + D * 0.5;
      const yard = { x: x + t * s, z: z + t * c, rotY: a, w: w * 0.924, d: D };
      const poly = footprint(yard, 0.006);
      if (obstacles.hit(poly)) continue;
      const levels = poly.map(([x, z]) => heightAt(x, z));
      if (Math.max(...levels) > base + 0.031 || Math.min(...levels) < base - 0.264) continue;
      lot.yard = { D, min: Math.min(...levels) - base };
      obstacles.add(poly, "yard");
      yards++;
      break;
    }
  }
  return { ...stats, accepted: lots.length, yards };
}
