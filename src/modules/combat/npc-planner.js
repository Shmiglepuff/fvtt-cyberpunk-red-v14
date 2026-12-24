import { carePlan } from "./npc-triage.js";
import { intersect, tactics, preference } from "./npc-doctrine.js";
import { CPR_RANGE_DV_ROWS } from "../gm-console/cpr-adapter-data.js";

import {
  areaPlans,
  assignment,
  burstDV,
  crossfire,
  coveringScore,
} from "./npc-squad.js";

// This layer works in metres. Only the director may commit a plan to Foundry.
export const roles = [
  "manual",
  "auto",
  "assault",
  "flank",
  "guard",
  "sniper",
  "brawler",
  "retreat",
];
export const rows = {
  medPistol: 0,
  heavyPistol: 0,
  vHeavyPistol: 0,
  smg: 1,
  heavySmg: 1,
  shotgun: 2,
  assaultRifle: 3,
  sniperRifle: 4,
  bow: 5,
};
export function difficulty(row, meters) {
  if (row === -1) return meters <= 2.001 ? 0 : null;
  const index = [6, 12, 25, 50, 100, 200, 400, 800].findIndex(
    (x) => meters <= x + 0.001,
  );
  return CPR_RANGE_DV_ROWS[row]?.dvs[index] ?? null;
}
export function ready(c) {
  return c && !c.hidden && !c.defeated && !c.down && c.hp > 0;
}
export function opponent(self, c) {
  return (
    ready(c) &&
    c.id !== self.id &&
    c.team !== self.team &&
    c.team !== 0 &&
    c.level === self.level
  );
}
export function turnAllowed(round, stamp) {
  return round > 0 && (!stamp || stamp.round < round);
}

const key = (p) => p.x + "," + p.y;
export function explore(board, origin, budget, visit) {
  const first = { p: origin, cost: 0, previous: null };
  const best = new Map([[key(origin), first]]);
  const pending = [first];
  for (let i = 0; i < 600 && pending.length; i++) {
    const current = pending.pop();
    if (best.get(key(current.p)) !== current) continue;
    visit(current);
    if (current.cost >= budget - 0.001) continue;
    for (const p of board.neighbors(current.p)) {
      const cost = current.cost + board.step(current.p, p);
      if (
        cost > budget + 0.001 ||
        cost >= (best.get(key(p))?.cost ?? Infinity) - 0.001
      )
        continue;
      if (!board.free(current.p, p)) continue;
      const node = { p, cost, previous: current };
      best.set(key(p), node);
      let lo = 0,
        hi = pending.length;
      while (lo < hi) {
        const mid = (lo + hi) >> 1;
        if (pending[mid].cost > cost) lo = mid + 1;
        else hi = mid;
      }
      pending.splice(lo, 0, node);
    }
  }
}
export function route(node) {
  const result = [];
  for (let n = node; n?.previous; n = n.previous) result.push(n.p);
  return result.reverse();
}

export function doctrine(role, hp, weapons) {
  if (role !== "auto") return role;
  if (hp < 0.35) return "retreat";
  if (!weapons.some((w) => w.row >= 0)) return "brawler";
  if (weapons.some((w) => w.row === 4)) return "sniper";
  if (weapons.some((w) => w.row === 3)) return "guard";
  return "assault";
}

function appeal(c, role, near, focus) {
  if (c.id === focus) return 500;
  const wounded = 1 - c.hp / c.max;
  return (
    6 * wounded +
    Math.min(5, c.threat) * (role === "sniper" ? 2 : 1) -
    Math.min(40, near) *
      (role === "brawler" || role === "assault" ? 0.75 : 0.18)
  );
}
function rangeScore(role, w, d, dv) {
  if (w.row < 0) return role === "brawler" ? 18 : role === "sniper" ? -12 : 3;
  if (role === "brawler") return -Math.min(d, 80) * 2;
  const desired = [5, 9, 5, 30, 55, 18][w.row];
  const gap = Math.min(35, Math.abs(desired - d));
  if (role === "sniper") return -gap * 0.5 + Math.min(24, d) * 0.38;
  if (role === "assault") return -Math.min(d, 25) * 0.36;
  if (role === "retreat") return Math.min(d, 24) * 0.5;
  return -gap * 0.26 - (dv > 20 ? 4 : 0);
}
function flankBonus(a, b, t, distance) {
  const x = distance(a, t),
    y = distance(b, t),
    z = distance(a, b);
  if (x * y === 0) return 0;
  return Math.min(
    16,
    15 * Math.sqrt(Math.max(0, 2 - (x * x + y * y - z * z) / (x * y))),
  );
}

