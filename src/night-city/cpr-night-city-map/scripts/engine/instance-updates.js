// Dynamic vehicle and pedestrian meshes have a fixed capacity. Only their
// populated prefix changes each frame. Keep one range if a draw is culled.
export function updateVisible(mesh, count, extra) {
  mesh.count = count;
  if (!count) return;
  for (const attr of [mesh.instanceMatrix, mesh.instanceColor, extra]) {
    if (!attr) continue;
    attr.clearUpdateRanges();
    attr.addUpdateRange(0, count * attr.itemSize);
    attr.needsUpdate = true;
  }
}
