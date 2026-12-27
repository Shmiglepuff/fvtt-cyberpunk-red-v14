import { activePrograms, canMeet, duelProgram, personal } from "./site-duel.js";
import { computeNeuroportProfile } from "../../system/era-2077.js";
import { computeEffectiveNetActions } from "./netrunning-engine.js";
import {
  blankRun,
  guard,
  normalize,
  play,
  projection,
  newRound,
  endedTurn,
  leave,
} from "./site-engine.js";
import { t, esc } from "./site-strings.js";

import CPRMod from "../../rolls/cpr-modifiers.js";
import {
  center,
  magazine,
  fireRound,
  skillName,
  shotLine,
  rollShot,
  applyShot,
} from "./site-turret.js";

const sys = "cyberpunk-red-core",
  setting = "siteNetworks1",
  query = "cyberpunk-red-core.site",
  channel = "system." + sys;
const gm = () => game.user === game.users.activeGM;
const siteFire = (a) =>
  a.effects.find((e) => e.getFlag(sys, "siteIce") === "fire" && !e.disabled);
const raw = (a) => a.getFlag(sys, "netrunning2070") ?? {};
const packId = "world.cpr-network-archive",
  record = "NET Archives";
let storage, opening;
function validate(pack) {
  guard(pack, "archiveError");
  const own = pack.ownership;
  guard(
    !pack.locked &&
      pack.documentName === "JournalEntry" &&
      ["NONE", "INHERIT"].includes(own.PLAYER || "NONE") &&
      ["NONE", "INHERIT"].includes(own.TRUSTED || "NONE"),
    "archiveError",
  );
}
async function initialize(create = false) {
  if (!game.user.isGM) return;
  let pack = game.packs.get(packId);
  if (!pack && create) {
    pack =
      await foundry.documents.collections.CompendiumCollection.createCompendium(
        {
          name: "cpr-network-archive",
          label: record,
          type: "JournalEntry",
          ownership: {
            GAMEMASTER: "OWNER",
            ASSISTANT: "OWNER",
            PLAYER: "NONE",
            TRUSTED: "NONE",
          },
        },
      );
    guard(pack?.collection === packId, "archiveError");
    await pack.configure({
      locked: false,
      ownership: {
        GAMEMASTER: "OWNER",
        ASSISTANT: "OWNER",
        PLAYER: "NONE",
        TRUSTED: "NONE",
      },
    });
  }
  if (!pack) return;
  validate(pack);
  const index = await pack.getIndex(),
    row = index.find((i) => i.name === record);
  if (row) {
    [storage] = await pack.getDocuments({ _id: row._id });
    guard(storage?.getFlag(sys, setting), "archiveError");
  } else if (create) {
    storage = await foundry.documents.JournalEntry.create(
      {
        name: record,
        flags: { [sys]: { [setting]: JSON.stringify(fresh()) } },
      },
      { pack: packId, renderSheet: false, broadcast: false },
    );
  }
}
export async function readyArchive() {
  await opening;
}
export function dbRead() {
  return storage ? JSON.parse(storage.getFlag(sys, setting)) : fresh();
}
const fresh = () => ({
  plans: [],
  runs: {},
  players: {},
  traces: [],
  revision: 0,
});
const id = () => foundry.utils.randomID();
export const siteId = id;
let pending = Promise.resolve(),
  mod = () => 0;
