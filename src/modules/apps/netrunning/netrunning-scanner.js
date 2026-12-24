import { computeNeuroportProfile } from "../../system/era-2077.js";
import {
  NET_CONNECTION_STATUS,
  buildNeuroportFloors,
  isTargetLockedOut,
} from "./netrunning-engine.js";

/**
 * Live Foundry VTT v14 Scene Scanner for Netrunning 2070s.
 * Reads real tokens on the active scene (measuring distance in meters, checking
 * v14 Line of Sight / Levels visibility, Neuroport & Self-ICE & borrowed Black ICE)
 * and merges them with GM-created virtual targets for theater-of-the-mind duels.
 */

const VALID_TARGET_ACTOR_TYPES = new Set(["character", "mook"]);

/**
 * Locate the Netrunner's active token on the current canvas (preferring controlled
 * token if matching the actor, otherwise first scene token belonging to the actor).
 *
 * @param {Actor} runnerActor
 * @returns {Token|null}
 */
export function findRunnerTokenOnCanvas(runnerActor) {
  const placeables = canvas?.tokens?.placeables ?? [];
  if (!runnerActor || placeables.length === 0) return null;
  const controlled = canvas?.tokens?.controlled ?? [];
  const controlledMatch = controlled.find(
    (t) => t?.actor?.uuid === runnerActor.uuid,
  );
  if (controlledMatch) return controlledMatch;
  return placeables.find((t) => t?.actor?.uuid === runnerActor.uuid) ?? null;
}

/**
 * Measure grid-aware distance in meters between two Foundry v14 tokens.
 *
 * @param {Token} tokenA
 * @param {Token} tokenB
 * @returns {number|null}
 */
export function measureTokenDistanceMeters(tokenA, tokenB) {
  if (!tokenA || !tokenB) return null;
  const p1 = tokenA.document?.getMovementOrigin?.(tokenA.document._source) ??
    tokenA.center ?? { x: tokenA.x ?? 0, y: tokenA.y ?? 0 };
  const p2 = tokenB.document?.getMovementOrigin?.(tokenB.document._source) ??
    tokenB.center ?? { x: tokenB.x ?? 0, y: tokenB.y ?? 0 };

  try {
    if (typeof canvas?.grid?.measurePath === "function") {
      const res = canvas.grid.measurePath([p1, p2]);
      if (Number.isFinite(res?.distance)) {
        return Math.round(res.distance * 10) / 10;
      }
    }
  } catch {
    // Fallback to Euclidean grid conversion below.
  }

  const gridSize = Number(canvas?.scene?.grid?.size) || 100;
  const gridDist = Number(canvas?.scene?.grid?.distance) || 2;
  const px = Math.hypot(p2.x - p1.x, p2.y - p1.y);
  return Math.round((px / gridSize) * gridDist * 10) / 10;
}

/**
 * Test v14 Line of Sight between runner token and target token.
 * Falls back gracefully to `true` when walls/sight backends are unavailable.
 *
 * @param {Token|null} runnerToken
 * @param {Token|null} targetToken
 * @returns {boolean}
 */
export function testTokenLineOfSight(runnerToken, targetToken) {
  if (!runnerToken || !targetToken) return true;
  try {
    const sightBackend = CONFIG?.Canvas?.polygonBackends?.sight;
    if (typeof sightBackend?.testCollision === "function") {
      const origin =
        runnerToken.document?.getMovementOrigin?.(
          runnerToken.document._source,
        ) ?? runnerToken.center;
      const dest =
        targetToken.document?.getMovementOrigin?.(
          targetToken.document._source,
        ) ?? targetToken.center;
      if (origin && dest) {
        const blocked = sightBackend.testCollision(origin, dest, {
          type: "sight",
          mode: "any",
        });
        return !blocked;
      }
    }
  } catch {
    // Fallback to visibility check below.
  }
  try {
    if (typeof canvas?.visibility?.testVisibility === "function") {
      return Boolean(
        canvas.visibility.testVisibility(targetToken.center, {
          object: targetToken,
        }),
      );
    }
  } catch {
    // Ignore when canvas visibility is not initialized.
  }
  return true;
}

/**
 * Extract active 2077 quickhack effects currently attached to an actor.
 *
 * @param {Actor} actor
 * @param {string} sysId
 * @returns {Array<{ id: string, effectId: string, label: string, remaining: string, isFire?: boolean, isKO?: boolean }>}
 */
