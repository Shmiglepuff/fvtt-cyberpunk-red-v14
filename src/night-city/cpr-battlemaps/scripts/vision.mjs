import { CELL } from "./plan.mjs";

const idOf = (d) => d?.id ?? d?._id ?? d;
const onFloor = (d, level) =>
  !d.hidden &&
  (!d.levels ||
    !(d.levels.size ?? d.levels.length) ||
    [...d.levels].includes(level));
const tau = Math.PI * 2;
function polygon({ points }) {
  const shape = new Path2D();
  if (points?.length >= 6) {
    shape.moveTo(points[0], points[1]);
    for (let i = 2; i < points.length; i += 2)
      shape.lineTo(points[i], points[i + 1]);
    shape.closePath();
  }
  return shape;
}

// There is no canvas geometry for an unpublished map or an unviewed floor.
// Trace both sides of each corner so even a narrow doorway casts a shadow.
function trace({ x, y, rotation = 0 }, range, angle = 360, edges = []) {
  const start = ((rotation + 90 - angle / 2) * Math.PI) / 180,
    span = (angle * Math.PI) / 180;
  const rays = [];
  for (let i = 0; i <= 144; i++) rays.push((span * i) / 144);
  for (const { c } of edges)
    for (const j of [0, 2]) {
      const a =
        (((Math.atan2(c[j + 1] - y, c[j] - x) - start) % tau) + tau) % tau;
      for (const d of [a - 0.00001, a, a + 0.00001])
        if (d >= 0 && d <= span) rays.push(d);
    }
  const points = angle < 360 ? [x, y] : [];
  for (const ray of rays.sort((a, b) => a - b)) {
    const dx = Math.cos(start + ray),
      dy = Math.sin(start + ray);
    let far = range,
      limited = Infinity;
    for (const {
      c: [a, b, u, v],
      half,
    } of edges) {
      const vx = u - a,
        vy = v - b,
        det = dx * vy - dy * vx;
      if (Math.abs(det) < 1e-8) continue;
      const t = ((a - x) * vy - (b - y) * vx) / det,
        k = ((a - x) * dy - (b - y) * dx) / det;
      if (t < 0.0001 || t > far || k < 0 || k > 1) continue;
      if (half) {
        if (Math.abs(t - limited) < 0.0001) continue;
        far = Math.min(far, Math.max(t, limited));
        limited = Math.min(t, limited);
      } else far = t;
    }
    points.push(x + dx * far, y + dy * far);
  }
  return polygon({ points });
}

function castVision(token, others, point, carrying) {
  const obj = token.object;
  // A detached source uses Foundry's wall / lighting backends. It is never
  // added to the effects collection and cannot commit exploration.
  const source = new CONFIG.Canvas.visionSourceClass({
    object: obj,
    sourceId: "volt." + token.id,
  });
  try {
    Object.assign(source.blinded, obj._getVisionBlindedStates());
    const data = obj._getVisionSourceData();
    if (point) Object.assign(data, token.getVisionOrigin(point));
    source.initialize(data);
    const sight =
      source.radius > 0 && !source.isBlinded ? polygon(source.shape) : null;
    const perception =
      !source.isBlinded &&
      source.visionMode?.perceivesLight &&
      source.lightRadius > 0
        ? polygon(source.light)
        : null;
    const visible = new Set();
    for (const target of others) {
      if (!target.object) continue;
      const test = canvas.visibility._createVisibilityTestConfig(
        target.getVisibilityTestPoints(),
        { object: target.object, tolerance: 0 },
      );
      const lit = [...canvas.effects.lightSources].some(
        (l) =>
          l.active &&
          !l.isPreview &&
          (!carrying || l.object !== obj) &&
          l.data.vision &&
          l.testVisibility(test),
      );
      if (
        lit ||
        Object.entries(token.detectionModes).some(([id, mode]) => {
          if (
            !mode.enabled ||
            (carrying && id === "lightPerception") ||
            (source.isBlinded && ["basicSight", "lightPerception"].includes(id))
          )
            return false;
          return CONFIG.Canvas.detectionModes[id]?.testVisibility(
            source,
            mode,
            test,
          );
        })
      )
        visible.add(target);
    }
    return { sight, perception, visible };
  } finally {
    source.destroy();
  }
}

