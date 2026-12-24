import { layout, enemies } from "./site-layout.js";
export function bearings(nodes, loc) {
  const here = nodes.find((n) => n.id === loc);
  if (!here) return [];
  const exits = nodes.filter((n) => n.near && n.parent === loc);
  const count = exits.length;
  // Leave the central console and the return corridor unobstructed.
  const step = count > 3 ? (Math.PI * 2) / (count + 1 + (count % 2)) : 0.94;
  const result = exits.map((f, i) => ({
    id: f.id,
    angle: count === 1 ? 0.44 : (i - Math.ceil(count / 2) + 0.5) * step,
    back: false,
  }));
  if (here.parent && nodes.some((n) => n.id === here.parent && n.near))
    result.push({ id: here.parent, angle: Math.PI, back: true });
  return result;
}
export function spatialData(nodes, loc, members, guards, title) {
  const positions = layout(nodes).points;
  return nodes.map((n) => {
    const point = positions.get(n.id),
      hidden = n.kind === "fog";
    return {
      id: n.id,
      parent: n.parent,
      near: n.near,
      level: point.level,
      position: [point.x / 64, -point.level * 0.87, point.y / 34],
      name: title(n),
      kind: n.kind,
      device: hidden ? "" : n.device,
      active: !hidden && !!(n.owned || n.copied || n.passed),
      ice: enemies(n, guards).map((g) => ({
        id: g.id,
        kind: g.kind,
        rez: g.rez,
        chase: !!g.chase,
      })),
      crew: hidden
        ? []
        : members.filter((m) => m.loc === n.id && !m.rival).map((m) => m.name),
      rivals: hidden
        ? []
        : members.filter((m) => m.loc === n.id && m.rival).map((m) => m.rival),
      here: n.id === loc,
    };
  });
}
export function turnDelta(from, to) {
  return Math.atan2(Math.sin(to - from), Math.cos(to - from));
}
export function headingStep(doors, angle, dir) {
  if (!doors.length) return angle + (dir * Math.PI) / 2;
  const tau = Math.PI * 2;
  const moves = doors
    .map((d) => ((((d.angle - angle) * dir) % tau) + tau) % tau)
    .filter((v) => v > 0.05);
  return angle + dir * (moves.length ? Math.min(...moves) : Math.PI);
}
