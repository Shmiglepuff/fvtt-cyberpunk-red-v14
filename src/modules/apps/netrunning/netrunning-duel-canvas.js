/**
 * 2D Cyber-Duel Canvas Arena renderer for CYBERDECK OS // RED_DUEL 2D.
 * Supports both BLACKWALL RED (monochrome red) and BLUEPRINT CYAN themes,
 * responsive vertical scaling for compact windows, interactive wall/target
 * hitboxes, all 11 Quickhack FX animations, counter-attack waves, and
 * Foundry VTT v14 native Pop-out windows.
 */

const PALETTES = Object.freeze({
  red: Object.freeze({
    bg: "#050508",
    grid: "rgba(102, 10, 24, 0.3)",
    ground: "#ff1a35",
    hex: "rgba(224, 52, 78, 0.16)",
    primary: "#ff1a35",
    bright: "#ff7588",
    pale: "#ffd0d8",
    muted: "#e0556b",
    dark: "#2b040a",
    stealth: "#ff7588",
    flameOuter: "#ff3d1a",
    flameInner: "#ffb800",
    wallSolid: "rgba(255, 26, 53, 0.18)",
    wallBorder: "#ff1a35",
    wallHover: "rgba(255, 117, 136, 0.34)",
    wallBreached: "rgba(102, 10, 24, 0.28)",
    blackIce: "#ff1a35",
    blackIceGlow: "rgba(255, 26, 53, 0.5)",
    targetFill: "rgba(43, 4, 10, 0.88)",
    runnerFill: "rgba(32, 4, 8, 0.92)",
    directCable: "#ffb800",
    hpOk: "#ff3352",
    hpLow: "#ffb800",
  }),
  cyan: Object.freeze({
    bg: "#070d14",
    grid: "rgba(0, 229, 255, 0.12)",
    ground: "#00e5ff",
    hex: "rgba(0, 229, 255, 0.14)",
    primary: "#00e5ff",
    bright: "#7cefff",
    pale: "#d7e7f5",
    muted: "#7fa4c2",
    dark: "#0c1522",
    stealth: "#00f090",
    flameOuter: "#ff5500",
    flameInner: "#ffd000",
    wallSolid: "rgba(255, 184, 0, 0.18)",
    wallBorder: "#ffb800",
    wallHover: "rgba(255, 184, 0, 0.36)",
    wallBreached: "rgba(0, 240, 144, 0.22)",
    blackIce: "#ff2a55",
    blackIceGlow: "rgba(255, 42, 85, 0.5)",
    targetFill: "rgba(15, 25, 38, 0.92)",
    runnerFill: "rgba(10, 24, 40, 0.94)",
    directCable: "#ffb800",
    hpOk: "#00f090",
    hpLow: "#ff2a55",
  }),
});

function getPalette(theme) {
  return PALETTES[theme] ?? PALETTES.red;
}

function isRuLocale() {
  return String(globalThis.game?.i18n?.lang || "ru")
    .toLowerCase()
    .startsWith("ru");
}

