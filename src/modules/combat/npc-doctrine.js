// Pure geometry and tactics. Difficulty changes choices, never the underlying checks.
export const levels = ["easy", "normal", "hard"];
export const features = ["smoke", "flashbang", "emp"];
export const tactics = {
  easy: { danger: 0.45, cover: 0.35, flank: 0.4, area: -10 },
  normal: { danger: 1, cover: 1, flank: 1, area: 0 },
  hard: { danger: 1.75, cover: 1.8, flank: 1.35, area: 3 },
};
export function preference(level, t, d) {
  if (level === "easy") return -Math.min(d, 60) * 1.25;
  if (level === "hard")
    return (
      (1 - t.hp / t.max) * 8 +
      Math.min(5, t.threat) -
      Math.min(5, (t.sp ?? 0) / 3)
    );
  return 0;
}
export function fits(kind, options) {
  return (
    kind === "armorPiercing" ||
    (features.includes(kind) && options?.[kind] === true)
  );
}
// Clip a ray against a square in scene pixels, including endpoints inside the zone.
export function crosses(a, b, { x, y, r }) {
  let lo = 0,
    hi = 1;
  for (const [axis, mid] of [
    ["x", x],
    ["y", y],
  ]) {
    const delta = b[axis] - a[axis];
    if (!delta) {
      if (Math.abs(a[axis] - mid) > r) return false;
      continue;
    }
    const v = (mid - r - a[axis]) / delta,
      w = (mid + r - a[axis]) / delta;
    lo = Math.max(lo, Math.min(v, w));
    hi = Math.min(hi, Math.max(v, w));
    if (lo > hi) return false;
  }
  return true;
}
export function intersect(p, q, [x, y, u, v]) {
  const dx = q.x - p.x,
    dy = q.y - p.y,
    wx = u - x,
    wy = v - y;
  const det = dx * wy - dy * wx;
  if (Math.abs(det) < 1e-6) return null;
  const f = ((x - p.x) * wy - (y - p.y) * wx) / det;
  const h = ((x - p.x) * dy - (y - p.y) * dx) / det;
  return f > 0 && f < 1 && h >= 0 && h <= 1
    ? { x: p.x + dx * f, y: p.y + dy * f, f }
    : null;
}
export function expired(timer, combat, now) {
  if (!timer) return true;
  if (combat?.id === timer.combat && combat.started)
    return (
      combat.round > timer.end ||
      (combat.round === timer.end && combat.turn >= timer.turn)
    );
  return now >= timer.until;
}
export function payloadScore(kind, victims, role, allies) {
  const group = victims.length;
  if (kind === "emp") {
    const items = victims.reduce(
      (n, t) => n + Math.min(2, t.electronics ?? 0),
      0,
    );
    return items ? 22 + items * 10 : -Infinity;
  }
  if (kind === "flashbang") {
    const weak = victims.filter((t) => !t.flashSafe).length;
    return weak
      ? 18 +
          weak * 11 +
          (allies.some((a) => a.role === "assault" && !a.order) ? 6 : 0)
      : -Infinity;
  }
  if (kind === "smoke") {
    const vulnerable = allies.some((a) => a.hurt || a.role === "retreat");
    const blind = victims.filter((t) => !t.optics && !t.inSmoke).length;
    return blind
      ? 14 + blind * 7 + (role === "retreat" ? 30 : vulnerable ? 19 : 0)
      : -Infinity;
  }
  return 18 + Math.min(4, group) * 9;
}
