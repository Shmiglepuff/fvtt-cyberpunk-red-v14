// Shared sheet/window adaptation of Vedmak's RelationMapView (4b6d4005).
// The camera, selection and local arrangement never enter Actor documents.
import { esc as e, safeImg } from "../core/util.js";
import { caption, icon, kindIcon } from "./graph.js";
import { t } from "./labels.js";
import { kinds } from "./model.js";
import { geometry, neighborhood, curve, point } from "./map-layout.js";

const clamp = (v, min, max) => Math.min(max, Math.max(min, v));
const pos = (p) => `translate(${p.x} ${p.y})`;
const line = (g) =>
  `M${g.start.x} ${g.start.y} Q${g.ctrl.x} ${g.ctrl.y} ${g.end.x} ${g.end.y}`;
const short = (str, max) =>
  str.length > max ? str.slice(0, max - 1) + "…" : str;
let seq = 0;

function arrow({ end, ctrl }) {
  const dx = end.x - ctrl.x,
    dy = end.y - ctrl.y;
  return `${pos(end)} rotate(${(Math.atan2(dy, dx) * 180) / Math.PI})`;
}
function token(n, clip, canLink, focus) {
  const img = safeImg(n.img, "icons/svg/mystery-man.svg");
  const frame = n.picture
    ? `<rect class="rb-rim rb-picture" x="-37" y="-37" width="74" height="74" rx="3"/>
    <path class="rb-bezel" d="M-41 -27V-41H-27 M27 -41H41V-27 M41 27V41H27 M-27 41H-41V27"/>`
    : `<circle class="rb-rim" r="37"/>
    <circle class="rb-bezel" r="41" pathLength="100" stroke-dasharray="17 2 4 2"/>
    <circle class="rb-ticks" r="44" pathLength="100" stroke-dasharray=".46 2.04"/>`;
  const name = short(n.name, 20);
  const half = Math.min(88, Math.max(28, name.length * 4.25 + 10));
  return `<g class="rb-node ${n.pc ? "rb-pc" : ""} ${n.id === focus ? "rb-focus" : ""}" transform="${pos(n)}" data-node="${e(n.id)}" tabindex="0" role="button" aria-label="${e(n.name)}">
  <title>${e(n.name)} · ${t(n.picture ? "picture" : n.pc ? "player" : "npc")}</title>
  ${frame}
  <image href="${e(img)}" x="-33" y="-33" width="66" height="66" clip-path="url(#${clip}${n.picture ? "-square" : ""})" preserveAspectRatio="${n.picture ? "xMidYMid meet" : "xMidYMin slice"}"/>
  <g transform="translate(0 46)"><g class="rb-caption"><path class="rb-nameplate" d="M${-half} 0 H${half} V15 L${half - 5} 20 H${-half}Z"/>
  <text y="14">${e(name)}</text></g></g>
  ${canLink ? `<g class="rb-handle" transform="translate(29 -29)"><title>${t("pullLink")}</title><circle r="11"/><path d="M-5 0H5M0 -5V5"/></g>` : ""}
  </g>`;
}
function wire(g) {
  const { link } = g;
  return `<g class="rb-wire rb-${kinds[link.kind]}" data-edge="${link.id}">
    <path class="rb-hit" d="${line(g)}"/>
    <path class="rb-sheath" d="${line(g)}"/>
    <path class="rb-line" d="${line(g)}" ${link.fact !== "fact" ? 'stroke-dasharray="6 5"' : ""}/>
    ${link.directed ? `<path class="rb-arrow" d="M0 0L-12 5.5V-5.5Z" transform="${arrow(g)}"/>` : ""}
  </g>`;
}
function tag(g) {
  const { link: l, box, w, text } = g;
  const symbol = l.scope === "personal" ? "◆ " : l.scope === "gm" ? "◈ " : "";
  const half = w / 2;
  return `<g class="rb-label rb-${kinds[l.kind]}" data-edge="${l.id}" transform="${pos(box)}" tabindex="0" role="button" aria-label="${e(text)}">
    <title>${e(text)} · ${t(l.scope === "personal" ? "personal" : l.scope)}${l.note ? " — " + e(short(l.note, 160)) : ""}</title>
    <g class="rb-caption"><path class="rb-chip" d="M${-half} -6 L${6 - half} -12 H${half} V6 L${half - 6} 12 H${-half}Z"/>
    <path class="rb-pin" d="M${-half} -5V5M${half} -5V5"/>
    <text y="4">${symbol}${e(short(text, 18))}</text></g>
  </g>`;
}
export class RelationMap {
  constructor(stage, state, actions) {
    this.stage = stage;
    this.state = state;
    this.actions = actions;
    this.clip = "cpr-map-" + ++seq;
    stage.classList.add("rb-stage");
    stage.tabIndex = 0;
    stage.setAttribute("aria-label", t("map"));
    stage.innerHTML = `<div class="rb-reticle" aria-hidden="true"></div>
    <svg class="rb-canvas" xmlns="http://www.w3.org/2000/svg">
    <defs><clipPath id="${this.clip}"><circle r="33"/></clipPath><clipPath id="${this.clip}-square"><rect x="-33" y="-33" width="66" height="66" rx="5"/></clipPath></defs>
    <g class="rb-world"></g><rect class="rb-box" hidden=""></rect></svg>
    <div class="rb-legend"></div>
    <div class="rb-zoom">${icon("out", "minus", "zoomOut")}<output></output>${icon("in", "plus", "zoomIn")}${icon("fit", "expand", "fit")}${icon("resetMap", "arrows-rotate", "resetMap")}${icon("help", "circle-question", "mapHelp")}</div>
    <div class="rb-help" hidden>${t("mapHelp")}</div>`;
    this.world = stage.querySelector(".rb-world");
    this.svg = stage.querySelector("svg");
    this.box = stage.querySelector(".rb-box");
    stage.onclick = (ev) => this.click(ev);
    stage.onpointerdown = (ev) => this.down(ev);
    stage.oncontextmenu = (ev) => ev.preventDefault();
    stage.onwheel = (ev) => {
      ev.preventDefault();
      ev.stopPropagation();
      if (!this.drag) this.zoom(ev.deltaY > 0 ? 0.88 : 1.14, this.local(ev));
    };
    stage.onkeydown = (ev) => {
      if (ev.key === "Escape") {
        this.end(true);
        this.select([]);
        stage.querySelector(".rb-help").hidden = true;
      } else if ((ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === "a") {
        this.select([...this.byId.keys()]);
      } else if (
        ev.key === "Enter" &&
        ev.target.closest("[data-node],[data-edge]")
      )
        this.click(ev);
      else return;
      ev.preventDefault();
      ev.stopPropagation();
    };
    this.panel = stage.closest(".rb-root,.cp-relations");
    this.lifecycle = new AbortController();
    const peek = (ev) => {
      if (this.drag) return;
      const item = ev.target.closest("[data-edge],[data-link-id]");
      this.peek(item?.dataset.edge ?? item?.dataset.linkId);
    };
    for (const type of ["pointerover", "focusin"])
      this.panel.addEventListener(type, peek, {
        signal: this.lifecycle.signal,
      });
    for (const type of ["pointerleave", "focusout"])
      this.panel.addEventListener(type, () => this.peek(), {
        signal: this.lifecycle.signal,
      });
    this.observer = new ResizeObserver(() => {
      if (!this.state.manual && this.nodes) this.fit();
      const list = this.panel.querySelector(".cr-list");
      const row = list?.querySelector('[aria-pressed="true"]');
      if (
        row &&
        row.getBoundingClientRect().bottom > list.getBoundingClientRect().bottom
      )
        row.scrollIntoView({ block: "nearest" });
    });
    this.observer.observe(stage);
  }
  peek(id) {
    if (id === this.hoverId) return;
    for (const el of this.lit ?? []) el.classList.remove("rb-lit");
    this.hoverId = id;
    const edge = this.edges?.find((g) => g.link.id === id);
    this.lit = [];
    if (!edge) return;
    this.lit = [
      edge.tag,
      edge.wire,
      this.refs.get(edge.link.from),
      this.refs.get(edge.link.to),
      ...this.panel.querySelectorAll(`[data-link-id="${id}"]`),
    ];
    for (const el of this.lit) el.classList.add("rb-lit");
  }
  destroy() {
    this.lifecycle.abort();
    this.peek();
    this.observer.disconnect();
    this.end(true);
  }
  update({ nodes, links }, selected = [], active = "", focus = "") {
    this.end(true);
    const s = this.state;
    s.positions ??= new Map();
    s.bends ??= new Map();
    const key = JSON.stringify([
      nodes.map((n) => n.id),
      links.map((l) => l.id),
    ]);
    if (s.key !== key) {
      s.key = key;
      s.manual = false;
    }
    this.original = new Map(nodes.map((n) => [n.id, { x: n.x, y: n.y }]));
    this.nodes = nodes.map((n) => ({ ...n, ...s.positions.get(n.id) }));
    this.links = links;
    this.byId = new Map(this.nodes.map((n) => [n.id, n]));
    this.focus = focus;
    this.selection = selected;
    this.active = active;
    this.paint();
    if (!s.manual) this.fit();
    else this.transform();
    const legend = new Map(links.map((l) => [caption(l), l.kind]));
    const keyBar = this.stage.querySelector(".rb-legend");
    keyBar.innerHTML = [...legend]
      .map(
        ([label, kind]) =>
          `<span class="rb-${kinds[kind]}">${kindIcon(kind)}${e(label)}</span>`,
      )
      .join("");
    keyBar.hidden = !legend.size;
  }
  paint() {
    this.peek();
    this.edges = geometry(this.nodes, this.links, this.state.bends, caption);
    this.world.innerHTML =
      this.edges.map(wire).join("") +
      this.edges.map(tag).join("") +
      this.nodes
        .map((n) => token(n, this.clip, this.actions.canLink(n.id), this.focus))
        .join("") +
      '<path class="rb-guide" d=""/>';
    this.refs = new Map(
      [...this.world.querySelectorAll(".rb-node")].map((el) => [
        el.dataset.node,
        el,
      ]),
    );
    const lines = this.world.querySelectorAll(".rb-wire"),
      labels = this.world.querySelectorAll(".rb-label");
    this.edges.forEach((g, i) => {
      g.wire = lines[i];
      g.tag = labels[i];
    });
    this.highlight();
  }
  highlight() {
    const ids = this.selection;
    const set = neighborhood(this.links, ids);
    for (const [id, el] of this.refs) {
      el.classList.toggle("rb-selected", ids.includes(id));
      el.classList.toggle("rb-dim", !!ids.length && !set.nodes.has(id));
    }
    for (const g of this.edges) {
      for (const el of [g.wire, g.tag]) {
        el.classList.toggle(
          "rb-selected",
          this.active ? g.link.id === this.active : set.edges.has(g.link.id),
        );
        el.classList.toggle(
          "rb-dim",
          !!ids.length && !set.edges.has(g.link.id),
        );
      }
    }
  }
  select(ids, active = "") {
    this.selection = ids;
    this.active = active;
    this.highlight();
    this.actions.select(ids, active);
  }
  fit() {
    const w = this.stage.clientWidth,
      h = this.stage.clientHeight;
    if (!w || !h) return;
    const xs = [],
      ys = [];
    for (const p of this.nodes) {
      xs.push(p.x - 86, p.x + 86);
      ys.push(p.y - 49, p.y + 72);
    }
    for (const g of this.edges) {
      const { x, y } = g.box;
      xs.push(x - g.w / 2 - 5, x + g.w / 2 + 5);
      ys.push(y - 16, y + 16);
      const mid = point(g, 0.5);
      xs.push(mid.x);
      ys.push(mid.y);
    }
    if (!xs.length) {
      xs.push(-100, 100);
      ys.push(-100, 100);
    }
    const x = Math.min(...xs),
      y = Math.min(...ys),
      width = Math.max(...xs) - x,
      height = Math.max(...ys) - y;
    const z = clamp(Math.min((w - 24) / width, (h - 94) / height), 0.05, 1.35);
    this.state.camera = {
      z,
      x: w / 2 - (x + width / 2) * z,
      y: h / 2 - 6 - (y + height / 2) * z,
    };
    this.state.manual = false;
    this.transform();
  }
  transform() {
    const c = this.state.camera;
    // Keep labels legible at fit-to-window zoom, even on compact sheets.
    this.world.style.setProperty("--rb-label-scale", clamp(0.94 / c.z, 1, 1.3));
    this.world.setAttribute("transform", `${pos(c)} scale(${c.z})`);
    this.stage.querySelector("output").textContent =
      Math.round(c.z * 100) + "%";
  }
  local(ev) {
    const r = this.svg.getBoundingClientRect();
    return {
      x: ((ev.clientX - r.left) * this.svg.clientWidth) / r.width,
      y: ((ev.clientY - r.top) * this.svg.clientHeight) / r.height,
    };
  }
  toWorld(ev) {
    const p = this.local(ev),
      c = this.state.camera;
    return { x: (p.x - c.x) / c.z, y: (p.y - c.y) / c.z };
  }
  zoom(
    factor,
    p = { x: this.stage.clientWidth / 2, y: this.stage.clientHeight / 2 },
  ) {
    const c = this.state.camera,
      z = clamp(c.z * factor, 0.05, 3);
    this.state.camera = {
      x: p.x - ((p.x - c.x) * z) / c.z,
      y: p.y - ((p.y - c.y) * z) / c.z,
      z,
    };
    this.state.manual = true;
    this.transform();
  }
  click(ev) {
    ev.stopPropagation();
    if (this.moved && ev.detail && !ev.target.closest("[data-rb]")) {
      this.moved = false;
      return;
    }
    const action = ev.target.closest("[data-rb]")?.dataset.rb;
    if (action === "fit") return this.fit();
    if (action === "resetMap") {
      this.state.bends.clear();
      this.state.positions.clear();
      for (const n of this.nodes) Object.assign(n, this.original.get(n.id));
      this.paint();
      return this.fit();
    }
    const help = this.stage.querySelector(".rb-help");
    if (action === "help") {
      help.hidden = !help.hidden;
      return;
    }
    help.hidden = true;
    if (action === "in" || action === "out")
      return this.zoom(action === "in" ? 1.2 : 1 / 1.2);
    const id = ev.target.closest("[data-node]")?.dataset.node;
    const edge = ev.target.closest("[data-edge]")?.dataset.edge;
    if (id) {
      if (ev.ctrlKey || ev.metaKey) {
        const ids = new Set(this.selection);
        if (!ids.delete(id)) ids.add(id);
        return this.select([...ids]);
      }
      if (ev.target.closest(".rb-handle")) return this.actions.connect(id);
      if (ev.detail === 2) {
        const n = this.byId.get(id);
        if (n.picture) return openPicture(n);
        const actor = game.actors.get(id);
        if (actor?.testUserPermission(game.user, "OBSERVER"))
          actor.sheet.render({ force: true });
        return;
      }
      this.select([id]);
    } else if (edge) {
      const l = this.links.find((l) => l.id === edge);
      if (l) this.select([l.from, l.to], edge);
    } else if (this.svg.contains(ev.target)) this.select([]);
  }
  down(ev) {
    if (this.drag || !this.svg.contains(ev.target) || ev.button > 2) return;
    ev.stopPropagation();
    this.moved = false;
    const id = ev.target.closest("[data-node]")?.dataset.node;
    const edge = ev.target.closest("[data-edge]")?.dataset.edge;
    const multi = ev.ctrlKey || ev.metaKey || ev.shiftKey;
    let mode = "pan";
    if (!ev.button) {
      if (id)
        mode =
          (ev.shiftKey || ev.target.closest(".rb-handle")) &&
          this.actions.canLink(id)
            ? "link"
            : "move";
      else if (edge) mode = "bend";
      else if (multi) mode = "box";
    }
    const moving =
      mode === "move" && this.selection.includes(id) && !this.active
        ? this.selection
        : [id];
    this.drag = {
      mode,
      id,
      pointer: ev.pointerId,
      start: this.local(ev),
      camera: { ...this.state.camera },
      edge: this.edges.find((g) => g.link.id === edge),
      origins: new Map(
        moving.filter(Boolean).map((key) => [key, { ...this.byId.get(key) }]),
      ),
    };
    this.stage.focus({ preventScroll: true });
    this.stage.onpointermove = (m) => this.move(m);
    this.stage.onpointerup = (m) => {
      if (m.pointerId === ev.pointerId) this.end(false);
    };
    this.stage.onpointercancel = this.stage.onlostpointercapture = () =>
      this.end(true);
    this.stage.onpointerleave = () => {
      if (!this.moved) this.end(true);
    };
  }
  move(ev) {
    const d = this.drag;
    if (!d || d.pointer !== ev.pointerId) return;
    const p = this.local(ev),
      dx = p.x - d.start.x,
      dy = p.y - d.start.y;
    if (!this.moved && Math.hypot(dx, dy) < 4) return;
    if (!this.moved) {
      this.moved = true;
      this.stage.setPointerCapture(ev.pointerId);
    }
    const z = d.camera.z;
    if (d.mode === "pan") {
      this.state.manual = true;
      this.state.camera = { x: d.camera.x + dx, y: d.camera.y + dy, z };
      this.transform();
      return;
    }
    const w = this.toWorld(ev);
    if (d.mode === "box") {
      const x = Math.min(p.x, d.start.x),
        y = Math.min(p.y, d.start.y);
      this.box.removeAttribute("hidden");
      for (const [k, v] of Object.entries({
        x,
        y,
        width: Math.abs(dx),
        height: Math.abs(dy),
      }))
        this.box.setAttribute(k, v);
      d.inside = this.nodes
        .filter(
          (n) =>
            Math.abs(n.x * z + d.camera.x - x - Math.abs(dx) / 2) <=
              Math.abs(dx) / 2 &&
            Math.abs(n.y * z + d.camera.y - y - Math.abs(dy) / 2) <=
              Math.abs(dy) / 2,
        )
        .map((n) => n.id);
      for (const [id, el] of this.refs)
        el.classList.toggle("rb-target", d.inside.includes(id));
      return;
    }
    if (d.mode === "link") {
      const a = this.byId.get(d.id);
      this.world
        .querySelector(".rb-guide")
        .setAttribute("d", `M${a.x} ${a.y}L${w.x} ${w.y}`);
      d.to = this.nodes.find(
        (n) => n !== a && Math.hypot(n.x - w.x, n.y - w.y) < 45,
      )?.id;
      for (const [id, el] of this.refs)
        el.classList.toggle("rb-target", d.to === id);
      return;
    }
    if (d.mode === "bend") {
      const c = d.edge.chord;
      d.bend = clamp(
        Math.round((w.x - c.x) * c.nx + (w.y - c.y) * c.ny),
        -1000,
        1000,
      );
    } else {
      for (const [id, n] of d.origins) {
        const a = this.byId.get(id);
        a.x = Math.round(n.x + dx / z);
        a.y = Math.round(n.y + dy / z);
        this.refs.get(id).setAttribute("transform", pos(a));
      }
    }
    if (!this.frame)
      this.frame = requestAnimationFrame(() => {
        this.frame = 0;
        for (const g of this.edges) {
          const l = g.link;
          if (g !== d.edge && !d.origins.has(l.from) && !d.origins.has(l.to))
            continue;
          const path = curve(
            this.byId.get(l.from),
            this.byId.get(l.to),
            d.bend ?? g.bend,
          );
          for (const el of g.wire.querySelectorAll(
            ".rb-hit,.rb-line,.rb-sheath",
          ))
            el.setAttribute("d", line(path));
          g.wire
            .querySelector(".rb-arrow")
            ?.setAttribute("transform", arrow(path));
          g.tag.setAttribute("transform", pos(point(path, 0.5)));
        }
      });
  }
  end(cancel) {
    const d = this.drag;
    if (!d) return;
    this.drag = null;
    const s = this.stage;
    s.onpointermove =
      s.onpointerup =
      s.onpointercancel =
      s.onpointerleave =
      s.onlostpointercapture =
        null;
    if (s.hasPointerCapture(d.pointer)) s.releasePointerCapture(d.pointer);
    if (!this.moved) return;
    cancelAnimationFrame(this.frame);
    this.frame = 0;
    this.box.setAttribute("hidden", "");
    this.world.querySelector(".rb-guide").setAttribute("d", "");
    for (const el of this.refs.values()) el.classList.remove("rb-target");
    if (d.mode === "pan") return;
    if (d.mode === "link") {
      if (!cancel && d.to && this.actions.canLink(d.id))
        this.actions.connect(d.id, d.to);
      return;
    }
    if (d.mode === "box") {
      if (!cancel) this.select([...new Set([...this.selection, ...d.inside])]);
      return;
    }
    if (d.mode === "bend") {
      if (!cancel) this.state.bends.set(d.edge.link.id, d.bend);
    } else {
      const positions = new Map();
      for (const [id, orig] of d.origins) {
        const n = this.byId.get(id);
        if (cancel) Object.assign(n, orig);
        else positions.set(id, { x: n.x, y: n.y });
      }
      if (!cancel) {
        if (this.actions.move) this.actions.move(positions);
        else for (const [id, p] of positions) this.state.positions.set(id, p);
      }
    }
    this.paint();
  }
}
export function openPicture(n) {
  if (n?.picture)
    return new foundry.applications.apps.ImagePopout({
      src: n.img,
      window: { title: n.name },
    }).render({ force: true });
}
