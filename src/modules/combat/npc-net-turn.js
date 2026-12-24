import { SYSTEM_ID as sys } from "../gm-console/core/util.js";
import {
  dbRead,
  programs,
  send,
  access,
  roundKey,
  cameraBearing,
} from "../apps/netrunning/site-service.js";
import { magazine, shotLine } from "../apps/netrunning/site-turret.js";
import { preference } from "./npc-doctrine.js";
import { label as t } from "./npc-labels.js";
import { battlefield } from "./npc-board.js";
import { explore, route } from "./npc-planner.js";
import { defenseMove } from "./npc-net-defense.js";
import { networkTools, defenseSwitches } from "./npc-squad.js";
import {
  netState,
  runnerProfile,
  quickOptions,
  playIntrusion,
} from "./npc-intrusion.js";
import { siteStep, withinTurn } from "./npc-network.js";

function deviceOptions(c, opts, enemies, db, ap, max) {
  const key = c.actor.uuid,
    scene = c.token.parent,
    user = db.players[key];
  const choices = [];
  for (const plan of db.plans) {
    if (
      !plan.active ||
      plan.scene !== scene.id ||
      (user?.site && user.site !== plan.id)
    )
      continue;
    const run = db.runs[plan.id],
      member = run?.members[key];
    const reach = access(plan, c.actor, member?.token ?? c.tokenId);
    if (!reach.token || reach.token !== c.tokenId || (member && !reach.ok))
      continue;
    if (plan.hidden && !user?.found?.includes(plan.id) && !member) {
      // A scanner sweep is a whole physical action. Don't consult hidden topology.
      if (reach.ok && ap === max && !user?.site)
        choices.push({
          op: "search",
          score: 20,
          site: plan.id,
          reachable: true,
          label: t("netSearch"),
        });
      continue;
    }
    const threat = run?.guards.find(
      (g) => g.target === key && g.rez > 0 && g.loc === member?.loc,
    );
    if (threat) {
      choices.push({
        op: "attack",
        id: threat.id,
        score: 300,
        site: plan.id,
        reachable: true,
        label: threat.kind,
      });
      continue;
    }
    for (const node of plan.nodes) {
      const turret = node.device === "turret";
      if (
        node.kind !== "controlnode" ||
        !(turret ? opts.turrets : node.device === "camera" && opts.cameras)
      )
        continue;
      const source = scene.tokens.get(node.target);
      if (
        !source ||
        source._source.level !== c.token._source.level ||
        source === c.token
      )
        continue;
      const owner = run?.owners[node.id]?.key;
      if (
        owner &&
        owner !== key &&
        c.parent.combatants.some(
          (x) => x.actor?.uuid === owner && !enemies.some((e) => e.id === x.id),
        )
      )
        continue;
      const step = siteStep(plan, run, key, node);
      if (!step) continue;
      if (turret) {
        const mag = magazine(db, plan, node, roundKey(scene));
        if (!mag.ammo || mag.used) continue;
      }
      let best;
      for (const enemy of enemies) {
        if (enemy.token === source) continue;
        let score = enemy.priority;
        if (turret) {
          try {
            score -= shotLine(scene, node, enemy.token.id).dv / 2;
          } catch {
            continue;
          }
        } else {
          const angle = cameraBearing(scene, source, enemy.token);
          if (
            angle === null ||
            (owner === key &&
              source.getFlag(sys, "siteControlled") &&
              Math.abs(angle - source._source.rotation) < 1)
          )
            continue;
        }
        if (!best || best.score < score) best = { score, enemy };
      }
      if (!best) continue;
      choices.push({
        ...step,
        score: (turret ? 128 : 103) + best.score + (owner === key ? 10 : 0),
        enemy: best.enemy,
        site: plan.id,
        label: node.name || t(turret ? "turrets" : "cameras"),
        turret,
        device: node.id,
        point: { x: reach.x, y: reach.y },
        range: plan.range,
        reachable: reach.ok,
      });
    }
  }
  return choices;
}