// Stage fixed lights once. A carried lamp follows the preview only.
function illumination(s, level, native, others, hero, edges) {
  const lamps = [];
  if (native) {
    const sky = canvas.environment.globalLightSource;
    let carried = null;
    for (const light of canvas.effects.lightSources) {
      if (
        !light.hasActiveLayer ||
        !light.active ||
        light.object?.document?.hidden ||
        light.isPreview ||
        light === sky ||
        light.sourceId === "globalLight"
      )
        continue;
      if (light.object === hero.object) {
        carried = light;
        continue;
      }
      lamps.push({ ...light.data, shape: polygon(light.shape) });
    }
    const at = (point) => {
      if (!carried) return lamps;
      if (!point)
        return [...lamps, { ...carried.data, shape: polygon(carried.shape) }];
      const obj = hero.object;
      const light = new CONFIG.Canvas.lightSourceClass({
        object: obj,
        sourceId: "volt.lamp." + hero.id,
      });
      try {
        light.initialize({
          ...obj._getLightSourceData(),
          ...hero.getLightOrigin(point),
        });
        return [...lamps, { ...light.data, shape: polygon(light.shape) }];
      } finally {
        light.destroy();
      }
    };
    return { global: sky.active, at, carrying: !!carried };
  }
  const darkness = s.environment.darknessLevel;
  const inRange = ({ darkness: d }) =>
    darkness >= (d?.min ?? 0) && darkness <= (d?.max ?? 1);
  const add = (p, config, list = lamps) => {
    if (!config || !inRange(config)) return;
    const radius = (Math.max(config.dim || 0, config.bright || 0) * CELL) / 2;
    if (radius <= 0) return;
    const shape = trace(
      p,
      radius,
      config.angle,
      config.walls === false ? [] : edges,
    );
    list.push({
      shape,
      radius,
      x: p.x,
      y: p.y,
      alpha: config.alpha,
      color: config.color,
      vision: config.vision,
    });
  };
  for (const l of s.lights) if (onFloor(l, level)) add(l, l.config);
  for (const t of others) add(center(t), t.light);
  const sky = s.environment.globalLight;
  return {
    global: sky.enabled && inRange(sky),
    at: (_, sprite) => {
      const all = lamps.slice();
      add(center(sprite), hero.light, all);
      return all;
    },
  };
}

function center(t) {
  return {
    x: t.x + ((t.width ?? 1) * CELL) / 2,
    y: t.y + ((t.height ?? 1) * CELL) / 2,
    rotation: t.rotation,
  };
}
function simulated(token, walls, max) {
  const p = center(token),
    eye = token.sight,
    mode = token.detectionModes?.lightPerception;
  const blind =
    token.hasStatusEffect?.(CONFIG.specialStatusEffects.BLIND) ||
    token.actor?.statuses?.has(CONFIG.specialStatusEffects.BLIND);
  const outside = (Math.max(token.width, token.height) * CELL) / 2;
  const range = (r) =>
    r == null ? max : Math.min(max, (r * CELL) / 2 + outside);
  const sight =
    blind || eye.range === 0
      ? null
      : trace(p, range(eye.range), eye.angle, walls);
  const perception =
    !blind &&
    mode?.enabled !== false &&
    mode?.range !== 0 &&
    CONFIG.Canvas.visionModes[eye.visionMode]?.perceivesLight !== false
      ? trace(p, range(mode?.range), eye.angle, walls)
      : null;
  return { sight, perception };
}

