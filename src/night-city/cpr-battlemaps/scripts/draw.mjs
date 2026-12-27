import {
  BASE,
  CELL,
  structure,
  bounds,
  selectionBounds,
  contains,
  prop,
  item,
} from "./plan.mjs";
import { paintFloor, paintSight } from "./vision.mjs";
const cyan = "#5bf3ef",
  red = "#ff4463";
const images = new Map();
// Keep the full cell for spawning. Only the editor marker scales with the view.
function entryMarker(o, scale) {
  const size = Math.min(
    CELL * 0.65,
    Math.max(16, Math.min(32, CELL * scale * 0.42)) / scale,
  );
  return { cx: o.x + o.w / 2, cy: o.y + o.h / 2, size };
}
export class Board {
  constructor(editor, el) {
    this.ui = editor;
    this.el = el;
    this.c = el.querySelector("canvas");
    this.ob = new ResizeObserver(() => this.paint());
    this.ob.observe(el);
    this.grid = true;
    this.overlay = false;
    this.preview = null;
    el.oncontextmenu = (e) => e.preventDefault();
    el.onwheel = (e) => {
      e.preventDefault();
      this.zoomBy(e.deltaY < 0 ? 1.18 : 1 / 1.18, e);
    };
    el.onpointerdown = (e) => this.down(e);
    el.onpointermove = (e) => this.move(e);
    el.onpointerup = (e) => this.up(e);
    el.onpointercancel = () => this.cancel();
    el.ondragover = (e) => {
      if (this.preview) {
        e.preventDefault();
        e.dataTransfer.dropEffect = "none";
        return;
      }
      if (this.key) {
        e.preventDefault();
        e.dataTransfer.dropEffect = "copy";
      }
    };
    el.ondrop = (e) => {
      if (this.preview) {
        e.preventDefault();
        e.stopPropagation();
        return;
      }
      if (!this.key) return;
      e.preventDefault();
      e.stopPropagation();
      const p = this.point(e, true, this.key),
        a = this.ui,
        key = this.key;
      this.key = null;
      if (a.index && key === "entry")
        return ui.notifications.warn("Точка входа задаётся на первом этаже.");
      const obj = prop(key, p.x, p.y);
      this.clamp(obj);
      a.change(() => {
        if (key === "entry")
          a.floor.items = a.floor.items.filter((v) => v.key !== "entry");
        a.floor.items.push(obj);
        a.tool = "select";
        a.selected = obj;
      });
    };
  }
  reset() {
    this.zoom = 1;
    this.dx = 0;
    this.dy = 0;
    this.drag = null;
    this.paint();
  }
  zoomBy(f, e) {
    const z = this.zoom;
    this.zoom = Math.min(5, Math.max(1, z * f));
    const b = this.el.getBoundingClientRect();
    const x = e ? e.clientX - b.left - b.width / 2 : 0,
      y = e ? e.clientY - b.top - b.height / 2 : 0;
    this.dx = x - ((x - this.dx) * this.zoom) / z;
    this.dy = y - ((y - this.dy) * this.zoom) / z;
    if (this.zoom === 1) this.dx = this.dy = 0;
    this.paint();
  }
  point(e, snap = false, obj = null) {
    const b = this.c.getBoundingClientRect(),
      s =
        snap && !e.altKey
          ? this.ui.step || (obj?.src && !obj.unit ? 4 : 32)
          : 1;
    const norm = (a, max) =>
      Math.min(max, Math.max(0, Math.round(a / this.scale / s) * s));
    return {
      x: norm(e.clientX - b.left - this.left, this.w),
      y: norm(e.clientY - b.top - this.top, this.h),
    };
  }
  down(e) {
    this.el.focus();
    e.preventDefault();
    this.el.setPointerCapture(e.pointerId);
    const a = this.ui,
      p = this.point(e),
      o = this.point(e, true, a.tool === "prop" ? a.key : null),
      t = a.tool;
    if (this.preview && !e.button && !e.shiftKey) {
      const offset = this.preview.observer.grab(p);
      if (offset) {
        this.drag = { observer: this.preview.observer, offset };
        return;
      }
    }
    if (this.preview || e.button || e.shiftKey) {
      this.drag = {
        pan: true,
        click: this.preview && !e.button && [e.clientX, e.clientY],
        jump: e.shiftKey,
        x: e.clientX - this.dx,
        y: e.clientY - this.dy,
      };
      return;
    }
    if (t === "select" || t === "erase") {
      const items = a.floor.items;
      const hits = items
        .filter((v) => {
          if (v.key === "entry") {
            const { cx, cy, size } = entryMarker(v, this.scale);
            return Math.hypot(p.x - cx, p.y - cy) <= size / 2 + 3 / this.scale;
          }
          return contains(
            v,
            p.x,
            p.y,
            v.src && !v.unit ? Math.min(4, 2 / this.scale) : 9,
          );
        })
        .reverse();
      const priority = (v) =>
        v.unit
          ? 3
          : ["rain", "room", "floor"].includes(v.type)
            ? 4
            : v.type === "block"
              ? 2
              : v.type === "prop" && !v.baked
                ? 0
                : 1;
      hits.sort((x, y) => priority(x) - priority(y));
      const i = e.ctrlKey && t === "select" ? hits.indexOf(a.selected) + 1 : 0;
      const obj = hits[i] || hits[0];
      a.selected = obj;
      if (obj && t === "erase") {
        a.remove();
        return;
      }
      if (obj && !obj.unit)
        this.drag = {
          obj,
          origin: this.point(e, true, obj),
          start: { ...obj },
          before: a.snapshot(),
        };
      a.panel();
      this.paint();
      return;
    }
    if (t === "prop" || t === "light") {
      const obj =
        t === "prop"
          ? prop(a.key, o.x, o.y)
          : item("light", o.x, o.y, 0, 0, { color: a.color, radius: a.radius });
      this.clamp(obj);
      a.change(() => {
        if (obj.key === "entry")
          a.floor.items = a.floor.items.filter((v) => v.key !== "entry");
        a.floor.items.push(obj);
        a.selected = obj;
      });
      return;
    }
    this.drag = { origin: o, tool: t };
  }
  clamp(v) {
    if (v.src && !v.unit && (v.w > this.w || v.h > this.h)) {
      const k = Math.min(this.w / v.w, this.h / v.h);
      v.x += (v.w * (1 - k)) / 2;
      v.y += (v.h * (1 - k)) / 2;
      v.w = Math.max(1, Math.floor(v.w * k));
      v.h = Math.max(1, Math.floor(v.h * k));
    }
    v.x = Math.round(Math.max(0, -v.w, Math.min(v.x, this.w, this.w - v.w)));
    v.y = Math.round(Math.max(0, -v.h, Math.min(v.y, this.h, this.h - v.h)));
  }
  move(e) {
    if (this.preview) {
      if (this.drag?.observer) {
        this.drag.observer.drag(this.point(e), this.drag.offset);
        return;
      }
      if (!this.drag) {
        this.el.classList.toggle(
          "vb-grab-token",
          !!this.preview.observer.grab(this.point(e)),
        );
        return;
      }
    }
    const p = this.point(e, true, this.drag?.obj),
      d = this.drag,
      a = this.ui;
    a.q("[data-pos]").textContent =
      `${Math.floor(p.x / CELL) + 1} · ${Math.floor(p.y / CELL) + 1}`;
    if (!d) return;
    if (d.pan) {
      if (
        d.click &&
        Math.hypot(e.clientX - d.click[0], e.clientY - d.click[1]) > 4
      )
        d.click = null;
      this.dx = e.clientX - d.x;
      this.dy = e.clientY - d.y;
      this.paint();
      return;
    }
    const dx = p.x - d.origin.x,
      dy = p.y - d.origin.y;
    if (d.obj) {
      Object.assign(d.obj, { x: d.start.x + dx, y: d.start.y + dy });
      this.clamp(d.obj);
    } else {
      const line = d.tool === "wall" || d.tool === "door";
      const rect = bounds(
        item(
          d.tool,
          d.origin.x,
          d.origin.y,
          line && Math.abs(dy) > Math.abs(dx) ? 0 : dx,
          line && Math.abs(dx) >= Math.abs(dy) ? 0 : dy,
        ),
      );
      d.tmp =
        d.tool === "ruler"
          ? item("ruler", d.origin.x, d.origin.y, dx, dy)
          : { type: d.tool, ...rect, base: a.base };
      if (line && d.tool === "door" && !rect.w && !rect.h)
        d.tmp.w = Math.min(CELL, this.w - rect.x);
    }
    this.paint();
  }
  up(e) {
    const d = this.drag,
      a = this.ui;
    if (!d) return;
    this.move(e);
    this.drag = null;
    if (d.observer) return;
    if (d.obj) {
      if (a.snapshot() !== d.before) a.commit(d.before);
      return;
    }
    if (d.pan) {
      if (d.click) this.preview?.observer.move(this.point(e), d.jump);
      return;
    }
    const o = d.tmp;
    if (o.type === "ruler") {
      this.measure = o;
      this.paint();
      return;
    }
    if (
      o.type === "wall" || o.type === "door"
        ? o.w + o.h < 8
        : Math.min(o.w, o.h) < 12
    ) {
      this.paint();
      return;
    }
    a.change(() => {
      a.floor.items.push(o);
      a.selected = o;
    });
  }
  cancel() {
    if (this.drag?.obj) Object.assign(this.drag.obj, this.drag.start);
    this.drag = null;
    this.measure = null;
    this.paint();
  }
  img(name) {
    if (!images.has(name)) {
      if (images.size > 180) {
        for (const [k, v] of images)
          if (
            k.startsWith("@") &&
            v.complete &&
            !this.ui.floor.items.some((o) => o.src === k.slice(1)) &&
            !this.preview?.observer?.frame?.assets.has(k.slice(1)) &&
            k.slice(1) !== this.ui.floor.art
          ) {
            images.delete(k);
            break;
          }
      }
      const img = new Image();
      img.onload = () => {
        if (this.el.isConnected) this.paint();
      };
      img.src = name.startsWith("@") ? name.slice(1) : BASE + name;
      images.set(name, img);
    }
    const i = images.get(name);
    return i.complete && i.naturalWidth ? i : null;
  }
  paint() {
    const a = this.ui;
    if (!this.el.isConnected || !a.plan || !a.floor) return;
    const { clientWidth: w, clientHeight: h } = this.el,
      pr = Math.min(2, window.devicePixelRatio || 1);
    if (w < 20 || h < 20) return;
    const c = this.c;
    if (c.width !== Math.round(w * pr) || c.height !== Math.round(h * pr)) {
      c.width = Math.round(w * pr);
      c.height = Math.round(h * pr);
    }
    const g = c.getContext("2d");
    g.setTransform(pr, 0, 0, pr, 0, 0);
    g.clearRect(0, 0, w, h);
    const W = (this.w = a.plan.cols * CELL),
      H = (this.h = a.plan.rows * CELL);
    const s = (this.scale = Math.min((w - 18) / W, (h - 18) / H) * this.zoom);
    this.dx = Math.max((-W * s) / 2, Math.min(this.dx, (W * s) / 2));
    this.dy = Math.max((-H * s) / 2, Math.min(this.dy, (H * s) / 2));
    g.translate(
      (this.left = (w - W * s) / 2 + this.dx),
      (this.top = (h - H * s) / 2 + this.dy),
    );
    g.scale(s, s);
    g.save();
    g.beginPath();
    g.rect(0, 0, W, H);
    g.clip();
    const draw = (name, x, y, w, h, ang = 0) => {
      const im = this.img(name);
      if (!im) return;
      g.save();
      g.translate(x + w / 2, y + h / 2);
      g.rotate((ang * Math.PI) / 180);
      g.drawImage(im, -w / 2, -h / 2, w, h);
      g.restore();
    };
    const rect = (o, color, fill = false) => {
      g.strokeStyle = color;
      g.lineWidth = 1.5 / s;
      g.strokeRect(o.x, o.y, o.w, o.h);
      if (fill) {
        g.fillStyle = color + "27";
        g.fillRect(o.x, o.y, o.w, o.h);
      }
    };
    const line = ([x, y, u, v], color, weight) => {
      g.beginPath();
      g.moveTo(x, y);
      g.lineTo(u, v);
      g.strokeStyle = color;
      g.lineWidth = weight;
      g.stroke();
    };
    const f = a.floor;
    g.fillStyle = "#151724";
    g.fillRect(0, 0, W, H);
    const pov = this.preview?.observer;
    const frame = pov?.frame;
    const curr = this.preview ? null : this.drag?.tmp;
    const objs = pov?.key ? [] : curr ? [...f.items, curr] : f.items;
    if (pov?.key) {
      if (frame) paintFloor(g, this, frame);
      else {
        g.fillStyle = "#04080e";
        g.fillRect(0, 0, W, H);
      }
    } else {
      draw(
        f.art ? "@" + f.art : f.bg ? f.bg + ".webp" : f.base + ".svg",
        0,
        0,
        W,
        H,
      );
      for (const o of f.items)
        if (o.unit) draw("@" + o.src, o.x, o.y, o.w, o.h);
      for (const o of objs)
        if (o.type === "room" || o.type === "floor")
          draw(o.base + ".svg", o.x, o.y, o.w, o.h);
      for (const { c, baked, door, wall } of structure(objs)) {
        if (!baked) {
          const len = Math.hypot(c[2] - c[0], c[3] - c[1]);
          draw(
            (door ? "door" : wall?.sight === 0 ? "glass" : "wall") + ".svg",
            (c[2] + c[0] - len) / 2,
            (c[3] + c[1]) / 2 - 6,
            len,
            12,
            c[0] === c[2] ? 90 : 0,
          );
        }
        if (!this.preview && (this.overlay || !baked))
          line(
            c,
            door ? "#67fddb" : baked ? red : "#91aabc",
            (door ? 3 : 1.5) / s,
          );
      }
    }
    if (this.preview?.grid ?? this.grid) {
      for (let x = CELL; x < W; x += CELL)
        line([x, 0, x, H], "#d4ebff2a", 0.8 / s);
      for (let y = CELL; y < H; y += CELL)
        line([0, y, W, y], "#d4ebff2a", 0.8 / s);
    }
    for (const o of objs) {
      const { x, y, w, h } = o;
      if (o.type === "prop" && !o.baked && !o.unit && o.key !== "entry")
        draw(o.src ? "@" + o.src : o.key + ".svg", x, y, w, h, o.rotation);
      if (o.type === "light") {
        const r = (o.radius * CELL) / 2,
          glow = g.createRadialGradient(x, y, 0, x, y, r);
        glow.addColorStop(0, o.color + "78");
        glow.addColorStop(1, o.color + "00");
        g.fillStyle = glow;
        g.fillRect(x - r, y - r, 2 * r, 2 * r);
        if (this.preview) continue;
        g.beginPath();
        g.arc(x, y, 5 / s, 0, 7);
        g.fillStyle = o.color;
        g.fill();
        g.strokeStyle = "white";
        g.lineWidth = 1 / s;
        g.stroke();
      }
      if (
        !this.preview &&
        this.overlay &&
        (o.type === "block" ||
          o.type === "rain" ||
          (o.baked && o.key === "stairs"))
      )
        rect(o, o.type === "block" ? red : cyan, true);
    }
    const entry =
      !this.preview && objs.find((o) => o.key === "entry" && !o.baked);
    if (entry) {
      const { cx, cy, size } = entryMarker(entry, s);
      draw(
        "entry.svg",
        cx - size / 2,
        cy - size / 2,
        size,
        size,
        entry.rotation,
      );
      if (a.selected === entry) {
        g.beginPath();
        g.arc(cx, cy, size / 2 + 2 / s, 0, Math.PI * 2);
        g.strokeStyle = "#fff153";
        g.lineWidth = 1.5 / s;
        g.stroke();
      }
    }
    if (!this.preview && a.selected && a.selected !== entry) {
      const o = a.selected;
      let { x, y, w, h } = selectionBounds(o);
      if (o.unit) {
        x += CELL;
        y += CELL;
        w -= CELL * 2;
        h -= CELL * 2;
      }
      rect({ x: x - 6, y: y - 6, w: w + 12, h: h + 12 }, "#fff153");
    }
    if (curr && curr.type !== "ruler") rect(curr, cyan, true);
    const ruler = this.preview
      ? null
      : curr?.type === "ruler"
        ? curr
        : this.measure;
    if (ruler) {
      const { x, y, w, h } = ruler;
      line([x, y, x + w, y + h], "#fff153", 2 / s);
      g.font = `bold ${14 / s}px sans-serif`;
      g.fillStyle = "#fff153";
      g.shadowBlur = 5;
      g.shadowColor = "black";
      g.fillText(
        (Math.hypot(w, h) / 32).toFixed(1) + " м",
        x + w / 2,
        y + h / 2 - 7 / s,
      );
    }
    if (frame) paintSight(g, this, frame);
    g.restore();
    a.q('[data-b="fit"]').textContent = Math.round(this.zoom * 100) + "%";
  }
}
