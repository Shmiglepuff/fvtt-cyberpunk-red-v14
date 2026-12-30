import { burn, has } from "../../automation/c93/profiles.js";
import { computeNeuroportProfile } from "../../system/era-2077.js";
import CPRNetrunningDeckApp, {
  registerSiteNet,
} from "../../apps/netrunning/cpr-netrunning-deck.js";
import {
  LOCKOUT_DURATION_SECONDS,
  NET_CONNECTION_STATUS,
} from "../../apps/netrunning/netrunning-engine.js";
import {
  applyQuickhackDirectDamage,
  postNetrunningChatCard,
} from "../../apps/netrunning/netrunning-effects.js";
import {
  findRunnerTokenOnCanvas,
  measureTokenDistanceMeters,
} from "../../apps/netrunning/netrunning-scanner.js";
import {
  broadcastNetrunningFx,
  registerNetrunningSocket,
} from "../../apps/netrunning/netrunning-socket.js";
import { refreshCanvasNetTethers } from "../../apps/netrunning/netrunning-tethers.js";

/**
 * Foundry VTT v14 lifecycle hooks for Cyberpunk 2077 (CEMK) Netrunning:
 *  - Socket registration & PixiJS v8 Tether redraw
 *  - Combat automation: Netrunner NET Action reset (combatStart / combatTurn / combatRound),
 *    Overheat end-of-turn 4 HP direct tick, Sonic Shock >4m per-turn counter reset
 *  - Token movement: auto-sever on exceeding 50m/6m/2m range (Unsafe Jack Out + 60m lockout
 *    + reset breachedIds) + Sonic Shock >4m movement alert
 *  - Actor changes: System Reset wake-up on taking damage (keeps Prone),
 *    disconnect Netrunners when a target dies (`dead` status)
 *  - Chat log sync: mirror `flags[sysId].netrunningLog` messages into open Cyberdeck HUDs
 */

function getSysId() {
  return game?.system?.id || "cyberpunk-red-core";
}

function isActiveGm() {
  return game?.users?.activeGM === game?.user;
}

