import { finishSteps } from "./stream-work.js";
import { footprint, intersects } from "./site-fit.js";
// Infill the clear verges on local roads. A run ends at the first driveway,
// junction, slope change, staircase, street fixture or reserved building plot.
export function footways(...args) {
  return finishSteps(footwaySteps(...args));
}
export function* footwaySteps(layout, roads, reserve, heightAt) {
  if (!reserve) return 0;
  let count = 0;
  for (const { h, deck, width, id } of roads.routes) {
    yield;
    if (h) continue;
    for (const side of [-1, 1]) {
      let strip = [];
      function finish() {
        if (strip.length < 2) {
          strip = [];
          return;
        }
        const run = strip;
        strip = [];
        for (const [j, g] of run.entries()) {
          const { x, z, y, a, w, L, poly } = g;
          reserve.add(poly, "footway");
          count++;
          const c = Math.cos(a),
            s = Math.sin(a);
          function slab(u, v, b, W, D, H, color, k = 0) {
            layout.details.push([x + c * u + s * v, y + b, z - s * u + c * v, W, H, D, a, color, k, 0, 0]);
          }
          slab(0, 0, -0.071, w, L, 0.142, (j + id) % 4 ? 0x566373 : 0x626e77, -10);
          slab(-side * (w * 0.5 - 0.024), 0, 0.003, 0.045, L - 0.004, 0.006, 0x939499);
          if (j % 5 === 1) slab(-side * (w * 0.5 - 0.087), 0, 0.0013, 0.07, 0.159, 0.0026, 0x24303b, -11);
          if (j === 0 || j === run.length - 1) {
            for (let n = -1; n <= 1; n++)
              slab(
                side * 0.016,
                n * 0.017 + (j ? 1 : -1) * L * 0.312,
                0.002,
                w - 0.112,
                0.012,
                0.004,
                0xe8a746,
                0.119,
              );
          }
          if (w > 0.31 && j % 7 === 2) {
            const u = side * (w * 0.5 - 0.027);
            slab(u, 0, 0.097, 0.043, 0.043, 0.194, 0x293848);
            slab(u, 0, 0.203, 0.044, 0.044, 0.018, 0xffaa64, 0.765);
            slab(u, 0, 0.22, 0.042, 0.042, 0.016, 0x435268);
          }
        }
        // Walk only on straight, level pavement. Test intermediate sections
        // against the same chord so walkers cannot cut a curved corner.
        for (let j = 0; j + 2 < run.length; j += 5) {
          const A = run[j],
            B = run[Math.min(run.length - 1, j + 3)];
          const dx = B.x - A.x,
            dz = B.z - A.z,
            len = Math.hypot(dx, dz);
          if (len < 0.78) continue;
          if (
            run
              .slice(j, j + 4)
              .some(
                (v) =>
                  Math.abs(v.y - A.y) > 0.004 || Math.abs((v.x - A.x) * dz - (v.z - A.z) * dx) > len * 0.026,
              )
          )
            continue;
          layout.paths.push({ x: A.x, z: A.z, X: B.x, Z: B.z, y: A.y + 0.001, zone: "sidewalk" });
        }
      }
      for (let i = 1; i < deck.length; i++) {
        if (!(i % 64)) yield;
        const p = deck[i - 1],
          q = deck[i],
          dx = q.x - p.x,
          dz = q.z - p.z,
          L = Math.hypot(dx, dz);
        if (
          p.junction ||
          q.junction ||
          L < 0.34 ||
          Math.abs(p.y - q.y) > 0.014 ||
          Math.hypot(p.nx - q.nx, p.nz - q.nz) > 0.125
        ) {
          finish();
          continue;
        }
        const a = Math.atan2(dx, dz),
          c = Math.cos(a),
          s = Math.sin(a);
        let ok = false;
        for (const w of [0.334, 0.257]) {
          const setback = width * 0.51 + 0.012 + w * 0.5;
          const x = (p.x + q.x) / 2 + c * side * setback,
            z = (p.z + q.z) / 2 - s * side * setback;
          const y = Math.max(p.y, q.y) + 0.018;
          const cut = 0.004 + Math.abs(p.nx - q.nx) * 0.21 + Math.abs(p.nz - q.nz) * 0.21;
          if (strip.length && Math.abs(Math.sin(a - strip.at(-1).a)) > 0.055) finish();
          // Offset paths have shorter inside corners. Trim just the incoming
          // end, leaving the end facing the next panel fixed.
          let start = 0,
            poly;
          for (; start <= 0.11; start += 0.003) {
            poly = footprint({
              x: x + s * start * 0.5,
              z: z + c * start * 0.5,
              rotY: a,
              w,
              d: L - cut - start,
            });
            if (!strip.some((prev) => intersects(poly, prev.poly))) break;
          }
          if (start > 0.11) continue;
          if (
            reserve.hit(poly) ||
            poly.some(([u, v]) => heightAt(u, v) > y - 0.014 || heightAt(u, v) < y - 0.139)
          )
            continue;
          strip.push({ x: x + s * start * 0.5, z: z + c * start * 0.5, a, w, L: L - cut - start, y, poly });
          ok = true;
          break;
        }
        if (!ok) finish();
      }
      finish();
    }
  }
  return count;
}