export function readActorQuickhackEffects(actor, sysId) {
  const results = [];
  for (const eff of actor?.effects ?? []) {
    if (eff.disabled) continue;
    const qhFlag = eff.flags?.[sysId]?.quickhack2077;
    if (!qhFlag) continue;
    results.push({
      id: qhFlag.id || "effect",
      effectId: eff.id,
      label: eff.name || qhFlag.label || qhFlag.id,
      remaining: eff.duration?.label || "",
      isFire: Boolean(qhFlag.isFire),
      isKO: Boolean(qhFlag.isKO),
    });
  }
  return results;
}

/**
 * Scan active scene tokens and merge with persisted connection records & GM
 * virtual targets into unified target snapshots for the Netrunning Deck.
 *
 * @param {{
 *   runnerActor: Actor,
 *   runnerProfile: object,
 *   persistedConnections: Record<string, object>,
 *   virtualTargets: Array<object>,
 *   worldTime: number,
 *   sysId: string,
 *   isGM: boolean,
 * }} params
 * @returns {Array<object>}
 */
export function buildScannedTargets({
  runnerActor,
  runnerProfile,
  persistedConnections = {},
  virtualTargets = [],
  worldTime = 0,
  sysId = "cyberpunk-red-core",
  isGM = false,
}) {
  const runnerToken = findRunnerTokenOnCanvas(runnerActor);
  const maxRange = runnerProfile.quickhackRange || 50;
  const targets = [];
  const placeables = canvas?.tokens?.placeables ?? [];

  for (const token of placeables) {
    const actor = token?.actor;
    if (!actor) continue;
    if (actor.uuid === runnerActor.uuid) continue;
    if (!VALID_TARGET_ACTOR_TYPES.has(actor.type)) continue;
    if (token.document?.hidden && !isGM) continue;

    const dist = runnerToken
      ? measureTokenDistanceMeters(runnerToken, token)
      : null;
    const hasLoS = runnerToken
      ? testTokenLineOfSight(runnerToken, token)
      : true;

    const tProfile = computeNeuroportProfile(actor);
    const explicitNoNp = Boolean(actor.flags?.[sysId]?.noNeuroport2077);
    // In 2077 era, generic mooks are assumed to have a standard Gen-3 Neuroport
    // unless explicitly flagged `noNeuroport2077: true`. Characters check real cyberware.
    const hasNeuroport = explicitNoNp
      ? false
      : actor.type === "mook"
        ? true
        : tProfile.hasNeuroport;

    const targetKey = `tok:${token.id}`;
    const conn = persistedConnections[targetKey] ?? {};

    // Filter out tokens far outside range unless currently connected or GM view
    const inRange = dist === null || dist <= maxRange;
    const isConnected =
      conn.status === NET_CONNECTION_STATUS.STEALTH ||
      conn.status === NET_CONNECTION_STATUS.DETECTED;
    if (!inRange && !isConnected && !isGM) continue;

    let status = conn.status || NET_CONNECTION_STATUS.OFFLINE;
    if (
      status === NET_CONNECTION_STATUS.LOCKED &&
      !isTargetLockedOut(conn.lockedUntil, worldTime)
    ) {
      status = NET_CONNECTION_STATUS.OFFLINE;
    }

    const hpVal = Number(actor.system?.derivedStats?.hp?.value) || 0;
    const hpMax = Math.max(
      1,
      Number(actor.system?.derivedStats?.hp?.max) || 35,
    );
    const breachedIds = Array.isArray(conn.breachedIds) ? conn.breachedIds : [];
    const preset =
      conn.preset ||
      (tProfile.selfIceCount === 2 && tProfile.hasBlackIce
        ? "ice2_deck"
        : tProfile.selfIceCount === 1 && tProfile.hasBlackIce
          ? "ice1_deck"
          : "custom");

    const floors = buildNeuroportFloors({
      intraIceCount: tProfile.selfIceCount,
      hasBlackIce: tProfile.hasBlackIce,
      blackIceList: tProfile.equippedBlackIce,
      preset,
      breachedIds,
    });

    const actorEffects = readActorQuickhackEffects(actor, sysId);
    const localEffects = Array.isArray(conn.effects) ? conn.effects : [];
    const mergedEffects = actorEffects.length > 0 ? actorEffects : localEffects;

    const isUnconscious =
      actor.statuses?.has?.("unconscious") || mergedEffects.some((e) => e.isKO);

    targets.push({
      id: targetKey,
      tokenId: token.id,
      actorId: actor.id,
      actorUuid: actor.uuid,
      name: token.name || actor.name,
      role:
        tProfile.interfaceRank > 0
          ? "netrunner"
          : actor.type === "mook"
            ? "gonk"
            : "corpo",
      isVirtual: false,
      hasNeuroport,
      isNetrunner: tProfile.interfaceRank > 0,
      isUnconscious,
      shardSlotCovered: Boolean(actor.flags?.[sysId]?.shardSlotCovered),
      distanceMeters: dist,
      inRange,
      canDirectLink: dist === null || dist <= 2,
      hasLoS,
      hp: hpVal,
      maxHp: hpMax,
      will: tProfile.willValue || 5,
      conc: tProfile.concentrationLevel || 0,
      intraIce: tProfile.selfIceCount,
      blackIce: tProfile.hasBlackIce,
      blackIceList: tProfile.equippedBlackIce,
      preset,
      status,
      isDirectConnection: Boolean(isConnected && conn.isDirect),
      lockedUntil: conn.lockedUntil || null,
      quickhackUsedThisTurn: Boolean(conn.quickhackUsedThisTurn),
      holophoneHijacked: Boolean(conn.holophoneHijacked),
      virusPlanted: Boolean(conn.virusPlanted),
      floors,
      effects: mergedEffects,
    });
  }

  // Merge GM virtual targets (for theater-of-the-mind or preset duels)
  for (const vt of virtualTargets) {
    if (!vt?.id) continue;
    const conn = persistedConnections[vt.id] ?? {};
    let status = conn.status || vt.status || NET_CONNECTION_STATUS.OFFLINE;
    if (
      status === NET_CONNECTION_STATUS.LOCKED &&
      !isTargetLockedOut(conn.lockedUntil, worldTime)
    ) {
      status = NET_CONNECTION_STATUS.OFFLINE;
    }
    const breachedIds = Array.isArray(conn.breachedIds) ? conn.breachedIds : [];
    const floors = buildNeuroportFloors({
      intraIceCount: vt.intraIce ?? 0,
      hasBlackIce: Boolean(vt.blackIce),
      preset: vt.preset || "custom",
      breachedIds,
    });
    targets.push({
      id: vt.id,
      tokenId: null,
      actorId: null,
      actorUuid: null,
      name: vt.name || "Target",
      role: vt.role || "corpo",
      isVirtual: true,
      hasNeuroport: true,
      isNetrunner: vt.role === "netrunner",
      isUnconscious: Boolean(
        (conn.effects ?? vt.effects ?? []).some((e) => e.isKO),
      ),
      shardSlotCovered: Boolean(vt.shardSlotCovered),
      distanceMeters: null,
      inRange: true,
      canDirectLink: true,
      hasLoS: true,
      hp: Number(conn.virtualHp ?? vt.hp ?? 35),
      maxHp: Math.max(1, Number(vt.maxHp ?? vt.hp ?? 35)),
      will: Number(vt.will ?? 6),
      conc: Number(vt.conc ?? 2),
      intraIce: Math.max(0, Math.min(3, Number(vt.intraIce ?? 0))),
      blackIce: Boolean(vt.blackIce),
      blackIceList: vt.blackIce
        ? [
            {
              id: "bi_hellhound",
              name: "Адская Гончая",
              atk: 6,
              damage: "2d6",
            },
          ]
        : [],
      preset: vt.preset || "custom",
      status,
      isDirectConnection: Boolean(
        (status === NET_CONNECTION_STATUS.STEALTH ||
          status === NET_CONNECTION_STATUS.DETECTED) &&
        conn.isDirect,
      ),
      lockedUntil: conn.lockedUntil || null,
      quickhackUsedThisTurn: Boolean(conn.quickhackUsedThisTurn),
      holophoneHijacked: Boolean(conn.holophoneHijacked),
      virusPlanted: Boolean(conn.virusPlanted),
      floors,
      effects: Array.isArray(conn.effects)
        ? conn.effects
        : Array.isArray(vt.effects)
          ? vt.effects
          : [],
    });
  }

  return targets;
}
