import { state as actionState } from "../automation/rules.js";
import { careOptions, installed } from "./npc-care.js";
import { getTrackedArmorMetrics } from "../actor/blocks/actor-armor-queries.js";
import {
  barriers,
  conditions,
  difficultyLevel,
  electronics,
  jammed,
  senses,
  smokePenalty,
  smokeZones,
} from "./npc-field.js";
import { fits, crosses } from "./npc-doctrine.js";
import { label as t } from "./npc-labels.js";
import { SYSTEM_ID as sys } from "../gm-console/core/util.js";
import { skillName } from "../apps/netrunning/site-turret.js";
import { fireOptions, settings } from "./npc-squad.js";
import { rows, opponent } from "./npc-planner.js";

const stopped = [
  "dead",
  "unconscious",
  "incapacitated",
  "asleep",
  "stunned",
  "paralyzed",
  "stun",
  "sleep",
];
const human = (a) => ["character", "mook"].includes(a?.type);
export function party(a) {
  return (
    a?.hasPlayerOwner || game.settings.get(sys, "nexusParty")?.includes(a?.id)
  );
}
export function eligible(c) {
  return (
    c?.token && human(c.actor) && !party(c.actor) && c.token.disposition !== 1
  );
}
export function roleOf(c) {
  return (
    c?.getFlag(sys, "npcRole") ?? c?.token?.getFlag(sys, "npcRole") ?? "manual"
  );
}
export function available(c) {
  const a = c?.actor;
  return !!(
    c?.token?.object &&
    human(a) &&
    !c.hidden &&
    !c.token.hidden &&
    !c.isDefeated &&
    !c.defeated &&
    a.system.derivedStats.hp.value > 0 &&
    !stopped.some((k) => a.statuses.has(k))
  );
}
function supported(ammo, launcher = false, options) {
  if (launcher)
    return ammo.system.variety === "grenade" && fits(ammo.system.type, options);
  return (
    !/shell|grenade|rocket/i.test(ammo.system.variety) &&
    ["basic", "armorPiercing"].includes(ammo.system.type)
  );
}
export function magazineFor(item, options) {
  const launcher = item.system.weaponType === "grenadeLauncher";
  const loaded = item.getInstalledItems("ammo")[0];
  if (loaded)
    return loaded.system.amount > 0 && supported(loaded, launcher, options)
      ? loaded
      : null;
  return item.actor.itemTypes.ammo?.find(
    (a) =>
      a.system.amount > 0 &&
      item.system.ammoVariety.includes(a.system.variety) &&
      supported(a, launcher, options) &&
      !a.system.isInstalled &&
      item.canInstallItems([a]),
  );
}
export function weaponList(actor, options) {
  const result = [];
  for (const item of [
    ...(actor.itemTypes.weapon ?? []),
    ...(actor.itemTypes.cyberware ?? []),
  ]) {
    if (jammed(item)) continue;
    const s = item.system;
    if (
      item.type === "weapon"
        ? s.equipped !== "equipped"
        : !options?.implants ||
          !s.isWeapon ||
          !installed(item) ||
          !s.damage ||
          !s.weaponSkill
    )
      continue;
    if (!s.damage || typeof item.getWeaponDamage !== "function") continue;
    const launcher =
      options?.grenade && s.weaponType === "grenadeLauncher" && s.isRanged;
    const row = launcher ? 6 : s.isRanged ? rows[s.weaponType] : -1;
    if (!Number.isInteger(row)) continue;
    const ammo = row >= 0 ? item.getInstalledItems("ammo")[0] : null;
    if (ammo && !supported(ammo, launcher, options)) continue;
    if (launcher && s.magazine?.value > 0 && !item.getFlag(sys, "npcJam"))
      continue; // Loaded launchers are area attacks only.
    let service = null;
    if (item.getFlag(sys, "npcJam")) service = "unjam";
    else if (row >= 0 && !(s.magazine?.value > 0)) {
      if (item.getMagazineSpace() <= 0 || !magazineFor(item, options)) continue;
      service = "reload";
    }
    const stat = row < 0 ? "dex" : "ref";
    const base =
      actor.getStat(stat) +
      actor.getSkillLevel(s.weaponSkill) +
      Number(s.attackmod || 0) +
      actor.getArmorPenaltyMods(stat) +
      actor.getWoundStateMods();
    const power = parseInt(item.getWeaponDamage(), 10) || 1;
    const shots = Math.min(
      Math.max(1, Number(s.rof) || 1),
      row < 0 ? 2 : s.magazine.value,
      2,
    );
    result.push({
      id: item.id,
      name: item.name,
      row,
      base,
      power,
      shots,
      service,
      ...fireOptions(row, s.magazine?.value, s.fireModes),
      rounds: s.magazine?.value,
      autoBase:
        row < 0
          ? 0
          : base -
            actor.getSkillLevel(s.weaponSkill) +
            actor.getSkillLevel(skillName(actor, "autofire")),
    });
  }
  if (!result.some((w) => w.row < 0)) {
    const body = actor.getStat("body");
    const arm = actor.itemTypes.cyberware?.some(
      (i) =>
        i.system.type === "cyberArm" &&
        !jammed(i) &&
        i.system.isInstalled &&
        i.system.isFoundational,
    );
    const power = body <= 4 && !arm ? 1 : body <= 6 ? 2 : body <= 10 ? 3 : 4;
    result.push({
      id: "unarmed",
      name: t("unarmed"),
      row: -1,
      power,
      shots: 2,
      base:
        actor.getStat("dex") +
        actor.getSkillLevel(skillName(actor, "brawling")) +
        actor.getArmorPenaltyMods("dex") +
        actor.getWoundStateMods(),
    });
  }
  return result;
}

