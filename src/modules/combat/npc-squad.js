import { switches } from "./npc-triage.js";
import { features, payloadScore } from "./npc-doctrine.js";
import { CPR_RANGE_DV_ROWS } from "../gm-console/cpr-adapter-data.js";

// Same bands as the two Autofire tables in packs/internal/dv-tables.
const bands = [6, 12, 25, 50, 100];
export function burstDV(row, d) {
  if (row !== 1 && row !== 3) return null;
  const i = bands.findIndex((v) => d <= v + 0.001);
  return (row === 1 ? [20, 17, 20, 25, 30] : [22, 20, 17, 20, 25])[i] ?? null;
}
export function blastDV(d, launcher) {
  if (!launcher && d > 25.001) return null;
  return (
    CPR_RANGE_DV_ROWS[6].dvs[
      [...bands, 200, 400].findIndex((v) => d <= v + 0.001)
    ] ?? null
  );
}
export function inBlast(center, p, scale, radius = 5) {
  return (
    Math.max(Math.abs(center.x - p.x), Math.abs(center.y - p.y)) * scale <
    radius
  );
}
export function fireOptions(row, rounds, modes) {
  const ready = (row === 1 || row === 3) && rounds >= 10;
  return {
    burst: ready ? Number(modes?.autoFire) || 0 : 0,
    suppress: ready && !!modes?.suppressiveFire,
  };
}
export function inSight25(board, p, unit) {
  return board.distance(p, unit.p) <= 25.001 && board.clear(p, unit.p);
}
export function crossfire(board, p, target, allies) {
  // Open an angle relative to the ally already covering this opponent.
  let best = 0;
  for (const a of allies) {
    if (!a.ranged || !board.clear(a.p, target.p)) continue;
    const x = board.distance(a.p, target.p),
      y = board.distance(p, target.p);
    if (x * y < 0.001) continue;
    const cos = (x * x + y * y - board.distance(p, a.p) ** 2) / (2 * x * y);
    best = Math.max(best, Math.min(1, 1 - cos));
  }
  return best;
}
export function assignment(info, role, targets, focus) {
  if (!info?.options.team || !info.allies.length) return { role };
  const allies = info.allies;
  const entry =
    allies.find(
      (a) =>
        a.order?.action === "suppress" &&
        targets.some((t) => a.order.area?.includes(t.id)),
    ) ?? allies.find((a) => targets.some((t) => t.id === a.order?.target));
  const priority =
    entry?.order?.area?.find((id) => targets.some((t) => t.id === id)) ??
    entry?.order?.target;
  const buddy = allies.find((a) => a.ranged && a.order?.action !== "run");
  const maneuver =
    role === "flank" || (role === "assault" && buddy && (entry || !info.lead));
  return {
    role: maneuver ? "flank" : role,
    partner: maneuver
      ? (entry ?? buddy)
      : (allies.find((a) => a.hurt || a.role === "retreat") ??
        allies.find((a) => ["assault", "brawler", "flank"].includes(a.role)) ??
        allies[0]),
    priority: focus || priority,
    job: maneuver
      ? "cross"
      : role === "guard" || role === "sniper"
        ? "support"
        : priority
          ? "focusFire"
          : "",
    allies,
  };
}

// Evaluate an entire area, including allies and bystanders outside initiative.
// A hand grenade uses a map square, never an opposed attack against one actor.
export function blastTargets(board, p, center, targets, others) {
  const inside = (u) => inBlast(center, u.p, board.scale);
  if (
    inBlast(center, p, board.scale) ||
    others.some(inside) ||
    !board.clear(p, center)
  )
    return [];
  return targets.filter((u) => inside(u) && board.clear(center, u.p));
}