function drawNetrunner(ctx, pal, x, groundY, snap, time, sc) {
  ctx.save();
  const bob = Math.sin(time * 2.4) * 2 * sc;
  const baseY = groundY - 4 * sc + bob;

  ctx.strokeStyle = pal.primary;
  ctx.globalAlpha = 0.45 + Math.sin(time * 3) * 0.15;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.ellipse(x, groundY + 2 * sc, 28 * sc, 7 * sc, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.globalAlpha = 1;

  ctx.fillStyle = pal.runnerFill;
  ctx.strokeStyle = pal.bright;
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(x - 16 * sc, baseY);
  ctx.lineTo(x - 20 * sc, baseY - 36 * sc);
  ctx.lineTo(x - 11 * sc, baseY - 52 * sc);
  ctx.lineTo(x + 11 * sc, baseY - 52 * sc);
  ctx.lineTo(x + 20 * sc, baseY - 36 * sc);
  ctx.lineTo(x + 16 * sc, baseY);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(x, baseY - 64 * sc, 11 * sc, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = pal.primary;
  ctx.fillRect(x - 6 * sc, baseY - 67 * sc, 14 * sc, 4 * sc);

  ctx.fillStyle = pal.pale;
  ctx.font = `bold ${Math.max(9, Math.round(11 * sc))}px 'JetBrains Mono', Consolas, monospace`;
  ctx.textAlign = "center";
  ctx.fillText((snap.callsign || "NETRUNNER").slice(0, 16), x, baseY - 82 * sc);

  ctx.fillStyle = pal.bright;
  ctx.font = `bold ${Math.max(8, Math.round(9.5 * sc))}px 'JetBrains Mono', Consolas, monospace`;
  ctx.fillText(
    `INT ${snap.interfaceRank} • ACT ${snap.netActions}/${snap.maxNetActions}`,
    x,
    groundY + Math.max(14, 18 * sc),
  );
  ctx.restore();
}

export default class NetrunningDuelCanvas {
  constructor({
    canvas,
    container,
    hoverHintEl = null,
    getSnapshot,
    onWallClick,
    onTargetClick,
  }) {
    this.canvas = canvas;
    this.container = container;
    this.hoverHintEl = hoverHintEl;
    this.getSnapshot = getSnapshot;
    this.onWallClick = onWallClick;
    this.onTargetClick = onTargetClick;
    this.ctx = canvas.getContext("2d");

    this.cw = 800;
    this.ch = 320;
    this.hexCols = [];
    this.hitboxes = [];
    this.hoveredHitbox = null;

    this.projectiles = [];
    this.shards = [];
    this.shockwaves = [];
    this.floatingTexts = [];
    this.activeFx = [];
    this.shake = 0;

    this._rafId = null;
    this._running = false;
    this._resizeObserver = null;
    this._boundMove = (e) => this._onPointerMove(e);
    this._boundLeave = () => this._onPointerLeave();
    this._boundClick = (e) => this._onClick(e);
    this._lastTime = 0;
  }

  _getView() {
    return this.canvas?.ownerDocument?.defaultView ?? globalThis;
  }

  start() {
    if (this._running || !this.canvas) return;
    this._running = true;
    this.resize();

    const win = this._getView();
    if (typeof win.ResizeObserver === "function" && this.container) {
      this._resizeObserver = new win.ResizeObserver(() => this.resize());
      this._resizeObserver.observe(this.container);
    }

    this.canvas.addEventListener("mousemove", this._boundMove);
    this.canvas.addEventListener("mouseleave", this._boundLeave);
    this.canvas.addEventListener("click", this._boundClick);

    const loop = (ts) => {
      if (!this._running) return;
      const dt = Math.min(0.05, (ts - this._lastTime || 16) / 1000);
      this._lastTime = ts;
      this._renderFrame(ts * 0.001, dt);
      this._rafId = win.requestAnimationFrame(loop);
    };
    this._rafId = win.requestAnimationFrame(loop);
  }

  stop() {
    this._running = false;
    const win = this._getView();
    if (this._rafId !== null) {
      win.cancelAnimationFrame(this._rafId);
      this._rafId = null;
    }
    if (this._resizeObserver) {
      this._resizeObserver.disconnect();
      this._resizeObserver = null;
    }
    if (this.canvas) {
      this.canvas.removeEventListener("mousemove", this._boundMove);
      this.canvas.removeEventListener("mouseleave", this._boundLeave);
      this.canvas.removeEventListener("click", this._boundClick);
    }
  }

  resize() {
    if (!this.canvas || !this.container) return;
    const rect = this.container.getBoundingClientRect();
    const win = this._getView();
    const dpr = Math.min(win.devicePixelRatio || 1, 2);
    this.cw = Math.max(300, Math.floor(rect.width));
    this.ch = Math.max(170, Math.floor(rect.height));
    this.canvas.width = Math.floor(this.cw * dpr);
    this.canvas.height = Math.floor(this.ch * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const colCount = Math.max(8, Math.floor(this.cw / 28));
    this.hexCols = [];
    for (let i = 0; i < colCount; i += 1) {
      this.hexCols.push({
        x: i * 28 + 10,
        y: Math.random() * this.ch,
        speed: 0.4 + Math.random() * 1.1,
        text: Math.floor(Math.random() * 255)
          .toString(16)
          .toUpperCase()
          .padStart(2, "0"),
      });
    }
  }

  _getCoords() {
    const sc = Math.max(0.62, Math.min(1, this.ch / 300));
    const groundY = this.ch * 0.82;
    const netX = this.cw * 0.14;
    const targetX = this.cw * 0.86;
    const midStart = this.cw * 0.34;
    const midEnd = this.cw * 0.66;
    return { groundY, netX, targetX, midStart, midEnd, sc };
  }

  /** Trigger visual animations on duel events */
  triggerEffect(type, payload = {}) {
    const { groundY, netX, targetX, midStart, midEnd, sc } = this._getCoords();
    const centerY = groundY - 46 * sc;
    const labelY = Math.max(26, groundY - 122 * sc);

    if (type === "jackIn") {
      this.projectiles.push({
        x: netX + 24 * sc,
        y: centerY,
        tx: targetX - 24 * sc,
        ty: centerY,
        progress: 0,
        speed: 3.2,
        kind: payload.stealth ? "stealth" : "alert",
      });
      this.shockwaves.push({
        x: targetX,
        y: centerY,
        r: 8 * sc,
        maxR: 58 * sc,
        life: 1,
        kind: payload.stealth ? "stealth" : "alert",
      });
      this.floatingTexts.push({
        x: targetX,
        y: labelY,
        text: payload.label || (payload.stealth ? "STEALTH LINK" : "DETECTED!"),
        life: 1.5,
        vy: -18,
        kind: payload.stealth ? "stealth" : "alert",
      });
      return;
    }

    if (type === "breach") {
      const totalWalls = Math.max(1, payload.totalWalls || 1);
      const wallIdx = Math.max(0, payload.wallIndex || 0);
      const wx =
        totalWalls === 1
          ? (midStart + midEnd) / 2
          : midStart + ((midEnd - midStart) * wallIdx) / (totalWalls - 1);

      this.projectiles.push({
        x: netX + 24 * sc,
        y: centerY,
        tx: wx,
        ty: centerY,
        progress: 0,
        speed: 4.5,
        kind: payload.success ? "breach" : "fail",
      });

      if (payload.success) {
        this.shake = 7;
        for (let i = 0; i < 18; i += 1) {
          this.shards.push({
            x: wx + (Math.random() - 0.5) * 14,
            y: centerY + (Math.random() - 0.5) * 60 * sc,
            vx: (Math.random() - 0.3) * 180,
            vy: (Math.random() - 0.6) * 160,
            size: 3 + Math.random() * 5,
            rot: Math.random() * Math.PI * 2,
            vrot: (Math.random() - 0.5) * 8,
            life: 1,
          });
        }
        this.shockwaves.push({
          x: wx,
          y: centerY,
          r: 6 * sc,
          maxR: 50 * sc,
          life: 1,
          kind: "breach",
        });
      }

      this.floatingTexts.push({
        x: wx,
        y: Math.max(26, groundY - 134 * sc),
        text: payload.label || (payload.success ? "BREACHED!" : "BLOCKED"),
        life: 1.4,
        vy: -18,
        kind: payload.success ? "stealth" : "fail",
      });
      return;
    }

    if (type === "quickhack") {
      this.projectiles.push({
        x: netX + 24 * sc,
        y: centerY,
        tx: targetX - 24 * sc,
        ty: centerY,
        progress: 0,
        speed: 3.8,
        kind: payload.success ? "quickhack" : "fail",
      });

      if (payload.success) {
        this.shake =
          payload.fx === "lightning" || payload.fx === "reset" ? 9 : 5;
        this.activeFx.push({
          fx: payload.fx || "sparks",
          x: targetX,
          y: centerY,
          life: 1.5,
          maxLife: 1.5,
        });
        this.shockwaves.push({
          x: targetX,
          y: centerY,
          r: 10 * sc,
          maxR: 66 * sc,
          life: 1,
          kind: "quickhack",
        });
      }

      this.floatingTexts.push({
        x: targetX,
        y: labelY,
        text: payload.label || (payload.success ? "UPLOADED" : "RESISTED"),
        life: 1.6,
        vy: -18,
        kind: payload.success ? "quickhack" : "fail",
      });
      return;
    }

    if (type === "counter" || type === "blackIce") {
      this.shake = 11;
      this.projectiles.push({
        x: targetX - 24 * sc,
        y: centerY,
        tx: netX + 24 * sc,
        ty: centerY,
        progress: 0,
        speed: 3.6,
        kind: "counter",
      });
      this.shockwaves.push({
        x: netX,
        y: centerY,
        r: 10 * sc,
        maxR: 68 * sc,
        life: 1,
        kind: "counter",
      });
      this.floatingTexts.push({
        x: netX,
        y: labelY,
        text:
          payload.label ||
          (type === "blackIce" ? "BLACK ICE HIT!" : "EJECTED!"),
        life: 1.8,
        vy: -18,
        kind: "counter",
      });
    }
  }

  _onPointerMove(event) {
    if (!this.canvas) return;
    const rect = this.canvas.getBoundingClientRect();
    const mx = event.clientX - rect.left;
    const my = event.clientY - rect.top;

    let hit = null;
    for (const box of this.hitboxes) {
      if (
        mx >= box.x &&
        mx <= box.x + box.w &&
        my >= box.y &&
        my <= box.y + box.h
      ) {
        hit = box;
        break;
      }
    }
    this.hoveredHitbox = hit;
    this.canvas.style.cursor = hit ? "pointer" : "default";

    if (this.hoverHintEl) {
      if (hit) {
        this.hoverHintEl.textContent = hit.hint;
        this.hoverHintEl.classList.remove("is-hidden");
      } else {
        this.hoverHintEl.classList.add("is-hidden");
      }
    }
  }

  _onPointerLeave() {
    this.hoveredHitbox = null;
    if (this.canvas) this.canvas.style.cursor = "default";
    if (this.hoverHintEl) this.hoverHintEl.classList.add("is-hidden");
  }

  _onClick() {
    if (!this.hoveredHitbox) return;
    if (this.hoveredHitbox.kind === "wall") {
      this.onWallClick?.(
        this.hoveredHitbox.wallId,
        this.hoveredHitbox.wallIndex,
      );
    } else if (this.hoveredHitbox.kind === "target") {
      this.onTargetClick?.();
    }
  }

  _renderFrame(time, dt) {
    const snap = this.getSnapshot?.();
    if (!snap) return;
    const pal = getPalette(snap.theme);
    const { ctx, cw, ch } = this;
    const { groundY, netX, targetX, midStart, midEnd, sc } = this._getCoords();
    const target = snap.activeTarget;
    const ru = isRuLocale();

    ctx.save();

    if (this.shake > 0.2) {
      const sx = (Math.random() - 0.5) * this.shake;
      const sy = (Math.random() - 0.5) * this.shake;
      ctx.translate(sx, sy);
      this.shake *= 0.86;
    } else {
      this.shake = 0;
    }

    // 1. Background
    ctx.fillStyle = pal.bg;
    ctx.fillRect(0, 0, cw, ch);

    // 2. Falling Hex Matrix Columns
    ctx.font = "10px 'JetBrains Mono', Consolas, monospace";
    ctx.fillStyle = pal.hex;
    for (const col of this.hexCols) {
      col.y += col.speed;
      if (col.y > ch + 14) {
        col.y = -10;
        col.text = Math.floor(Math.random() * 255)
          .toString(16)
          .toUpperCase()
          .padStart(2, "0");
      }
      ctx.fillText(col.text, col.x, col.y);
    }

    // 3. Perspective Grid Floor
    ctx.strokeStyle = pal.grid;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, groundY);
    ctx.lineTo(cw, groundY);
    for (let i = 1; i <= 4; i += 1) {
      const y = groundY + ((ch - groundY) * i) / 4;
      ctx.moveTo(0, y);
      ctx.lineTo(cw, y);
    }
    const cols = 12;
    for (let i = 0; i <= cols; i += 1) {
      const topX = (cw * i) / cols;
      const botX = cw / 2 + (topX - cw / 2) * 1.75;
      ctx.moveTo(topX, groundY);
      ctx.lineTo(botX, ch);
    }
    ctx.stroke();

    // Horizon Glow
    ctx.strokeStyle = pal.ground;
    ctx.globalAlpha = 0.55;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(0, groundY);
    ctx.lineTo(cw, groundY);
    ctx.stroke();
    ctx.globalAlpha = 1;

    this.hitboxes = [];
    const figureY = groundY - 46 * sc;

    // 4. Connection Beam between Netrunner and Target
    if (
      target &&
      (target.status === "STEALTH" || target.status === "DETECTED")
    ) {
      ctx.save();
      const isDirect = Boolean(target.isDirectConnection);
      const beamColor = isDirect
        ? pal.directCable
        : target.status === "STEALTH"
          ? pal.stealth
          : pal.primary;
      ctx.strokeStyle = beamColor;
      ctx.lineWidth = isDirect ? 3 : 2;
      if (!isDirect) {
        ctx.setLineDash([8, 6]);
        ctx.lineDashOffset = -time * 42;
      }
      ctx.globalAlpha = 0.72;
      ctx.beginPath();
      ctx.moveTo(netX + 24 * sc, figureY);
      ctx.lineTo(targetX - 24 * sc, figureY);
      ctx.stroke();
      ctx.restore();
    }

    // 5. Netrunner Avatar (Left)
    drawNetrunner(ctx, pal, netX, groundY, snap, time, sc);

    // 6. Center Walls (Self-ICE Passwalls) & Black ICE Sentinel
    if (target) {
      const passwalls = (target.floors ?? []).filter(
        (f) => f.type === "passwall",
      );
      const blackIceFloors = (target.floors ?? []).filter(
        (f) => f.type === "black_ice",
      );
      const wallCount = passwalls.length;
      const bypassed = Boolean(target.isDirectConnection);

      passwalls.forEach((wall, idx) => {
        const wx =
          wallCount === 1
            ? (midStart + midEnd) / 2
            : midStart + ((midEnd - midStart) * idx) / (wallCount - 1);
        const w = 34 * sc;
        const h = Math.min(112 * sc, ch * 0.42);
        const wy = groundY - h - 6 * sc;
        const isCleared = wall.breached || bypassed;
        const isHover =
          this.hoveredHitbox?.kind === "wall" &&
          this.hoveredHitbox?.wallId === wall.id;

        if (!isCleared) {
          this.hitboxes.push({
            kind: "wall",
            wallId: wall.id,
            wallIndex: idx,
            x: wx - w / 2 - 4,
            y: wy - 4,
            w: w + 8,
            h: h + 8,
            hint: ru
              ? `КЛИК: ВЗЛОМ ЗАСЛОНА #${idx + 1} (СЛ ${wall.dv})`
              : `CLICK: BREACH PASSWALL #${idx + 1} (DV ${wall.dv})`,
          });
        }

        ctx.save();
        ctx.fillStyle = isCleared
          ? pal.wallBreached
          : isHover
            ? pal.wallHover
            : pal.wallSolid;
        ctx.strokeStyle = isCleared ? pal.stealth : pal.wallBorder;
        ctx.lineWidth = isHover ? 2.5 : 1.6;
        if (isCleared) ctx.setLineDash([4, 4]);

        ctx.beginPath();
        ctx.rect(wx - w / 2, wy, w, h);
        ctx.fill();
        ctx.stroke();

        if (!isCleared) {
          ctx.setLineDash([]);
          ctx.globalAlpha = 0.35;
          ctx.beginPath();
          for (let hy = wy + 10; hy < wy + h; hy += 14) {
            ctx.moveTo(wx - w / 2, hy);
            ctx.lineTo(wx + w / 2, hy - 10);
          }
          ctx.stroke();
          ctx.globalAlpha = 1;
        }

        ctx.fillStyle = isCleared ? pal.stealth : pal.pale;
        ctx.font = `bold ${Math.max(9, Math.round(10 * sc))}px 'JetBrains Mono', Consolas, monospace`;
        ctx.textAlign = "center";
        ctx.fillText(
          isCleared
            ? bypassed
              ? "BYP"
              : "OK"
            : `${ru ? "СЛ" : "DV"} ${wall.dv}`,
          wx,
          wy - 6,
        );
        ctx.font = `bold ${Math.max(8, Math.round(9 * sc))}px 'JetBrains Mono', Consolas, monospace`;
        ctx.fillStyle = pal.muted;
        ctx.fillText(`ICE-${idx + 1}`, wx, groundY + Math.max(13, 16 * sc));
        ctx.restore();
      });

      // Black ICE Drone hovering above the center lane
      if (blackIceFloors.length > 0) {
        const bx = (midStart + midEnd) / 2;
        const by =
          Math.max(38, groundY - Math.min(138 * sc, ch * 0.54)) +
          Math.sin(time * 3.1) * 4 * sc;
        const r = 15 * sc;
        ctx.save();
        ctx.shadowColor = pal.blackIceGlow;
        ctx.shadowBlur = 14;
        ctx.strokeStyle = pal.blackIce;
        ctx.fillStyle = pal.dark;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(bx, by - r);
        ctx.lineTo(bx + r * 1.15, by);
        ctx.lineTo(bx, by + r);
        ctx.lineTo(bx - r * 1.15, by);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = pal.blackIce;
        ctx.beginPath();
        ctx.arc(bx, by, (3.6 + Math.sin(time * 6)) * sc, 0, Math.PI * 2);
        ctx.fill();

        ctx.shadowBlur = 0;
        ctx.font = `bold ${Math.max(8, Math.round(9.5 * sc))}px 'JetBrains Mono', Consolas, monospace`;
        ctx.fillStyle = pal.pale;
        ctx.textAlign = "center";
        const biName = (blackIceFloors[0].name || "BLACK ICE")
          .toUpperCase()
          .slice(0, 20);
        ctx.fillText(biName, bx, by - r - 6);
        ctx.restore();
      }

      // 7. Target Avatar (Right)
      this._drawTarget(ctx, pal, targetX, groundY, target, time, sc, ru);
    } else {
      ctx.save();
      ctx.fillStyle = pal.muted;
      ctx.font = "bold 12px 'JetBrains Mono', Consolas, monospace";
      ctx.textAlign = "center";
      ctx.fillText(
        ru ? "НЕТ ЦЕЛЕЙ В СКАНЕРЕ 50М" : "NO TARGETS IN 50M SCANNER",
        cw / 2,
        ch / 2,
      );
      ctx.restore();
    }

    this._updateAndDrawProjectiles(ctx, pal, dt);
    this._updateAndDrawShards(ctx, pal, dt);
    this._updateAndDrawShockwaves(ctx, pal, dt);
    this._updateAndDrawQuickhackFx(ctx, pal, dt, time);
    this._updateAndDrawFloatingTexts(ctx, pal, dt);

    ctx.restore();
  }

  _drawTarget(ctx, pal, x, groundY, target, time, sc, ru) {
    ctx.save();
    const isKO = target.effects?.some((e) => e.id === "systemReset" || e.isKO);
    const isFire = target.effects?.some((e) => e.id === "overheat" || e.isFire);
    const isPuppet = target.effects?.some((e) => e.id === "puppet");
    const isHover = this.hoveredHitbox?.kind === "target";

    this.hitboxes.push({
      kind: "target",
      x: x - 36 * sc,
      y: groundY - 96 * sc,
      w: 72 * sc,
      h: 100 * sc,
      hint:
        target.status === "OFFLINE"
          ? ru
            ? `КЛИК: ПОДКЛЮЧИТЬСЯ К ${target.name.toUpperCase()}`
            : `CLICK: JACK IN TO ${target.name.toUpperCase()}`
          : `${target.name.toUpperCase()} (${target.status})`,
    });

    const ringColor =
      target.status === "DETECTED" || target.status === "LOCKED"
        ? pal.blackIce
        : target.status === "STEALTH"
          ? pal.stealth
          : pal.primary;

    ctx.strokeStyle = ringColor;
    ctx.lineWidth = isHover ? 2.5 : 1.5;
    ctx.beginPath();
    ctx.ellipse(x, groundY + 2 * sc, 30 * sc, 8 * sc, 0, 0, Math.PI * 2);
    ctx.stroke();

    ctx.fillStyle = pal.targetFill;
    ctx.strokeStyle = isHover ? pal.pale : ringColor;
    ctx.lineWidth = isHover ? 2.4 : 1.8;

    if (isKO) {
      ctx.beginPath();
      ctx.roundRect(x - 28 * sc, groundY - 18 * sc, 56 * sc, 14 * sc, 4);
      ctx.fill();
      ctx.stroke();
    } else {
      const bob = Math.sin(time * 2.1 + 1) * 1.5 * sc;
      const baseY = groundY - 4 * sc + bob;
      ctx.beginPath();
      ctx.moveTo(x - 17 * sc, baseY);
      ctx.lineTo(x - 21 * sc, baseY - 38 * sc);
      ctx.lineTo(x - 10 * sc, baseY - 54 * sc);
      ctx.lineTo(x + 10 * sc, baseY - 54 * sc);
      ctx.lineTo(x + 21 * sc, baseY - 38 * sc);
      ctx.lineTo(x + 17 * sc, baseY);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(x, baseY - 66 * sc, 11 * sc, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = ringColor;
      ctx.fillRect(x - 8 * sc, baseY - 69 * sc, 13 * sc, 3.5 * sc);
    }

    // Stylized Overheat flame tongues rising around shoulders (never obscuring torso)
    if (isFire) {
      const offsets = [-24, -18, 18, 24];
      offsets.forEach((ox, i) => {
        const phase = (time * 2.2 + i * 0.37) % 1;
        const fx = x + ox * sc + Math.sin(time * 8 + i) * 2.5 * sc;
        const fy = groundY - (22 + phase * 36) * sc;
        const fh = (10 - phase * 5) * sc;
        const fw = (4.5 - phase * 2) * sc;
        ctx.save();
        ctx.globalAlpha = (1 - phase) * 0.85;
        ctx.fillStyle = i % 2 === 0 ? pal.flameOuter : pal.flameInner;
        ctx.beginPath();
        ctx.moveTo(fx, fy - fh);
        ctx.lineTo(fx + fw, fy);
        ctx.lineTo(fx, fy + fw * 0.6);
        ctx.lineTo(fx - fw, fy);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      });
    }

    // Persistent Puppet strings
    if (isPuppet) {
      ctx.strokeStyle = pal.bright;
      ctx.globalAlpha = 0.65;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(x - 14 * sc, 10);
      ctx.lineTo(x - 16 * sc, groundY - 42 * sc);
      ctx.moveTo(x + 14 * sc, 10);
      ctx.lineTo(x + 16 * sc, groundY - 42 * sc);
      ctx.moveTo(x, 10);
      ctx.lineTo(x, groundY - 68 * sc);
      ctx.stroke();
      ctx.globalAlpha = 1;
    }

    // Name & HP Bar positioned cleanly above silhouette
    ctx.fillStyle = pal.pale;
    ctx.font = `bold ${Math.max(9, Math.round(11 * sc))}px 'JetBrains Mono', Consolas, monospace`;
    ctx.textAlign = "center";
    ctx.fillText(target.name.slice(0, 22), x, groundY - 96 * sc);

    const barW = 78 * sc;
    const barH = Math.max(5, 7 * sc);
    const bx = x - barW / 2;
    const by = groundY - 88 * sc;
    const hpRatio = Math.max(
      0,
      Math.min(1, target.hp / Math.max(1, target.maxHp)),
    );

    ctx.fillStyle = pal.dark;
    ctx.fillRect(bx, by, barW, barH);
    ctx.fillStyle = hpRatio > 0.5 ? pal.hpOk : pal.hpLow;
    ctx.fillRect(bx, by, barW * hpRatio, barH);
    ctx.strokeStyle = pal.muted;
    ctx.lineWidth = 1;
    ctx.strokeRect(bx, by, barW, barH);

    // High-contrast footer telemetry
    ctx.fillStyle = pal.bright;
    ctx.font = `bold ${Math.max(8, Math.round(9.5 * sc))}px 'JetBrains Mono', Consolas, monospace`;
    const distLabel =
      target.distanceMeters !== null && target.distanceMeters !== undefined
        ? ` • ${target.distanceMeters}${ru ? "м" : "m"}`
        : "";
    ctx.fillText(
      `HP ${target.hp}/${target.maxHp} • ${target.status}${distLabel}`,
      x,
      groundY + Math.max(14, 18 * sc),
    );
    ctx.restore();
  }

  _updateAndDrawProjectiles(ctx, pal, dt) {
    for (let i = this.projectiles.length - 1; i >= 0; i -= 1) {
      const p = this.projectiles[i];
      p.progress += dt * p.speed;
      if (p.progress >= 1) {
        this.projectiles.splice(i, 1);
        continue;
      }
      const cx = p.x + (p.tx - p.x) * p.progress;
      const cy = p.y + (p.ty - p.y) * p.progress;
      const tailT = Math.max(0, p.progress - 0.22);
      const tx = p.x + (p.tx - p.x) * tailT;
      const ty = p.y + (p.ty - p.y) * tailT;

      ctx.save();
      ctx.strokeStyle =
        p.kind === "counter"
          ? pal.blackIce
          : p.kind === "stealth" || p.kind === "breach"
            ? pal.stealth
            : pal.primary;
      ctx.lineWidth = 3.5;
      ctx.shadowColor = ctx.strokeStyle;
      ctx.shadowBlur = 12;
      ctx.beginPath();
      ctx.moveTo(tx, ty);
      ctx.lineTo(cx, cy);
      ctx.stroke();
      ctx.restore();
    }
  }

  _updateAndDrawShards(ctx, pal, dt) {
    for (let i = this.shards.length - 1; i >= 0; i -= 1) {
      const sh = this.shards[i];
      sh.life -= dt * 1.4;
      if (sh.life <= 0) {
        this.shards.splice(i, 1);
        continue;
      }
      sh.x += sh.vx * dt;
      sh.y += sh.vy * dt;
      sh.vy += 260 * dt;
      sh.rot += sh.vrot * dt;

      ctx.save();
      ctx.translate(sh.x, sh.y);
      ctx.rotate(sh.rot);
      ctx.globalAlpha = sh.life;
      ctx.fillStyle = pal.wallBorder;
      ctx.fillRect(-sh.size / 2, -sh.size / 2, sh.size, sh.size * 0.6);
      ctx.restore();
    }
  }

  _updateAndDrawShockwaves(ctx, pal, dt) {
    for (let i = this.shockwaves.length - 1; i >= 0; i -= 1) {
      const sw = this.shockwaves[i];
      sw.life -= dt * 1.8;
      if (sw.life <= 0) {
        this.shockwaves.splice(i, 1);
        continue;
      }
      sw.r += (sw.maxR - sw.r) * Math.min(1, dt * 8);
      ctx.save();
      ctx.globalAlpha = sw.life * 0.85;
      ctx.strokeStyle =
        sw.kind === "counter"
          ? pal.blackIce
          : sw.kind === "stealth" || sw.kind === "breach"
            ? pal.stealth
            : pal.primary;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(sw.x, sw.y, sw.r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
  }

  _updateAndDrawQuickhackFx(ctx, pal, dt, time) {
    for (let i = this.activeFx.length - 1; i >= 0; i -= 1) {
      const fx = this.activeFx[i];
      fx.life -= dt;
      if (fx.life <= 0) {
        this.activeFx.splice(i, 1);
        continue;
      }
      const alpha = Math.min(1, fx.life / fx.maxLife);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.strokeStyle = pal.bright;
      ctx.lineWidth = 2;

      if (fx.fx === "lightning") {
        ctx.beginPath();
        ctx.moveTo(fx.x, 8);
        let curY = 8;
        while (curY < fx.y + 18) {
          curY += 16;
          ctx.lineTo(fx.x + (Math.random() - 0.5) * 26, curY);
        }
        ctx.stroke();
      } else if (fx.fx === "sonic" || fx.fx === "lure") {
        for (let r = 1; r <= 3; r += 1) {
          ctx.beginPath();
          ctx.arc(
            fx.x,
            fx.y - 16,
            ((time * 40 + r * 16) % 48) + 8,
            0,
            Math.PI * 2,
          );
          ctx.stroke();
        }
      } else if (fx.fx === "sparks" || fx.fx === "eject") {
        for (let s = 0; s < 6; s += 1) {
          const ang = (Math.PI * 2 * s) / 6 + time * 4;
          ctx.beginPath();
          ctx.moveTo(fx.x + Math.cos(ang) * 10, fx.y + Math.sin(ang) * 10);
          ctx.lineTo(fx.x + Math.cos(ang) * 28, fx.y + Math.sin(ang) * 28);
          ctx.stroke();
        }
      } else if (fx.fx === "reset") {
        ctx.fillStyle = pal.primary;
        ctx.font = "bold 12px 'JetBrains Mono', Consolas, monospace";
        ctx.textAlign = "center";
        ctx.fillText("SYS_REBOOT // 0x00", fx.x, fx.y - 24);
      }
      ctx.restore();
    }
  }

  _updateAndDrawFloatingTexts(ctx, pal, dt) {
    for (let i = this.floatingTexts.length - 1; i >= 0; i -= 1) {
      const ft = this.floatingTexts[i];
      ft.life -= dt;
      if (ft.life <= 0) {
        this.floatingTexts.splice(i, 1);
        continue;
      }
      ft.y += ft.vy * dt;
      ctx.save();
      ctx.globalAlpha = Math.min(1, ft.life);
      ctx.font = "bold 11px 'JetBrains Mono', Consolas, monospace";
      ctx.textAlign = "center";
      ctx.fillStyle =
        ft.kind === "stealth"
          ? pal.stealth
          : ft.kind === "counter" || ft.kind === "fail"
            ? pal.blackIce
            : pal.pale;
      ctx.fillText(ft.text, ft.x, ft.y);
      ctx.restore();
    }
  }
}