// Read only saved player data. The GM's own fog manager always belongs to
// another observer, and scene._view may refer to a different floor.
async function history(s, level, user, ctx) {
  if (!s.id) return "Без сохранённого тумана";
  const { DISABLED, SHARED } = CONST.FOG_EXPLORATION_MODES;
  if (s.fog.mode === DISABLED) return "История тумана отключена";
  const shared = s.fog.mode === SHARED;
  if (!shared && (!user || user.isGM)) return "Без истории игрока";
  const owner = user ?? game.users.find((u) => !u.isGM);
  if (!owner || owner.isGM) return "Без истории игрока";
  const F = foundry.documents.FogExploration;
  const query = { scene: s.id, level, user: owner.id };
  const results = await F.database.get(F, {
    query,
    queryOptions: { sharedFog: shared },
  });
  const docs = new Map();
  for (const d of results) {
    const who = idOf(d.user);
    const player = game.users.get(who);
    if (
      !player ||
      player.isGM ||
      (!shared && who !== owner.id) ||
      idOf(d.scene) !== s.id ||
      idOf(d.level) !== level
    )
      continue;
    if (!docs.has(who) || (docs.get(who).timestamp ?? 0) < (d.timestamp ?? 0))
      docs.set(who, d);
  }
  let found = false;
  for (const doc of docs.values()) {
    if (!doc?.explored) continue;
    const image = new Image();
    image.src = doc.explored;
    await image.decode();
    ctx.globalCompositeOperation = "lighten";
    ctx.drawImage(image, 0, 0, s.width, s.height);
    found = true;
  }
  ctx.globalCompositeOperation = "source-over";
  return (
    (shared ? "Общий туман" : "Личный туман") +
    (found ? " · сохранён" : " · нет истории")
  );
}

