import { geometry, floorGuards, blankRun, projection } from "./site-engine.js";
export function layout(nodes, manual = false) {
  const { levels, rows } = geometry(nodes);
  const raw = nodes.map((n) => ({
    id: n.id,
    level: n.level ?? levels[n.id] + 1,
    x:
      manual && n.pos
        ? n.pos[0]
        : rows[n.id] * 298 + (levels[n.id] % 2 ? 46 : -46),
    y: manual && n.pos ? n.pos[1] : levels[n.id] * 111,
  }));
  const left = Math.min(...raw.map((v) => v.x)) - 88,
    top = Math.min(...raw.map((v) => v.y)) - 84;
  const points = new Map(
    raw.map((n) => [n.id, { ...n, x: n.x - left, y: n.y - top }]),
  );
  return {
    points,
    left,
    top,
    width: Math.max(...raw.map((v) => v.x)) + 188 - left,
    height: Math.max(...raw.map((v) => v.y)) + 51 - top,
  };
}
export function introduction(plan) {
  const r = blankRun(plan),
    loc = plan.nodes[0].id;
  r.members.preview = { loc, seen: [loc], read: [], copied: [], used: [] };
  return projection(plan, r, "preview");
}
// Editor and monitor have the full plan. In the deck only projected guards exist.
export function enemies(node, guards) {
  if (node.kind === "fog") return [];
  if (guards) return guards.filter((g) => g.loc === node.id && g.rez > 0);
  if (Array.isArray(node.ice)) return node.ice;
  return node.kind === "blackice" ? floorGuards(node) : [];
}
export function feedback(before, after, op, extra) {
  const b = before?.connected,
    a = after?.connected;
  if (!a) return b ? "exit" : "";
  if (!b || a.id !== b.id) return "connect";
  if (op === "attack") {
    const hp = (run) =>
      extra.id === "demon"
        ? run.demon?.rez
        : run.nodes.flatMap((f) => f.ice || []).find((g) => g.id === extra.id)
            ?.rez;
    const hit = hp(b) > (hp(a) ?? 0);
    return !hit ? "miss" : !hp(a) ? "destroy" : extra.program ? "blade" : "zap";
  }
  if (op === "slide" && a.loc === b.loc) return "miss";
  if (op === "breach" && !a.nodes.some((n) => n.id === a.loc && n.passed))
    return "miss";
  if (op === "control" && !a.nodes.some((n) => n.id === a.loc && n.owned))
    return "miss";
  if (op === "use" && extra.target) return "shot";
  if (op === "virus" && a.virus?.state !== "written") return "program";
  return [
    "scan",
    "move",
    "cloak",
    "slide",
    "copy",
    "password",
    "breach",
    "control",
    "use",
    "program",
    "virus",
    "read",
  ].includes(op)
    ? op
    : "";
}
