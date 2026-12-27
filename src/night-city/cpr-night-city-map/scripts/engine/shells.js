// Exact exterior of a union of axis-aligned modules, in each lot's local frame.
// Clip the rectangle against its neighbouring solids. Coincident exterior skins
// have one owner. A shared interior wall disappears on both sides.
const E = 1e-6;
export function outerPanels(parts) {
  const boxes = parts
    .filter((p) => !["round", "collar", "roof"].includes(p.type))
    .map((p) => ({
      lo: [p.x - p.w / 2, p.y, p.z - p.d / 2],
      hi: [p.x + p.w / 2, p.y + p.h, p.z + p.d / 2],
      p,
    }));
  const out = [];
  for (const [i, s] of boxes.entries())
    for (let n = 0; n < 3; n++)
      for (const sign of [-1, 1]) {
        const h = (sign === 1 ? s.hi : s.lo)[n],
          u = n === 0 ? 2 : 0,
          v = n === 1 ? 2 : 1;
        let rects = [[s.lo[u], s.lo[v], s.hi[u], s.hi[v]]];
        for (let j = 0; j < boxes.length && rects.length; j++) {
          if (i === j) continue;
          const b = boxes[j];
          const inside = sign * (h - (sign === 1 ? b.lo : b.hi)[n]);
          const outside = sign * ((sign === 1 ? b.hi : b.lo)[n] - h);
          if (inside < -E || outside < -E || (outside <= E && i > j)) continue;
          if (
            s.hi[u] <= b.lo[u] + E ||
            s.lo[u] >= b.hi[u] - E ||
            s.hi[v] <= b.lo[v] + E ||
            s.lo[v] >= b.hi[v] - E
          )
            continue;
          const next = [];
          for (const r of rects) {
            const [x, y, X, Y] = r,
              l = Math.max(x, b.lo[u]),
              rgt = Math.min(X, b.hi[u]),
              bt = Math.max(y, b.lo[v]),
              t = Math.min(Y, b.hi[v]);
            if (rgt - l < E || t - bt < E) {
              next.push(r);
              continue;
            }
            if (l - x > E) next.push([x, y, l, Y]);
            if (X - rgt > E) next.push([rgt, y, X, Y]);
            if (bt - y > E) next.push([l, y, rgt, bt]);
            if (Y - t > E) next.push([l, t, rgt, Y]);
          }
          rects = next;
        }
        for (const [l, b, r, t] of rects) {
          const center = [];
          center[n] = h;
          center[u] = (l + r) * 0.5;
          center[v] = (t + b) * 0.5;
          out.push({
            type: s.p.type,
            tint: s.p.tint,
            x: center[0],
            y: center[1],
            z: center[2],
            w: r - l,
            h: t - b,
            yaw: n === 0 ? (sign * Math.PI) / 2 : n === 2 && sign < 0 ? Math.PI : 0,
            pitch: n === 1 ? (-sign * Math.PI) / 2 : 0,
          });
        }
      }
  return out;
}

// Non-uniform box scales used to turn circular tanks into ovals. Build true
// diameters and avoid freestanding signage on set-back roof plant.
export function fitEquipment(b, parts, kind) {
  for (const p of parts) if (p.type === "collar" || p.type === "round") p.w = p.d = Math.min(p.w, p.d);
  const solids = parts.filter((p) => !["base", "light", "roof"].includes(p.type));
  const top = (p) => p.y + p.h;
  const highest = Math.max(...solids.map(top));
  b.kind = kind;
  b.body = solids;
  b.roof = solids
    .filter(
      (p) => top(p) > highest - 0.001 && p.w > 0.32 && p.d > 0.21 && !["round", "collar"].includes(p.type),
    )
    .sort((a, b) => b.w * b.d - a.w * a.d)[0];
  // Real backings for freestanding light bars.
  for (const p of parts.slice())
    if (p.type === "light") {
      const wall = solids
        .filter((q) => q.y < top(p) && top(q) > p.y && Math.abs(q.x - p.x) < (q.w + p.w) * 0.5 && q.z <= p.z)
        .sort((a, b) => b.z + b.d / 2 - (a.z + a.d / 2))[0];
      if (!wall) continue;
      const edge = wall.z + wall.d / 2;
      if (p.z < edge && p.z > b.d * 0.32) p.z = edge + p.d * 0.5 + 0.002;
      if (p.z - p.d * 0.5 > edge + 0.001) {
        const back = edge - 0.012,
          front = p.z - p.d * 0.5;
        parts.push({
          type: "metal",
          x: p.x,
          y: p.y,
          z: (back + front) * 0.5,
          w: p.w,
          h: p.h,
          d: front - back,
          tint: 0x455362,
          angle: 0,
        });
      }
    }
}
// A pitched roof with closed triangular gables and crisp eaves. Faces use
// independent vertices to preserve hard normals along the ridge.
export function gable(T) {
  const verts = [
    [-0.5, -0.5, 0.5],
    [0.5, -0.5, 0.5],
    [0, 0.5, 0.5],
    [-0.5, -0.5, -0.5],
    [0.5, -0.5, -0.5],
    [0, 0.5, -0.5],
  ];
  const ids = [0, 1, 2, 5, 4, 3, 0, 2, 5, 0, 5, 3, 2, 1, 4, 2, 4, 5, 3, 4, 1, 3, 1, 0];
  const g = new T.BufferGeometry();
  g.setAttribute(
    "position",
    new T.Float32BufferAttribute(
      ids.flatMap((i) => verts[i]),
      3,
    ),
  );
  g.computeVertexNormals();
  return g;
}