function serial(work) {
  const task = pending.then(async () => {
    await opening;
    return work();
  });
  pending = task.catch(() => {});
  return task;
}
const instances = () => foundry.applications.instances.values();
let timer;
function refresh() {
  clearTimeout(timer);
  timer = setTimeout(() => {
    for (const win of instances()) if (win.rendered) win.refreshSite?.();
  }, 120);
}
async function save(db) {
  guard(gm(), "activeGM");
  // A camera pointed by an NPC should not remain marked as controlled after
  // a contested takeover, disconnection, combat cleanup or GM network reset.
  const released = [];
  for (const [id, cam] of Object.entries(db.npcCameras ?? {})) {
    if (db.runs[cam.site]?.owners[cam.node]?.key === cam.key) continue;
    delete db.npcCameras[id];
    const token = game.scenes.get(cam.scene)?.tokens.get(cam.token);
    if (token?.getFlag(sys, "siteControlled")) released.push(token);
  }
  db.revision++;
  if (!storage) await initialize(true);
  validate(game.packs.get(packId));
  // Private pack changes must stay on the active GM. Other clients receive
  // a content-free refresh and request a new owner-specific projection.
  const pack = game.packs.get(packId);
  storage = await pack.getDocument(storage.id);
  guard(storage, "archiveError");
  await storage.update(
    { ["flags." + sys + "." + setting]: JSON.stringify(db) },
    { broadcast: false, render: false },
  );
  for (const camera of released)
    await camera.setFlag(sys, "siteControlled", false).catch(console.warn);
  refresh();
  game.socket.emit(channel, { type: "siteRefresh" });
}
// World presets are visible to clients. Keep the network, tactics and objective
// in the same private archive as published sites, outside player projections.
export function storeEncounter(id, design, retained) {
  return serial(async () => {
    guard(gm(), "activeGM");
    const db = dbRead();
    db.encounters = Object.fromEntries(
      Object.entries(db.encounters ?? {}).filter(([k]) => retained.includes(k)),
    );
    if (design) db.encounters[id] = design;
    await save(db);
  });
}
export function edit(op, data) {
  return serial(async () => {
    guard(gm(), "activeGM");
    const db = dbRead();
    const prior = db.plans.find((p) => p.id === data.id),
      run = db.runs[data.id];
    if (op === "save" || op === "remove") {
      guard(!run || !Object.keys(run.members).length, "running");
      guard(!prior || prior.stamp === data.stamp, "stale");
      if (op === "save") {
        const p = normalize(data);
        p.stamp = id();
        if (p.active) guard(game.scenes.has(p.scene), "scene");
        if (prior) Object.assign(prior, p);
        else db.plans.push(p);
      } else {
        guard(prior);
        db.plans = db.plans.filter((p) => p !== prior);
      }
    } else if (op === "reloadGun") {
      const turret = prior?.nodes.find(
        (n) =>
          n.id === data.node &&
          n.kind === "controlnode" &&
          n.device === "turret",
      );
      guard(turret?.target && prior.stamp === data.stamp, "stale");
      const key = prior.scene + "." + turret.target;
      const mag = db.magazines?.[key];
      if (mag) mag.spent = 0;
    } else if (op === "reset") {
      guard(prior);
      for (const key of Object.keys(run?.members ?? {})) {
        const a = db.players[key];
        a.site = "";
        a.rev++;
        a.log.unshift(t("closedSite"));
      }
      delete db.runs[data.id];
    } else {
      const m = run?.members[data.key],
        u = db.players[data.key];
      guard(m && u, "stale");
      if (op === "disconnect") {
        leave(run, data.key);
        u.site = "";
        if (!Object.keys(run.members).length) delete db.runs[data.id];
      } else if (op === "approve") {
        guard(
          m.virus?.state === "pending" &&
            Number.isInteger(data.cost) &&
            data.cost >= 1 &&
            data.cost <= 30 &&
            Number.isInteger(data.dv) &&
            data.dv >= 4 &&
            data.dv <= 30,
        );
        Object.assign(m.virus, {
          state: "approved",
          dv: data.dv,
          cost: data.cost,
          remaining: data.cost,
        });
      } else if (op === "reject") m.virus = null;
      else if (op === "reveal") m.seen = prior.nodes.map((f) => f.id);
      else guard(false);
      u.log.unshift(t(op));
      u.rev++;
    }
    if (op === "reset" || op === "disconnect") {
      const keys =
        op === "disconnect" ? [data.key] : Object.keys(run?.members ?? {});
      for (const k of keys)
        await fromUuidSync(k)?.setFlag(sys, "siteRunning", false);
    }
    await save(db);
    return db.plans.find((p) => p.id === data.id);
  });
}
// Only return the most recent burst to an authorized viewer of this actor.
// Never broadcast contests with siteRefresh or serialize them in the GM archive.
const exchanges = new Map();
function remember(actor, user, ctx) {
  if (ctx.bouts?.length)
    exchanges.set(actor.uuid, { rev: user.rev, bouts: ctx.bouts });
  else exchanges.delete(actor.uuid);
}
export function programs(a) {
  const deck = a.itemTypes.cyberdeck?.find(
    (d) => d.system.equipped === "equipped",
  );
  const ids = deck?.system.installedItems.list ?? [];
  return (a.itemTypes.program ?? [])
    .filter((p) => ids.includes(p.id))
    .map((p) => {
      const x = p.system,
        label = p.flags.babele?.originalName || p.name;
      const rule =
        Object.entries({
          armor: /^armor$|броня|доспех/i,
          shield: /^shield$|^щит$/i,
          flak: /^flak$|флак|помех/i,
          speed: /speedy|гонзал/i,
          scan: /see ya|увиж|увидим|найд[её]мся/i,
          cloak: /eraser|стират/i,
          worm: /worm|черв/i,
        }).find(([, re]) => re.test(label))?.[0] || p.id;
      return {
        id: p.id,
        name: p.name,
        ...duelProgram(x, label + " " + (p.img?.split("/").at(-1) ?? "")),
        rule,
        defender: x.class === "defender",
        toggle: ["defender", "booster"].includes(x.class),
        attacker: x.class === "antiprogramattacker",
        art: /ban.?hammer|молот/i.test(label + " " + p.img)
          ? "hammer"
          : /sword|меч/i.test(label + " " + p.img)
            ? "sword"
            : "custom",
        atk: +x.atk || 0,
        def: +x.def || 0,
        rez: +x.rez?.max || 1,
        damage: /^[1-9]d6$/i.test(x.damage?.blackIce)
          ? x.damage.blackIce
          : "1d6",
      };
    })
    .filter((p) => p.attacker || p.toggle || p.ice || p.personnel);
}

