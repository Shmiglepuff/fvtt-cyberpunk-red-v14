import {
  CPR_RANGE_DV_ROWS,
  CPR_SKILL_META,
} from "../../gm-console/cpr-adapter-data.js";

// Single-shot profiles. No player-supplied roll expressions or actor UUIDs.
export const guns = {
  ar: { row: 3, skill: "shoulderArms", damage: "5d6", capacity: 25 },
  smg: { row: 1, skill: "handgun", damage: "3d6", capacity: 40 },
  pistol: { row: 0, skill: "handgun", damage: "4d6", capacity: 8, ap: true },
  slug: { row: 2, skill: "shoulderArms", damage: "5d6", capacity: 4 },
  sniper: { row: 4, skill: "shoulderArms", damage: "5d6", capacity: 4 },
};
function requireShot(ok, key) {
  if (!ok) throw new Error(key);
}
export function turretSetup(node) {
  const gun = node.gun ?? "ar";
  requireShot(
    typeof gun === "string" && Object.hasOwn(guns, gun),
    "invalidPlan",
  );
  const capacity = Number(node.capacity ?? guns[gun].capacity);
  const accuracy = Number(node.accuracy ?? 0);
  requireShot(
    Number.isInteger(capacity) &&
      capacity >= 1 &&
      capacity <= 999 &&
      Number.isInteger(accuracy) &&
      Math.abs(accuracy) <= 10,
    "gunConfig",
  );
  return { gun, capacity, accuracy, dodge: node.dodge === true };
}
export function magazine(db, plan, node, round) {
  const config = turretSetup(node);
  const key = plan.scene + "." + node.target;
  const state = db.magazines?.[key];
  const ammo = Math.max(0, config.capacity - (state?.spent ?? 0));
  return { ...config, ammo, used: !!round && state?.round === round };
}
export function fireRound(db, plan, node, round) {
  const info = magazine(db, plan, node, round);
  requireShot(info.ammo > 0, "dry");
  requireShot(!info.used, "unavailable");
  const key = plan.scene + "." + node.target;
  (db.magazines ??= {})[key] = { spent: info.capacity - info.ammo + 1, round };
}
export function skillName(actor, key) {
  const meta = CPR_SKILL_META[key];
  const names = [meta.en, meta.ru, ...meta.aliases].map((s) => s.toLowerCase());
  return (
    actor.itemTypes.skill?.find((i) =>
      names.includes(i.name.trim().toLowerCase()),
    )?.name ?? meta.en
  );
}
export function center(scene, token) {
  return {
    x: (token._source?.x ?? token.x) + (scene.grid.size * token.width) / 2,
    y: (token._source?.y ?? token.y) + (scene.grid.size * token.height) / 2,
  };
}
function intersects(a, b, wall) {
  if (!wall.move || (wall.door && wall.ds === 1)) return false;
  const [x, y, u, v] = wall.c;
  const dx = b.x - a.x,
    dy = b.y - a.y,
    wx = u - x,
    wy = v - y;
  const det = dx * wy - dy * wx;
  if (!det) return false;
  const along = ((x - a.x) * wy - (y - a.y) * wx) / det;
  const cross = ((x - a.x) * dy - (y - a.y) * dx) / det;
  return along > 0 && along < 1 && cross >= 0 && cross <= 1;
}
export function shotLine(scene, node, tokenId) {
  const source = scene.tokens.get(node.target),
    target = scene.tokens.get(tokenId);
  requireShot(source, "missing");
  requireShot(
    target &&
      source !== target &&
      !target.hidden &&
      !target.combatant?.defeated &&
      ["character", "mook"].includes(target.actor?.type) &&
      target.actor.system.derivedStats.hp.value > 0,
    "badTarget",
  );
  const level = source._source?.level;
  if (level && target._source?.level && target._source.level !== level)
    throw Error("blockedShot");
  const from = center(scene, source),
    to = center(scene, target);
  const feet = /^(ft|feet|фут)/i.test(scene.grid.units ?? "");
  const meters =
    Math.hypot(
      (Math.hypot(to.x - from.x, to.y - from.y) * scene.grid.distance) /
        scene.grid.size,
      (source.elevation || 0) - (target.elevation || 0),
    ) * (feet ? 0.3048 : 1);
  const band = [6, 12, 25, 50, 100, 200, 400, 800].findIndex(
    (x) => meters <= x,
  );
  const profile = guns[turretSetup(node).gun];
  const dv = CPR_RANGE_DV_ROWS[profile.row].dvs[band];
  requireShot(Number.isFinite(dv), "beyond");
  requireShot(
    !scene.walls.some((w) => {
      if (level && w.levels?.size && !w.levels.has(level)) return false;
      return intersects(from, to, w);
    }),
    "blockedShot",
  );
  return {
    target,
    profile,
    dv,
    distance: Math.round(meters * 10) / 10,
    from,
    to,
  };
}
export async function rollShot(aim, profile, roll) {
  const attack = await roll("1d10red");
  const defense = aim.evade ? await roll("1d10red") : null;
  const total = Number(attack.total) + aim.base + aim.luck;
  const dv = defense ? aim.defense + Number(defense.total) : aim.dv;
  const rolls = [attack];
  if (defense) rolls.push(defense);
  if (total <= dv) return { total, dv, rolls, hit: false, damage: 0, bonus: 0 };
  const damage = await roll(profile.damage);
  rolls.push(damage);
  const critical =
    damage.dice[0].results.filter((r) => r.active !== false && r.result === 6)
      .length >= 2;
  return {
    total,
    dv,
    rolls,
    hit: true,
    damage: damage.total,
    bonus: critical ? 5 : 0,
  };
}

export async function applyShot(actor, shot, profile) {
  if (!shot.hit) return;
  await actor._applyDamage(
    shot.damage,
    shot.bonus,
    "body",
    profile.ap ? 2 : 1,
    profile.ap ? "armorPiercing" : "basic",
    0,
    0,
    true,
    { damageReductionRole: true, damageReductionAE: true, useShield: true },
  );
}
