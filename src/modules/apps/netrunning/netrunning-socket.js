import LOGGER from "../../utils/cpr-logger.js";
import {
  applyQuickhackDirectDamage,
  applyQuickhackToTargetActor,
  postNetrunningChatCard,
  promptTargetItemSelection,
  resolveTargetActorDoc,
} from "./netrunning-effects.js";

/**
 * Multiplayer Socket Bridge for Netrunning 2070s (`system.cyberpunk-red-core`).
 * - Allows Netrunner players to request GM-authorized mutations on hostile
 *   targets (ActiveEffect V2 creation, direct Synapse Burnout damage, Short
 *   Circuit GM prompt, Shard Ejection).
 * - Broadcasts synchronized 2D Duel FX & WebAudio cues (breach shatter,
 *   quickhack hit, GM Eject counter-wave, Black ICE attack) to all open
 *   Cyberdeck windows owned by the Netrunner and GM.
 */

let socketRegistered = false;
const fxListeners = new Set();

function getSocketName() {
  return `system.${game?.system?.id || "cyberpunk-red-core"}`;
}

export function subscribeNetrunningFx(handler) {
  fxListeners.add(handler);
  return () => fxListeners.delete(handler);
}

export function emitNetrunningSocket(payload) {
  try {
    game?.socket?.emit?.(getSocketName(), {
      namespace: "netrunning2070",
      senderId: game?.user?.id || "",
      ...payload,
    });
  } catch (err) {
    LOGGER.warn("Netrunning socket emit failed:", err);
  }
}

export function broadcastNetrunningFx({
  runnerActorId,
  targetId,
  fxType,
  payload = {},
}) {
  const msg = {
    op: "playFx",
    runnerActorId,
    targetId,
    fxType,
    payload,
  };
  for (const fn of fxListeners) {
    try {
      fn(msg);
    } catch {
      // Ignore individual window listener errors.
    }
  }
  emitNetrunningSocket(msg);
}

/**
 * Request applying a Quickhack effect/damage onto a target Actor.
 * Runs locally when the current user owns `targetActor` (e.g. GM), otherwise
 * delegates via socket to the single active GM.
 *
 * @param {object} request
 */
export async function dispatchQuickhackMutation(request) {
  const targetActor = resolveTargetActorDoc(request);
  if (targetActor?.isOwner) {
    return applyQuickhackToTargetActor({
      ...request,
      targetActor,
    });
  }
  emitNetrunningSocket({
    op: "applyQuickhack",
    ...request,
  });
  return { delegatedToGm: true };
}

/**
 * Request applying direct Black ICE damage onto the Netrunner (GM -> actor).
 *
 * @param {{ runnerActorUuid: string, damage: number }} request
 */
export async function dispatchBlackIceDamage({ runnerActorUuid, damage }) {
  const runnerActor = resolveTargetActorDoc({ actorUuid: runnerActorUuid });
  if (runnerActor?.isOwner) {
    return applyQuickhackDirectDamage(runnerActor, damage);
  }
  emitNetrunningSocket({
    op: "blackIceDamage",
    runnerActorUuid,
    damage,
  });
  return { delegatedToGm: true };
}

/**
 * Update a Netrunner's persisted connection flag from GM (e.g. when GM ejects
 * the Netrunner or clears a 60-minute lockout).
 *
 * @param {{ runnerActorId: string, patch: object }} request
 */
export async function dispatchRunnerStatePatch({ runnerActorId, patch }) {
  const sysId = game?.system?.id || "cyberpunk-red-core";
  const runner = game?.actors?.get?.(runnerActorId);
  if (runner?.isOwner) {
    const current = runner.getFlag(sysId, "netrunning2070") ?? {};
    const merged = foundry.utils.mergeObject(
      foundry.utils.deepClone(current),
      patch,
      { inplace: false },
    );
    await runner.update({
      [`flags.${sysId}.==netrunning2070`]: merged,
    });
    return;
  }
  emitNetrunningSocket({
    op: "patchRunnerState",
    runnerActorId,
    patch,
  });
}

/**
 * Register the global socket listener once on Foundry `ready`.
 */
export function registerNetrunningSocket() {
  if (socketRegistered || !game?.socket) return;
  socketRegistered = true;

  game.socket.on(getSocketName(), async (data) => {
    if (!data || data.namespace !== "netrunning2070") return;
    if (data.senderId && data.senderId === game?.user?.id) return;

    const isActiveGm = game?.users?.activeGM === game?.user;

    switch (data.op) {
      case "playFx": {
        for (const fn of fxListeners) {
          try {
            fn(data);
          } catch {
            // Ignore listener errors.
          }
        }
        break;
      }

      case "applyQuickhack": {
        if (!isActiveGm) return;
        const targetActor = resolveTargetActorDoc(data);
        if (!targetActor) return;
        let { selectedCyberwareIds, selectedCyberwareNames, limbKind } = data;
        let gmPickedShortCircuit = false;
        if (
          data.quickhackId === "shortCircuit" &&
          (!selectedCyberwareIds || selectedCyberwareIds.length === 0)
        ) {
          const picked = await promptTargetItemSelection({
            mode: "shortCircuit",
            targetActor,
          });
          selectedCyberwareIds = picked?.ids ?? [];
          selectedCyberwareNames = picked?.names ?? [];
          gmPickedShortCircuit = selectedCyberwareNames.length > 0;
        }
        await applyQuickhackToTargetActor({
          targetActor,
          quickhackId: data.quickhackId,
          runnerActorId: data.runnerActorId,
          extraValue: data.extraValue,
          selectedCyberwareIds,
          selectedCyberwareNames,
          limbKind,
          shardId: data.shardId,
        });
        if (gmPickedShortCircuit) {
          const safeNames = selectedCyberwareNames
            .map((n) => foundry.utils.escapeHTML(String(n)))
            .join(", ");
          await postNetrunningChatCard({
            actor: targetActor,
            title: `${targetActor.name} — Short Circuit (GM Selection)`,
            status: "warn",
            bodyHtml: `<div>⚡ Отключены импланты на 20 раундов: <b>${safeNames}</b></div>`,
            runnerActorId: data.runnerActorId,
            targetId: data.tokenId ? `tok:${data.tokenId}` : "",
          });
        }
        break;
      }

      case "blackIceDamage": {
        if (!isActiveGm) return;
        const runnerActor = resolveTargetActorDoc({
          actorUuid: data.runnerActorUuid,
        });
        if (!runnerActor) return;
        await applyQuickhackDirectDamage(runnerActor, data.damage);
        break;
      }

      case "patchRunnerState": {
        if (!isActiveGm) return;
        await dispatchRunnerStatePatch({
          runnerActorId: data.runnerActorId,
          patch: data.patch,
        });
        break;
      }

      default:
        break;
    }
  });
}