export async function makeView(s, lvl, hero, user, isPlaced, cache) {
  const level = idOf(lvl),
    w = s.width,
    h = s.height;
  const native = !!(
    isPlaced &&
    canvas.ready &&
    canvas.scene.id === s.id &&
    canvas.level.id === level &&
    hero.object
  );
  const others = [...s.tokens].filter(
    (t) => t !== hero && !t.hidden && t.level === level,
  );
  const edges = (type) =>
    [...s.walls]
      .filter(
        (t) => onFloor(t, level) && t[type] !== 0 && !(t.door && t.ds === 1),
      )
      .map((t) => ({ c: t.c, half: t[type] === 10 }));
  const tiles = [...s.tiles]
    .filter((t) => onFloor(t, level) && t.texture.src)
    .sort((a, b) => a.elevation - b.elevation || a.sort - b.sort);
  const lighting = illumination(
    s,
    level,
    native,
    others,
    hero,
    native ? [] : edges("light"),
  );
  const sightWalls = native ? [] : edges("sight");
  const moveWalls = native ? [] : edges("move");
  const mask = document.createElement("canvas");
  const ratio = Math.min(1, 3072 / Math.max(w, h));
  mask.width = Math.ceil(w * ratio);
  mask.height = Math.ceil(h * ratio);
  const ctx = mask.getContext("2d");
  const sx = mask.width / w,
    sy = mask.height / h;
  const key = [s.id, level, user?.id, s.fog?.mode, w, h].join("/");
  let fog = "Зрение токенов отключено",
    past;
  const remember =
    s.tokenVision && s.fog?.mode !== CONST.FOG_EXPLORATION_MODES.DISABLED;
  if (s.tokenVision) {
    if (cache.key === key && performance.now() < cache.until) {
      ({ fog, past } = cache);
    } else {
      try {
        const saved = document.createElement("canvas");
        saved.width = mask.width;
        saved.height = mask.height;
        const ink = saved.getContext("2d", { willReadFrequently: true });
        ink.scale(sx, sy);
        fog = await history(s, level, user, ink);
        if (remember && s.id) {
          // Decode saved red-channel fog once. During a drag only composite
          // cached layers and the live polygons, never read back the map.
          const pix = ink.getImageData(0, 0, saved.width, saved.height);
          for (let i = 0; i < pix.data.length; i += 4)
            pix.data[i + 3] = pix.data[i] > 127 ? 255 : 0;
          ink.putImageData(pix, 0, 0);
          past = saved;
        }
        Object.assign(cache, {
          key,
          past,
          fog,
          until: performance.now() + 5000,
        });
      } catch (err) {
        fog = "Туман недоступен · обновите";
        console.warn("VOLT | Не удалось прочитать туман", err);
      }
    }
  }
  const bg = lvl.background.src;
  const assets = new Set([
    bg,
    ...[...tiles, ...others, hero].map((t) => t.texture.src),
  ]);
  const status = !isPlaced
    ? "Пробная точка"
    : native
      ? "Зрение Foundry"
      : "Расчёт по стенам этажа";
  const note = [
    status,
    ...(s.tokenVision && !hero.sight.enabled ? ["Зрение выключено"] : []),
    fog,
  ].join(" · ");
  const frame = {
    bg,
    assets,
    tiles,
    mask,
    w,
    h,
    native,
    global: lighting.global,
    note,
    level,
    clamp: (start, to) => limitMove(hero, start, to, w, h, native, moveWalls),
    recast(point, trail) {
      const sprite = point
        ? {
            ...point,
            texture: hero.texture,
            width: hero.width,
            height: hero.height,
            alpha: hero.alpha,
            rotation: hero.rotation,
            lockRotation: hero.lockRotation,
            name: hero.name,
            actor: hero.actor,
            sight: hero.sight,
            detectionModes: hero.detectionModes,
            hasStatusEffect: hero.hasStatusEffect?.bind(hero),
          }
        : hero;
      const lamps = lighting.at(point, sprite);
      const carrying = !!(point && lighting.carrying);
      const vision =
        !s.tokenVision || !hero.sight.enabled
          ? {}
          : native
            ? castVision(hero, others, point, carrying)
            : simulated(sprite, sightWalls, Math.hypot(w, h) + CELL);
      const reveal = (g) => {
        if (vision.sight) g.fill(vision.sight);
        if (vision.perception) {
          g.save();
          g.clip(vision.perception);
          if (lighting.global) g.fillRect(0, 0, w, h);
          else for (const l of lamps) g.fill(l.shape);
          g.restore();
        }
        for (const l of lamps) if (l.vision) g.fill(l.shape);
      };
      ctx.save();
      ctx.scale(sx, sy);
      ctx.clearRect(0, 0, w, h);
      if (s.tokenVision) {
        ctx.fillStyle = "#04080e";
        ctx.fillRect(0, 0, w, h);
        ctx.globalCompositeOperation = "destination-out";
        if (past) ctx.drawImage(past, 0, 0, w, h);
        if (remember && trail?.layer) ctx.drawImage(trail.layer, 0, 0, w, h);
        ctx.globalCompositeOperation = "destination-over";
        ctx.fillStyle = "rgba(15,30,50,0.68)";
        ctx.fillRect(0, 0, w, h);
        ctx.globalCompositeOperation = "destination-out";
        ctx.fillStyle = "white";
        reveal(ctx);
      }
      ctx.restore();
      // A single disposable canvas remembers only this local walk. It is
      // never merged into the saved FogExploration or the GM canvas.
      if (remember && trail) {
        if (!trail.layer) {
          trail.layer = document.createElement("canvas");
          trail.layer.width = mask.width;
          trail.layer.height = mask.height;
        }
        const g = trail.layer.getContext("2d");
        g.setTransform(sx, 0, 0, sy, 0, 0);
        reveal(g);
      }
      const litAt = ({ x, y }) => {
        const inside = (path) => path && ctx.isPointInPath(path, x, y);
        if (lamps.some((l) => l.vision && inside(l.shape))) return true;
        return (
          inside(vision.perception) &&
          (lighting.global || lamps.some((l) => inside(l.shape)))
        );
      };
      const tokens = others.filter((t) => {
        if (!s.tokenVision || vision.visible?.has(t)) return true;
        if (vision.visible && !carrying) return false;
        if (
          t.hasStatusEffect?.(CONFIG.specialStatusEffects.INVISIBLE) ||
          t.hasStatusEffect?.(CONFIG.specialStatusEffects.BURROW)
        )
          return false;
        // The global light-perception test still uses the real token lamp.
        // For a displaced lamp, check its local polygon instead.
        if (vision.visible) return t.getVisibilityTestPoints().some(litAt);
        const p = center(t);
        return (
          (vision.sight && ctx.isPointInPath(vision.sight, p.x, p.y)) ||
          litAt(p)
        );
      });
      Object.assign(frame, { hero: sprite, tokens, lamps, virtual: !!point });
      return frame;
    },
  };
  return frame.recast(null);
}

