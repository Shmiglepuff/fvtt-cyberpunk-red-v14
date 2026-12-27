import { Vector3 } from "../../vendor/three.module.min.js";
import { PLATFORM } from "./arcade.js";
// The same surface test is used by the click handler and its hover hint.
// Pin elevations always use unscaled world heights.
export function surfaceAt(raycaster, roads, scale, plane, terrain, lower = false, flights = []) {
  let best,
    nearest = Infinity;
  function offer(p) {
    const d = raycaster.ray.origin.distanceTo(p);
    if (d < nearest) {
      best = p;
      nearest = d;
    }
  }
  if (plane) {
    let p = plane;
    if (terrain && raycaster.ray.direction.y < -0.01) {
      for (let i = 0; i < 5; i++) {
        const ray = raycaster.ray,
          y = terrain.heightAt(p.x, p.z) * scale;
        const t = (y - ray.origin.y) / ray.direction.y;
        if (t < 0) break;
        p = ray.at(t, new Vector3());
      }
    }
    offer(p);
  }
  if (roads?.visible && !lower) {
    for (const hit of raycaster.intersectObject(roads.children[0], false)) {
      if (Math.abs(hit.face.normal.y) < 0.64) continue;
      offer(hit.point);
      break;
    }
    const ray = raycaster.ray;
    function slab(x, z, w, d, y, a = 0) {
      if (ray.direction.y >= -0.00001) return;
      const t = (y * scale - ray.origin.y) / ray.direction.y;
      if (t <= 0 || t >= nearest) return;
      const q = ray.at(t, new Vector3()),
        dx = q.x - x,
        dz = q.z - z;
      if (
        Math.abs(dx * Math.cos(a) - dz * Math.sin(a)) <= w / 2 &&
        Math.abs(dx * Math.sin(a) + dz * Math.cos(a)) <= d / 2
      )
        offer(q);
    }
    const [x, z, a, y] = PLATFORM;
    function deck(u, v, w, d, h) {
      slab(x + u * Math.cos(a) + v * Math.sin(a), z - u * Math.sin(a) + v * Math.cos(a), w, d, h, a);
    }
    deck(0.892, 0, 1.21, 4.35, y + 0.038);
    deck(1.744, 1.593, 0.594, 0.641, y + 0.035);
    slab(23.2, -7.2, 1.93, 7.05, 1.16);
    slab(25.15, -3.54, 1.95, 0.38, 1.16);
    slab(26.09, -3.4, 0.65, 0.64, 1.16);
    for (const f of flights) {
      const step = f.span / f.n;
      for (let i = 0; i < f.n; i++) {
        const v = (i + 0.5) * step;
        slab(
          f.x + Math.sin(f.angle) * v,
          f.z + Math.cos(f.angle) * v,
          f.w,
          step,
          f.top - (i * (f.top - f.base)) / f.n,
          f.angle,
        );
      }
    }
  }
  return best;
}
