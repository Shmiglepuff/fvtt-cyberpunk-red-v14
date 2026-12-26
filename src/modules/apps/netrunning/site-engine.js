// NET Architecture rules. Only the GM holds a complete plan. Inputs identify choices,
// never DVs, dice totals, documents to update, damage or costs.
import {
  side,
  contest,
  launchIce,
  hostileIce,
  personal,
  canUse,
} from "./site-duel.js";
import { turretSetup } from "./site-turret.js";
export const iceTypes = {
  asp: [4, 6, 2, 2, 15, 0],
  giant: [2, 2, 8, 4, 25, 3],
  hellhound: [6, 6, 6, 2, 20, 2],
  kraken: [6, 2, 8, 4, 30, 3],
  liche: [8, 2, 6, 2, 25, 0],
  raven: [6, 4, 4, 2, 15, 1],
  scorpion: [2, 6, 2, 2, 15, 0],
  skunk: [2, 4, 4, 2, 10, 0],
  wisp: [4, 4, 4, 2, 15, 1],
  dragon: [6, 4, 6, 6, 30, 6, true],
  killer: [4, 8, 6, 2, 20, 4, true],
  sabertooth: [8, 6, 6, 2, 25, 6, true],
};
export const demons = {
  imp: [3, 15, 2],
  efreet: [4, 25, 3],
  balron: [7, 30, 4],
};
export const kinds = ["password", "controlnode", "blackice", "file"];
export const networks = [
  "neon",
  "arasaka",
  "militech",
  "trauma",
  "watch",
  "street",
  "legacy",
];
export const devices = [
  "manual",
  "door",
  "light",
  "camera",
  "turret",
  "terminal",
];
const safeId = (x) =>
  typeof x === "string" &&
  /^[a-zA-Z0-9_-]{1,48}$/.test(x) &&
  !(x in Object.prototype);
const clean = (v, n = 100) =>
  String(v ?? "")
    .trim()
    .slice(0, n);