function sentries(c, opts, enemies, db, ap, max, hard) {
  const scene = c.token.parent,
    key = c.actor.uuid,
    user = db.players[key],
    assigned = opts.netGuard && c.parent.getFlag(sys, "npcGuardSite"),
    bound = db.plans.find(
      (p) => p.id === assigned && p.active && p.scene === scene.id,
    )?.id;
  const deck = programs(c.actor),
    choices = [];
  for (const plan of db.plans) {
    if (
      !plan.active ||
      plan.scene !== scene.id ||
      (user?.site && plan.id !== user.site)
    )
      continue;
    if (bound && plan.id !== bound && !user?.site) continue;
    const run = db.runs[plan.id],
      m = run?.members[key];
    if (m && m.npcCombat !== c.parent.id) continue;
    const threats = enemies
      .flatMap((enemy) => {
        const actor = enemy.token.actor,
          member = run?.members[actor.uuid];
        return member &&
          !member.npcCombat &&
          member.token === enemy.token.id &&
          access(plan, actor, member.token).ok
          ? [{ member, enemy, key: actor.uuid, deck: programs(actor) }]
          : [];
      })
      .sort((a, b) => b.enemy.priority - a.enemy.priority);
    if (!threats.length && !m && !(opts.netGuard && bound === plan.id))
      continue;
    if (
      !m &&
      !opts.netDuel &&
      !opts.netGuard &&
      !(opts.netPrograms && deck.some((p) => !p.ice)) &&
      !(opts.netIceAI && deck.some((p) => p.ice))
    )
      continue;
    const reach = access(plan, c.actor, m?.token ?? c.tokenId);
    if (!reach.token || reach.token !== c.tokenId || (m && !reach.ok)) continue;
    const general = {
      site: plan.id,
      point: { x: reach.x, y: reach.y },
      range: plan.range,
      reachable: reach.ok,
    };
    if (plan.hidden && !user?.found?.includes(plan.id) && !m) {
      if (reach.ok && ap === max && !user?.site)
        choices.push({
          ...general,
          op: "search",
          score: 250,
          label: t("netSearch"),
        });
      continue;
    }
    // Changing assignments costs a real Jack Out. Never break a lock, silently
    // move between architectures, or abandon a device held for the squad.
    if (
      m &&
      !m.lock &&
      ((bound && bound !== plan.id) ||
        (!bound &&
          m.defender &&
          !threats.length &&
          !Object.values(run.owners).some((o) => o.key === key)))
    ) {
      choices.push({
        ...general,
        op: "out",
        score: bound ? 550 : 165,
        label: plan.name,
      });
      continue;
    }
    const next = defenseMove({
      plan,
      run,
      key,
      deck,
      threats,
      options: opts,
      ap,
      hard,
    });
    if (next) {
      const label = next.label || plan.name;
      choices.push({
        ...general,
        ...next,
        defense: true,
        label,
        score: threats.length ? 380 + (threats[0].enemy.priority || 0) : 195,
      });
    } else if (m && opts.netGuard) {
      choices.push({ ...general, op: "hold", score: 1, label: plan.name });
    }
  }
  return choices;
}

function order(c, board, self, targets, focus, walk) {
  const opts = board.squad?.options;
  if (
    !opts?.enabled ||
    !networkTools.some((k) => opts[k]) ||
    self.pinned ||
    !targets.length
  )
    return null;
  const profile = runnerProfile(c.actor);
  if (!profile) return null;
  const max = profile.netActions,
    ap = Math.min(max, netState(c.actor).netActions ?? max);
  if (ap <= 0) return null;
  const enemies = targets.map((e) => ({
    ...e,
    token: c.parent.combatants.get(e.id).token,
    priority:
      (e.id === focus ? 80 : 0) +
      e.threat +
      preference(board.difficulty, e, board.distance(self.p, e.p)),
  }));
  const options = quickOptions(c, opts, profile, enemies);
  const defend = defenseSwitches.some((k) => opts[k]);
  const db =
    defend ||
    opts.cameras ||
    opts.turrets ||
    c.actor.getFlag(sys, "siteRunning")
      ? dbRead()
      : null;
  if (defend)
    options.push(
      ...sentries(c, opts, enemies, db, ap, max, board.difficulty === "hard"),
    );
  if (opts.cameras || opts.turrets)
    options.push(...deviceOptions(c, opts, enemies, db, ap, max));
  const linked = db?.players[c.actor.uuid]?.site;
  const canMove = walk && self.walk > 0 && !linked;
  let best;
  const check = (point, cost, path) => {
    for (const o of options) {
      const score = o.score - cost * 2;
      if (best && best.score >= score) continue;
      if (cost === 0 && !o.reachable) continue;
      if (cost > 0 && (!o.point || board.distance(point, o.point) > o.range))
        continue;
      if ((cost > 0 || o.quick) && !board.clear(point, o.point)) continue;
      const action = {
        jack: "netIn",
        in: "netIn",
        move: "netStep",
        breach: "netWall",
        script: "netAction",
        control: "netControl",
        search: "netSearch",
        attack: "netIce",
        out: "netExit",
        hold: "netHold",
        duel: "netStrike",
        program: "netReady",
        launch: "netLaunch",
        recall: "netRecall",
        use: o.turret ? "netTurret" : "netCamera",
      }[o.op];
      best = {
        score,
        action,
        net: o,
        move: path ? route(path) : [],
        meters: cost,
        back: [],
        target: o.enemy?.id,
        dv: o.op === "script" ? o.script.dv : null,
      };
    }
  };
  check(self.p, 0);
  if (
    !best &&
    canMove &&
    options.some(
      (o) =>
        o.point && board.distance(self.p, o.point) <= o.range + self.walk * 1.5,
    )
  )
    explore(board, self.p, self.walk, (n) => {
      if (n.cost > 0) check(n.p, n.cost, n);
    });
  // A distant AP may require a whole turn of running. Never grant a NET
  // action on that turn, or pursue an invisible/unreachable point through a wall.
  if (!best && canMove && self.run > self.walk) {
    const goals = options.filter(
      (o) =>
        o.op === "in" && o.point && board.distance(self.p, o.point) > o.range,
    );
    if (goals.length)
      explore(board, self.p, self.run, (n) => {
        if (!n.cost) return;
        for (const o of goals) {
          const d = board.distance(n.p, o.point);
          if (
            d >= board.distance(self.p, o.point) ||
            !board.clear(n.p, o.point)
          )
            continue;
          const score = o.score - Math.max(0, d - o.range) * 2 - n.cost * 0.25;
          if (!best || score > best.score)
            best = {
              score,
              net: o,
              action: "netTravel",
              meters: n.cost,
              move: route(n),
              back: [],
            };
        }
      });
  }
  return best;
}
export function netPlan(c, board, self, targets, focus) {
  const plan = order(c, board, self, targets, focus, true);
  if (!plan) return null;
  if (plan.action === "netTravel" || plan.action === "netHold")
    return { ...plan, net: null };
  // Do not keep TokenDocuments or Actor instances in the panel preview.
  const { op, site, device, key, label, script, program, mark, id } = plan.net;
  return {
    ...plan,
    net: {
      op,
      site,
      device,
      key,
      label,
      program,
      mark,
      id,
      scriptId: script?.id,
    },
  };
}

