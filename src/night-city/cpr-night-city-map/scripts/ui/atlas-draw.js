import { districts } from "../state/atlas.js";

const paths = new Map();
const tint = (hex, t) =>
  "#" +
  hex
    .slice(1)
    .match(/../g)
    .map((pair) => {
      const v = parseInt(pair, 16);
      return Math.round(v + (t > 0 ? 255 - v : v) * t)
        .toString(16)
        .padStart(2, "0");
    })
    .join("");

// Clip each ground polygon at the camera near plane before dividing by w.
// Offscreen vertices still matter when a large polygon fills the viewport.
function groundProjector(h) {
  const v = h.camera.matrixWorldInverse.elements,
    p = h.camera.projectionMatrix.elements;
  const near = Math.max(0.08, h.camera.near * 1.05);
  const toView = ([x, z]) => {
    x = x / 10 - 134.4;
    z = z / 10 - 75.6;
    return [x * v[0] + z * v[8] + v[12], x * v[1] + z * v[9] + v[13], -(x * v[2] + z * v[10] + v[14])];
  };
  const screen = ([x, y, d]) => [((1 + (x * p[0]) / d) * h.w) / 2, ((1 - (y * p[5]) / d) * h.h) / 2];
  const path = (points, closed = true) => {
    const arr = points.map(toView),
      out = new Path2D();
    let first = true;
    const draw = (pt) => {
      const [x, y] = screen(pt);
      if (first) out.moveTo(x, y);
      else out.lineTo(x, y);
      first = false;
    };
    let a = closed ? arr.at(-1) : arr[0];
    for (const b of arr) {
      if (a[2] < near !== b[2] < near) {
        const u = (near - a[2]) / (b[2] - a[2]);
        draw([a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u, near]);
      }
      if (b[2] >= near) draw(b);
      else if (!closed) first = true;
      a = b;
    }
    if (closed) out.closePath();
    return out;
  };
  // Project the exact same ground coordinates as the rims, including subpixel motion.
  const point = (mid) => {
    const view = toView(mid);
    return view[2] >= near && view[2] <= h.camera.far ? screen(view) : null;
  };
  return { path, point };
}

