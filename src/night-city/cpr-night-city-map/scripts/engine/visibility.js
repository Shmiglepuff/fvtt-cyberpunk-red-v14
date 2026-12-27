import * as T from "../../vendor/three.module.min.js";

// Pack visible instances into the leading part of each GPU buffer. Source arrays
// stay intact so a new camera, palette or a shadow capture can recover the full set.
export function viewBatches(parts) {
  const sphere = new T.Sphere(),
    mat = new T.Matrix4(),
    vp = new T.Matrix4(),
    last = new T.Matrix4(),
    frustum = new T.Frustum(),
    batches = [];
  for (const root of parts)
    root.traverse((mesh) => {
      if (!mesh.isInstancedMesh || mesh.instanceMatrix.usage === T.DynamicDrawUsage || !mesh.count) return;
      batches.push({ mesh, root, count: mesh.count });
    });
  // Compute aggregate bounds and per-instance spheres in a single pass.
  function prepare(mesh) {
    const streams = [
      mesh.instanceMatrix,
      mesh.instanceColor,
      ...Object.values(mesh.geometry.attributes).filter((a) => a.isInstancedBufferAttribute),
    ]
      .filter(Boolean)
      .map((attr) => ({ attr, original: attr.array.slice() }));
    const count = mesh.count;
    const bounds = new Float32Array(count * 4);
    mesh.geometry.computeBoundingSphere();
    mesh.boundingSphere = new T.Sphere();
    for (let i = 0; i < count; i++) {
      mesh.getMatrixAt(i, mat);
      sphere.copy(mesh.geometry.boundingSphere).applyMatrix4(mat);
      mesh.boundingSphere.union(sphere);
      sphere.center.toArray(bounds, i * 4);
      bounds[i * 4 + 3] = sphere.radius;
    }
    const order = new Uint32Array(count);
    for (let i = 0; i < count; i++) order[i] = i;
    return { streams, bounds, order };
  }
  let dirty = true;
  function restore() {
    for (const { mesh, count, data } of batches) {
      if (!data) continue;
      const { streams } = data;
      mesh.count = count;
      for (let i = 0; i < count; i++) data.order[i] = i;
      for (const { attr, original } of streams) {
        attr.array.set(original);
        attr.clearUpdateRanges();
        attr.addUpdateRange(0, original.length);
        attr.needsUpdate = true;
      }
    }
    dirty = true;
  }
  return {
    restore,
    *prime() {
      for (const batch of batches) {
        batch.data ??= prepare(batch.mesh);
        yield;
      }
    },
    draw(camera) {
      camera.updateMatrixWorld();
      vp.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
      const moved = dirty || !last.equals(vp);
      last.copy(vp);
      dirty = false;
      frustum.setFromProjectionMatrix(vp);
      for (const batch of batches) {
        const { mesh, count, root } = batch;
        if (!root.visible || !mesh.visible) {
          batch.active = false;
          continue;
        }
        const scale = root.scale.y;
        if (!moved && batch.active && batch.scale === scale) continue;
        batch.active = true;
        batch.scale = scale;
        batch.data ??= prepare(mesh);
        // A whole block behind the camera can be discarded without scanning
        // and repacking every lamp, railing or piece of pavement in it.
        sphere.copy(mesh.boundingSphere);
        sphere.center.y *= scale;
        sphere.radius *= Math.max(1, scale);
        if (!frustum.intersectsSphere(sphere)) {
          mesh.count = 0;
          continue;
        }
        const { bounds, streams, order } = batch.data;
        const range = mesh.userData.maxRange;
        const maxD = range === undefined ? Infinity : range * range;
        let n = 0,
          first = count,
          lastChange = -1;
        for (let j = 0; j < count; j++) {
          const k = j * 4;
          sphere.center.set(bounds[k], bounds[k + 1] * scale, bounds[k + 2]);
          if (sphere.center.distanceToSquared(camera.position) > maxD) continue;
          if (mesh.userData.nearModel !== undefined) {
            // Evaluate both versions against the same mounting point.
            const p = streams[0].original,
              base = 16 * j;
            const d =
              (p[base + 12] - camera.position.x) ** 2 +
              (p[base + 13] * scale - camera.position.y) ** 2 +
              (p[base + 14] - camera.position.z) ** 2;
            if (d < 27 !== mesh.userData.nearModel) continue;
          }
          sphere.radius = bounds[k + 3] * Math.max(scale, 1) + 0.018;
          if (!frustum.intersectsSphere(sphere)) continue;
          // Even when the camera moves, most packed slots retain their source.
          if (order[n] === j) {
            n++;
            continue;
          }
          order[n] = j;
          first = Math.min(first, n);
          lastChange = n;
          for (const { attr, original } of streams) {
            const stride = attr.itemSize,
              src = j * stride,
              dest = n * stride;
            for (let q = 0; q < stride; q++) attr.array[dest + q] = original[src + q];
          }
          n++;
        }
        mesh.count = n;
        if (lastChange >= first)
          for (const { attr } of streams) {
            // If Three culled this batch before submission the previous
            // update is still pending. Merge the two spans in that case.
            const start = first * attr.itemSize;
            const end = (lastChange + 1) * attr.itemSize;
            const prev = attr.updateRanges[0];
            if (prev) {
              const to = Math.max(prev.start + prev.count, end);
              prev.start = Math.min(prev.start, start);
              prev.count = to - prev.start;
            } else attr.addUpdateRange(start, end - start);
            attr.needsUpdate = true;
          }
      }
    },
  };
}
