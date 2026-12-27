import { drawLayers } from "./guide.js";
import { Vector3 } from "../../vendor/three.module.min.js";
import {drawAtlas} from "./atlas-draw.js";
import { heightFor } from "../data/anchors.js";
import { pixelToWorld } from "../engine/coords.js";
import { planGroups } from "../state/map-data.js";

const ink = "#06111df0";
const themes = { agent: "#f8ec45", night: "#ffb577", classic: "#fcee0a" };
const colors = {
  entry: "#83ffc9",
  exit: "#91c3ff",
  watch: "#f7e14f",
  enemy: "#ff5673",
  route: "#ffad56",
  territory: "#fe6275",
};
export const tr = (key) => game.i18n.localize("CPR_NCM.map." + key);

// Canvas annotations share the WebGL camera but stay readable at every distance.
// Annotations are redrawn only on demand. Only the nearby links receive clicks.
export class MapHud {
  constructor(root, lang) {
    this.lang = lang;
    this.canvas = root.querySelector("[data-ncm-ink]");
    this.ctx = this.canvas.getContext("2d");
    this.buttons = Array.from({ length: 4 }, () => {
      const b = document.createElement("button");
      b.type = "button";
      b.dataset.ncmAct = "flyPin";
      b.className = "ncm-near";
      b.hidden = true;
      root.append(b);
      return b;
    });
    this.v = new Vector3();
    this.groups = [];
  }
  setPlan(points) {
    this.groups = planGroups(points);
  }
  setPins(pins, target) {
    this.stops = pins.filter((p) => p.id.startsWith("nc-ncart-"));
    this.target = target;
    if (!target) {
      this.near = [];
      return;
    }
    const d = (p) => Math.hypot(p.x - target.x, p.y - target.y);
    this.near = pins.filter((p) => p.id !== target.id && d(p) < 210).sort((a, b) => d(a) - d(b));
  }
  project(x, y, h = 0) {
    const p = pixelToWorld(x, y);
    this.v.set(p.x, h, p.z).project(this.camera);
    if (Math.abs(this.v.z) > 1) return null;
    return [Math.round(((1 + this.v.x) * this.w) / 2), Math.round(((1 - this.v.y) * this.h) / 2)];
  }
  // Resolve collisions at the original anchor. The fade depends on the gap
  // in CSS pixels, so panning back to the same view gives the same layout.
  reserveLabel(x, y, w, h, feather = 0, opacity = 1) {
    const left = x - w / 2, bottom = y + h / 2;
    let gap = Math.min(left - 12, this.w - 64 - x - w / 2, y - h / 2 - this.top, this.h - 62 - bottom);
    if (this.target) gap = Math.min(gap, Math.max(left - 365, this.h - 350 - bottom));
    if (gap < 0) return 0;
    if (feather) opacity = Math.min(opacity, gap / feather);
    for (const b of this.boxes) {
      const room = Math.max(
        Math.abs(x - b[0]) - (w + b[2]) / 2 - (feather ? 1 : 7),
        Math.abs(y - b[1]) - (h + b[3]) / 2 - (feather ? 1 : 6),
      );
      if (!feather) {
        if (room < 0) return 0;
      } else if (room < feather) {
        // Release space gradually as the higher-priority name fades out.
        opacity = Math.min(opacity, Math.max(room / feather, 1 - 4 * (b[4] ?? 1)));
        if (opacity <= 0) return 0;
      }
    }
    if (opacity > 0) this.boxes.push([x, y, w, h, opacity]);
    return opacity;
  }
  fits(x, y, w, h) {
    return this.reserveLabel(x, y, w, h) > 0;
  }
  label(x, y, text, bg, fg) {
    const c = this.ctx,
      w = Math.ceil(c.measureText(text).width) + 19;
    c.fillStyle = bg;
    c.fillRect(x - w / 2, y - 13, w, 26);
    c.fillStyle = fg;
    c.fillText(text, x, y);
    this.boxes.push([x, y, w, 26]);
  }
  drawPlan(scale) {
    const c = this.ctx;
    for (const group of this.groups) {
      const { kind, label } = group[0],
        color = colors[kind];
      const pts = group.map((p) =>
        this.project(p.x, p.y, Number.isFinite(p.elevation) ? p.elevation * scale : 0.3),
      );
      if (pts.some((p) => !p)) continue;
      c.strokeStyle = color;
      c.lineWidth = 2.5;
      c.beginPath();
      for (const [x, y] of pts) c.lineTo(x, y);
      if (kind === "territory" && pts.length >= 3) {
        c.closePath();
        c.fillStyle = color + "30";
        c.fill();
      }
      c.stroke();
      for (const [x, y] of pts) {
        c.beginPath();
        c.arc(x, y, 4, 0, Math.PI * 2);
        c.fillStyle = ink;
        c.fill();
        c.stroke();
      }
      let [x, y] = pts[0];
      if (kind === "route" && pts.length >= 2) {
        const a = pts.at(-2),
          b = pts.at(-1);
        c.save();
        c.translate(...b);
        c.rotate(Math.atan2(b[1] - a[1], b[0] - a[0]));
        c.beginPath();
        c.moveTo(-13, -6);
        c.lineTo(0, 0);
        c.lineTo(-13, 6);
        c.stroke();
        c.restore();
      }
      this.label(x, y - 21, label ? tr(kind) + " · " + label : tr(kind), ink, color);
    }
  }
  draw(e) {
    const c = this.ctx;
    this.w = e.container.clientWidth;
    this.h = e.container.clientHeight;
    this.camera = e.camera;
    this.top = this.w < 1060 ? 112 : 76;
    const dpr = e.renderer.getPixelRatio(),
      w = Math.round(this.w * dpr),
      h = Math.round(this.h * dpr);
    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = w;
      this.canvas.height = h;
    }
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    c.clearRect(0, 0, this.w, this.h);
    c.font = '14px NCMDisplay, "Segoe UI", sans-serif';
    c.textAlign = "center";
    c.textBaseline = "middle";
    const mode = e.mode,
      accent = themes[mode],
      scale = e._landmarks.group.scale.y;
    let count = 0;
    this.boxes = [];
    drawAtlas(this,e,this.atlas);
    drawLayers(this, e, scale);
    if (mode === "agent") this.drawPlan(scale);
    if (e.placeMode && e.pickHint) {
      const p = e.pickHint,
        pt = this.project(p.x, p.y, p.elevation * scale);
      if (pt) {
        const [x, y] = pt,
          upper = p.elevation > 0.16;
        const text =
          this.lang === "ru"
            ? upper
              ? "Верхний ярус · Ctrl для земли"
              : "Уровень земли"
            : upper
              ? "Upper deck · Ctrl for ground"
              : "Ground level";
        c.strokeStyle = accent;
        c.lineWidth = 2;
        c.beginPath();
        c.arc(x, y, 7, 0, Math.PI * 2);
        c.stroke();
        this.label(Math.max(125, Math.min(this.w - 125, x)), Math.max(24, y - 31), text, ink, accent);
      }
    }
    if (mode !== "classic" && e.pinsLayer.showIcons !== false) {
      const p = this.target,
        pt = p && !e.placeMode && this.project(p.x, p.y, heightFor(p) * scale);
      const dist = e.cameraRig.currentDistance;
      if (pt) {
        const [x, y] = pt;
        c.strokeStyle = accent;
        c.lineWidth = 2;
        const text = p.name.split(" (")[0].split(" — ")[0].slice(0, 28);
        const width = c.measureText(text).width + 20;
        const dir = x + width + 95 > this.w - (this.planning ? 375 : 0) ? -1 : 1;
        const bx = Math.max(width / 2 + 6, Math.min(this.w - width / 2 - 6, x + dir * (width / 2 + 36)));
        const by = y > this.top + 57 ? y - 47 : y + 47;
        if (x > 0 && x < this.w && y > 0 && y < this.h) {
          c.fillStyle = ink;
          c.beginPath();
          c.moveTo(x - 12, y);
          c.lineTo(x, y - 12);
          c.lineTo(x + 12, y);
          c.lineTo(x, y + 12);
          c.closePath();
          c.fill();
          c.stroke();
          c.beginPath();
          c.arc(x, y, 4, 0, 2 * Math.PI);
          c.stroke();
          c.beginPath();
          c.moveTo(x + dir * 6, y + Math.sign(by - y) * 6);
          c.lineTo(bx - (dir * width) / 2, by);
          c.stroke();
          this.label(bx, by, text, accent, "#091423");
          this.boxes.push([x, y, 45, 45]);
        }
        if (mode === "agent" && !this.planning && !e.placeMode && dist < 95)
          for (const other of this.near) {
            const q = this.project(other.x, other.y, heightFor(other) * scale);
            if (!q || Math.hypot(q[0] - x, q[1] - y) < 72) continue;
            const name = other.name.split(" (")[0].slice(0, 24);
            if (!this.fits(...q, Math.min(230, c.measureText(name).width + 38), 32)) continue;
            const b = this.buttons[count++];
            b.hidden = false;
            b.dataset.pinId = other.id;
            if (b.textContent !== name) b.textContent = name;
            b.style.transform = "translate(" + q[0] + "px," + q[1] + "px) translate(-50%,-50%)";
            if (count === 4) break;
          }
      }
      if (!this.planning && mode !== "night" && dist > 94) {
        for (const entry of e.pinsLayer._pinEntries) {
          if (!entry.root.visible) continue;
          const a = this.project(entry.pin.x, entry.pin.y, entry.root.position.y);
          if (a) this.boxes.push([...a, 21, 21]);
        }

      }
    }
    for (; count < this.buttons.length; count++) this.buttons[count].hidden = true;
  }
}