async function playSite(c, o, guard, note) {
  const a = c.actor,
    view = await send(a, "view");
  guard();
  const data = {
    rev: view.rev,
    site: o.site,
    npcCombat: c.parent.id,
    id: o.id,
    target: o.op === "launch" || o.op === "duel" ? o.target : o.enemy?.token.id,
    program: o.program,
    mark: o.mark,
  };
  if (o.op === "use" && o.turret) {
    const aim = await send(a, "aim", data);
    guard();
    data.ticket = aim.ticket;
  }
  if (
    o.op === "attack" &&
    !o.defense &&
    c.parent.getFlag(sys, "npcOptions")?.netPrograms
  ) {
    const state = view.connected;
    const available = view.programs.filter(
      (p) =>
        p.attacker &&
        !state?.disabled.includes(p.id) &&
        !state?.used.includes(p.id),
    );
    data.program = available.sort(
      (a, b) =>
        parseInt(b.damage, 10) - parseInt(a.damage, 10) || b.atk - a.atk,
    )[0]?.id;
  }
  const next = await send(a, o.op, data);
  guard();
  note([o.label, ...next.log.slice(0, 2)].filter(Boolean).join(" · "));
  return o.op !== "search" && next.connected?.id === o.site;
}
export async function playNetTurn(c, plan, focus, guard, wait, note) {
  const fresh = () => {
    guard();
    const { board, self, targets } = battlefield(c);
    return order(c, board, self, targets, focus, false);
  };
  const expected = (p, o) =>
    p &&
    p.target === o.target &&
    p.net.op === o.net.op &&
    p.net.key === o.net.key &&
    p.net.site === o.net.site &&
    p.net.device === o.net.device &&
    p.net.id === o.net.id &&
    p.net.program === o.net.program &&
    p.net.mark === o.net.mark &&
    (p.net.scriptId ?? p.net.script?.id) === o.net.script?.id;
  if (!c.getFlag(sys, "npcNet")) await c.setFlag(sys, "npcNet", true);
  // Free hops are bounded and may never revisit the same state at the same AP.
  const visited = new Set(),
    reacted = new Set();
  for (let i = 0; i < 100; i++) {
    let current = fresh();
    if (!current) {
      if (!i) throw Error(t("pauseReason"));
      break;
    }
    if (current.net.op === "hold") break;
    if (!i && !expected(plan, current)) throw Error(t("pauseReason"));
    if (i || plan.move.length) {
      await wait(
        t(current.action) +
          " · " +
          current.net.label +
          (current.net.enemy ? " → " + current.net.enemy.token.name : ""),
      );
      const updated = fresh();
      if (!updated || !expected(current, updated))
        throw Error(t("pauseReason"));
      current = updated;
    }
    const o = current.net,
      a = c.actor;
    const before = netState(a).netActions ?? runnerProfile(a).netActions;
    const mark = [o.op, o.site, o.id, o.key, before].join("/");
    if (visited.has(mark)) throw Error(t("pauseReason"));
    visited.add(mark);
    guard();
    if (o.quick) await playIntrusion(c, o, guard, reacted);
    else if (!(await playSite(c, o, guard, note))) break;
    const after = netState(c.actor).netActions;
    if (!withinTurn(after, before, o.op)) throw Error(t("pauseReason"));
    if (!after) break;
  }
}