export function drawAtlas(h, e, atlas) {
  if (!atlas) return;
  const { mode, blocks, labels, icons, zones } = atlas.prefs;
  if (!mode && !zones && !atlas.draft) return;
  const c = h.ctx,
    ru = h.lang === "ru",
    { path, point } = groundProjector(h);
  const dist = e.cameraRig.currentDistance,
    fade = Math.min(1, Math.max(0, (dist - 6) / 21));
  const name = (d) => (ru ? d.ru : d.en);
  c.save();
  c.lineJoin = "round";
  c.lineCap = "round";
  const line = (shape, color, size, alpha, dashes = []) => {
    c.globalAlpha = alpha;
    c.setLineDash(dashes);
    c.lineWidth = size;
    c.strokeStyle = color;
    c.stroke(shape);
    c.setLineDash([]);
  };
  const fill = (shape, color, a) => {
    c.fillStyle = color;
    c.globalAlpha = a;
    c.fill(shape);
  };
  const captions = [];
  atlas.shapes = [];
  const focus = atlas.focusId;
  if (mode && fade) {
    // All widths use CSS pixels. Draw the colored part *inside* the rim:
    // on a shared edge each side keeps its own hue, in either draw order.
    const areas = (atlas.shapes = districts.map((d) => ({
      d,
      rim: path(d.rim),
      color: atlas.palette[d.id] ?? d.color,
      hot: d.id === focus,
      muted: !!focus && d.id !== focus,
    })));
    const gap = "#020a14";
    for (const { d, rim, color, hot, muted } of areas) {
      if (mode === 2) {
        const opacity = fade * (hot ? 0.32 : muted ? 0.072 : 0.155);
        if (!blocks) fill(rim, color, opacity);
        else for (const b of d.blocks) fill(path(b.ring), tint(color, b.tone), opacity);
      }
      if (blocks && d.divisions.length) {
        const lines = new Path2D();
        for (const pair of d.divisions) lines.addPath(path(pair, false));
        const a = fade * (muted ? 0.38 : 0.95);
        line(lines, gap, hot ? 3.6 : 2.8, a * 0.75);
        line(lines, tint(color, 0.48), hot ? 2 : 1.45, a, [5, 4]);
      }
    }
    const width = Math.min(1.1, Math.max(0.82, h.w / 1400));
    // A dark casing separates city lights and roads from the color key.
    for (const { rim, muted } of areas) line(rim, gap, 3.6 * width, fade * (muted ? 0.4 : 0.9));
    for (const { d, rim, color, hot, muted } of areas) {
      const alpha = fade * (muted ? 0.55 : 1);
      const size = width * (hot ? 3.55 : 2.25);
      c.save();
      c.clip(rim);
      if (mode === 2 && !muted) {
        // Tight stepped falloff on the inside, never tint unclaimed land.
        for (const [w, a] of [
          [5, 0.055],
          [3.5, 0.09],
          [2.25, 0.16],
        ])
          line(rim, color, 2 * size * w, alpha * a);
      }
      line(rim, gap, 2 * size + 2.35, alpha * 0.82);
      line(rim, color, 2 * size, alpha);
      line(rim, tint(color, hot ? 0.83 : 0.44), size, alpha * 0.92);
      if (hot) line(rim, "#f6fcff", size * 1.6, alpha * 0.85, [2, 22]);
      c.restore();
      if (labels && (dist > 29 || hot)) {
        const visibility = hot ? fade : Math.min(1, (dist - 29) / 8);
        const entry = [d.center, name(d).toUpperCase(), color, icons ? d.icon : "", true, hot, muted, visibility];
        if (hot) captions.unshift(entry);
        else captions.push(entry);
      }
    }
    for (const { rim, muted } of areas) line(rim, gap, 1.05 * width, fade * (muted ? 0.58 : 0.93));
  }
  if (zones)
    for (const z of atlas.zones) {
      if (z.hidden || z.id === atlas.draft?.id) continue;
      const shape = path(z.ring);
      if (zones === 2) fill(shape, z.color, 0.22);
      line(shape, "#050810", 4, 0.82);
      line(shape, z.color, 2.4, 1, [10, 3]);
      const mid = z.ring.reduce((a, p) => [a[0] + p[0] / z.ring.length, a[1] + p[1] / z.ring.length], [0, 0]);
      captions.unshift([mid, z.name, z.color, "", true]);
    }
  const dr = atlas.draft;
  if (dr?.ring.length) {
    const shape = path(dr.ring);
    if (dr.ring.length >= 3) fill(shape, dr.color, 0.22);
    line(shape, dr.color, 2.5, 1);
    if (e.pickHint)
      line(
        path([dr.ring.at(-1), [e.pickHint.x, e.pickHint.y], dr.ring[0]], false),
        dr.color,
        1.8,
        0.85,
        [5, 5],
      );
    for (const xy of dr.ring) {
      const q = h.project(...xy);
      if (!q) continue;
      c.beginPath();
      c.arc(...q, 4, 0, Math.PI * 2);
      c.globalAlpha = 1;
      c.fillStyle = dr.color;
      c.fill();
      c.strokeStyle = "#04111d";
      c.stroke();
    }
  }
  if (blocks && labels && mode && dist > 13 && (focus || dist < 161)) {
    const visibility = Math.min(1, (dist - 13) / 6, focus ? 1 : (161 - dist) / 10);
    for (const d of districts) {
      if (focus && d.id !== focus) continue;
      const color = tint(atlas.palette[d.id] ?? d.color, 0.35);
      for (const b of d.blocks) captions.push([b.center, name(b), color, "", false, false, false, visibility]);
    }
  }
  c.globalAlpha = 1;
  const blocked = atlas.coverage();
  if (blocked) h.boxes.push(blocked);
  for (const [mid, title, color, icon, large, hot, muted, visibility = 1] of captions) {
    const q = point(mid);
    if (!q) continue;
    const text = title.length > 32 ? title.slice(0, 30) + "…" : title;
    c.font = (hot ? "bold 15px" : large ? "bold 13px" : "12px") + ' NCMDisplay, "Segoe UI", sans-serif';
    const w = Math.ceil(c.measureText(text).width) + (icon ? 40 : 19),
      height = hot ? 30 : large ? 26 : 21;
    const [x, y] = q;
    // Never move a name to clear another caption or a UI panel.
    const opacity = h.reserveLabel(x, y, w, height, 6, visibility);
    if (!opacity) continue;
    c.save();
    c.translate(x - w / 2, y - height / 2);
    c.globalAlpha = opacity * (muted ? 0.79 : 1);
    const ink =
      hot &&
      parseInt(color.slice(1, 3), 16) * 0.299 +
        parseInt(color.slice(3, 5), 16) * 0.587 +
        parseInt(color.slice(5, 7), 16) * 0.114 >
        132
        ? "#031322"
        : "#fff";
    c.fillStyle = hot ? color : large ? "#050f1fee" : "#07101acc";
    c.beginPath();
    c.moveTo(0, 0);
    c.lineTo(w, 0);
    c.lineTo(w, height - 6);
    c.lineTo(w - 6, height);
    c.lineTo(0, height);
    c.closePath();
    c.fill();
    if (large) {
      c.strokeStyle = hot ? ink : color;
      c.lineWidth = hot ? 1.5 : 1;
      c.globalAlpha = opacity * (hot ? 0.97 : muted ? 0.35 : 0.64);
      c.stroke();
      c.globalAlpha = opacity * (muted ? 0.8 : 1);
    }
    c.fillStyle = hot ? ink : color;
    c.fillRect(0, 0, large ? 3 : 2, height);
    if (icon) {
      c.save();
      c.translate(6, hot ? 6 : 4);
      c.scale(0.74, 0.74);
      c.strokeStyle = hot ? ink : color;
      c.lineWidth = 2;
      if (!paths.has(icon)) paths.set(icon, new Path2D(icon));
      c.stroke(paths.get(icon));
      c.restore();
    }
    c.fillStyle = hot ? ink : large ? tint(color, 0.28) : color;
    c.fillText(text, w / 2 + (icon ? 10 : 1), height / 2 + 0.5);
    c.restore();
  }
  c.restore();
}
