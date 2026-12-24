// Pure tactical choices. All costs, contests and mutations belong to the deck and site engine.
import {
  NETRUNNING_QUICKHACKS,
  NET_CONNECTION_STATUS as status,
} from "../apps/netrunning/netrunning-engine.js";

const implantPriority = (i) =>
  (i.limbKind ? 3 : 0) +
  (i.childIds?.length ?? 0) +
  (/sandevistan|сандевистан|mantis|богомол|gun|оруж|лезви|blade|berserk|берсерк|reflex|рефлекс|клинок/i.test(
    i.name,
  )
    ? 6
    : 0);
const sorted = (items) =>
  [...items].sort((a, b) => implantPriority(b) - implantPriority(a));

export function scriptFor(rank, options, target, short = [], single = []) {
  const has = (id) => target.effects.some((e) => e.id === id);
  const choices = [];
  const add = (id, priority, items) => {
    const script = NETRUNNING_QUICKHACKS.find((q) => q.id === id);
    if (!script || rank < script.minRank || has(id)) return;
    const selection = items
      ? {
          ids: items.map((i) => i.id),
          names: items.map((i) => i.name),
          limbKind: items[0]?.limbKind ?? null,
        }
      : null;
    choices.push({ script, priority, selection });
  };
  if (options.disrupt) {
    // When the GM delegates Short Circuit, choose up to three valid *options*.
    if (short.length)
      add(
        "shortCircuit",
        short.length >= 2 ? 92 : 72,
        sorted(short).slice(0, 3),
      );
    if (single.length) {
      const first = sorted(single)[0];
      add("cyberwareMalfunction", implantPriority(first) > 0 ? 86 : 66, [
        first,
      ]);
    }
  }
  if (options.hacks) {
    add("synapseBurnout", target.hp <= 10 ? 96 : 62);
    add("overheat", target.hp > 10 ? 64 : 55);
    add("slow", target.distanceMeters <= 4 ? 78 : 45);
    add("impairMovement", 38);
    add("sonicShock", 31);
  }
  return choices.sort((a, b) => b.priority - a.priority)[0] ?? null;
}
export function intrusionStep(target) {
  if (
    !target.hasNeuroport ||
    target.isUnconscious ||
    target.hp <= 0 ||
    target.quickhackUsedThisTurn ||
    target.status === status.LOCKED
  )
    return null;
  // Don't automate a virtual defender that has no real installed program.
  if (
    target.floors.some(
      (f) =>
        f.type === "black_ice" &&
        !target.blackIceList?.some((p) => p.id === f.id),
    )
  )
    return null;
  if (target.status === status.OFFLINE) return "jack";
  if (![status.STEALTH, status.DETECTED].includes(target.status)) return null;
  return target.floors.some((f) => f.type === "passwall" && !f.breached)
    ? "breach"
    : "script";
}

// A defender behind a passwall cannot strike until the runner reaches it.
export function exposedIce(target) {
  if (![status.STEALTH, status.DETECTED].includes(target.status)) return [];
  const guards = [];
  for (const floor of target.floors) {
    if (floor.type === "passwall" && !floor.breached) break;
    if (floor.type === "black_ice") {
      const ice = target.blackIceList?.find((p) => p.id === floor.id);
      if (ice) guards.push(ice);
    }
  }
  return guards;
}

// Follow the parent tree one edge at a time, even when changing branches.
export function siteStep(plan, run, key, node) {
  const m = run?.members[key];
  if (!m) return { op: "in" };
  const ice = run.guards.find(
    (g) => g.loc === m.loc && g.rez > 0 && g.target === key,
  );
  if (ice) return { op: "attack", id: ice.id };
  if (run.owners[node.id]?.key === key)
    return m.used.includes(node.id) ? null : { op: "use", id: node.id };
  if (m.loc === node.id) return { op: "control", id: node.id };
  const byId = new Map(plan.nodes.map((n) => [n.id, n]));
  const here = byId.get(m.loc);
  if (!here) return null;
  for (let n = node; n?.parent; n = byId.get(n.parent)) {
    if (n.parent !== m.loc) continue;
    if (m.lock) return null;
    return here.kind === "password" && !run.open.includes(here.id)
      ? { op: "breach", id: here.id }
      : { op: "move", id: n.id };
  }
  return here.parent ? { op: "move", id: here.parent } : null;
}
export function withinTurn(ap, previous, op) {
  // Free traversal must still make progress. Never replay a paid operation if
  // a validation failure, a resisted mutation or a remote edit left AP unchanged.
  return ap >= 0 && (op === "move" ? ap === previous : ap < previous);
}