function escapeHtml(value) {
  if (typeof foundry?.utils?.escapeHTML === "function") {
    return foundry.utils.escapeHTML(String(value ?? ""));
  }
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

async function handleOverheatEndOfTurn(combatant, start = false) {
  const actor = combatant?.actor;
  if (!actor || !isActiveGm()) return;
  const sysId = getSysId();
  const fireEffect = (actor.effects ?? []).find(
    (e) => !e.disabled && e.flags?.[sysId]?.quickhack2077?.isFire,
  );
  if (!fireEffect) return;

  const meta = fireEffect.flags[sysId].quickhack2077;
  const runner = game.actors.get(meta.runnerActorId);
  if ((!!runner && has(runner, 62)) !== start) return;
  const dmg = burn(actor, Number(meta.tickDamage) || 4);
  if (!dmg) return;
  const result = await applyQuickhackDirectDamage(actor, dmg);
  if (!result) return;

  const tokenId = combatant.tokenId || "";
  const runnerActorId =
    fireEffect.flags[sysId].quickhack2077.runnerActorId || "";
  const bodyHtml = `
    <div class="cpr-nd-txt-warn">🔥 <b>Перегрев (Overheat)</b>: в ${start ? "начале" : "конце"} хода цель получает <b>${dmg} урона</b> напрямую в ПЗ (${result.oldHp} → ${result.newHp}, игнор брони).</div>
    <div class="cpr-2077-chat-dmg-row">
      <span>Потушить огонь: Действие (СКА1) в ход цели</span>
      <a class="clickable cpr-2077-chat-btn" data-action="extinguishOverheat" data-actor-id="${escapeHtml(actor.id)}" data-token-id="${escapeHtml(tokenId)}">
        <i class="fa-solid fa-fire-extinguisher" aria-hidden="true"></i> Потушить (СКА1)
      </a>
    </div>
  `;
  await postNetrunningChatCard({
    actor,
    title: `${actor.name} — Перегрев (-${dmg} ПЗ)`,
    status: "warn",
    bodyHtml,
    runnerActorId,
    targetId: tokenId ? `tok:${tokenId}` : "",
  });
}

async function resetSonicShockTurnCounter(combatant) {
  const actor = combatant?.actor;
  if (!actor || !isActiveGm()) return;
  const sysId = getSysId();
  const sonic = (actor.effects ?? []).find(
    (e) => e.flags?.[sysId]?.quickhack2077?.isSonicShock,
  );
  if (sonic) {
    await sonic.update({ [`flags.${sysId}.quickhack2077.movedThisTurn`]: 0 });
  }
}

// Synthetic (unlinked) enemies live on their scene tokens, not in game.actors.
function sceneActors() {
  return new Set(
    (canvas.tokens?.placeables ?? []).map((t) => t.actor).filter(Boolean),
  );
}
async function disconnectRunnersFromDeadTarget(deadActor) {
  if (!isActiveGm() || !deadActor) return;
  const sysId = getSysId();
  const deadTokenIds = new Set(
    (canvas?.tokens?.placeables ?? [])
      .filter((t) => t?.actor?.uuid === deadActor.uuid)
      .map((t) => `tok:${t.id}`),
  );
  if (deadTokenIds.size === 0) return;

  for (const runner of sceneActors()) {
    const raw = runner.getFlag?.(sysId, "netrunning2070");
    if (!raw?.connections) continue;

    const nextConns = foundry.utils.deepClone(raw.connections);
    let mutated = false;
    for (const key of deadTokenIds) {
      const conn = nextConns[key];
      if (
        conn &&
        (conn.status === NET_CONNECTION_STATUS.STEALTH ||
          conn.status === NET_CONNECTION_STATUS.DETECTED)
      ) {
        nextConns[key] = {
          ...conn,
          status: NET_CONNECTION_STATUS.OFFLINE,
          isDirect: false,
          breachedIds: [],
        };
        mutated = true;
      }
    }
    if (mutated) {
      await runner.update({
        [`flags.${sysId}.netrunning2070.connections`]:
          foundry.data.operators.ForcedReplacement.create(nextConns),
      });
      await postNetrunningChatCard({
        actor: runner,
        title: `${runner.name} — Разрыв соединения (${deadActor.name})`,
        status: "info",
        bodyHtml: `<div>Цель погибла — соединение с Нейропортом разорвано.</div>`,
        runnerActorId: runner.id,
      });
    }
  }
}

async function checkConnectionRangesAfterMove() {
  if (!isActiveGm() || !canvas?.ready) return;
  const sysId = getSysId();
  const worldTime = Number(game?.time?.worldTime) || 0;

  for (const actor of sceneActors()) {
    const raw = actor.getFlag?.(sysId, "netrunning2070");
    if (!raw?.connections) continue;

    const runnerToken = findRunnerTokenOnCanvas(actor);
    if (!runnerToken) continue;

    const profile = computeNeuroportProfile(actor);
    const nextConns = foundry.utils.deepClone(raw.connections);
    let mutated = false;

    for (const [key, conn] of Object.entries(nextConns)) {
      if (
        !key.startsWith("tok:") ||
        (conn.status !== NET_CONNECTION_STATUS.STEALTH &&
          conn.status !== NET_CONNECTION_STATUS.DETECTED)
      ) {
        continue;
      }
      const targetToken = canvas.tokens?.get?.(key.slice(4));
      if (!targetToken) continue;
      const dist = measureTokenDistanceMeters(runnerToken, targetToken);
      if (dist === null) continue;

      const limit = conn.isDirect ? 2 : profile.quickhackRange || 50;
      if (dist > limit) {
        nextConns[key] = {
          ...conn,
          status: NET_CONNECTION_STATUS.LOCKED,
          isDirect: false,
          breachedIds: [],
          lockedUntil: worldTime + LOCKOUT_DURATION_SECONDS,
        };
        mutated = true;

        const reason = conn.isDirect
          ? `Прямой кабель разорван (${dist}м > 2м)`
          : `Цель вышла из радиуса сигнала (${dist}м > ${limit}м)`;
        await postNetrunningChatCard({
          actor,
          title: `${actor.name} — Небезопасное отключение (${targetToken.name})`,
          status: "fail",
          bodyHtml: `<div class="cpr-nd-txt-fail">⚠ ${escapeHtml(reason)}. Принудительное отключение — блокировка доступа к цели на 60 минут!</div>`,
          runnerActorId: actor.id,
          targetId: key,
        });
        broadcastNetrunningFx({
          runnerActorId: actor.id,
          targetId: key,
          fxType: "counter",
          payload: { label: "LINK SEVERED!" },
        });
      }
    }

    if (mutated) {
      await actor.update({
        [`flags.${sysId}.netrunning2070.connections`]:
          foundry.data.operators.ForcedReplacement.create(nextConns),
      });
    }
  }
}

async function trackSonicShockMovement(tokenDoc, changes) {
  if (!isActiveGm()) return;
  if (changes.x === undefined && changes.y === undefined) return;
  const actor = tokenDoc?.actor;
  if (!actor) return;
  const sysId = getSysId();
  const sonicEffect = (actor.effects ?? []).find(
    (e) => !e.disabled && e.flags?.[sysId]?.quickhack2077?.isSonicShock,
  );
  if (!sonicEffect) return;

  const gridSize = Number(canvas?.scene?.grid?.size) || 100;
  const gridDist = Number(canvas?.scene?.grid?.distance) || 2;
  const oldX = Number(tokenDoc.x) || 0;
  const oldY = Number(tokenDoc.y) || 0;
  const newX = changes.x !== undefined ? Number(changes.x) : oldX;
  const newY = changes.y !== undefined ? Number(changes.y) : oldY;
  const movedMeters =
    (Math.hypot(newX - oldX, newY - oldY) / gridSize) * gridDist;
  const prevMoved =
    Number(sonicEffect.flags[sysId].quickhack2077.movedThisTurn) || 0;
  const totalMoved = Math.round((prevMoved + movedMeters) * 10) / 10;

  await sonicEffect.update({
    [`flags.${sysId}.quickhack2077.movedThisTurn`]: totalMoved,
  });

  if (totalMoved > 4 && prevMoved <= 4) {
    await postNetrunningChatCard({
      actor,
      title: `${actor.name} — Звуковой Шок (Повреждение Уха)`,
      status: "warn",
      bodyHtml: `<div class="cpr-nd-txt-warn">Цель прошла более 4 м за ход (${totalMoved} м) под эффектом «Звуковой Шок» — в следующий ход она <b>не может двигаться пешком</b>!</div>`,
      runnerActorId: sonicEffect.flags[sysId].quickhack2077.runnerActorId || "",
    });
  }
}

const registerNetrunning2070Hooks = () => {
  registerSiteNet();
  Hooks.once("ready", () => {
    registerNetrunningSocket();
    refreshCanvasNetTethers();
  });

  Hooks.on("canvasReady", () => {
    refreshCanvasNetTethers();
    CPRNetrunningDeckApp.refreshAllOpen();
  });

  Hooks.on("preUpdateToken", (tokenDoc, changes) => {
    trackSonicShockMovement(tokenDoc, changes).catch(() => {});
  });

  Hooks.on("updateToken", () => {
    refreshCanvasNetTethers();
    checkConnectionRangesAfterMove().catch(() => {});
    CPRNetrunningDeckApp.refreshAllOpen();
  });

  Hooks.on("preUpdateActor", (actor, changes, options) => {
    const newHp = foundry.utils.getProperty(
      changes,
      "system.derivedStats.hp.value",
    );
    if (typeof newHp === "number") {
      const prevHp = Number(actor.system?.derivedStats?.hp?.value) || 0;
      if (newHp < prevHp) {
        options.cpr2077HpDropped = true;
      }
    }
  });

  Hooks.on("updateActor", async (actor, _changes, options) => {
    const sysId = getSysId();
    // System Reset wake-up on taking any damage (leaves Prone intact)
    if (options?.cpr2077HpDropped && isActiveGm()) {
      const koEffects = (actor.effects ?? []).filter(
        (e) => e.flags?.[sysId]?.quickhack2077?.isKO,
      );
      if (koEffects.length > 0) {
        const runnerActorId =
          koEffects[0]?.flags?.[sysId]?.quickhack2077?.runnerActorId || "";
        await actor.deleteEmbeddedDocuments(
          "ActiveEffect",
          koEffects.map((e) => e.id),
        );
        await postNetrunningChatCard({
          actor,
          title: `${actor.name} — Сброс Системы прерван`,
          status: "info",
          bodyHtml: `<div>Цель получила урон и <b>пришла в сознание</b> (остаётся в Положении Лёжа).</div>`,
          runnerActorId,
        });
      }
    }
    refreshCanvasNetTethers();
    CPRNetrunningDeckApp.refreshAllOpen();
  });

  Hooks.on("createActiveEffect", async (effect) => {
    if (
      effect?.statuses?.has?.("dead") &&
      effect.parent?.documentName === "Actor"
    ) {
      await disconnectRunnersFromDeadTarget(effect.parent);
    }
    refreshCanvasNetTethers();
    CPRNetrunningDeckApp.refreshAllOpen();
  });

  Hooks.on("deleteActiveEffect", () => CPRNetrunningDeckApp.refreshAllOpen());

  // Mirror Netrunning ChatMessages directly into all matching open Cyberdeck HUD logs
  Hooks.on("createChatMessage", (message) => {
    const sysId = getSysId();
    const logMeta = message?.flags?.[sysId]?.netrunningLog;
    if (!logMeta) return;
    CPRNetrunningDeckApp.ingestChatLog(logMeta);
  });

  Hooks.on("updateCombat", (combat, data) => {
    if (combat.started && ("turn" in data || "round" in data))
      void handleOverheatEndOfTurn(combat.combatant, true);
  });
  for (const hook of ["combatTurn", "combatRound"]) {
    Hooks.on(hook, async (combat) => {
      const prev = combat.combatant;
      if (!prev) return;
      await handleOverheatEndOfTurn(prev);
      await resetSonicShockTurnCounter(prev);
    });
  }
};

export default registerNetrunning2070Hooks;
