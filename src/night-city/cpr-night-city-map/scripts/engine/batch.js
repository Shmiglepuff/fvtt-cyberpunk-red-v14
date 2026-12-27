import * as T from "../../vendor/three.module.min.js";
export function combineLandmarks(landmarks) {
  const root = landmarks.group,
    skip = new Set(landmarks.animatedParts.map((p) => p.mesh)),
    groups = new Map();
  root.updateMatrixWorld(true);
  root.traverse((m) => {
    if ((!m.isMesh && !m.isLine) || m.material.map || skip.has(m)) return;
    if (!groups.has(m.material)) groups.set(m.material, []);
    groups.get(m.material).push(m);
  });
  for (const [mat, list] of groups) {
    if (list.length < 2) continue;
    const pos = [],
      norm = [],
      local = [],
      line = list[0].isLine;
    for (const m of list) {
      const g = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone();
      const p = g.attributes.position;
      for (let i = 0; i < p.count; i++) local.push(p.getY(i));
      g.applyMatrix4(m.matrixWorld);
      pos.push(...p.array);
      if (!line) norm.push(...g.attributes.normal.array);
      g.dispose();
      m.removeFromParent();
      m.geometry.dispose();
    }
    const geo = new T.BufferGeometry();
    geo.setAttribute("position", new T.Float32BufferAttribute(pos, 3));
    if (!line) geo.setAttribute("normal", new T.Float32BufferAttribute(norm, 3));
    if (mat.isShaderMaterial) {
      geo.setAttribute("localHeight", new T.Float32BufferAttribute(local, 1));
      mat.defines.BATCHED_HEIGHT = 1;
      mat.needsUpdate = true;
    }
    root.add(line ? new T.LineSegments(geo, mat) : new T.Mesh(geo, mat));
  }
}