export function grenades(actor, options) {
  const result = [];
  const ap = (a) =>
    a?.system.variety === "grenade" && fits(a.system.type, options);
  const payload = (item, launcher, stat, key) => ({
    id: item.id,
    name: item.name,
    row: 6,
    launcher,
    kind: launcher
      ? item.getInstalledItems("ammo")[0].system.type
      : item.system.type,
    shots: 1,
    base:
      actor.getStat(stat) +
      actor.getSkillLevel(key) +
      actor.getArmorPenaltyMods(stat) +
      actor.getWoundStateMods() +
      Number(item.system.attackmod ?? 0),
  });
  for (const a of actor.itemTypes.ammo ?? []) {
    if (
      ap(a) &&
      !a.system.isInstalled &&
      a.system.amount > 0 &&
      !result.some((r) => r.kind === a.system.type)
    ) {
      result.push(payload(a, false, "dex", skillName(actor, "athletics")));
    }
  }
  for (const w of [
    ...(actor.itemTypes.weapon ?? []),
    ...(options.implants ? (actor.itemTypes.cyberware ?? []) : []),
  ]) {
    if (
      !jammed(w) &&
      w.system.weaponType === "grenadeLauncher" &&
      (w.type === "cyberware"
        ? w.system.isWeapon && installed(w)
        : w.system.equipped === "equipped") &&
      w.system.isRanged &&
      w.system.magazine.value > 0 &&
      !w.getFlag(sys, "npcJam") &&
      ap(w.getInstalledItems("ammo")[0])
    ) {
      result.push(payload(w, true, "ref", w.system.weaponSkill));
    }
  }
  return result;
}
export function config(combat) {
  return settings(combat.getFlag(sys, "npcOptions"));
}
const position = (t) => ({ x: t._source.x, y: t._source.y });
const level = (t) => t._source.level;
const dead = (t) => t.actor?.statuses.has("dead");
export function battlefield(c) {
  const token = c.token;
  const { grid, dimensions } = canvas,
    scene = canvas.scene;
  const scale =
    (grid.distance * (/^(ft|feet|фут)/i.test(grid.units ?? "") ? 0.3048 : 1)) /
    grid.size;
  const start = position(token);
  const origin = token.getMovementOrigin(token._source);
  const offset = { x: origin.x - start.x, y: origin.y - start.y };
  const top = (p) => ({
    x: Math.round(p.x - offset.x),
    y: Math.round(p.y - offset.y),
  });
  const meters = (a, b) =>
    Math.hypot(
      (a.x - b.x) * scale,
      (a.y - b.y) * scale,
      ((a.elevation ?? origin.elevation) - (b.elevation ?? origin.elevation)) *
        scale *
        grid.size,
    );
  const clear = (a, b) =>
    !["move", "sight"].some((type) =>
      token.object.checkCollision(b, { origin: a, type, mode: "any" }),
    );
  const bounds = dimensions.sceneRect;
  const width = token.width * grid.size,
    height = token.height * grid.size;
  const busy = scene.tokens
    .filter(
      (t) =>
        t !== token &&
        !dead(t) &&
        level(t) === level(token) &&
        Math.abs(t.elevation - token.elevation) * grid.size * scale < 2,
    )
    .map((t) => ({
      ...position(t),
      width: t.width * grid.size,
      height: t.height * grid.size,
    }));
  const freeAt = (p) => {
    const { x, y } = top(p);
    return (
      x >= bounds.x &&
      y >= bounds.y &&
      x + width <= bounds.right &&
      y + height <= bounds.bottom &&
      !busy.some(
        (r) =>
          x < r.x + r.width &&
          x + width > r.x &&
          y < r.y + r.height &&
          y + height > r.y,
      )
    );
  };
  const offsets = new Map();
  const wall = (a, b) =>
    token.object.checkCollision(b, { origin: a, type: "move", mode: "any" });
  const free = (a, b) => {
    if (!freeAt(b) || wall(a, b)) return false;
    if ((!grid.type || grid.isSquare) && a.x !== b.x && a.y !== b.y) {
      for (const mid of [
        { x: a.x, y: b.y },
        { x: b.x, y: a.y },
      ])
        if (!freeAt(mid) || wall(a, mid) || wall(mid, b)) return false;
    }
    return true;
  };
  const stride = Math.max(1, Math.round(1 / scale));
  const neighbors = (p) => {
    if (!grid.type)
      return [
        [0, 1],
        [1, 0],
        [0, -1],
        [-1, 0],
        [1, 1],
        [-1, 1],
        [1, -1],
        [-1, -1],
      ].map(([x, y]) => ({ x: p.x + x * stride, y: p.y + y * stride }));
    const a = grid.getOffset({ x: p.x, y: p.y });
    const index = grid.isSquare ? 0 : (a.i % 2) * 2 + (a.j % 2);
    if (!offsets.has(index)) {
      const o = grid.getTopLeftPoint(a);
      offsets.set(
        index,
        grid
          .getAdjacentOffsets(a)
          .map((k) => grid.getTopLeftPoint(k))
          .map((v) => ({ x: v.x - o.x, y: v.y - o.y })),
      );
    }
    return offsets.get(index).map((d) => ({ x: p.x + d.x, y: p.y + d.y }));
  };
  const sightCache = new Map();
  const sight = (a, b) => {
    const key = [a.x, a.y, b.x, b.y, b.elevation].join("/");
    if (!sightCache.has(key)) sightCache.set(key, clear(a, b));
    return sightCache.get(key);
  };
  const board = {
    free,
    top,
    neighbors,
    clear: sight,
    distance: meters,
    step: grid.type ? () => grid.size * scale : meters,
  };
  const options = config(c.parent);
  const clouds = smokeZones(c.parent).filter((z) => z.level === level(token));
  board.difficulty = difficultyLevel();
  board.walls =
    options.enabled && options.breach ? barriers().filter((w) => w.hp > 0) : [];
  const unit = (x) => {
    const actor = x.actor,
      t = x.token,
      hp = actor.system.derivedStats.hp;
    return {
      id: x.id,
      p: t.getMovementOrigin(t._source),
      hp: hp.value,
      ...(options.enabled || clouds.length
        ? (() => {
            const vision = senses(actor),
              pt = t.getMovementOrigin(t._source);
            return {
              electronics: options.emp ? electronics(actor).length : 0,
              optics: vision.optics,
              flashSafe:
                (vision.eye && vision.ear) ||
                conditions(actor, "flashbang").length > 0,
              inSmoke: clouds.some((z) => crosses(pt, pt, z)),
            };
          })()
        : {}),
      sp: Math.max(
        0,
        ...actor
          .getEquippedArmors("body")
          .map((item) => getTrackedArmorMetrics(item, "body").value),
      ),
      max: Math.max(1, hp.max),
      level: level(t),
      team:
        party(actor) || t.disposition === 1
          ? 1
          : t.disposition === -1 || roleOf(x) !== "manual"
            ? -1
            : 0,
      evade:
        actor.getStat("dex") + actor.getSkillLevel(skillName(actor, "evasion")),
      threat: Math.max(
        1,
        ...actor.itemTypes.weapon
          .filter((w) => w.system.equipped === "equipped")
          .map((w) => parseInt(w.system.damage, 10) || 1),
      ),
    };
  };
  const self = unit(c),
    a = c.actor,
    s = a.system.derivedStats;
  self.team = -1;
  const penalty = a.getArmorPenaltyMods("move");
  const six = actionState(a);
  const rooted =
    six.ko ||
    six.prone ||
    six.skipMove ||
    (six.hold && !six.hold.lead) ||
    ["prone", "restrained", "grappled", "immobilized"].some((k) =>
      a.statuses.has(k),
    );
  self.walk = rooted ? 0 : Math.max(0, s.walk.value + 2 * penalty);
  self.run = rooted ? 0 : Math.max(0, s.run.value + 4 * penalty);
  if (c.getFlag(sys, "earLock") === c.parent.round) self.walk = self.run = 0;
  const targets = c.parent.combatants
    .filter(
      (x) =>
        available(x) &&
        x.token.parent.id === scene.id &&
        x.actor.uuid !== c.actor.uuid,
    )
    .map(unit)
    .filter((x) => opponent(self, x));
  board.scale = scale;
  board.snap = (p) => (grid.type ? grid.getCenterPoint(grid.getOffset(p)) : p);
  board.smoke = (p, q) => smokePenalty(clouds, p, q, self.level, self.optics);
  if (options.enabled) {
    const pin = c.getFlag(sys, "npcSuppression");
    if (options.escape && pin?.round === c.parent.round) {
      const shooter = c.parent.combatants.get(pin.source);
      if (available(shooter) && level(shooter.token) === self.level)
        self.pinned = shooter.token.getMovementOrigin(shooter.token._source);
    }
    const patients = options.firstAid
      ? c.parent.turns.filter(
          (x) =>
            x !== c &&
            eligible(x) &&
            roleOf(x) !== "manual" &&
            x.actor.uuid !== c.actor.uuid &&
            x.token.parent.id === scene.id &&
            level(x.token) === level(token) &&
            x.token.object &&
            !x.hidden &&
            !x.token.hidden &&
            !x.defeated &&
            !x.isDefeated &&
            !dead(x.token),
        )
      : [];
    board.care = careOptions(c, patients, options);
    const members = c.parent.turns.filter(
      (x) =>
        eligible(x) &&
        available(x) &&
        roleOf(x) !== "manual" &&
        Number.isFinite(x.initiative) &&
        x.token.parent.id === scene.id &&
        level(x.token) === level(token),
    );
    const allies = members
      .filter((x) => x !== c)
      .map((x) => {
        const order = x.getFlag(sys, "npcOrder");
        return {
          id: x.id,
          p: x.token.getMovementOrigin(x.token._source),
          role: roleOf(x),
          hurt:
            x.actor.system.derivedStats.hp.value <
            x.actor.system.derivedStats.hp.max / 2,
          order: order?.round === c.parent.round ? order : null,
          ranged: weaponList(x.actor, options).some(
            (w) => w.row >= 0 && !w.service,
          ),
        };
      });
    const foes = new Set(
      targets.map((x) => c.parent.combatants.get(x.id).token.id),
    );
    const others = scene.tokens
      .filter(
        (t) =>
          t !== token &&
          !foes.has(t.id) &&
          t.actor &&
          !dead(t) &&
          level(t) === level(token),
      )
      .map((t) => ({ p: t.getMovementOrigin(t._source) }));
    board.squad = {
      options,
      others,
      allies,
      lead: members[0] === c,
      grenades: options.grenade ? grenades(a, options) : [],
    };
  }
  return { board, self, targets };
}