export function guard(ok, key = "invalid") {
  if (!ok) throw new Error(key);
}
export function normalize(p) {
  guard(
    p &&
      safeId(p.id) &&
      clean(p.name) &&
      Array.isArray(p.nodes) &&
      p.nodes.length > 0 &&
      p.nodes.length <= 96,
    "invalidPlan",
  );
  const ids = new Set();
  const nodes = p.nodes.map((f, i) => {
    guard(
      safeId(f.id) &&
        !ids.has(f.id) &&
        kinds.includes(f.kind) &&
        (!i ? !f.parent : ids.has(f.parent)),
      "parent",
    );
    ids.add(f.id);
    guard(Number.isInteger(+f.dv) && +f.dv >= 4 && +f.dv <= 20, "difficulty");
    return {
      id: f.id,
      parent: f.parent || "",
      kind: f.kind,
      name: clean(f.name, 60),
      dv: +f.dv,
      ice: Object.hasOwn(iceTypes, f.ice) ? f.ice : "raven",
      ...(f.kind === "blackice" && Object.hasOwn(iceTypes, f.support)
        ? { support: f.support }
        : {}),
      device: devices.includes(f.device) ? f.device : "manual",
      target: clean(f.target),
      ...(f.device === "turret" && f.kind === "controlnode"
        ? turretSetup(f)
        : {}),
      text: clean(f.text, 3500),
      secret: clean(f.secret),
      command: clean(f.command),
      note: clean(f.note, 600),
      ...(Array.isArray(f.pos) &&
      f.pos.length === 2 &&
      f.pos.every((v) => Number.isSafeInteger(v) && Math.abs(v) < 32000)
        ? { pos: [...f.pos] }
        : {}),
    };
  });
  const range = Number(p.range);
  guard(
    Number.isFinite(range) &&
      range > 0 &&
      range <= 200 &&
      [p.x, p.y].every((v) => Number.isFinite(+v)),
    "range",
  );
  const plan = {
    id: p.id,
    name: clean(p.name, 70),
    palette: networks.includes(p.palette) ? p.palette : "neon",
    scene: clean(p.scene),
    point: clean(p.point),
    token: clean(p.token),
    x: +p.x,
    y: +p.y,
    range,
    hidden: !!p.hidden,
    show: !!p.show,
    active: !!p.active,
    brief: clean(p.brief, 400),
    demon: Object.hasOwn(demons, p.demon) ? p.demon : "",
    nodes,
  };
  guard(!plan.active || plan.scene, "scene");
  return plan;
}
export function geometry(nodes) {
  const levels = {},
    rows = {},
    byParent = new Map();
  let w = 0,
    h = 0;
  for (const n of nodes) {
    levels[n.id] = n.parent ? (levels[n.parent] ?? 0) + 1 : 0;
    h = Math.max(h, levels[n.id]);
    if (!byParent.has(n.parent)) byParent.set(n.parent, []);
    byParent.get(n.parent).push(n);
  }
  function visit(n) {
    const kids = byParent.get(n.id) ?? [];
    kids.forEach(visit);
    rows[n.id] = kids.length
      ? (rows[kids[0].id] + rows[kids.at(-1).id]) / 2
      : w++;
  }
  for (const n of nodes)
    if (!n.parent || !Object.hasOwn(levels, n.parent)) visit(n);
  return { levels, rows, w, h };
}
// ':' is not legal in floor IDs. Additional guards cannot alias another floor.
export function floorGuards(n) {
  return [n.ice, n.support]
    .filter((k) => Object.hasOwn(iceTypes, k))
    .map((kind, i) => ({
      id: i ? "support:" + n.id : n.id,
      kind,
      loc: n.id,
      target: "",
      rez: iceTypes[kind][4],
    }));
}
export function blankRun(plan) {
  return {
    open: [],
    owners: {},
    members: {},
    guards: plan.nodes
      .filter((n) => n.kind === "blackice")
      .flatMap(floorGuards),
    demon: plan.demon ? { kind: plan.demon, rez: demons[plan.demon][1] } : null,
  };
}
export function neighbors(plan, r, id) {
  const current = plan.nodes.find((f) => f.id === id);
  return plan.nodes
    .filter(
      (f) =>
        f.id === current.parent ||
        (f.parent === id &&
          (current.kind !== "password" || r.open.includes(id))),
    )
    .map((f) => f.id);
}
export function projection(plan, r, key) {
  const m = r.members[key],
    near = neighbors(plan, r, m.loc);
  const visible = new Set([...m.seen, ...near]);
  const map = geometry(plan.nodes);
  const nodes = plan.nodes
    .filter((f) => visible.has(f.id))
    .map((f) => {
      const head = {
        id: f.id,
        parent: visible.has(f.parent) ? f.parent : "",
        level: map.levels[f.id] + 1,
        near: near.includes(f.id),
      };
      if (!m.seen.includes(f.id)) return { ...head, kind: "fog" };
      const read = m.read.includes(f.id),
        mine = r.owners[f.id]?.key === key;
      const ice = r.guards
        .filter(
          (g) =>
            g.loc === f.id &&
            g.rez > 0 &&
            hostileIce(r, g, key) &&
            (!g.target || g.target === key || g.owner),
        )
        .map((g) => ({
          id: g.id,
          kind: g.kind,
          rez: g.rez,
          chase: g.target === key,
        }));
      return {
        ...head,
        kind: f.kind,
        name: f.kind === "file" && !read ? "" : f.name,
        ice,
        read,
        dv:
          plan.show && f.kind !== "blackice"
            ? (r.owners[f.id]?.score ?? f.dv)
            : null,
        text: read ? f.text : "",
        copied: m.copied.includes(f.id),
        known: !!f.secret && f.kind === "password",
        passed: r.open.includes(f.id),
        owned: mine,
        held: !!r.owners[f.id],
        used: m.used.includes(f.id),
        command: f.kind === "controlnode" ? f.command : "",
        device: f.kind === "controlnode" ? f.device : "",
        root:
          map.levels[f.id] === map.h &&
          f.id === plan.nodes.find((n) => map.levels[n.id] === map.h).id,
      };
    });
  return {
    nodes,
    palette: plan.palette ?? "neon",
    loc: m.loc,
    slid: m.slid,
    cloak: m.cloak,
    used: m.used,
    active: m.active,
    disabled: m.disabled,
    once: m.once,
    deployed: personal(r, key).map((g) => ({
      id: g.copy,
      kind: g.kind,
      rez: g.rez,
      waiting: g.waiting,
      engaged: !!g.target,
    })),
    virus: m.virus,
    lock: m.lock,
    fire: m.fire,
    demon: m.defender ? null : r.demon,
    companions: Object.values(r.members)
      .filter((v) => v !== m && side(v) === side(m))
      .map((v) => ({ name: v.name, loc: m.seen.includes(v.loc) ? v.loc : "" })),
  };
}
export function leave(r, key) {
  const m = r.members[key];
  if (!m) return;
  r.guards = r.guards.filter((g) => g.owner !== key);
  for (const g of r.guards) if (g.target === key) g.target = "";
  for (const [id, o] of Object.entries(r.owners))
    if (o.key === key) delete r.owners[id];
  delete r.members[key];
}
// Only a forward transition can end a turn. Duplicate updates and rewinds
// must not deal another tick of damage.
export function endedTurn(previous, current, direction) {
  if (!previous?.round || !previous.combatantId || direction !== 1) return null;
  if (
    current.round < previous.round ||
    (current.round === previous.round && current.turn <= previous.turn)
  )
    return null;
  return previous.combatantId;
}
export function newRound(m) {
  m.slid = false;
  m.used = [];
  m.lock = Math.max(0, m.lock - 1);
}
export async function play(plan, r, c, q) {
  const { key, programs, roll, log } = c;
  const { op, id } = q;
  const by = (id) => plan.nodes.find((x) => x.id === id);
  let m = r.members[key],
    spentLuck = false;
  const cost = () => {
    guard(c.ap > 0, "empty");
    c.ap--;
  };
  const check = async (base, label, lucky = true) => {
    const bonus = lucky && !spentLuck ? c.luck : 0;
    if (bonus) {
      spentLuck = true;
      c.spent = bonus;
    }
    const die = await roll("1d10red");
    const score = base + bonus + die;
    log(
      label,
      base + (bonus ? " + " + bonus : "") + " + " + die + " = " + score,
    );
    return score;
  };
  const boost = (name) =>
    programs.filter((p) => m?.active.includes(p.id) && p.rule === name).length;
  const stat = () => c.rank + c.mod;
  // A transient record of resolved contests, separate from persisted runs.
  // Never replay dice or infer a hit from a change in HP (armor can absorb it).
  const record = (event) => {
    (c.bouts ??= []).push(event);
    return event;
  };
  const test = async (label, dv, extra = 0, event = null) => {
    const v = await check(stat() + extra, label);
    if (event) Object.assign(event, { attack: v, defense: dv, hit: v > dv });
    if (v <= dv) c.failedChecks = (c.failedChecks ?? 0) + 1;
    log(v > dv ? "success" : "fail", plan.show ? dv : null);
    return v > dv ? v : null;
  };
  const draw = async (list) =>
    list.length ? list[(await roll("1d" + list.length)) - 1] : null;
  const deactivate = (p) => {
    m.active = m.active.filter((i) => i !== p.id);
    log("lost", p.name);
  };
  const destroy = (p) => {
    deactivate(p);
    m.disabled.push(p.id);
    log("destroyed", p.name);
    c.effects.push({ key: "destroyed", name: p.name });
  };
  const brain = async (dice, event) => {
    const raw = await roll(dice + "d6");
    const value = Math.max(0, raw - (boost("armor") ? 4 : 0));
    Object.assign(event, { raw, damage: value, blocked: value === 0 });
    c.damage += value;
    log("damage", value);
  };
  async function effect(g, p, contest) {
    const event =
      contest ?? record({ phase: "cut", id: g.id, kind: g.kind, hit: true });
    const k = g.kind,
      stats = iceTypes[k];
    log("hit", k);
    if (stats[6]) {
      if (!p) {
        event.idle = true;
        return;
      }
      const damage = await roll(stats[5] + "d6");
      if (p.guard) {
        const copy = p.guard;
        event.before = copy.rez;
        copy.rez = Math.max(0, copy.rez - damage);
        Object.assign(event, {
          program: copy.name,
          damage,
          remaining: copy.rez,
        });
        if (!copy.rez) {
          if (!m.disabled.includes(copy.copy)) m.disabled.push(copy.copy);
          r.guards = r.guards.filter((i) => i !== copy);
          c.effects.push({ key: "destroyed", name: copy.name });
        }
        log("rez", copy.name + " · " + copy.rez);
        return;
      }
      event.before = m.rez[p.id] ?? p.rez;
      m.rez[p.id] = event.before - damage;
      Object.assign(event, {
        program: p.name,
        damage,
        remaining: Math.max(0, m.rez[p.id]),
      });
      if (m.rez[p.id] <= 0) destroy(p);
      else log("rez", p.name + " · " + m.rez[p.id]);
      return;
    }
    if (k === "raven") {
      const d = await draw(
        programs.filter((p) => p.defender && m.active.includes(p.id)),
      );
      if (d) {
        event.lost = d.name;
        deactivate(d);
      }
    }
    if (stats[5]) await brain(stats[5], event);
    if (k === "asp") {
      const p = await draw(
        programs.filter((p) => !p.ice && !m.disabled.includes(p.id)),
      );
      if (p) {
        event.destroyed = p.name;
        destroy(p);
      }
    }
    if (k === "wisp") m.slow++;
    if (k === "kraken") m.lock = op === "round" ? 3 : 2;
    if (k === "skunk") {
      for (const other of Object.values(r.members))
        other.skunk = other.skunk.filter((id) => id !== g.id);
      m.skunk.push(g.id);
    }
    if (k === "hellhound" && !c.insulated && !m.fire) {
      event.fire = true;
      m.fire = true;
      c.effects.push({ key: "fire" });
    }
    if (k === "liche" || k === "scorpion") {
      const value = await roll("1d6");
      event.penalty = value;
      c.effects.push({ key: k, name: value });
      log(k, value);
    }
    if (k === "giant") c.eject = g.id;
  }
  async function prey(g) {
    const pool = [
      ...programs.filter((p) => m.active.includes(p.id)),
      ...personal(r, key)
        .filter((i) => i.rez > 0 && i.loc === m.loc)
        .map((i) => ({
          id: i.id,
          name: i.name,
          def: iceTypes[i.kind][3],
          guard: i,
        })),
    ];
    return g.prey ? pool.find((p) => p.id === g.prey) : draw(pool);
  }
  async function attack(g, speed) {
    if (!hostileIce(r, g, key)) return;
    const [, spd, atk, , , , anti] = iceTypes[g.kind];
    const p = anti ? await prey(g) : null;
    if (anti && !p) {
      // Preserve resident ICE's existing pursuit. It waits until its next
      // initiative to strike a program that rezzes after the encounter.
      if (!g.owner) {
        if (!m.met.includes(g.id)) m.met.push(g.id);
        g.target = key;
        g.loc = m.loc;
      } else if (g.prey) g.target = "";
      return;
    }
    if (g.owner) {
      g.waiting = false;
      if (anti) g.prey = p.id;
    }
    if (!m.met.includes(g.id)) m.met.push(g.id);
    g.target = key;
    g.loc = m.loc;
    const a = await check(
      speed ? spd : atk,
      speed ? "ambush" : "strike",
      false,
    );
    const def = await check(
      speed ? stat() + 2 * boost("speed") : anti ? p.def : stat(),
      "defend",
      false,
    );
    const event = record({
      phase: speed ? "ambush" : "strike",
      id: g.id,
      kind: g.kind,
      attack: a,
      defense: def,
      hit: a > def,
      program: p?.name,
    });
    if (a > def) await effect(g, p, event);
    else log("evaded");
  }
  async function enter(to) {
    m.loc = to;
    if (!m.seen.includes(to)) m.seen.push(to);
    log("move", by(to).kind);
    for (const g of r.guards) if (g.target === key) g.loc = to;
    for (const g of r.guards) {
      if (g.rez > 0 && !g.target && (!g.owner || g.waiting) && g.loc === to)
        await attack(g, true);
      if (c.eject) break;
    }
  }
  if (op === "in") {
    guard(!m);
    cost();
    m = r.members[key] = {
      loc: "",
      name: c.name,
      token: c.token,
      ...(c.npcCombat
        ? { npcCombat: c.npcCombat, defender: !!c.defender }
        : {}),
      seen: [],
      read: [],
      copied: [],
      met: [],
      active: [],
      rez: {},
      disabled: [],
      once: [],
      cloak: null,
      skunk: [],
      slow: 0,
      lock: 0,
      fire: false,
    };
    newRound(m);
    log("connected");
    await enter(plan.nodes[0].id);
  } else {
    guard(m, "offline");
    const f = by(m.loc),
      near = neighbors(plan, r, m.loc);
    const threat = r.guards.find(
      (g) =>
        g.id === id && g.rez > 0 && g.loc === m.loc && hostileIce(r, g, key),
    );
    const demon =
      id === "demon" && !m.defender && r.demon?.rez > 0 ? r.demon : null;
    if (op === "round") {
      for (const g of r.guards)
        if (g.rez > 0 && g.target === key && hostileIce(r, g, key)) {
          await attack(g, false);
          if (c.eject) break;
        }
      if (c.demonTurn && !m.defender && r.demon?.rez > 0 && !c.eject) {
        const [rank, , count] = demons[r.demon.kind];
        let left = count;
        for (const node of plan.nodes.filter((n) => n.kind === "controlnode")) {
          if (!left) break;
          const o = r.owners[node.id];
          if (o?.key === "demon" || r.members[o?.key]?.defender) continue;
          const score = await check(rank, "demon", false);
          left--;
          if (score > (o?.score ?? node.dv)) {
            r.owners[node.id] = { key: "demon", score };
            log("reclaimed");
          }
        }
        while (left-- > 0) {
          const a = await check(rank, "demon", false);
          const def = await check(stat(), "defend", false);
          const event = record({
            phase: "demon",
            id: "demon",
            kind: r.demon.kind,
            attack: a,
            defense: def,
            hit: a > def,
          });
          // A Demon's Zap is an Interface ability, not an attacking program.
          if (event.hit) await brain(1, event);
        }
      }
    } else if (op === "unsafe") {
      c.eject = "all";
    } else if (op === "move") {
      guard(near.includes(id), "neighbor");
      guard(!m.lock || id === f.parent, "locked");
      await enter(id);
    } else if (op === "copy") {
      guard(f.kind === "file" && !m.copied.includes(f.id));
      m.copied.push(f.id);
      c.file = { name: f.name, text: f.text, id: f.id };
      log("copied");
    } else if (op === "password") {
      guard(
        f.kind === "password" &&
          f.secret &&
          !r.open.includes(f.id) &&
          String(q.text) === f.secret,
        "wrong",
      );
      r.open.push(f.id);
      log("passed");
    } else if (op === "request") {
      guard(
        projection(plan, r, key).nodes.find((n) => n.id === m.loc)?.root &&
          !m.virus &&
          clean(q.text, 250),
      );
      m.virus = { text: clean(q.text, 250), state: "pending" };
      log("pending");
    } else {
      cost();
      if (op === "duel") {
        const result = await contest(r, c, q, check);
        if (result.ejected) await play(plan, r, c.opponent, { op: "unsafe" });
      } else if (op === "launch" || op === "recall") {
        launchIce(r, c, q, iceTypes);
        if (op === "launch" && c.opponent) {
          const g = r.guards.at(-1),
            v = r.members[c.opponent.key];
          if (!v.met.includes(g.id)) v.met.push(g.id);
          c.opponent.log("launch", g.name + " · " + m.name);
        }
        if (op === "launch")
          for (const g of r.guards)
            if (
              !g.target &&
              (!g.owner || g.waiting) &&
              g.loc === m.loc &&
              g.rez > 0 &&
              iceTypes[g.kind][6]
            )
              await attack(g, true);
      } else if (op === "out") {
        guard(!m.lock, "locked");
        c.exit = true;
        log("safe");
      } else if (op === "scan") {
        const n = await check(stat() + 2 * boost("scan"), "scan");
        const known = new Set(m.seen);
        let remaining = n;
        for (const node of plan.nodes) {
          if (remaining <= 0) break;
          const parent = by(node.parent);
          if (
            parent &&
            (!known.has(parent.id) ||
              (parent.kind === "password" &&
                !r.open.includes(parent.id) &&
                parent.dv > n))
          )
            continue;
          known.add(node.id);
          remaining--;
        }
        m.seen = [...known];
        log("revealed", known.size);
      } else if (op === "breach") {
        guard(f.kind === "password" && !r.open.includes(f.id));
        if (await test("breach", f.dv, 2 * boost("worm"))) r.open.push(f.id);
      } else if (op === "read") {
        guard(f.kind === "file" && !m.read.includes(f.id));
        if (await test("read", f.dv)) m.read.push(f.id);
      } else if (op === "control") {
        guard(f.kind === "controlnode" && r.owners[f.id]?.key !== key);
        const previous = r.owners[f.id];
        const score = await test("control", previous?.score ?? f.dv);
        if (score) {
          if (previous && r.members[previous.key])
            c.takeover = {
              key: previous.key,
              node: f.name,
              score,
              prior: previous.score,
            };
          r.owners[f.id] = { key, score };
        }
      } else if (op === "use") {
        guard(
          by(id)?.kind === "controlnode" &&
            r.owners[id]?.key === key &&
            !m.used.includes(id),
          "unavailable",
        );
        m.used.push(id);
        c.device = by(id);
        log("used", by(id).name);
      } else if (op === "cloak") {
        m.cloak = await check(stat() + 2 * boost("cloak"), "cloak");
      } else if (op === "slide") {
        guard(
          threat?.target === key &&
            !m.slid &&
            near.includes(q.to) &&
            (!m.lock || q.to === f.parent),
          "neighbor",
        );
        m.slid = true;
        const penalty =
          2 *
          m.skunk.filter((i) => r.guards.some((g) => g.id === i && g.rez > 0))
            .length;
        if (
          await test(
            "slide",
            await check(iceTypes[threat.kind][0], "per", false),
            -penalty,
          )
        ) {
          threat.target = "";
          await enter(q.to);
        }
      } else if (op === "attack") {
        guard(threat || demon);
        const p = q.program ? programs.find((p) => p.id === q.program) : null;
        guard(
          !q.program ||
            (p?.attacker &&
              !m.disabled.includes(p.id) &&
              !m.used.includes(p.id)),
        );
        if (p) m.used.push(p.id);
        const target = demon || threat;
        const dv = await check(
          demon ? demons[demon.kind][0] : iceTypes[target.kind][3],
          "defend",
          false,
        );
        const event = record({
          phase: "attack",
          id,
          kind: target.kind,
          program: p?.name,
          art: p?.art,
          before: target.rez,
        });
        if (await test("attack", dv, p?.atk ?? 0, event)) {
          const dmg = await roll(p?.damage || "1d6");
          target.rez = Math.max(0, target.rez - dmg);
          Object.assign(event, { damage: dmg, remaining: target.rez });
          log("rez", "−" + dmg + " · " + target.rez);
          if (!target.rez) {
            target.target = "";
            if (demon)
              for (const [node, o] of Object.entries(r.owners))
                if (o.key === "demon") delete r.owners[node];
          }
        }
      } else if (op === "program") {
        const p = programs.find((p) => p.id === id && p.toggle);
        guard(p && !m.disabled.includes(id));
        if (m.active.includes(id)) deactivate(p);
        else {
          guard(canUse(m, p));
          m.used.push(p.id);
          m.rez[p.id] = p.rez;
          guard(
            !p.defender ||
              (!m.once.includes(id) &&
                !programs.some(
                  (other) =>
                    other.rule === p.rule && m.active.includes(other.id),
                )),
          );
          if (p.defender) m.once.push(id);
          m.active.push(id);
          log("active", p.name);
          for (const g of r.guards)
            if (
              !g.target &&
              (!g.owner || g.waiting) &&
              g.rez > 0 &&
              g.loc === m.loc &&
              iceTypes[g.kind][6]
            )
              await attack(g, true);
        }
      } else if (op === "virus") {
        const v = m.virus;
        guard(
          v?.state === "approved" &&
            projection(plan, r, key).nodes.find((n) => n.id === m.loc)?.root,
        );
        if (--v.remaining === 0) {
          const score = await test("virus", v.dv);
          if (score) {
            v.state = "written";
            c.virus = { text: v.text, score };
            log("written");
          } else v.remaining = v.cost;
        } else log("remaining", v.remaining);
      } else guard(false);
    }
  }
  if (c.eject) {
    for (const g of r.guards)
      if (
        g.id !== c.eject &&
        g.rez > 0 &&
        m.met.includes(g.id) &&
        hostileIce(r, g, key)
      )
        await effect(g, iceTypes[g.kind][6] ? await prey(g) : null);
    c.exit = true;
    log("cut");
  }
  if (c.exit) {
    c.trace = m.cloak;
    leave(r, key);
  }
}