// Move the centre along a swept segment so a fast pointer cannot skip a
// wall. The real token's origin and position are never updated.
function limitMove(token, start, to, w, h, native, walls) {
  const halfW = (token.width * CELL) / 2,
    halfH = (token.height * CELL) / 2;
  const end = {
    x: Math.max(0, Math.min(w - 2 * halfW, Math.round(to.x))),
    y: Math.max(0, Math.min(h - 2 * halfH, Math.round(to.y))),
  };
  if (!start) return end;
  const dx = end.x - start.x,
    dy = end.y - start.y,
    length = Math.hypot(dx, dy);
  if (!length) return end;
  let hit = Infinity;
  if (native) {
    const origin = token.getMovementOrigin(start);
    const collision = token.object?.checkCollision(
      token.getMovementOrigin(end),
      { origin, mode: "closest", type: "move" },
    );
    if (collision)
      hit = Math.hypot(collision.x - origin.x, collision.y - origin.y);
  } else {
    const x = start.x + halfW,
      y = start.y + halfH;
    for (const {
      c: [a, b, u, v],
    } of walls) {
      const vx = u - a,
        vy = v - b,
        det = dx * vy - dy * vx;
      if (Math.abs(det) < 1e-8) continue;
      const t = ((a - x) * vy - (b - y) * vx) / det,
        k = ((a - x) * dy - (b - y) * dx) / det;
      if (t >= 0 && t <= 1 && k >= 0 && k <= 1) hit = Math.min(hit, t * length);
    }
  }
  if (!Number.isFinite(hit)) return end;
  const f = Math.max(0, (hit - Math.min(halfW, halfH, 12)) / length);
  return { x: Math.round(start.x + f * dx), y: Math.round(start.y + f * dy) };
}

function texture(g, b, t, isToken = false) {
  const a = t.texture,
    im = b.img("@" + a.src);
  if (!im) return;
  const unit = isToken ? CELL : 1,
    w = (t.width ?? 1) * unit,
    h = (t.height ?? 1) * unit;
  const pos = isToken ? center(t) : t;
  g.save();
  g.globalAlpha = t.alpha ?? 1;
  g.translate(pos.x, pos.y);
  if (!isToken || !t.lockRotation)
    g.rotate(((t.rotation || 0) * Math.PI) / 180);
  g.scale(a.scaleX ?? 1, a.scaleY ?? 1);
  g.drawImage(im, -w * (a.anchorX ?? 0.5), -h * (a.anchorY ?? 0.5), w, h);
  g.restore();
}

export function paintFloor(g, b, view) {
  const { bg, w, h, tiles, global, lamps } = view;
  const image = b.img("@" + bg);
  if (image) g.drawImage(image, 0, 0, w, h);
  for (const tile of tiles) texture(g, b, tile);
  if (!global) {
    g.fillStyle = "rgba(3,8,24,.29)";
    g.fillRect(0, 0, w, h);
  }
  for (const { x, y, radius, shape, color, alpha } of lamps) {
    if (!(radius > 0)) continue;
    g.save();
    g.clip(shape);
    g.globalCompositeOperation = "screen";
    g.globalAlpha = Math.min(1, (alpha ?? 0.24) + (global ? 0 : 0.14));
    const glow = g.createRadialGradient(x, y, 0, x, y, radius);
    glow.addColorStop(
      0,
      typeof color === "string"
        ? color
        : color == null
          ? "#e8ecff"
          : "#" + Number(color).toString(16).padStart(6, "0").slice(-6),
    );
    glow.addColorStop(1, "transparent");
    g.fillStyle = glow;
    g.fillRect(x - radius, y - radius, radius * 2, radius * 2);
    g.restore();
  }
}

export function paintSight(g, b, { mask, w, h, tokens, hero, virtual }) {
  g.drawImage(mask, 0, 0, w, h);
  for (const t of tokens) texture(g, b, t, true);
  const { x, y } = center(hero);
  const r = (CELL * Math.max(hero.width, hero.height)) / 2;
  g.save();
  g.beginPath();
  g.arc(x, y, r, 0, tau);
  g.fillStyle = "#082630";
  g.fill();
  g.save();
  g.clip();
  texture(g, b, hero, true);
  g.restore();
  g.strokeStyle = virtual ? "#ffd176" : "#58fff5";
  g.lineWidth = 2.2 / b.scale;
  g.stroke();
  g.restore();
}