export function access(p, a, tokenId) {
  const scene = game.scenes.get(p.scene);
  if (!scene) return { ok: false, why: "scene" };
  const origin = tokenId
    ? scene.tokens.get(tokenId)
    : scene.tokens.find((x) => x.actor?.uuid === a.uuid);
  const point = p.token ? scene.tokens.get(p.token) : null;
  if (!origin || origin.actor?.uuid !== a.uuid || (p.token && !point))
    return { ok: false, why: "token" };
  const level = origin._source?.level;
  if (point && level && point._source?.level && point._source.level !== level)
    return { ok: false, why: "wall" };
  const from = center(scene, origin),
    to = point ? center(scene, point) : { x: p.x, y: p.y };
  const units = String(scene.grid.units ?? "").toLowerCase();
  const distance =
    ((Math.hypot(from.x - to.x, from.y - to.y) * scene.grid.distance) /
      scene.grid.size) *
    (/^(ft|feet|фут)/.test(units) ? 0.3048 : 1);
  const side = (a, b, c) =>
    (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
  const blocked = scene.walls.some((w) => {
    if (level && w.levels?.size && !w.levels.has(level)) return false;
    if (!w.move || (w.door && w.ds === 1)) return false;
    const [x, y, u, v] = w.c,
      l = { x, y },
      r = { x: u, y: v };
    return (
      side(from, to, l) * side(from, to, r) <= 0 &&
      side(l, r, from) * side(l, r, to) < 0
    );
  });
  return {
    ok: !blocked && distance <= p.range,
    why: blocked ? "wall" : distance > p.range ? "far" : "",
    distance: Math.round(distance * 10) / 10,
    x: to.x,
    y: to.y,
    token: origin.id,
  };
}
function loadPlayer(db, key) {
  return (db.players[key] ??= {
    site: "",
    files: [],
    log: [],
    found: [],
    rev: 0,
  });
}
function tracker(a) {
  const combat = game.combat;
  if (
    !combat?.started ||
    !combat.combatants.some((x) => x.actor?.uuid === a.uuid)
  )
    return null;
  return {
    mine: combat.combatant?.actor?.uuid === a.uuid,
    turn: combat.id + "-" + combat.round + "-" + combat.combatant?.id,
  };
}
// Serialize the counter with the start-of-turn reset and any outstanding site actions.
export function spendEjectAction(victim, turn, valid) {
  return serial(async () => {
    const actor = victim.actor,
      tr = actor && tracker(actor);
    if (
      !gm() ||
      !tr?.mine ||
      tr.turn !== turn ||
      !valid() ||
      victim.getFlag(sys, "npcEjectedTurn") === turn
    )
      return false;
    const profile = computeNeuroportProfile(actor),
      state = raw(actor);
    const max = computeEffectiveNetActions({
      interfaceRank: profile.interfaceRank,
      directConnection: !!state.directConnection,
      megadriveCount: profile.megadriveCount,
    });
    if (max > 0 && (state.netActions ?? max) < max) return false;
    await victim.setFlag(sys, "npcEjectedTurn", turn);
    if (max > 0)
      await actor.update({
        ["flags." + sys + ".netrunning2070.netActions"]: 0,
      });
    return true;
  });
}
// Resolve both token bindings on the active GM. A client cannot supply an actor
// UUID, side, program statistics, target floor, roll or damage for the opponent.
function rivals(plan, run, a) {
  const combat = game.combat,
    own = run?.members[a.uuid];
  if (!own || !combat?.started || combat.scene?.id !== plan.scene) return [];
  const valid = (key, m) => {
    const c = combat.combatants.find(
      (entry) => entry.tokenId === m.token && entry.actor?.uuid === key,
    );
    return c &&
      !c.defeated &&
      !c.hidden &&
      !c.token?.hidden &&
      !c.actor.statuses.has("dead") &&
      !c.actor.statuses.has("unconscious") &&
      c.actor.system.derivedStats.hp.value > 0 &&
      (!m.npcCombat || m.npcCombat === combat.id) &&
      access(plan, c.actor, m.token).ok
      ? c.actor
      : null;
  };
  if (!valid(a.uuid, own)) return [];
  return Object.entries(run.members).flatMap(([key, m]) => {
    if (!canMeet(own, m)) return [];
    const actor = valid(key, m);
    if (!actor) return [];
    return [
      {
        actor,
        token: m.token,
        name: m.name,
        ice: personal(run, key)
          .filter((g) => g.loc === own.loc && g.rez > 0)
          .map((g) => ({ id: g.id, kind: g.kind, rez: g.rez })),
        programs: activePrograms(m, programs(actor)).map((p) => ({
          id: p.id,
          name: p.name,
          rez: p.rez,
        })),
      },
    ];
  });
}
function snapshot(db, a, u, sceneId) {
  const plan = db.plans.find((p) => p.id === u.site),
    r = db.runs[u.site],
    tr = tracker(a);
  const sites = db.plans
    .filter(
      (p) =>
        p.active &&
        p.scene === sceneId &&
        (!p.hidden || u.found.includes(p.id)),
    )
    .map((p) => ({
      id: p.id,
      name: p.name,
      brief: p.brief,
      point: p.point,
      range: p.range,
      ...access(p, a),
    }));
  const member = r?.members[a.uuid];
  const state = member ? projection(plan, r, a.uuid) : null;
  if (state) {
    state.rivals = rivals(plan, r, a).map(({ token, name, programs, ice }) => ({
      token,
      ice,
      name,
      programs,
    }));
    for (const enemy of state.rivals)
      state.companions.push({
        name: enemy.name,
        loc: member.loc,
        rival: "runner:" + enemy.token,
      });
    state.ownPrograms = activePrograms(member, programs(a)).map((p) => ({
      name: p.name,
      rez: p.rez,
    }));
  }
  if (state)
    for (const n of state.nodes.filter((n) => n.owned)) {
      const node = plan.nodes.find((f) => f.id === n.id),
        scene = game.scenes.get(plan.scene);
      if (n.device === "turret") {
        n.gun = magazine(db, plan, node, roundKey(scene));
        const source = scene?.tokens.get(node.target);
        if (source && !source.hidden && plan.scene === sceneId)
          n.gun.source = source.id;
        n.used ||= n.gun.used;
      }
      if (n.device === "door")
        n.dynamic = t(
          scene?.walls.get(node.target)?.ds === 1 ? "shut" : "open",
        );
      if (n.device === "light")
        n.dynamic = t(
          scene?.lights.get(node.target)?.hidden ? "switchOn" : "switchOff",
        );
    }
  return {
    rev: u.rev,
    exchange:
      exchanges.get(a.uuid)?.rev === u.rev ? exchanges.get(a.uuid) : undefined,
    sites,
    burning: !!siteFire(a),
    files: u.files,
    log: u.log.slice(0, 35),
    combat: !!tr,
    turn: !tr || tr.mine,
    programs: programs(a),
    connected:
      plan && member
        ? {
            id: plan.id,
            name: plan.name,
            brief: plan.brief,
            range: plan.range,
            ...access(plan, a, member.token),
            ...state,
          }
        : null,
  };
}
export function cameraBearing(scene, source, target) {
  if (
    !source?.object ||
    !target ||
    target.hidden ||
    target === source ||
    source._source.level !== target._source.level
  )
    return null;
  const from = center(scene, source),
    to = center(scene, target);
  if (
    source.object.checkCollision(to, {
      origin: from,
      type: "sight",
      mode: "any",
    })
  )
    return null;
  return (
    (Math.round((Math.atan2(from.x - to.x, to.y - from.y) * 180) / Math.PI) +
      360) %
    360
  );
}
async function device(p, f, aim) {
  const scene = game.scenes.get(p.scene);
  let result = f.command || t("manualResult");
  if (f.device === "door") {
    const w = scene?.walls.get(f.target);
    guard(w?.door, "missing");
    const open = w.ds !== 1;
    await w.update({ ds: open ? 1 : 0 });
    result = t(open ? "opened" : "closed");
  } else if (f.device === "light") {
    const l = scene?.lights.get(f.target);
    guard(l, "missing");
    const on = l.hidden;
    await l.update({ hidden: !on });
    result = t(on ? "lit" : "dark");
  } else if (f.device === "terminal") {
    const tok = scene?.tokens.get(f.target);
    guard(tok, "missing");
    const on = !tok.getFlag(sys, "terminalOnline");
    await tok.setFlag(sys, "terminalOnline", on);
    result = (f.command || tok.name) + " · " + (on ? "ON" : "OFF");
  } else if (f.device === "camera") {
    const tok = scene?.tokens.get(f.target);
    guard(tok, "missing");
    const target = aim && scene.tokens.get(aim);
    const bearing = aim ? cameraBearing(scene, tok, target) : null;
    guard(!aim || bearing !== null, "badTarget");
    const on = !!aim || !tok.getFlag(sys, "siteControlled");
    const patch = { ["flags." + sys + ".siteControlled"]: on };
    patch.rotation = bearing ?? (tok.rotation + 180) % 360;
    await tok.update(patch);
    result = on ? f.command || t("taken") : t("returned");
    if (target) result += " → " + target.name;
  }
  return result;
}
export function roundKey(scene) {
  const c = game.combat;
  return c?.started && c.scene?.id === scene?.id ? c.id + "-" + c.round : null;
}
function combatBase(actor, skill, stat) {
  const name = skillName(actor, skill);
  const keys = [
    skill,
    skill + "Hearing",
    skill + "Sight",
    "allActions",
    "allActionsSpeech",
    "allActionsHands",
  ];
  const attacking = stat === "ref";
  if (attacking) keys.push("universalAttack", "ranged", "singleShot");
  const bonuses = CPRMod.getRelevantMods(
    CPRMod.getAllModifiers(actor.allApplicableEffects()),
    keys,
  );
  for (const role of actor.itemTypes.role ?? []) {
    bonuses.push(...role.getRoleMods(name));
    if (attacking) bonuses.push(...role.getRoleMods("attack", true));
  }
  return (
    actor.getStat(stat) +
    actor.getSkillLevel(name) +
    Number(actor.getWoundStateMods() || 0) +
    Number(actor.getArmorPenaltyMods(stat) || 0) +
    bonuses
      .filter((m) => !m.isSituational || m.onByDefault)
      .reduce((sum, m) => sum + (Number(m.value) || 0), 0)
  );
}
// One short-lived preview per user. Recompute from GM state before spending anything.
const sights = new Map();
async function shoot(db, plan, node, actor, user, q, ctx) {
  const scene = game.scenes.get(plan.scene);
  guard(scene && q.scene === plan.scene, "scene");
  const round = roundKey(scene);
  guard(!round || tracker(actor)?.mine, "otherTurn");
  guard(typeof q.target === "string", "badTarget");
  const { target, profile, dv, distance, from, to } = shotLine(
    scene,
    node,
    q.target,
  );
  const config = magazine(db, plan, node, round);
  guard(config.ammo > 0, "dry");
  guard(!config.used, "unavailable");
  const evade = config.dodge && target.actor.getStat("ref") >= 8;
  const aim = {
    ...config,
    dv,
    distance,
    evade,
    base: combatBase(actor, profile.skill, "ref") + config.accuracy,
    luck: ctx.luck,
    name: target.name,
    friendly: target.disposition === 1 || target.actor.uuid === actor.uuid,
  };
  const fingerprint = JSON.stringify([
    plan.id,
    plan.stamp,
    node.id,
    actor.uuid,
    q.rev,
    q.target,
    target.actor.uuid,
    from,
    to,
    round,
    aim,
  ]);
  if (q.op === "aim") {
    const ticket = id();
    sights.set(user.id, { ticket, fingerprint, expires: Date.now() + 60000 });
    return { ...aim, ticket };
  }
  const check = sights.get(user.id);
  guard(
    check &&
      check.expires > Date.now() &&
      check.ticket === q.ticket &&
      check.fingerprint === fingerprint,
    "reaim",
  );
  sights.delete(user.id);
  const shot = await rollShot(
    { ...aim, defense: evade ? combatBase(target.actor, "evasion", "dex") : 0 },
    profile,
    (formula) => new foundry.dice.Roll(formula).evaluate(),
  );
  fireRound(db, plan, node, round);
  ctx.spent = ctx.luck;
  const label = (node.name || t("turret")) + " → " + target.name;
  const summary =
    distance +
    " " +
    t("m") +
    " · " +
    (aim.base + aim.luck) +
    " + (" +
    shot.rolls[0].total +
    ") = " +
    shot.total +
    (shot.hit ? " > " : " ≤ ") +
    t(evade ? "evasion" : "dv") +
    " " +
    shot.dv +
    " · " +
    (shot.hit
      ? t("hit") +
        " · " +
        t("gunDamage") +
        " " +
        shot.damage +
        (shot.bonus ? " + 5 · " + t("critGun") : "")
      : t("missGun"));
  ctx.log("gunShot", label + " · " + summary);
  ctx.shot = { actor: target.actor, profile, shot };
  ctx.message = label + " · " + t(config.gun) + " · " + summary;
}
async function handle(q, user) {
  guard(
    gm() &&
      user?.active &&
      typeof q.actor === "string" &&
      /^(Actor\.\w+|Scene\.\w+\.Token\.\w+\.Actor\.\w+)$/.test(q.actor),
    "denied",
  );
  const a = fromUuidSync(q.actor);
  guard(
    a?.documentName === "Actor" && a.testUserPermission(user, "OWNER"),
    "denied",
  );
  const profile = computeNeuroportProfile(a);
  guard(profile.interfaceRank > 0 || user.isGM, "denied");
  const key = a.uuid,
    db = dbRead(),
    u = loadPlayer(db, key);
  if (q.scene)
    guard(
      game.scenes.has(q.scene) &&
        (user.isGM ||
          user.viewedScene === q.scene ||
          game.scenes.active?.id === q.scene),
      "scene",
    );
  if (q.op === "view") return snapshot(db, a, u, q.scene);
  guard(u.rev === q.rev, "stale");
  if (storage) validate(game.packs.get(packId));
  const tr = tracker(a);
  guard(!tr || tr.mine, "otherTurn");
  guard(!["round", "unsafeInternal"].includes(q.op));
  const plan = db.plans.find((p) => p.id === (u.site || q.site));
  const state = raw(a);
  const max = computeEffectiveNetActions({
    interfaceRank: profile.interfaceRank,
    directConnection: !!state.directConnection,
    megadriveCount: profile.megadriveCount,
  });
  const ap = Math.min(max, state.netActions ?? max);
  const ctx = context(a, u, profile, ap);
  let opponent, otherUser;
  const luck = Number(q.luck ?? 0);
  guard(
    Number.isInteger(luck) &&
      luck >= 0 &&
      luck <= Number(a.system.stats?.luck?.value ?? 0),
    "luck",
  );
  ctx.luck = luck;
  const patch = {};
  if (q.op === "putOut") {
    const m = db.runs[u.site]?.members[key];
    guard(siteFire(a) && max > 0 && ap === max, "physical");
    await siteFire(a).delete();
    if (m) m.fire = false;
    ctx.ap = 0;
    ctx.log("extinguished");
  } else if (q.op === "next") {
    guard(!tr, "otherTurn");
    const run = db.runs[u.site],
      m = run?.members[key];
    if (siteFire(a)) {
      ctx.damage += 2;
      ctx.log("fire");
    }
    if (m) {
      await play(plan, run, ctxWithDemon(ctx), { op: "round" });
      if (ctx.exit) end(db, u, plan, ctx);
      else {
        newRound(m);
      }
    }
    ctx.ap = Math.max(Math.min(2, max), max - (m?.slow || 0));
    if (m) m.slow = 0;
    patch["flags." + sys + ".netrunning2070.round"] = (state.round || 1) + 1;
    for (const name of Object.keys(state.connections ?? {}))
      patch[
        "flags." +
          sys +
          ".netrunning2070.connections." +
          name +
          ".quickhackUsedThisTurn"
      ] = false;
    ctx.log("turn", ctx.ap);
  } else if (q.op === "search") {
    guard(!u.site && ap === max && max > 0, "physical");
    const score =
      profile.interfaceRank + ctx.mod + luck + (await ctx.roll("1d10red"));
    ctx.spent = luck;
    ctx.ap = 0;
    const local = db.plans.filter(
      (p) => p.active && p.scene === q.scene && access(p, a).ok,
    );
    for (const p of local
      .filter((p) => p.hidden && !u.found.includes(p.id))
      .slice(0, Math.max(0, Math.floor(score / 4))))
      if (!u.found.includes(p.id)) u.found.push(p.id);
    ctx.log(
      "search",
      score +
        " · " +
        local.filter((p) => !p.hidden || u.found.includes(p.id)).length,
    );
  } else {
    guard(
      plan?.active &&
        (u.site ||
          (q.op === "in" &&
            plan.scene === q.scene &&
            (!plan.hidden || u.found.includes(plan.id)))),
      "offline",
    );
    guard(!u.site || q.op !== "in");
    if (q.op === "in")
      guard(profile.hasCyberdeck && profile.interfaceRank > 0, "deck");
    const run = (db.runs[plan.id] ??= blankRun(plan));
    const reach = access(plan, a, run.members[key]?.token);
    ctx.token = reach.token;
    if (!u.site) guard(reach.ok, reach.why);
    if (q.op === "aim") guard(reach.ok, reach.why);
    const combat = game.combat;
    if (
      q.npcCombat &&
      user.isGM &&
      tr?.mine &&
      combat?.id === q.npcCombat &&
      combat.combatant.getFlag(sys, "npcNet")
    ) {
      ctx.npcCombat = combat.id;
      const config = combat.getFlag(sys, "npcOptions");
      ctx.defender = !!(config?.enabled && config.netGuard);
      if (run.members[key]?.npcCombat === ctx.npcCombat)
        run.members[key].defender = ctx.defender;
    }
    if (["duel", "launch", "recall"].includes(q.op)) {
      guard(
        reach.ok &&
          u.site &&
          profile.hasCyberdeck &&
          profile.interfaceRank > 0 &&
          q.scene === plan.scene,
        "unavailable",
      );
      if (q.op === "duel" || (q.op === "launch" && q.target)) {
        guard(tr?.mine && typeof q.target === "string", "otherTurn");
        opponent = rivals(plan, run, a).find(
          (o) => o.token === q.target,
        )?.actor;
        otherUser = db.players[opponent?.uuid];
        guard(opponent && otherUser?.site === plan.id, "badTarget");
        const otherProfile = computeNeuroportProfile(opponent);
        ctx.opponent = context(
          opponent,
          otherUser,
          otherProfile,
          raw(opponent).netActions ?? otherProfile.netActions,
        );
      }
    }
    await play(
      plan,
      run,
      ctx,
      reach.ok
        ? q.op === "aim"
          ? { op: "use", id: q.id }
          : q
        : { op: "unsafe" },
    );
    if (ctx.takeover) {
      const lost = ctx.takeover,
        prior = db.players[lost.key];
      if (prior?.site === plan.id) {
        prior.log.unshift(
          t("lostNode") +
            " · " +
            lost.node +
            (plan.show ? " · " + lost.score + " > " + lost.prior : ""),
        );
        prior.log = prior.log.slice(0, 40);
        prior.rev++;
      }
    }
    if (q.op === "aim") guard(ctx.device?.device === "turret", "unavailable");
    if (ctx.opponent) {
      const other = ctx.opponent;
      if (
        other.damage >= opponent.system.derivedStats.hp.value &&
        !other.exit
      ) {
        leave(run, other.key);
        other.exit = true;
      }
      if (other.exit) end(db, otherUser, plan, other);
      ctx.report = u.log[0];
    }
    u.site = plan.id;
    if (ctx.file) {
      const file = { ...ctx.file, site: plan.id, source: plan.name, uid: id() };
      u.files = [
        file,
        ...u.files.filter((f) => f.site !== plan.id || f.id !== file.id),
      ].slice(0, 100);
    }
    if (ctx.virus)
      db.traces.unshift({ plan: plan.id, name: a.name, ...ctx.virus });
    if (ctx.exit) end(db, u, plan, ctx);
    if (ctx.device?.device === "turret") {
      guard(profile.hasCyberdeck && profile.interfaceRank > 0, "deck");
      const preview = await shoot(db, plan, ctx.device, a, user, q, ctx);
      if (q.op === "aim") return preview;
    } else if (ctx.device) {
      const result = await device(
        plan,
        ctx.device,
        user.isGM && q.npcCombat ? q.target : null,
      );
      if (
        ctx.device.device === "camera" &&
        q.npcCombat &&
        user.isGM &&
        q.target
      ) {
        (db.npcCameras ??= {})[plan.scene + "." + ctx.device.target] = {
          site: plan.id,
          node: ctx.device.id,
          scene: plan.scene,
          token: ctx.device.target,
          key,
        };
      }
      ctx.message = (ctx.device.name || plan.name) + " · " + result;
      ctx.log("used", result);
    }
    if (q.op === "in" && run.members[key] && tr)
      run.members[key].round = game.combat.id + "-" + game.combat.round;
    if (q.op === "request")
      ui.notifications.info(a.name + " · " + t("pending"));
  }
  // Pay before resolving the other sheet. A replay has an obsolete revision.
  await commitActor(a, u, ctx, patch);
  if (opponent) {
    try {
      await commitActor(opponent, otherUser, ctx.opponent);
    } catch (err) {
      console.error("NET contest", err);
      ui.notifications.error(t("checkDamage"));
      otherUser.rev++;
    }
  }
  await save(db);
  remember(a, u, ctx);
  if (ctx.file && plan && game.settings.get(sys, "opsNet")) {
    const { capture } = await import("../../ops/net.js");
    await capture(a, {
      ...ctx.file,
      key: plan.id + "-" + ctx.file.id,
      source: plan.name,
    }).catch(console.warn);
  }
  if (
    ctx.failedChecks &&
    plan &&
    !q.npcCombat &&
    game.settings.get(sys, "opsAlert")
  ) {
    Hooks.callAll("cprNetCheckFailed", plan.scene, a.name, ctx.failedChecks);
  }
  if (opponent) {
    remember(opponent, otherUser, ctx.opponent);
    await ChatMessage.create({
      speaker: ChatMessage.getSpeaker({ actor: a }),
      whisper: game.users
        .filter(
          (v) =>
            v.isGM ||
            a.testUserPermission(v, "OWNER") ||
            opponent.testUserPermission(v, "OWNER"),
        )
        .map((v) => v.id),
      content: "<strong>NET / " + esc(ctx.report) + "</strong>",
    }).catch(console.warn);
  }
  // Persist consumption before applying damage so a replay cannot hit twice.
  if (ctx.shot) {
    const { actor, shot, profile: gun } = ctx.shot;
    try {
      await applyShot(actor, shot, gun);
    } catch (error) {
      console.error("Site NET damage", error);
      ctx.message += " · " + t("checkDamage");
      ui.notifications.error(t("checkDamage"));
    }
  }
  if (ctx.message)
    await ChatMessage.create({
      ...(ctx.shot
        ? {
            speaker: ChatMessage.getSpeaker({ actor: a }),
            rolls: ctx.shot.shot.rolls,
          }
        : {}),
      content: "<strong>" + esc(ctx.message) + "</strong>",
    }).catch(console.warn);
  return { ...snapshot(db, a, u, q.scene), spent: ctx.spent };
}
function ctxWithDemon(c) {
  c.demonTurn = true;
  return c;
}
function end(db, u, plan, ctx) {
  db.traces.unshift({ plan: plan.id, name: ctx.name, score: ctx.trace });
  db.traces = db.traces.slice(0, 150);
  u.site = "";
  if (!Object.keys(db.runs[plan.id].members).length) delete db.runs[plan.id];
}
function context(a, u, p, ap) {
  return {
    key: a.uuid,
    name: a.name,
    ap,
    rank: p.interfaceRank,
    mod: mod(a),
    damage: 0,
    effects: [],
    programs: programs(a),
    luck: 0,
    spent: 0,
    insulated: a.items.some(
      (i) =>
        /insulated wiring|изолированн.*провод/i.test(i.name) &&
        i.system.isInstalled,
    ),
    async roll(formula) {
      if (formula === "1d1") return 1;
      return (await new foundry.dice.Roll(formula).evaluate()).total;
    },
    log(k, v) {
      u.log.unshift(
        t(k) +
          (v == null ? "" : " · " + (k === "hit" || k === "move" ? t(v) : v)),
      );
      u.log = u.log.slice(0, 40);
    },
  };
}
async function commitActor(a, u, c, patch = {}) {
  const flag = "flags." + sys + ".netrunning2070.";
  patch["flags." + sys + ".siteRunning"] = !!u.site;
  patch[flag + "netActions"] = Math.max(0, c.ap);
  if (c.damage)
    patch["system.derivedStats.hp.value"] = Math.max(
      0,
      (a.system.derivedStats.hp.value || 0) - c.damage,
    );
  if (c.spent)
    patch["system.stats.luck.value"] = a.system.stats.luck.value - c.spent;
  for (const effect of c.effects) {
    const type = effect.key;
    if (type === "destroyed") continue;
    if (type === "fire" && siteFire(a)) continue;
    const keys =
      type === "liche" || type === "nervescrub"
        ? ["int", "ref", "dex"]
        : type === "scorpion"
          ? ["move"]
          : [];
    const changes = keys.map((k) => ({
      key: "system.stats." + k + ".value",
      type: "add",
      value: String(
        -Math.min(effect.name, Math.max(0, (a.system.stats[k].value || 1) - 1)),
      ),
    }));
    const cats = Object.fromEntries(keys.map((_, i) => [i, "stat"]));
    const data = {
      name: t(type) + (keys.length ? " · −" + effect.name : ""),
      img: type === "fire" ? "icons/svg/fire.svg" : "icons/svg/downgrade.svg",
      system: { changes },
      duration: keys.length
        ? { units: "seconds", value: 3600, seconds: 3600 }
        : {},
      flags: { [sys]: { siteIce: type, changes: { cats, situational: {} } } },
    };
    await a.createEmbeddedDocuments("ActiveEffect", [data]).catch((err) => {
      console.warn(err);
      u.log.unshift(t("adjudicate") + " · " + t(type));
    });
  }
  if (c.effects.length) {
    const text = c.effects
      .map((e) => t(e.key) + " " + (e.name ?? ""))
      .join(" · ");
    ui.notifications.warn(a.name + " · " + text);
    u.log.unshift(t("adjudicate") + " · " + text);
  }
  await a.update(patch);
  u.rev++;
}
async function ask(q, user) {
  try {
    return await serial(() => handle(q, user));
  } catch (e) {
    if (!/^[a-zA-Z]+$/.test(e.message)) console.error("Site NET", e);
    return { error: t(e.message) || t("invalid") };
  }
}
export async function send(a, op, options = {}) {
  const dest = game.users.activeGM;
  guard(dest, t("noGM"));
  const data = { ...options, actor: a.uuid, scene: canvas.scene?.id, op };
  const result = gm()
    ? await ask(data, game.user)
    : await dest.query(query, data, { timeout: 15000 });
  if (result?.error) throw new Error(result.error);
  return result;
}

// Foundry can emit both combatTurn and combatRound for one transition.
// Resolve network initiative once after the combat update has landed.
async function reconcile(combat, rangeOnly = false) {
  if (!gm()) return;
  const db = dbRead();
  let dirty = false;
  const resolved = [];
  const round = combat?.started ? combat.id + "-" + combat.round : null;
  const current = combat?.combatant?.actor;
  for (const p of db.plans) {
    const run = db.runs[p.id];
    if (!run) continue;
    let daemon = true;
    for (const [key, m] of Object.entries(run.members)) {
      const u = db.players[key],
        a = fromUuidSync(key);
      if (!a) {
        leave(run, key);
        u.site = "";
        u.rev++;
        dirty = true;
        continue;
      }
      const lost = !access(p, a, m.token).ok;
      if (
        !lost &&
        (rangeOnly ||
          !round ||
          m.round === round ||
          !combat.combatants.some((x) => x.actor?.uuid === key))
      )
        continue;
      const prof = computeNeuroportProfile(a),
        ctx = context(a, u, prof, raw(a).netActions ?? prof.netActions);
      ctx.demonTurn = daemon && !lost && !m.defender;
      if (ctx.demonTurn) daemon = false;
      await play(p, run, ctx, { op: lost ? "unsafe" : "round" });
      m.round = round;
      if (ctx.exit) end(db, u, p, ctx);

      await commitActor(a, u, ctx);
      resolved.push([a, u, ctx]);
      dirty = true;
    }
    if (!Object.keys(run.members).length) delete db.runs[p.id];
  }
  if (round && current && !rangeOnly) {
    const a = current,
      old = raw(a),
      mark = round + "-" + combat.combatant.id;
    const u = db.players[a.uuid],
      m = db.runs[u?.site]?.members[a.uuid];
    if (
      a.getFlag(sys, "siteTurn") !== mark &&
      (u || a.getFlag(sys, "netrunning2070"))
    ) {
      const prof = computeNeuroportProfile(a);
      const max = computeEffectiveNetActions({
        interfaceRank: prof.interfaceRank,
        directConnection: !!old.directConnection,
        megadriveCount: prof.megadriveCount,
      });
      const patch = {
        ["flags." + sys + ".siteTurn"]: mark,
        ["flags." + sys + ".netrunning2070.round"]: combat.round,
        ["flags." + sys + ".netrunning2070.netActions"]: Math.max(
          Math.min(2, max),
          max - (m?.slow || 0),
        ),
      };
      for (const name of Object.keys(old.connections ?? {}))
        patch[
          "flags." +
            sys +
            ".netrunning2070.connections." +
            name +
            ".quickhackUsedThisTurn"
        ] = false;
      if (m) {
        newRound(m);
        m.slow = 0;
      }
      if (u) {
        u.rev++;
        dirty = true;
      }
      await a.update(patch);
    }
  }
  if (dirty) await save(db);
  for (const entry of resolved) remember(...entry);
}
// Only sessions actually opened by the director are cleaned up here.
function releaseNpc(combatId, actorKey) {
  if (!gm()) return;
  serial(async () => {
    const db = dbRead();
    let changed = false;
    for (const [site, run] of Object.entries(db.runs)) {
      for (const [key, member] of Object.entries(run.members)) {
        if (
          !member.npcCombat ||
          (combatId && member.npcCombat !== combatId) ||
          (actorKey && actorKey !== key)
        )
          continue;
        if (
          !combatId &&
          !actorKey &&
          game.combats.get(member.npcCombat)?.started
        )
          continue;
        const u = db.players[key];
        leave(run, key);
        if (u) {
          u.site = "";
          u.rev++;
        }
        if (!Object.keys(run.members).length) delete db.runs[site];
        const actor = fromUuidSync(key);
        if (actor) await actor.setFlag(sys, "siteRunning", false);
        changed = true;
      }
    }
    if (changed) await save(db);
  }).catch(console.error);
}
// Update the automated side only. Player ICE, resident ICE and other
// combats retain their own targets and initiative.
export function syncNpcDefense(combat, setting, enabled) {
  return serial(async () => {
    guard(gm(), "activeGM");
    const db = dbRead();
    let changed = false;
    for (const run of Object.values(db.runs)) {
      if (setting === "netGuard") {
        for (const [key, m] of Object.entries(run.members)) {
          if (m.npcCombat !== combat.id || !!m.defender === enabled) continue;
          m.defender = enabled;
          if (enabled)
            for (const g of run.guards)
              if (!g.owner && g.target === key) g.target = "";
          changed = true;
        }
        continue;
      }
      if (setting !== "netIceAI" || enabled) continue;
      const retained = run.guards.filter(
        (g) => !g.owner || run.members[g.owner]?.npcCombat !== combat.id,
      );
      if (retained.length !== run.guards.length) {
        run.guards = retained;
        changed = true;
      }
    }
    if (changed) await save(db);
  });
}
export function registerService(modifiers) {
  mod = modifiers;
  Hooks.once("init", () => {
    CONFIG.queries[query] = (q, { user } = {}) => ask(q, user);
  });
  Hooks.once("ready", () => {
    opening = initialize();
    releaseNpc();
    opening.catch((e) => ui.notifications.error(t(e.message) || e.message));
    game.socket.on(channel, (msg) => {
      if (msg?.type === "siteRefresh") refresh();
    });
    if (gm()) serial(() => reconcile(game.combat, true)).catch(console.error);
  });
  Hooks.on("deleteCombat", (c) => releaseNpc(c.id));
  Hooks.on("deleteCombatant", (c) => {
    if (c.actor) releaseNpc(c.parent.id, c.actor.uuid);
  });
  Hooks.on("updateCombatant", (c) => {
    if (c.actor && c.defeated) releaseNpc(c.parent.id, c.actor.uuid);
  });
  Hooks.on("updateActor", (a) => {
    if (
      a.getFlag(sys, "siteRunning") &&
      (a.system.derivedStats?.hp?.value <= 0 || a.statuses.has("dead"))
    )
      releaseNpc(null, a.uuid);
  });
  Hooks.on("createActiveEffect", (e) => {
    if (e.parent?.documentName === "Actor" && e.statuses.has("dead"))
      releaseNpc(null, e.parent.uuid);
  });
  Hooks.on("targetToken", (user) => {
    if (user === game.user) refresh();
  });
  Hooks.on("userConnected", (user) => {
    if (gm() && user.isGM) opening = initialize();
  });
  Hooks.on("updateCombat", (c, change, options) => {
    if ("round" in change && !c.started) releaseNpc(c.id);
    if ("round" in change || "turn" in change) {
      if (gm() && options.direction !== -1 && options.turnEvents !== false) {
        const id = endedTurn(c.previous, c.current, options.direction);
        const actor = id && c.combatants.get(id)?.actor;
        const mark = c.id + "-" + c.previous?.round + "-" + id;
        serial(async () => {
          if (
            actor &&
            siteFire(actor) &&
            actor.getFlag(sys, "siteFireTick") !== mark
          ) {
            await actor.update({
              ["flags." + sys + ".siteFireTick"]: mark,
              "system.derivedStats.hp.value": Math.max(
                0,
                actor.system.derivedStats.hp.value - 2,
              ),
            });
          }
          await reconcile(c);
        }).catch(console.error);
      }
      refresh();
    }
  });
  for (const h of [
    "createCombat",
    "deleteCombat",
    "canvasReady",
    "userConnected",
    "createToken",
  ])
    Hooks.on(h, refresh);
  for (const h of [
    "moveToken",
    "updateToken",
    "deleteToken",
    "updateWall",
    "deleteWall",
    "createWall",
  ]) {
    Hooks.on(h, (doc, delta) => {
      if (h === "updateToken" && !("x" in delta || "y" in delta)) return;
      if (
        gm() &&
        dbRead().plans.some((p) => p.scene === doc.parent?.id && p.active)
      )
        serial(() => reconcile(null, true)).catch(console.error);
      refresh();
    });
  }
}
