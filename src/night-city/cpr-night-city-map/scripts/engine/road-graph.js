import { pixelToWorld } from "./coords.js";
const length = (p, q) => Math.hypot(p.x - q.x, p.z - q.z, p.y - q.y);
// Undirected tabletop directions. Link adjacent samples and overlapping pavement
// at the same grade only. Elevated through roads meet the network at abutments.
export function roadGraph(routes) {
  const nodes = [],
    cells = new Map();
  function connect(a, b) {
    const d = length(a, b);
    a.links.push([b.idx, d]);
    b.links.push([a.idx, d]);
  }
  for (const r of routes) {
    let last, first;
    for (const [i, p] of r.deck.entries()) {
      const a = {
        x: p.x,
        y: p.y,
        z: p.z,
        r: r.id,
        idx: nodes.length,
        links: [],
        receiving: p.join?.id,
        end: !r.curve.closed && (i === 0 || i === r.deck.length - 1),
        local: !r.h,
        width: r.width,
      };
      nodes.push(a);
      first ??= a;
      if (last) connect(last, a);
      last = a;
      const key = Math.floor(a.x) * 512 + Math.floor(a.z);
      for (const dx of [-512, 0, 512])
        for (const dz of [-1, 0, 1]) {
          const near = cells.get(key + dx + dz);
          if (near)
            for (const b of near) {
              if (a.r === b.r || Math.abs(a.y - b.y) > 0.112) continue;
              if (!(a.local && b.local)) {
                if (!a.end && !b.end) continue;
                // At a split, only a designated merge joins the upper road.
                // Two unrelated ramps can terminate side by side.
                if (a.receiving != null || b.receiving != null) {
                  if (a.receiving !== b.r && b.receiving !== a.r) continue;
                  if (length(a, b) > 0.001) continue;
                }
              }
              if (length(a, b) < Math.min(0.825, (a.width + b.width) * 0.454)) connect(a, b);
            }
        }
      if (!cells.has(key)) cells.set(key, []);
      cells.get(key).push(a);
    }
    if (first && r.curve.closed) connect(first, last);
  }
  // A building marker can be some distance from its road entrance.
  // Never connect two isolated decks just because their projections intersect.
  let components;
  function access(pin, limit) {
    if (!components) {
      components = new Int32Array(nodes.length).fill(-1);
      for (const node of nodes) {
        if (components[node.idx] >= 0) continue;
        const stack = [node.idx];
        while (stack.length) {
          const j = stack.pop();
          if (components[j] >= 0) continue;
          components[j] = node.idx;
          for (const [k] of nodes[j].links) if (components[k] < 0) stack.push(k);
        }
      }
    }
    const p = pixelToWorld(pin.x, pin.y);
    const near = new Map();
    for (const n of nodes) {
      const d = Math.hypot(n.x - p.x, n.z - p.z, (n.y - (pin.elevation ?? 0)) * 1.6);
      if (d > limit) continue;
      const comp = components[n.idx];
      if (!near.has(comp) || near.get(comp).d > d) near.set(comp, { d, idx: n.idx });
    }
    return near;
  }
  function entrances(a, b) {
    const limit = Math.min(10, Math.max(3.6, Math.hypot(a.x - b.x, a.y - b.y) * 0.035));
    const first = access(a, limit),
      last = access(b, limit);
    let best = Infinity,
      pair = [];
    for (const [comp, one] of first) {
      const other = last.get(comp);
      if (!other || other.idx === one.idx) continue;
      const score = one.d + other.d;
      if (score >= best) continue;
      best = score;
      pair = [one.idx, other.idx];
    }
    return pair;
  }
  function closest(pin) {
    const w = pixelToWorld(pin.x, pin.y);
    let best = 3.6,
      k = -1;
    for (const n of nodes) {
      const score = Math.hypot(n.x - w.x, n.z - w.z, (n.y - (pin.elevation ?? 0)) * 1.6);
      if (score < best) {
        best = score;
        k = n.idx;
      }
    }
    return k;
  }
  function route(a, b, connectBuildings = false) {
    const [start, finish] = connectBuildings ? entrances(a, b) : [closest(a), closest(b)];
    if (!(start >= 0 && finish >= 0)) return [];
    const cost = new Float64Array(nodes.length).fill(Infinity),
      prev = new Int32Array(nodes.length).fill(-1);
    // A* with a small binary heap. A scan of the whole open set at
    // every station blocks the UI on long cross-city drives.
    const open = [];
    function enqueue(i) {
      const row = { i, g: cost[i], f: cost[i] + length(nodes[i], nodes[finish]) };
      let k = open.length;
      while (k > 0) {
        const parent = (k - 1) >>> 1;
        if (open[parent].f <= row.f) break;
        open[k] = open[parent];
        k = parent;
      }
      open[k] = row;
    }
    cost[start] = 0;
    enqueue(start);
    while (open.length) {
      const { i, g } = open[0],
        last = open.pop();
      if (open.length) {
        let k = 0;
        while (2 * k + 1 < open.length) {
          let child = 2 * k + 1;
          if (child + 1 < open.length && open[child + 1].f < open[child].f) child++;
          if (open[child].f >= last.f) break;
          open[k] = open[child];
          k = child;
        }
        open[k] = last;
      }
      if (g !== cost[i]) continue;
      if (i === finish) break;
      for (const [j, d] of nodes[i].links)
        if (cost[i] + d < cost[j]) {
          prev[j] = i;
          cost[j] = cost[i] + d;
          enqueue(j);
        }
    }
    if (!Number.isFinite(cost[finish])) return [];
    const list = [];
    for (let i = finish; i !== -1; i = prev[i]) {
      const p = nodes[i];
      list.push([1344 + p.x * 10, 756 + p.z * 10, p.y]);
    }
    return list.reverse();
  }
  return { route, nodes };
}
