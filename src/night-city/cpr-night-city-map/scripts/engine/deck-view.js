import * as T from "../../vendor/three.module.min.js";

// A single draw for the whole road system. Each span references the same
// vertices at every distance, so the two ends of a span never open a seam.
// Full indices stay authoritative for road picking and static shadow maps.
export function deckView(mesh, spans) {
  const geo = mesh.geometry,
    dst = geo.index,
    source = dst.clone();
  const vp = new T.Matrix4(),
    frustum = new T.Frustum(),
    sphere = new T.Sphere();
  dst.setUsage(T.DynamicDrawUsage);
  const position = geo.attributes.position;
  const point = new T.Vector3(),
    box = new T.Box3();
  for (const s of spans) {
    box.makeEmpty();
    for (let i = s.start; i < s.end; i++)
      box.expandByPoint(point.fromBufferAttribute(position, source.array[i]));
    s.bound = box.getBoundingSphere(new T.Sphere());
    s.full = source.array.subarray(s.start, s.end);
    s.coarse = new source.array.constructor(s.outline);
    s.outline = null;
    s.selected = s.full;
  }
  geo.setDrawRange(0, source.count);
  mesh.raycast = function (ray, hits) {
    const n = geo.drawRange.count;
    try {
      geo.setIndex(source);
      geo.setDrawRange(0, source.count);
      T.Mesh.prototype.raycast.call(this, ray, hits);
    } finally {
      geo.setIndex(dst);
      geo.setDrawRange(0, n);
    }
  };
  return (camera, budget = false) => {
    if (camera) {
      camera.updateMatrixWorld();
      frustum.setFromProjectionMatrix(
        vp.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse),
      );
    }
    const scale = mesh.parent.scale.y;
    let changed = false;
    for (const s of spans) {
      let next = s.full;
      if (camera) {
        sphere.copy(s.bound);
        sphere.center.y *= scale;
        sphere.radius *= Math.max(1, scale);
        if (!frustum.intersectsSphere(sphere)) next = null;
        else {
          const limit = sphere.radius + (budget ? 25 : 43) + (s.selected === s.full ? 5 : 0);
          if (camera.position.y > 10 && sphere.center.distanceToSquared(camera.position) > limit * limit)
            next = s.coarse;
        }
      }
      if (next !== s.selected) {
        changed = true;
        s.selected = next;
      }
    }
    if (!changed) return;
    let offset = 0;
    for (const { selected } of spans)
      if (selected) {
        dst.array.set(selected, offset);
        offset += selected.length;
      }
    geo.setDrawRange(0, offset);
    if (offset) {
      dst.clearUpdateRanges();
      dst.addUpdateRange(0, offset);
      dst.needsUpdate = true;
    }
  };
}