// Suppression consumes MOVE first and only uses the Action if a Run is needed.
export function seekCover(board, self, targets, weapons, order, focus) {
  const source = self.pinned;
  const visible = (p) => board.clear(source, p);
  let shelter = null,
    partial = null;
  const limit = Math.max(self.walk, self.run);
  const canMove = limit > 0;
  explore(board, self.p, canMove ? limit + 12 : 0, (node) => {
    if (shelter && node.cost > shelter.cost) return;
    if (!visible(node.p)) {
      const danger = targets.filter((t) => board.clear(t.p, node.p)).length;
      if (!shelter || danger < shelter.danger) shelter = { ...node, danger };
    } else if (node.cost <= limit) {
      const score =
        board.distance(node.p, source) -
        targets.filter((t) => board.clear(t.p, node.p)).length * 5;
      if (!partial || score > partial.score) partial = { ...node, score };
    }
  });
  let end = shelter ?? partial;
  while (end?.previous && end.cost > limit + 0.001) end = end.previous;
  const path = route(end);
  const mustRun = !shelter || shelter.cost > self.walk + 0.001;
  const start = { move: path, meters: end.cost, forced: true };
  if (!mustRun && (targets.length || board.care?.length)) {
    const turn = planTurn(
      board,
      { ...self, p: end.p, walk: 0, run: 0, pinned: null },
      targets,
      weapons,
      order,
      focus,
    );
    if (turn.action !== "wait") return { ...turn, ...start };
  }
  return {
    ...start,
    job: "seek",
    action: mustRun ? "run" : "hide",
    role: "retreat",
    back: [],
  };
}
export function barrierBetween(board, p, q) {
  let nearest = null;
  for (const wall of board.walls ?? []) {
    const hit = intersect(p, q, wall.c);
    if (!hit || (nearest && hit.f >= nearest.point.f)) continue;
    const length = Math.hypot(p.x - hit.x, p.y - hit.y);
    const ratio = Math.min(1, 3 / length);
    const near = {
      x: hit.x + (p.x - hit.x) * ratio,
      y: hit.y + (p.y - hit.y) * ratio,
    };
    if (board.clear(p, near)) nearest = { wall, point: hit };
  }
  return nearest;
}

