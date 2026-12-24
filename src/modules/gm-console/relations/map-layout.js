// Geometry adapted from oralcum61-maker/Vedmak, module/relations/relation-map-ui.mjs
// (4b6d4005). Work exclusively with the viewer's projected graph.
import { pairKey } from "./model.js";

export function characterMap(id, people, links) {
  const others = [
    ...new Set(links.map((l) => (l.from === id ? l.to : l.from))),
  ];
  const count = others.length;
  const rx = Math.max(292, count * 46);
  const ry = Math.max(186, count * 31);
  const nodes = [{ ...people.get(id), id, x: 0, y: 0 }];
  others.forEach((key, i) => {
    const angle =
      (2 * Math.PI * i) / count +
      (count > 2 && count % 2 === 0 ? Math.PI / count : 0);
    nodes.push({
      ...people.get(key),
      id: key,
      x: count === 2 ? 342 : Math.round(rx * Math.cos(angle)),
      y: count === 2 ? (i ? 140 : -140) : Math.round(ry * Math.sin(angle)),
    });
  });
  return { nodes, links };
}

const trim = (from, to) => {
  const dx = to.x - from.x,
    dy = to.y - from.y;
  const k = 41 / (Math.hypot(dx, dy) || 1);
  return { x: from.x + dx * k, y: from.y + dy * k };
};

export function curve(a, b, bend) {
  // A canonical normal keeps opposite directions on separate arcs.
  const dx = b.x - a.x,
    dy = b.y - a.y,
    len = Math.hypot(dx, dy) || 1;
  const sign = a.id < b.id ? 1 : -1;
  const chord = {
    x: (a.x + b.x) / 2,
    y: (a.y + b.y) / 2,
    nx: (-dy / len) * sign,
    ny: (dx / len) * sign,
  };
  const ctrl = {
    x: chord.x + 2 * bend * chord.nx,
    y: chord.y + 2 * bend * chord.ny,
  };
  return { start: trim(a, ctrl), end: trim(b, ctrl), ctrl, chord };
}

export function point({ start, ctrl, end }, t) {
  const u = 1 - t;
  return {
    x: u * u * start.x + 2 * u * t * ctrl.x + t * t * end.x,
    y: u * u * start.y + 2 * u * t * ctrl.y + t * t * end.y,
  };
}

function overlap(a, b) {
  return (
    Math.max(0, (a.w + b.w) / 2 - Math.abs(a.x - b.x)) *
    Math.max(0, (a.h + b.h) / 2 - Math.abs(a.y - b.y))
  );
}

export function geometry(nodes, links, bends, label) {
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const boxes = nodes.map((n) => ({
    x: n.x,
    y: n.y + 9,
    w: Math.max(91, Math.min(156, n.name.length * 8 + 16)),
    h: 110,
  }));
  const groups = new Map();
  for (const l of links) {
    if (!byId.has(l.from) || !byId.has(l.to)) continue;
    const key = pairKey(l.from, l.to);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(l);
  }
  const edges = [];
  for (const group of groups.values()) {
    group.forEach((link, i) => {
      const a = byId.get(link.from),
        b = byId.get(link.to);
      const bend = bends.get(link.id) ?? (i - (group.length - 1) / 2) * 48;
      const g = curve(a, b, bend);
      const text = label(link);
      const w = Math.min(178, Math.max(64, text.length * 8 + 30));
      let best = Infinity,
        box;
      for (const t of bends.has(link.id)
        ? [0.5]
        : [0.5, 0.38, 0.62, 0.28, 0.72, 0.2, 0.8]) {
        const candidate = { ...point(g, t), w: w + 8, h: 32 };
        const cost =
          boxes.reduce((sum, o) => sum + overlap(candidate, o), 0) +
          Math.abs(t - 0.5) * 40;
        if (cost < best) {
          box = candidate;
          best = cost;
        }
        if (!cost) break;
      }
      boxes.push(box);
      edges.push({ ...g, link, box, text, w, bend });
    });
  }
  return edges;
}

export function neighborhood(links, ids) {
  const selected = new Set(ids);
  const nodes = new Set(ids),
    edges = new Set();
  for (const l of links) {
    if (
      ids.length === 1
        ? selected.has(l.from) || selected.has(l.to)
        : selected.has(l.from) && selected.has(l.to)
    ) {
      nodes.add(l.from);
      nodes.add(l.to);
      edges.add(l.id);
    }
  }
  return { nodes, edges };
}