export function coveringScore(board, task, target) {
  const mate = task.partner;
  if (task.job !== "support" || !mate || !board.clear(target.p, mate.p))
    return 0;
  const close = board.distance(mate.p, target.p) <= 12;
  return (mate.hurt ? 6 : 3) + (close ? 3 : 0);
}
export function areaPlans(board, targets, weapons, info, task) {
  if (!info) return () => {};
  const { options, others, allies } = info;
  const suppressors = options.suppress
    ? weapons.filter((w) => w.suppress && !w.service)
    : [];
  const grenades = options.grenade ? info.grenades : [];
  const buddy =
    options.team &&
    allies.some(
      (a) =>
        ["auto", "assault", "brawler", "flank"].includes(a.role) && !a.order,
    );
  const covered =
    options.team && allies.some((a) => a.order?.action === "suppress");
  const centers = [];
  if (grenades.length) {
    const unique = new Set();
    const offer = (point) => {
      const key = [point.x, point.y].join(",");
      if (unique.has(key)) return;
      unique.add(key);
      if (others.some((u) => inBlast(point, u.p, board.scale))) return;
      const victims = targets.filter(
        (t) => inBlast(point, t.p, board.scale) && board.clear(point, t.p),
      );
      if (!victims.length) return;
      if (
        !grenades.some((w) => features.includes(w.kind)) &&
        victims.length === 1 &&
        weapons.some((w) => w.row >= 0 && !w.service) &&
        victims[0].threat < 5
      )
        return;
      centers.push({ point, victims });
    };
    for (const [i, t] of targets.entries()) {
      offer(t.p);
      for (const other of targets.slice(i + 1)) {
        if (board.distance(t.p, other.p) > 14.15) continue;
        const middle = board.snap({
          x: (other.p.x + t.p.x) / 2,
          y: (other.p.y + t.p.y) / 2,
        });
        offer(middle);
      }
    }
  }
  return (node, accept) => {
    const p = node.p;
    if (
      suppressors.length &&
      !covered &&
      task.role !== "brawler" &&
      task.role !== "retreat"
    ) {
      const seen = targets.filter((t) => inSight25(board, p, t));
      const support =
        buddy && ["guard", "sniper", "assault"].includes(task.role);
      if (
        (seen.length >= 2 || (support && seen.length)) &&
        !others.some((u) => inSight25(board, p, u))
      ) {
        for (const w of suppressors) {
          const score =
            13 +
            Math.min(4, seen.length) * 5 +
            (support ? 14 : 0) +
            Math.min(5, w.autoBase - 11);
          accept({ action: "suppress", victims: seen, w, score });
        }
      }
    }
    for (const { point, victims } of centers) {
      if (inBlast(point, p, board.scale) || !board.clear(p, point)) continue;
      const d = board.distance(p, point);
      for (const w of grenades) {
        const dv = blastDV(d, w.launcher);
        if (dv === null) continue;
        if (
          (!w.kind || w.kind === "armorPiercing") &&
          victims.length === 1 &&
          victims[0].threat < 5 &&
          weapons.some((x) => x.row >= 0 && !x.service)
        )
          continue;
        const score =
          payloadScore(w.kind, victims, task.role, options.team ? allies : []) +
          Math.min(4, w.base + 5.5 - dv) * 1.5;
        if (!Number.isFinite(score)) continue;
        accept({ action: "grenade", victims, w, score, center: point, dv, d });
      }
    }
  };
}
export const netSwitches = ["hacks", "disrupt", "cameras", "turrets"];
export const defenseSwitches = [
  "netGuard",
  "netDuel",
  "netPrograms",
  "netIceAI",
];
export const networkTools = [...netSwitches, ...defenseSwitches];
export const tools = [
  "burst",
  "suppress",
  "grenade",
  "team",
  ...features,
  "breach",
  "escape",
  ...switches,
  ...networkTools,
];
export function settings(stored) {
  const result = { enabled: stored?.enabled === true };
  for (const k of tools)
    result[k] =
      tools.indexOf(k) < 4 ? stored?.[k] !== false : stored?.[k] === true;
  return result;
}
export function suppressionRound(round, turn, defenderIndex) {
  return round + (defenderIndex <= turn ? 1 : 0);
}
export function multiplier(attack, dv, cap) {
  return Math.max(0, Math.min(attack - dv, cap));
}