// A shot and its return to cover share one MOVE allowance. No flat armor or
// "partial cover" bonuses: hard cover blocks the shot entirely.
export function planTurn(board, self, targets, weapons, order, focus) {
  if (self.pinned)
    return seekCover(board, self, targets, weapons, order, focus);
  const squad = board.squad;
  const level = board.difficulty ?? "normal",
    style = tactics[level] ?? tactics.normal;
  const task = assignment(
    squad,
    doctrine(order, self.hp / self.max, weapons),
    targets,
    focus,
  );
  const role = task.role;
  const area = areaPlans(board, targets, weapons, squad, task);
  const walk = Math.max(0, self.walk),
    run = Math.max(walk, self.run);
  const distance = board.distance;
  const danger = (p) =>
    targets.reduce((n, t) => n + (board.clear(p, t.p) ? 1 : 0), 0);
  const nearest = (p) => Math.min(...targets.map((t) => distance(p, t.p)));
  const attackable = weapons.filter((w) => !w.service);
  const service = weapons.find((w) => w.service);
  const start = self.p;
  const blank = { role, move: [], back: [], meters: 0, action: "wait" };
  const assistance = carePlan(board, self, targets, role, explore, route);
  if (assistance) return assistance;
  if (!targets.length) return blank;
  let breach = null;
  let hit = null,
    advance = null,
    safe = null;
  const defensive = role === "guard" || role === "sniper" || role === "retreat";
  const budget = role === "guard" ? Math.min(walk, 2) : walk;
  const targetScores = targets.map(
    (t) =>
      appeal(t, role, distance(start, t.p), focus) +
      (task.priority === t.id ? 7 : 0) +
      coveringScore(board, task, t) +
      preference(level, t, distance(start, t.p)),
  );
  explore(board, start, budget, (node) => {
    const { p, cost } = node;
    const exposure = danger(p),
      range = nearest(p);
    const safety =
      (targets.length - exposure) * 14 +
      Math.min(20, range) * 0.38 -
      cost * 0.6;
    if (!safe || safe.score < safety) safe = { node, score: safety };
    const crowd = task.allies?.some((a) => distance(a.p, p) < 3) ? 4 : 0;
    const penalty =
      cost * (defensive ? 1.45 : 0.65) +
      exposure * (defensive ? 5 : 1) * style.danger +
      crowd;
    area(node, ({ action, victims, w, score, center, dv, d }) => {
      const t = victims.reduce((a, b) =>
        targetScores[targets.indexOf(a)] >= targetScores[targets.indexOf(b)]
          ? a
          : b,
      );
      const total =
        score + targetScores[targets.indexOf(t)] - penalty + style.area;
      if (!hit || total > hit.score)
        hit = {
          node,
          t,
          w: { ...w, shots: 1 },
          d,
          dv,
          score: total,
          action,
          area: victims.map((v) => v.id),
          center,
        };
    });
    for (const [i, t] of targets.entries()) {
      const d = distance(p, t.p);
      const flank =
        role === "flank"
          ? flankBonus(start, p, t.p, distance) +
            (task.allies ? 14 * crossfire(board, p, t, task.allies) : 0)
          : 0;
      const approach = targetScores[i] - d * 2 - cost * 0.15 + flank * 0.35;
      if (!advance || advance.score < approach)
        advance = { node, t, score: approach };
      if (!board.clear(p, t.p)) {
        const barrier =
          board.walls?.length && role !== "retreat"
            ? barrierBetween(board, p, t.p)
            : null;
        if (barrier) {
          const { point, wall } = barrier,
            range = distance(p, point);
          for (const w of attackable) {
            if (w.row < 0) continue;
            const dv = difficulty(w.row, range);
            if (dv === null) continue;
            const score =
              targetScores[i] +
              w.base -
              dv +
              w.power * 2 -
              penalty -
              wall.hp * 0.25;
            if (!breach || score > breach.score)
              breach = {
                score,
                plan: {
                  ...blank,
                  action: "breach",
                  wall: wall.id,
                  hp: wall.hp,
                  center: point,
                  move: route(node),
                  meters: cost,
                  target: t.id,
                  weapon: w,
                  dv,
                  range,
                },
              };
          }
        }
        continue;
      }
      for (const w of attackable) {
        const dv = difficulty(w.row, d);
        if (dv === null) continue;
        const defense = w.row < 0 ? t.evade + 5.5 : dv;
        const smoke = w.row >= 0 ? (board.smoke?.(p, t.p) ?? 0) : 0;
        const score =
          targetScores[i] +
          flank * style.flank +
          rangeScore(role, w, d, dv) +
          Math.min(7, w.base + smoke + 5.5 - defense) * 2 +
          w.power * 2 +
          Math.min(w.shots, 2) * 2 -
          penalty;
        if (!hit || score > hit.score) hit = { node, t, w, d, dv, score };
        if (squad?.options.burst && w.burst) {
          const threshold = burstDV(w.row, d);
          if (threshold === null) continue;
          // Estimate damage from the full d10 distribution, including both exploding ends.
          const sp = t.sp ?? 0;
          let expected = 0;
          for (let die = 1; die <= 10; die++) {
            const margin =
              w.autoBase +
              smoke +
              die +
              (die === 10 ? 5.5 : die === 1 ? -5.5 : 0) -
              threshold;
            expected += 0.1 * Math.max(0, 7 * Math.min(w.burst, margin) - sp);
          }
          const single =
            Math.max(0, w.power * 3.5 - sp) *
            Math.min(0.94, Math.max(0.06, (w.base + smoke + 10 - dv) / 10)) *
            w.shots;
          const gain = expected - single - (w.rounds < 20 ? 2 : 0.5);
          const value = score + gain;
          if (gain > 0 && value > hit.score)
            hit = {
              node,
              t,
              w: { ...w, shots: 1 },
              d,
              dv: threshold,
              score: value,
              action: "burst",
            };
        }
      }
    }
  });
  if (hit) {
    const { node, t, w, d, dv } = hit;
    let end = node;
    if (w.row >= 0 || role === "retreat" || role === "guard") {
      const open = danger(node.p);
      let best = 0;
      explore(board, node.p, budget - node.cost, (back) => {
        const hidden = open - danger(back.p);
        let gain = hidden * (defensive ? 22 : 12) * style.cover - back.cost;
        if (role === "retreat") gain += 2 * (nearest(back.p) - nearest(node.p));
        if (role === "guard")
          gain += distance(node.p, start) - distance(back.p, start);
        if (gain > best) {
          best = gain;
          end = back;
        }
      });
    }
    const back = end === node ? [] : route(end);
    return {
      ...blank,
      action: hit.action ?? "attack",
      ...(squad
        ? {
            job:
              hit.action === "suppress" && task.allies ? "support" : task.job,
            partner: task.partner?.id,
            area: hit.area,
            center: hit.center,
            scale: board.scale,
          }
        : {}),
      target: t.id,
      weapon: w,
      range: d,
      dv,
      move: route(node),
      back,
      cover: back.length > 0 && danger(end.p) < danger(node.p),
      meters: node.cost + (back.length ? end.cost : 0),
    };
  }
  if (breach) return breach.plan;
  if (service)
    return {
      ...blank,
      action: service.service,
      weapon: service,
      move: route(safe.node),
      meters: safe.node.cost,
    };
  if (role === "retreat" || role === "guard") {
    const node = role === "guard" && safe.score <= 0 ? null : safe.node;
    return node?.cost
      ? { ...blank, move: route(node), meters: node.cost, action: "hide" }
      : blank;
  }
  // Spend the action on running only when no legal attack or reload was available.
  if (run > walk && role !== "sniper")
    explore(board, start, run, (node) => {
      if (node.cost <= walk) return;
      for (const [i, t] of targets.entries()) {
        const d = distance(node.p, t.p);
        const score = targetScores[i] - d * 2 - node.cost * 0.15;
        if (score > advance.score) advance = { node, t, score };
      }
    });
  if (!advance.node.cost) return blank;
  return {
    ...blank,
    action: advance.node.cost > walk ? "run" : "advance",
    move: route(advance.node),
    meters: advance.node.cost,
    target: advance.t.id,
  };
}
