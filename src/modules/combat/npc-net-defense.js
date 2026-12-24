import {
  canUse,
  activePrograms,
  personal,
} from "../apps/netrunning/site-duel.js";
import { iceTypes } from "../apps/netrunning/site-engine.js";

// Move one legal edge towards a floor. A password gates its children, never the way back.
export function chase(plan, run, m, goal) {
  if (m.loc === goal) return null;
  const byId = new Map(plan.nodes.map((n) => [n.id, n]));
  const here = byId.get(m.loc);
  if (!here || !byId.has(goal)) return null;
  for (let n = byId.get(goal); n?.parent; n = byId.get(n.parent)) {
    if (n.parent !== here.id) continue;
    if (m.lock) return null;
    return here.kind === "password" && !run.open.includes(here.id)
      ? { op: "breach", id: here.id }
      : { op: "move", id: n.id };
  }
  return here.parent ? { op: "move", id: here.parent } : null;
}
export function defenseMove({
  plan,
  run,
  key,
  deck,
  threats,
  options,
  ap,
  hard,
}) {
  const m = run?.members[key];
  if (!m) return { op: "in" };
  const mine = personal(run, key);
  const ready = deck.filter((p) => canUse(m, p));
  const usable = ready.filter((p) => !m.active.includes(p.id));
  const raise = (rule) => {
    const p = usable.find((p) => p.rule === rule && p.toggle);
    if (p && !deck.some((i) => i.rule === rule && m.active.includes(i.id)))
      return { op: "program", id: p.id, label: p.name };
    return null;
  };
  const fight = options.netDuel || options.netPrograms || options.netIceAI;
  const rival = threats.find((t) => t.member.loc === m.loc);
  const lost = plan.nodes.find(
    (f) =>
      f.kind === "controlnode" &&
      threats.some((t) => run.owners[f.id]?.key === t.key),
  );
  const threat = run.guards.find(
    (g) => g.target === key && g.rez > 0 && g.loc === m.loc,
  );
  if (threat && fight) {
    const killer =
      options.netPrograms &&
      ready
        .filter((p) => p.attacker)
        .sort((a, b) => parseInt(b.damage, 10) - parseInt(a.damage, 10))[0];
    if (killer || options.netDuel)
      return {
        op: "attack",
        id: threat.id,
        program: killer?.id,
        label: killer?.name,
      };
  }
  if (options.netGuard && lost?.id === m.loc)
    return { op: "control", id: m.loc, label: lost.name };
  if (rival && fight) {
    const { member: v, deck: otherDeck } = rival;
    const aim = { target: v.token, enemy: rival.enemy };
    const active = activePrograms(v, otherDeck);
    const primary = ["flak", "armor", "shield"]
      .map((rule) => active.find((p) => p.rule === rule))
      .find(Boolean);
    const copy = personal(run, rival.key).find(
      (g) => g.rez > 0 && g.loc === m.loc,
    );
    const mark = primary || active[0];
    const anti =
      options.netPrograms &&
      ready
        .filter((p) => p.attacker)
        .sort((a, b) => parseInt(b.standard, 10) - parseInt(a.standard, 10))[0];
    if (options.netIceAI) {
      const available = usable.filter(
        (p) => p.ice && !mine.some((g) => g.copy === p.id),
      );
      const ice =
        ((mark || copy) && available.find((p) => iceTypes[p.ice][6])) ||
        available.find((p) => !iceTypes[p.ice][6]);
      if (ice)
        return {
          ...aim,
          op: "launch",
          program: ice.id,
          mark: iceTypes[ice.ice][6] ? (mark || copy).id : undefined,
          label: ice.name,
        };
    }
    if (options.netPrograms) {
      if (anti && primary)
        return {
          ...aim,
          op: "duel",
          program: anti.id,
          mark: primary.id,
          label: anti.name + " → " + primary.name,
        };
      if (ap > 1) {
        const defend = raise("armor") || raise("flak") || raise("shield");
        if (defend) return defend;
      }
      const scripts = ready.filter((p) => p.personnel);
      const priorities =
        hard &&
        v.met.some((id) => run.guards.some((g) => g.id === id && g.rez > 0))
          ? ["deckkrash", "hellbolt", "vrizzbolt"]
          : [
              "hellbolt",
              "vrizzbolt",
              "nervescrub",
              "superglue",
              "poison",
              "deckkrash",
            ];
      const p =
        priorities
          .map((rule) => scripts.find((i) => i.personnel === rule))
          .find(Boolean) ?? scripts[0];
      if (p && !active.some((i) => i.rule === "flak"))
        return { ...aim, op: "duel", program: p.id, label: p.name };
      if (anti && mark)
        return {
          ...aim,
          op: "duel",
          program: anti.id,
          mark: mark.id,
          label: anti.name + " → " + mark.name,
        };
    }
    if (options.netDuel) return { ...aim, op: "duel", label: "Zap" };
  }
  if (options.netGuard && lost) return chase(plan, run, m, lost.id);
  if (!rival && threats.length && fight) {
    const next = chase(plan, run, m, threats[0].member.loc);
    if (next?.op === "breach" && options.netPrograms && ap > 1) {
      const worm = raise("worm");
      if (worm) return worm;
    }
    if (next) return { ...next, enemy: threats[0].enemy };
  }
  if (options.netIceAI) {
    const stale = mine.find((g) => !g.rez || (!g.target && !g.waiting));
    if (stale) return { op: "recall", program: stale.copy, label: stale.name };
    if (!threats.length) {
      const ice = usable.find(
        (p) => p.ice && !mine.some((g) => g.copy === p.id),
      );
      if (ice) return { op: "launch", program: ice.id, label: ice.name };
    }
  }
  if (options.netPrograms) {
    const shield =
      raise("armor") || raise("flak") || raise("shield") || raise("speed");
    if (shield) return shield;
  }
  if (options.netGuard) {
    const node = plan.nodes.find(
      (n) => n.id === m.loc && n.kind === "controlnode" && !run.owners[n.id],
    );
    if (node) return { op: "control", id: node.id, label: node.name };
  }
  return null;
}
