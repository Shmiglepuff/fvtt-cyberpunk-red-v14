import {
  NET_CONNECTION_STATUS,
  canAccessNetrunningDeck,
} from "./netrunning-engine.js";
import { findRunnerTokenOnCanvas } from "./netrunning-scanner.js";

/**
 * Tactical PIXI Tether Overlay on the Foundry VTT v14 Canvas.
 * Renders neon neural-link lines between connected Netrunners and their active
 * target tokens (Cyan = Stealth, Red = Detected, Amber = Direct Personal Link <= 2m).
 * Supports both Foundry v14 / PixiJS v8 Graphics API (`.stroke()` / `.circle().fill()`)
 * and PixiJS v7 fallback (`.lineStyle()` / `.beginFill()`).
 * Visible strictly to the owning Netrunner and the GM.
 */

const TETHER_CONTAINER_NAME = "cprNetrunning2070Tethers";

const TETHER_COLORS = Object.freeze({
  stealth: 0x00e5ff,
  detected: 0xff1a35,
  direct: 0xffb800,
});

function getPixiGraphics() {
  return globalThis.PIXI?.Graphics ?? null;
}

function getPixiContainer() {
  return globalThis.PIXI?.Container ?? null;
}

function getHostLayer() {
  return canvas?.interface ?? canvas?.tokens ?? canvas?.stage ?? null;
}

function ensureTetherContainer() {
  const host = getHostLayer();
  const ContainerClass = getPixiContainer();
  if (!host || !ContainerClass) return null;

  let container = host.children?.find((c) => c?.name === TETHER_CONTAINER_NAME);
  if (!container) {
    container = new ContainerClass();
    container.name = TETHER_CONTAINER_NAME;
    container.eventMode = "none";
    container.zIndex = 250;
    host.addChild(container);
  }
  return container;
}

function traceDashedLine(g, x1, y1, x2, y2, dashLen = 12, gapLen = 8) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const dist = Math.hypot(dx, dy);
  if (dist < 1) return;
  const ux = dx / dist;
  const uy = dy / dist;
  let pos = 0;
  while (pos < dist) {
    const end = Math.min(dist, pos + dashLen);
    g.moveTo(x1 + ux * pos, y1 + uy * pos);
    g.lineTo(x1 + ux * end, y1 + uy * end);
    pos += dashLen + gapLen;
  }
}

function drawTetherBeam(g, p1, p2, { color, isDirect, isStealth }) {
  const isPixiV8 =
    typeof g.stroke === "function" && typeof g.circle === "function";

  if (isPixiV8) {
    // PixiJS v8 (Foundry VTT v14 native)
    g.moveTo(p1.x, p1.y);
    g.lineTo(p2.x, p2.y);
    g.stroke({ width: 6, color, alpha: 0.22 });

    if (isStealth && !isDirect) {
      traceDashedLine(g, p1.x, p1.y, p2.x, p2.y);
    } else {
      g.moveTo(p1.x, p1.y);
      g.lineTo(p2.x, p2.y);
    }
    g.stroke({ width: isDirect ? 3 : 2, color, alpha: 0.88 });

    g.circle(p2.x, p2.y, 5);
    g.fill({ color, alpha: 0.92 });
    return;
  }

  // Legacy PixiJS v7 fallback
  g.lineStyle({ width: 6, color, alpha: 0.22 });
  g.moveTo(p1.x, p1.y);
  g.lineTo(p2.x, p2.y);

  g.lineStyle({ width: isDirect ? 3 : 2, color, alpha: 0.88 });
  if (isStealth && !isDirect) {
    traceDashedLine(g, p1.x, p1.y, p2.x, p2.y);
  } else {
    g.moveTo(p1.x, p1.y);
    g.lineTo(p2.x, p2.y);
  }

  g.beginFill(color, 0.92);
  g.drawCircle(p2.x, p2.y, 5);
  g.endFill();
}

/**
 * Redraw all visible 2070s Netrunning tether beams on the active Foundry canvas.
 */
export function refreshCanvasNetTethers() {
  const GraphicsClass = getPixiGraphics();
  if (!GraphicsClass || !canvas?.ready) return;

  const container = ensureTetherContainer();
  if (!container) return;

  container.removeChildren().forEach((child) => child.destroy?.());

  const sysId = game?.system?.id || "cyberpunk-red-core";
  const user = game?.user;
  if (!user) return;

  const actors = game?.actors?.contents ?? [];
  const g = new GraphicsClass();
  let drawnCount = 0;

  for (const actor of actors) {
    if (!canAccessNetrunningDeck(actor, user)) continue;
    const netState = actor.getFlag?.(sysId, "netrunning2070");
    if (!netState?.connections) continue;

    const runnerToken = findRunnerTokenOnCanvas(actor);
    if (!runnerToken?.center) continue;

    for (const [targetKey, conn] of Object.entries(netState.connections)) {
      if (
        conn?.status !== NET_CONNECTION_STATUS.STEALTH &&
        conn?.status !== NET_CONNECTION_STATUS.DETECTED
      ) {
        continue;
      }
      if (!targetKey.startsWith("tok:")) continue;
      const targetTokenId = targetKey.slice(4);
      const targetToken = canvas.tokens?.get?.(targetTokenId);
      if (!targetToken?.center) continue;

      const isDirect = Boolean(conn.isDirect);
      const isStealth = conn.status === NET_CONNECTION_STATUS.STEALTH;
      const color = isDirect
        ? TETHER_COLORS.direct
        : isStealth
          ? TETHER_COLORS.stealth
          : TETHER_COLORS.detected;

      drawTetherBeam(g, runnerToken.center, targetToken.center, {
        color,
        isDirect,
        isStealth,
      });
      drawnCount += 1;
    }
  }

  if (drawnCount > 0) {
    container.addChild(g);
  } else {
    g.destroy();
  }
}
