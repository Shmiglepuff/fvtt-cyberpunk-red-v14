import { feature } from "../../night-city/registry.js";
import {
  geometry,
  networks,
  projection,
  iceTypes,
  demons,
  kinds,
  devices,
  normalize,
} from "./site-engine.js";
import {
  edit,
  dbRead,
  send,
  siteId,
  registerService,
  readyArchive,
} from "./site-service.js";
import { esc, t as siteText } from "./site-strings.js";
import { t as opsText } from "../../ops/core.js";
const t = (k) => (k === "terminalHelp" ? opsText(k) : siteText(k));
import { guns, magazine } from "./site-turret.js";
import { mapView, initMap, tint, heat, radar, effect } from "./site-map.js";
import { introduction } from "./site-layout.js";
import { iceModel } from "./site-ice.js";
const { ApplicationV2, DialogV2 } = foundry.applications.api;
const glyph = {
  password: "lock",
  file: "file-lines",
  controlnode: "sliders",
  blackice: "skull",
  fog: "question",
  door: "door-open",
  camera: "video",
  light: "lightbulb",
  turret: "crosshairs",
  manual: "sliders",
};
const icon = (name) =>
  '<i aria-hidden="true" class="fa-solid fa-' + name + '"></i>';
function btn(op, label, id = "", css = "", off = false, ico = "") {
  return `<button type="button" class="${css}" data-site="${op}" data-id="${esc(id)}" ${off ? "disabled" : ""}>${ico ? icon(ico) : ""}${esc(label)}</button>`;
}
const msg = (x) => '<p class="ns-msg">' + esc(x) + "</p>";
const tip = (x) => "<small>" + esc(x) + "</small>";
const head = (x) => "<h3>" + esc(x) + "</h3>";
const opts = (entries, val) =>
  entries
    .map(
      ([key, text]) =>
        `<option value="${esc(key)}" ${key === val ? "selected" : ""}>${esc(text)}</option>`,
    )
    .join("");
const pairs = (keys) =>
  keys.map((k) => [k, k === "terminal" ? opsText(k) : t(k)]);
const field = (key, label, value, choices = null, extra = "") =>
  `<label class="ns-field"><span>${esc(label)}</span>${choices ? '<select data-key="' + key + '">' + opts(choices, value) + "</select>" : extra === "area" ? '<textarea rows="4" data-key="' + key + '">' + esc(value) + "</textarea>" : `<input data-key="${key}" value="${esc(value)}" ${extra}>`}</label>`;
const titled = (f) =>
  f.kind === "fog"
    ? t("fog")
    : f.name ||
      (f.kind === "blackice"
        ? t(f.ice?.[0]?.kind || (typeof f.ice === "string" ? f.ice : "cleared"))
        : t(f.kind));
function graph(nodes, pick, loc = "", members = []) {
  const { levels, rows, w, h } = geometry(nodes);
  const dx = 206,
    dy = 88,
    wide = w * dx,
    tall = (h + 1) * dy;
  let lines = "",
    cards = "";
  const cx = (n) => rows[n] * dx + dx / 2,
    cy = (n) => levels[n] * dy + dy / 2;
  for (const f of nodes) {
    const x = cx(f.id),
      y = cy(f.id),
      known = f.kind !== "fog",
      hot =
        (f.kind === "blackice" && !!f.ice?.length) ||
        f.ice?.some?.((g) => g.chase);
    if (f.parent && f.parent in rows)
      lines +=
        '<path d="M' +
        cx(f.parent) +
        " " +
        cy(f.parent) +
        " V" +
        (y - dy / 2) +
        " H" +
        x +
        " V" +
        y +
        '" ' +
        (!known ? 'stroke-dasharray="4 5"' : "") +
        "/>";
    const mark = f.passed || f.copied || f.owned;
    const here = loc === f.id;
    const who = members
      .filter((m) => m.loc === f.id)
      .map((m) => m.name)
      .join(", ");
    const sub = f.owned
      ? "● " + (f.device === "terminal" ? opsText("terminal") : t(f.device))
      : here
        ? t("here")
        : who ||
          (!known
            ? t("fog")
            : mark
              ? t("done")
              : hot
                ? t("blackice")
                : f.kind === "controlnode"
                  ? t(f.device)
                  : t(f.kind));
    const title = titled(f);
    cards += `<button type="button" style="width:190px;height:68px;left:${x - 95}px;top:${y - 34}px" data-site="pick" data-id="${esc(f.id)}" class="ns-node ${f.owned ? "ops-owned" : ""} ${hot ? "ns-hot" : ""} ${!known ? "ns-fog" : ""} ${here ? "ns-here" : ""} ${pick === f.id ? "ns-selected" : ""}" title="${esc(title + " · " + sub)}">
 ${icon(mark ? "check" : glyph[f.kind === "controlnode" ? f.device : f.kind] || "circle")}<span><small>${String(f.level || levels[f.id] + 1).padStart(2, "0")} / ${esc(sub)}</small><b>${esc(title)}</b></span></button>`;
  }
  return `<div class="ns-canvas"><div class="ns-grid" style="width:${wide}px;height:${tall}px"><svg width="${wide}" height="${tall}" fill="none" stroke="currentColor" stroke-width="2">${lines}</svg>${cards}</div></div>`;
}
function map(app, ...args) {
  return mapView(app, graph, titled, ...args);
}
function keep(el, html, focus = false, rebuild = () => {}) {
  el.querySelector(".ni-plane")?.stopNetResize?.();
  const old = el.querySelector(".ns-node:focus")?.dataset.id;
  const positions = [...el.querySelectorAll(".ns-scroll,.ns-canvas")].map(
    (x) => [x.scrollLeft, x.scrollTop],
  );
  el.innerHTML = html;
  rebuild();
  if (old)
    Array.from(el.querySelectorAll(".ns-node"))
      .find((b) => b.dataset.id === old)
      ?.focus({ preventScroll: true });
  el.querySelectorAll(".ns-scroll,.ns-canvas").forEach((x, i) => {
    if (positions[i]) x.scrollTo(...positions[i]);
  });
  if (focus)
    el.querySelector(".ns-selected")?.scrollIntoView({
      block: "nearest",
      inline: "nearest",
    });
}
const floor = (kind, parent = "", name = "", extra = {}) => ({
  id: siteId(),
  parent,
  kind,
  name,
  dv: 8,
  device: "manual",
  target: "",
  ice: "raven",
  ...extra,
});
function template(empty = false) {
  const entry = floor("password", "", "", { dv: 6 }),
    cam = floor("controlnode", entry.id, t("cameras"), {
      device: "manual",
      command: t("rotate"),
      dv: 6,
    });
  const gate = floor("controlnode", cam.id, t("gate"), {
    command: t("openDoor"),
  });
  const bird = floor("blackice", cam.id),
    file = floor("file", bird.id, t("list"), { text: t("fileExample") });
  const center = canvas.scene ? canvas.stage.pivot : { x: 0, y: 0 };
  return {
    id: siteId(),
    scene: canvas.scene?.id || "",
    point: t("panel"),
    x: Math.round(center.x),
    y: Math.round(center.y),
    token: "",
    name: empty ? t("new") : t("terminal"),
    range: 6,
    active: false,
    hidden: false,
    show: true,
    brief: empty ? "" : t("mission"),
    nodes: empty ? [entry] : [entry, cam, gate, bird, file],
  };
}
function fromItem(item) {
  const p = template(true);
  p.name = item.name;
  p.nodes = [];
  const previous = {};
  const rows = [...item.system.floors].sort(
    (a, b) => a.floor - b.floor || a.branch.localeCompare(b.branch),
  );
  for (const f of rows) {
    const kind = f.content.split(".").pop().toLowerCase();
    const parent =
      previous[f.branch] ||
      p.nodes.filter((e) => e.depth < +f.floor).at(-1)?.id ||
      p.nodes.at(-1)?.id ||
      "";
    const n = floor(kinds.includes(kind) ? kind : "blackice", parent, "", {
      dv: Number(f.dv) || 8,
      ice: f.blackice?.split(".").pop() || "raven",
      text: f.description || "",
      depth: +f.floor,
    });
    p.nodes.push(n);
    previous[f.branch] = n.id;
  }
  return normalize(p);
}
function targetChoices(p, f) {
  const scene = game.scenes.get(p.scene);
  const list = [["", t("choose")]];
  if (!scene) return list;
  if (f.device === "door")
    for (const w of scene.walls.filter((w) => w.door))
      list.push([
        w.id,
        (w.name || t("door")) +
          " · " +
          w.c.slice(0, 2).join(", ") +
          " #" +
          w.id.slice(-4),
      ]);
  else
    for (const e of f.device === "light" ? scene.lights : scene.tokens)
      list.push([e.id, (e.name || t(f.device)) + " · " + e.x + ", " + e.y]);
  return list;
}
const warn = (e) => ui.notifications.warn(t(e.message) || e.message);
const confirm = (label) =>
  DialogV2.confirm({
    window: { title: t("editor") },
    content: msg(label),
    rejectClose: false,
  });
const number = 'type="number" step="1"';
const check = (k, l, v) =>
  `<label class="ns-check"><input type="checkbox" data-key="${k}" ${v ? "checked" : ""}>${esc(t(l))}</label>`;
class Editor extends ApplicationV2 {
  static DEFAULT_OPTIONS = {
    id: "cpr-site-editor",
    position: { width: 1100, height: 730 },
    window: { resizable: true, icon: "fa-solid fa-diagram-project" },
    classes: ["ns-editor"],
  };
  get title() {
    return t("editor") + (this.p?.name ? " · " + this.p.name : "");
  }
  constructor(options = {}) {
    super(options);
    const plans = dbRead().plans;
    this.load(
      plans.find((x) => x.scene === canvas.scene?.id) || plans[0] || template(),
    );
  }
  load(p) {
    this.p = p;
    this.pick = p.nodes[0].id;
    this.dirty = false;
    this.live = false;
    this.undo = [];
    this.preview = "";
  }
  async _renderHTML() {
    return (
      '<div class="ns ns-edit" aria-label="' + esc(this.title) + '"></div>'
    );
  }
  _replaceHTML(html, content) {
    content.innerHTML = html;
    this.box = content.querySelector(".ns-edit");
  }
  _onRender() {
    this.box = this.element.querySelector(".ns-edit");
    this.box.addEventListener("input", (e) => this.input(e));
    this.box.addEventListener("change", (e) => {
      if (
        e.target.dataset.key &&
        e.target.matches("select,input[type=checkbox]")
      )
        this.paint();
    });
    this.box.addEventListener("click", (e) => {
      const b = e.target.closest("[data-site]");
      if (b) this.click(b).catch(warn);
    });
    this.paint();
  }
  async close(o) {
    if (!this.dirty || (await confirm(t("discard")))) {
      this.box?.querySelector(".ni-plane")?.stopNetResize?.();
      return super.close(o);
    }
  }
  refreshSite() {
    if ((this.live || this.preview) && !this.box?.querySelector("input:focus"))
      this.paint();
    else if (this.box) {
      const reload = this.box.querySelector('[data-site="reloadGun"]');
      if (reload && this.node?.target && !this.dirty && this.p.stamp) {
        const { ammo, capacity } = magazine(dbRead(), this.p, this.node, null);
        reload.disabled = ammo >= capacity;
        reload.innerHTML =
          icon("rotate") + esc(t("reloadGun") + " · " + ammo + "/" + capacity);
      }
      const tab = this.box.querySelector('[data-site="live"]');
      if (tab)
        tab.textContent =
          t("session") +
          " · " +
          Object.keys(dbRead().runs[this.p.id]?.members ?? {}).length;
    }
  }
  get node() {
    return this.p.nodes.find((n) => n.id === this.pick);
  }
  backup() {
    this.undo.push(JSON.stringify(this.p));
    if (this.undo.length > 25) this.undo.shift();
    this.dirty = true;
  }
  input(e) {
    const el = e.target,
      k = el.dataset.key;
    if (!k) return;
    const obj = k.startsWith("f.") ? this.node : this.p;
    const name = k.split(".").pop();
    if (el.dataset.recorded !== "y") {
      this.backup();
      el.dataset.recorded = "y";
    }
    obj[name] =
      el.type === "checkbox"
        ? el.checked
        : el.type === "number"
          ? Number(el.value)
          : el.value;
    if (name === "device") obj.target = "";
    if (name === "gun") obj.capacity = guns[obj.gun].capacity;
    if (name === "scene") {
      this.p.token = "";
      this.p.active = false;
      for (const f of this.p.nodes) f.target = "";
    }
    if (name === "name" && obj === this.node) {
      const label = this.box.querySelector(".ns-selected b, .nv-chosen b");
      if (label) label.textContent = titled(this.node);
    }
    this.dirty = true;
    this.box.querySelector('[data-site="save"]').textContent = t("save") + " *";
  }
  paint(focus = false) {
    if (!this.box) return;
    const caption = this.element.querySelector(".window-title");
    if (caption) caption.textContent = this.title;
    const p = this.p,
      db = dbRead(),
      r = db.runs[p.id],
      members = Object.values(r?.members ?? {}),
      f = this.node;
    tint(this.box, p.palette);
    if (this.preview) {
      const run =
        this.preview === "start" || !r?.members[this.preview]
          ? introduction(p)
          : projection(p, r, this.preview);
      const what = run.nodes.find((n) => n.id === run.loc);
      keep(
        this.box,
        '<div class="ns-bar"><b>' +
          esc(p.name) +
          "</b>" +
          tip(t("preview")) +
          '<span class="ns-fill"></span>' +
          btn("backEdit", t("edit"), "", "ns-main", false, "arrow-left") +
          '</div><div class="ns-work ns-two"><section class="ns-map">' +
          map(this, run.nodes, run.loc, run.loc, run.companions) +
          '</section><section class="ns-scroll">' +
          head(titled(what)) +
          msg(this.preview === "start" ? t("startView") : t("liveView")) +
          msg(p.brief) +
          what.ice.map(heat).join("") +
          "</section></div>",
        true,
        () => initMap(this, this.box, () => this.paint(true)),
      );
      return;
    }
    const library = db.plans.map((x) => [
      x.id,
      (x.active ? "● " : "○ ") + x.name,
    ]);
    if (!library.some(([id]) => id === p.id)) library.push([p.id, p.name]);
    const top = `<div class="ns-bar"><select data-library>${opts(library, p.id)}</select>${btn("load", t("load"))}${btn("new", t("new"), "", "", false, "plus")}${btn("preset", t("terminal"))}${btn("builder", game.i18n.lang.startsWith("ru") ? "Бой" : "Encounter", "", "", false, "shuffle")}${btn("clone", t("clone"))}<div class="ns-fill"></div>${btn("live", this.live ? t("edit") : t("session") + " · " + members.length, "", this.live ? "ns-gold" : "")}${btn("save", t("save") + (this.dirty ? " *" : ""), "", "ns-main", this.live || !!members.length, "floppy-disk")}</div>`;
    const status = msg(
      !gmActive()
        ? t("activeGM")
        : members.length
          ? t("running")
          : p.active
            ? t("published")
            : t("draft"),
    );
    const left =
      head(t("access")) +
      field("name", t("name"), p.name) +
      field("scene", t("sceneName"), p.scene, [
        ["", t("choose")],
        ...game.scenes.map((s) => [s.id, s.name]),
      ]) +
      field("palette", t("netColor"), p.palette || "neon", pairs(networks)) +
      field("point", t("point"), p.point) +
      field("token", t("anchor"), p.token, [
        ["", t("coords")],
        ...(game.scenes
          .get(p.scene)
          ?.tokens?.map((v) => [v.id, v.name + " · " + v.x + ", " + v.y]) ||
          []),
      ]) +
      (p.token
        ? ""
        : '<div class="ns-row">' +
          field("x", "X", p.x, null, number) +
          field("y", "Y", p.y, null, number) +
          "</div>" +
          btn(
            "center",
            t("center"),
            "",
            "",
            p.scene !== canvas.scene?.id,
            "location-crosshairs",
          ) +
          btn(
            "place",
            t("pickPoint"),
            "",
            "",
            p.scene !== canvas.scene?.id,
            "map-pin",
          )) +
      field("range", t("meters"), p.range, null, number) +
      field("brief", t("goal"), p.brief, null, "area") +
      field("demon", t("demon"), p.demon || "", [
        ["", t("none")],
        ...pairs(Object.keys(demons)),
      ]) +
      check("hidden", "hidden", p.hidden) +
      check("show", "show", p.show) +
      check("active", "publish", p.active) +
      status;
    const graphPane = `<section class="ns-map"><div class="ns-bar"><b>${esc(p.name)}</b><span class="ns-fill"></span>${tip(t("floors") + " " + p.nodes.length)}</div>${map(this, p.nodes, this.pick, "", members, null, true)}<div class="ns-bar">${btn("child", t("child"), "", "ns-main", false, "plus")}${btn("branch", t("branch"), "", "", !f.parent, "code-branch")}${btn("undo", t("undo"), "", "", !this.undo.length, "rotate-left")}${btn("preview", t("preview"), "start", "", "", "eye")}</div></section>`;
    const controls =
      f.kind === "controlnode"
        ? field("f.device", t("device"), f.device, pairs(devices)) +
          (f.device !== "manual"
            ? field("f.target", t("target"), f.target, targetChoices(p, f))
            : "") +
          (f.device === "turret"
            ? gunFields(db, p, f, this.dirty)
            : field("f.command", t("command"), f.command || "")) +
          msg(t(f.device + "Help"))
        : "";
    const options =
      f.kind === "blackice"
        ? field("f.ice", t("blackice"), f.ice, pairs(Object.keys(iceTypes))) +
          field("f.support", t("blackice") + " 02", f.support || "", [
            ["", "—"],
            ...pairs(Object.keys(iceTypes)),
          ]) +
          '<div class="ni-library ni-bestiary">' +
          Object.keys(iceTypes)
            .map(
              (k) =>
                '<button class="' +
                (k === f.ice ? "ni-active" : "") +
                '" type="button" data-site="beast" data-id="' +
                k +
                '" title="' +
                esc(t(k)) +
                '">' +
                iceModel(k) +
                "<small>" +
                esc(t(k)) +
                "</small></button>",
            )
            .join("") +
          "</div>" +
          msg(t("iceStats") + " " + iceTypes[f.ice].slice(0, 5).join(" / "))
        : field("f.dv", t("dv"), f.dv, null, number);
    const parent = f.parent
      ? field(
          "f.parent",
          t("parentName"),
          f.parent,
          p.nodes
            .slice(0, p.nodes.indexOf(f))
            .map((x, i) => [x.id, i + 1 + " · " + titled(x)]),
        )
      : "";
    const right =
      head(t("floor") + " " + (geometry(p.nodes).levels[f.id] + 1)) +
      field("f.kind", t("type"), f.kind, pairs(kinds)) +
      field("f.name", t(f.kind === "file" ? "filename" : "label"), f.name) +
      options +
      controls +
      parent +
      (f.kind === "file"
        ? field("f.text", t("fileBody"), f.text || "", null, "area")
        : f.kind === "password"
          ? field("f.secret", t("secret"), f.secret || "")
          : "") +
      field("f.note", t("private"), f.note || "", null, "area") +
      head(t("library")) +
      '<div class="ni-library">' +
      kinds
        .map(
          (k) =>
            '<button type="button" data-site="addKind" data-id="' +
            k +
            '">' +
            icon(glyph[k]) +
            " " +
            esc(t(k)) +
            "</button>",
        )
        .join("") +
      "</div>" +
      msg(t("dragFloor")) +
      btn(
        "arrange",
        t("arrange"),
        "",
        "",
        !p.nodes.some((n) => n.pos),
        "diagram-project",
      ) +
      btn("removeNode", t("removeNode"), "", "ns-warn", !f.parent, "trash");
    const footer = `<div class="ns-bar"><select data-source><option value="">${esc(t("fromItem"))}</option>${opts(game.items.filter((i) => i.type === "netarch").map((i) => [i.id, i.name]))}</select>${btn("fromItem", t("import"))}${btn("download", t("export"))}${btn("upload", t("importJson"))}<span class="ns-fill"></span>${btn("remove", t("delete"), "", "ns-warn", !!members.length || !db.plans.some((v) => v.id === p.id))}</div>`;
    keep(
      this.box,
      top +
        (this.live
          ? this.monitor(db, r)
          : `<div class="ns-work"><section class="ns-scroll">${left}</section>${graphPane}<section class="ns-scroll">${right}</section></div>` +
            footer),
      focus,
      () => initMap(this, this.box, () => this.paint(true), !this.live),
    );
  }
  monitor(db, r) {
    const p = this.p;
    const records = db.traces.filter((e) => e.plan === p.id);
    return (
      '<div class="ns-work ns-two"><section class="ns-map">' +
      map(this, p.nodes, "", "", Object.values(r?.members ?? {}), r?.guards) +
      btn("reset", t("clear"), "", "ns-warn", !r) +
      '</section><section class="ns-scroll">' +
      head(p.name) +
      (r
        ? Object.entries(r.members)
            .map(([key, m]) => {
              const v = m.virus;
              return (
                head(m.name) +
                btn("preview", t("preview"), key, "", false, "eye") +
                msg(
                  t("hp") +
                    " " +
                    (fromUuidSync(key)?.system.derivedStats?.hp?.value ?? "—") +
                    " · " +
                    t("remaining") +
                    " " +
                    (fromUuidSync(key)?.getFlag(
                      game.system.id,
                      "netrunning2070",
                    )?.netActions ?? 0),
                ) +
                r.guards
                  .filter((g) => g.target === key && g.rez > 0)
                  .map((g) => msg(t(g.kind) + " · " + g.rez + " REZ"))
                  .join("") +
                p.nodes
                  .filter((n) => r.owners[n.id]?.key === key)
                  .map((n) => msg(t("controlnode") + " · " + titled(n)))
                  .join("") +
                msg(
                  t("floor") +
                    " " +
                    (geometry(p.nodes).levels[m.loc] + 1) +
                    " · " +
                    titled(p.nodes.find((f) => f.id === m.loc)),
                ) +
                (v
                  ? msg(t(v.state) + " · " + v.text) +
                    (v.state === "pending"
                      ? '<div class="ns-row"><label>' +
                        t("dv") +
                        '<input type="number" data-dv value="8"></label><label>' +
                        t("cost") +
                        '<input type="number" data-cost value="2"></label></div><div class="ns-row">' +
                        btn("approve", t("approve"), key, "ns-main") +
                        btn("reject", t("reject"), key) +
                        "</div>"
                      : "")
                  : "") +
                '<div class="ns-row">' +
                btn("reveal", t("reveal"), key) +
                btn("disconnect", t("disconnect"), key, "ns-warn") +
                "</div>" +
                db.players[key].log.slice(0, 6).map(msg).join("")
              );
            })
            .join("")
        : msg(t("waiting"))) +
      head(t("traces")) +
      records
        .map((x) =>
          msg(
            x.name + " · " + (x.text || t("cloak")) + " · " + (x.score ?? "—"),
          ),
        )
        .join("") +
      "</section></div>"
    );
  }
  async click(b) {
    const a = b.dataset.site,
      id = b.dataset.id,
      p = this.p,
      f = this.node,
      db = dbRead();
    if (
      ["load", "new", "preset", "fromItem", "upload"].includes(a) &&
      this.dirty &&
      !(await confirm(t("discard")))
    )
      return;
    if (a === "builder") {
      return game.cpr.gmConsole.openEncounterBuilder();
    }
    if (a === "backEdit") {
      this.preview = "";
      this.paint(true);
      return;
    }
    if (this.preview) return;
    if (a === "preview") {
      this.preview = id;
      this.paint(true);
      return;
    }
    if (a === "arrange") {
      this.backup();
      for (const n of p.nodes) delete n.pos;
    }
    if (a === "beast") {
      this.backup();
      f.ice = id;
    }
    if (a === "pick") this.pick = id;
    if (a === "live") this.live = !this.live;
    if (a === "load") {
      const plan = db.plans.find(
        (x) => x.id === this.box.querySelector("[data-library]").value,
      );
      if (plan) this.load(plan);
    }
    if (a === "new" || a === "preset") this.load(template(a === "new"));
    if (a === "clone") {
      this.load({
        ...structuredClone(p),
        name: p.name + " +",
        active: false,
        stamp: null,
        id: siteId(),
      });
      this.dirty = true;
    }
    if (a === "undo") {
      this.p = JSON.parse(this.undo.pop());
      this.pick =
        this.p.nodes.find((x) => x.id === this.pick)?.id ||
        this.p.nodes.at(-1).id;
      this.dirty = true;
    }
    if (a === "child" || a === "branch" || a === "addKind") {
      this.backup();
      const n = floor(
        a === "addKind" ? id : "controlnode",
        a === "branch" ? f.parent : f.id,
      );
      p.nodes.push(n);
      this.pick = n.id;
    }
    if (a === "place") {
      const view = canvas.app.canvas || canvas.app.view;
      const ctrl = new AbortController();
      const finish = () => {
        ctrl.abort();
        this.maximize();
      };
      await this.minimize();
      ui.notifications.info(t("choosePoint"));
      window.addEventListener(
        "keydown",
        (e) => {
          if (e.key === "Escape") {
            e.stopImmediatePropagation();
            finish();
          }
        },
        { capture: true, signal: ctrl.signal },
      );
      view.addEventListener(
        "pointerdown",
        (e) => {
          e.stopImmediatePropagation();
          const rect = view.getBoundingClientRect();
          const at = canvas.stage.toLocal({
            x: e.clientX - rect.left,
            y: e.clientY - rect.top,
          });
          this.backup();
          p.x = Math.round(at.x);
          p.y = Math.round(at.y);
          finish();
          this.paint();
        },
        { capture: true, once: true, signal: ctrl.signal },
      );
      return;
    }
    if (a === "center") {
      this.backup();
      const c = canvas.stage.pivot;
      p.x = Math.round(c.x);
      p.y = Math.round(c.y);
    }
    if (a === "removeNode" && f.parent && (await confirm(t("reattach")))) {
      this.backup();
      for (const n of p.nodes) if (n.parent === f.id) n.parent = f.parent;
      p.nodes = p.nodes.filter((n) => n !== f);
      this.pick = f.parent;
    }
    if (
      a === "reloadGun" &&
      !this.dirty &&
      (await confirm(t("reloadGun") + " · " + titled(f)))
    ) {
      await edit("reloadGun", { id: p.id, stamp: p.stamp, node: f.id });
    }
    if (a === "save") {
      const data = normalize(p);
      for (const n of data.nodes)
        if (
          n.kind === "controlnode" &&
          n.device !== "manual" &&
          data.active &&
          (!n.target || !targetChoices(data, n).some(([v]) => v === n.target))
        )
          throw Error("missing");
      if (p.active && p.token && !game.scenes.get(p.scene)?.tokens.has(p.token))
        throw Error("token");
      this.p = await edit("save", p);
      this.dirty = false;
      ui.notifications.info(t("saved"));
    }
    if (a === "remove" && (await confirm(t("delete") + " · " + p.name))) {
      await edit("remove", p);
      this.load(dbRead().plans[0] || template());
    }
    if (a === "fromItem") {
      const item = game.items.get(
        this.box.querySelector("[data-source]").value,
      );
      if (!item) throw Error("choose");
      this.load(fromItem(item));
      this.dirty = true;
    }
    if (a === "download") {
      const url = URL.createObjectURL(
        new Blob([JSON.stringify(normalize(p), null, 2)], {
          type: "application/json",
        }),
      );
      const el = document.createElement("a");
      el.href = url;
      el.download = "NET-" + p.name + ".json";
      el.click();
      setTimeout(() => URL.revokeObjectURL(url), 3000);
    }
    if (a === "upload") {
      const el = document.createElement("input");
      el.type = "file";
      el.accept = ".json";
      el.onchange = async () => {
        try {
          if (!el.files.length) return;
          const plan = normalize({
            ...JSON.parse(await el.files[0].text()),
            id: siteId(),
            active: false,
          });
          this.load(plan);
          this.dirty = true;
          this.paint();
        } catch {
          warn(Error("invalidPlan"));
        }
      };
      el.click();
    }
    if (["approve", "reject", "reveal", "disconnect", "reset"].includes(a)) {
      if (["disconnect", "reset"].includes(a) && !(await confirm(t(a)))) return;
      await edit(a, {
        id: p.id,
        key: id,
        cost: Number(
          b.parentElement.previousElementSibling?.querySelector("[data-cost]")
            ?.value,
        ),
        dv: Number(
          b.parentElement.previousElementSibling?.querySelector("[data-dv]")
            ?.value,
        ),
      });
    }
    this.paint(true);
  }
}
function gmActive() {
  return game.user === game.users.activeGM;
}
export async function openEncounterDraft(network, name) {
  if (!game.user.isGM) return false;
  const editor = await openEditor();
  if (!editor || (editor.dirty && !(await confirm(t("discard"))))) return false;
  const draft = normalize({
    ...template(true),
    ...network,
    name,
    active: false,
  });
  editor.load(draft);
  editor.dirty = true;
  editor.paint(true);
  editor.bringToFront();
  return true;
}
export async function openEditor() {
  try {
    await readyArchive();
  } catch (e) {
    return warn(e);
  }
  if (!game.user.isGM) return;
  const win = foundry.applications.instances.get("cpr-site-editor");
  if (win) {
    win.maximize();
    win.bringToFront();
    return win;
  }
  const editor = new Editor({
    position: {
      width: Math.min(innerWidth - 25, 1120),
      height: Math.min(innerHeight - 40, 760),
    },
  });
  await editor.render({ force: true });
  return editor;
}

function gunFields(db, p, f, dirty) {
  const key = f.gun ?? "ar",
    gun = guns[key];
  const count = f.capacity ?? gun.capacity;
  const ammo = Math.max(
    0,
    count - (db.magazines?.[p.scene + "." + f.target]?.spent ?? 0),
  );
  return (
    field(
      "f.gun",
      t("armament"),
      key,
      Object.entries(guns).map(([v, g]) => [v, t(v) + " · " + g.damage]),
    ) +
    '<div class="ns-row">' +
    field(
      "f.capacity",
      t("mag"),
      count,
      null,
      'type="number" min="1" max="999"',
    ) +
    field(
      "f.accuracy",
      t("accuracy"),
      f.accuracy ?? 0,
      null,
      'type="number" min="-10" max="10"',
    ) +
    "</div>" +
    check("f.dodge", "autoEvade", f.dodge) +
    btn(
      "reloadGun",
      t("reloadGun") + " · " + ammo + "/" + count,
      "",
      "",
      dirty || !p.stamp || !f.target || ammo >= count,
      "rotate",
    )
  );
}
function aimPanel(ctrl, app, off) {
  const g = ctrl.gun;
  const weapon = guns[g.gun];
  const disabled = off || ctrl.used || !g.ammo;
  const aim =
    app.siteAim?.id === ctrl.id && app.siteAim.rev === app.siteData.rev
      ? app.siteAim
      : null;
  const active = aim && !disabled && aim.luck === Number(app.luckSpend ?? 0);
  let html =
    head(titled(ctrl)) +
    tip(
      t(g.gun) +
        " · " +
        weapon.damage +
        " · " +
        t("ammo") +
        " " +
        g.ammo +
        "/" +
        g.capacity,
    );
  html += radar(ctrl, active ? aim : null, disabled);
  if (active) {
    html +=
      msg(
        aim.name +
          " · " +
          aim.distance +
          " " +
          t("m") +
          " · " +
          (aim.evade ? t("evasion") : t("dv") + " " + aim.dv),
      ) +
      tip(
        t(weapon.skill) +
          " · 1d10 " +
          (aim.base < 0 ? "− " : "+ ") +
          Math.abs(aim.base) +
          (aim.luck ? " + " + aim.luck + " " + t("luckLabel") : ""),
      );
    if (aim.friendly)
      html += '<div class="ns-alert">' + esc(t("friendly")) + "</div>";
    html += chip(
      "fireGun",
      t("fireGun") + " → " + aim.name,
      ctrl.id,
      t("one"),
      false,
      true,
    );
  }
  html += chip(
    "aim",
    t(active ? "retarget" : "selectTarget"),
    ctrl.id,
    t(!g.ammo ? "dry" : ctrl.used ? "spent" : "free"),
    disabled,
    !active,
  );
  if (active) html += btn("clearAim", t("clearAim"), ctrl.id);
  else if (!disabled && game.user.targets.size === 1) {
    const target = [...game.user.targets][0];
    if (target.visible && !target.document.hidden)
      html += chip("aimCurrent", target.name, ctrl.id, t("targeted"));
  }
  return "<article>" + html + "</article>";
}
function chip(op, text, id, price, off = false, primary = false) {
  return `<button type="button" class="ns-choice ${primary ? "ns-main" : ""}" data-site="${op}" data-id="${esc(id ?? "")}" ${off ? "disabled" : ""}><span>${esc(text)}</span><small>${esc(price)}</small></button>`;
}
function runnerDuel(data, r, off) {
  const pool = data.programs.filter((p) => !r.disabled.includes(p.id));
  const blocked = (p) =>
    off ||
    r.used.includes(p.id) ||
    (p.personnel === "superglue" && r.once.includes(p.id));
  const copies = pool.filter(
    (p) => p.ice && !r.deployed.some((g) => g.id === p.id),
  );
  let html = "";
  for (const enemy of r.rivals ?? []) {
    const id = (p = "", mark = "") => [enemy.token, p, mark].join("|");
    html +=
      '<article style="border-left:2px solid #ff3158;padding:5px 8px;background:#250e1b;margin-bottom:6px"><strong style="color:#ff6581">' +
      icon("crosshairs") +
      " " +
      esc(t("duel")) +
      "</strong>" +
      head(enemy.name);
    html += chip("duel", t("zap"), id(), "1d6 · 1", off, true);
    for (const p of pool.filter((i) => i.personnel))
      html += chip(
        "duel",
        p.name,
        id(p.id),
        t("aimRunner") + " · 1",
        blocked(p),
      );
    for (const p of copies.filter((i) => !iceTypes[i.ice][6]))
      html += chip(
        "launch",
        t("launch") + " · " + p.name,
        id(p.id),
        "1",
        blocked(p),
      );
    for (const g of enemy.ice ?? [])
      for (const p of copies.filter((i) => iceTypes[i.ice][6]))
        html += chip(
          "launch",
          p.name + " → " + t(g.kind) + " · " + g.rez + " REZ",
          id(p.id, g.id),
          "1",
          blocked(p),
        );
    for (const mark of enemy.programs) {
      html +=
        '<div style="border-top:1px solid #8e3b51;margin-top:6px;padding-top:5px;color:#ffafbe">' +
        esc(t("aimSoft") + " / " + mark.name + " · " + mark.rez + " REZ") +
        "</div>";
      html += chip("duel", t("zap"), id("", mark.id), "1d6 · 1", off);
      for (const p of pool.filter((i) => i.attacker))
        html += chip(
          "duel",
          p.name,
          id(p.id, mark.id),
          p.standard + " · 1",
          blocked(p),
        );
      for (const p of copies.filter((i) => iceTypes[i.ice][6]))
        html += chip(
          "launch",
          t("launch") + " · " + p.name,
          id(p.id, mark.id),
          "1",
          blocked(p),
        );
    }
    html += "</article>";
  }
  return html;
}
function icePanel(data, r, off) {
  const installed = data.programs.filter(
    (p) => p.ice && !r.disabled.includes(p.id),
  );
  let html = r.ownPrograms?.length
    ? msg(
        t("runningNow") +
          " · " +
          r.ownPrograms.map((p) => p.name + " " + p.rez + " REZ").join(" / "),
      )
    : "";
  for (const p of installed) {
    const g = r.deployed.find((i) => i.id === p.id);
    html += g
      ? chip(
          "recall",
          t("recall") + " · " + p.name,
          g.id,
          g.rez +
            " REZ · " +
            t(g.waiting ? "patrol" : g.engaged ? "intercept" : "freeIce") +
            " · 1",
          off,
        )
      : chip(
          "launch",
          t("sentry") + " · " + p.name,
          "|" + p.id,
          "1",
          off || r.used.includes(p.id),
        );
  }
  return html;
}
function player(app, vm) {
  const result = app.siteData,
    r = result?.connected;
  const title = app.sitePage || "map";
  const tab = (v, tag, ico) =>
    btn("page", t(tag), v, title === v ? "ns-gold" : "", false, ico);
  const top =
    '<div class="ns-bar">' +
    tab("map", "map", "diagram-project") +
    tab("files", "files", "folder-open") +
    tab("log", "history", "clock-rotate-left") +
    '<span class="ns-fill"></span>' +
    tip(
      vm.callsign +
        " · " +
        t("hp") +
        " " +
        (app.actor.system.derivedStats?.hp?.value ?? "—"),
    ) +
    btn(
      "mix",
      game.i18n.lang.startsWith("ru") ? "Звук" : "Audio",
      "",
      "",
      false,
      "sliders",
    ) +
    btn("refresh", t("reload"), "", "", false, "rotate") +
    (vm.isGM
      ? btn("editor", t("editor"), "", "ns-main", false, "pen-ruler")
      : "") +
    "</div>";
  const error = app.siteError
    ? '<div class="ns-alert">' + esc(app.siteError) + "</div>"
    : "";
  if (!result)
    return top + error + msg(t(app.siteBusy ? "loading" : "offline"));
  const data = result;
  const off = !data.turn || !vm.netActions;
  const bar =
    '<footer class="ns-bar">' +
    tip(
      !data.turn
        ? t("otherTurn")
        : vm.netActions === 0
          ? t("freeMove")
          : vm.netActions === 1
            ? t("last")
            : t("budget"),
    ) +
    '<span class="ns-fill"></span>' +
    (r
      ? btn(
          r.lock ? "unsafe" : "out",
          t(r.lock ? "unsafe" : "out") + (r.lock ? "" : " · 1"),
          "",
          r.lock ? "ns-warn" : "ns-main",
          r.lock ? !data.turn : off,
          "right-from-bracket",
        )
      : "") +
    (data.combat
      ? tip(t("combat"))
      : btn("next", t("next"), "", "", false, "forward-step")) +
    "</footer>";
  if (title !== "map")
    return (
      top +
      error +
      '<section class="ns-scroll">' +
      (title === "log"
        ? head(t("history")) + data.log.map(msg).join("")
        : head(t("files")) +
          data.files
            .map(
              (f) =>
                "<article>" +
                head(f.name || t("file")) +
                tip(f.source) +
                msg(f.text) +
                btn("clipboard", t("clipboard"), f.uid) +
                (feature("cpr-agent-net")?.active
                  ? btn("agent", t("send"), f.uid)
                  : "") +
                "</article>",
            )
            .join("")) +
      msg(t("privateInfo")) +
      "</section>" +
      bar
    );
  const deck = vm.interfaceRank > 0 && vm.hasCyberdeck;
  const last =
    '<div class="ns-report">' +
    data.log.slice(0, 3).reverse().map(esc).join(" &nbsp; / &nbsp; ") +
    "</div>";
  if (!r) {
    // The session has already ended. Only render the last confirmed attacks,
    // with no route data and no actionable controls from the old session.
    const state = app.netView,
      fx = state?.fx;
    if (
      fx?.key === "exit" &&
      fx.bouts?.length &&
      !state.still &&
      (state.runnerMode ?? "first") === "first" &&
      (fx.onEnd || performance.now() - fx.start < 2500)
    ) {
      fx.onEnd = () => {
        if (state.fx === fx) {
          state.fx = null;
          paintSite(app);
        }
      };
      const node = {
        id: "cut",
        kind: "blackice",
        name: t("cut"),
        level: 1,
        ice: [],
      };
      return (
        top +
        error +
        '<div class="ns-work"><section class="ns-map"><div class="ns-bar">' +
        head(t("cut")) +
        "</div>" +
        map(app, [node], node.id, node.id, []) +
        last +
        "</section></div>"
      );
    }
    const scene = canvas.scene;
    return (
      top +
      error +
      `<div class="ns-work ns-two"><section class="ns-scroll ns-ports">${head(t("entry"))}${msg(scene?.name || t("scene"))}
  ${data.burning ? msg(t("fire")) + chip("putOut", t("putOut"), "", t("physicalLabel"), off || vm.netActions !== vm.maxNetActions) : ""}${!deck ? msg(t("deck")) : ""}${data.sites.map((s) => "<article>" + head(s.name) + tip((s.point || t("point")) + " · " + (s.distance ?? "—") + " / " + s.range + " " + t("m")) + msg(s.brief) + (Number.isFinite(s.x) ? btn("locate", t("marker"), s.id, "", false, "location-dot") : "") + chip("in", t("in"), s.id, s.ok ? t("one") : t(s.why), off || !deck || !s.ok, true) + "</article>").join("") || msg(t("noSites"))}</section>
  <section class="ns-scroll">${head(t("search"))}${msg(t("searchHint"))}${chip("search", t("search"), "", t("physicalLabel"), off || vm.netActions !== vm.maxNetActions)}${head(t("rules"))}${msg(t("intro"))}${msg(t("intro2"))}${last}</section></div>` +
      bar
    );
  }
  const f =
    r.nodes.find((n) => n.id === app.sitePick) ||
    r.nodes.find((n) => n.id === r.loc);
  const here = f.id === r.loc;
  const price = f.dv ? t("dv") + " " + f.dv + " · 1" : t("one");
  let list = "",
    description,
    risk = "";
  if (!here) {
    description = f.near
      ? t(f.ice?.length ? "risk" : f.kind === "fog" ? "blind" : "moveHint")
      : t("neighbor");
    if (f.near)
      list = chip("move", t("move"), f.id, t("free"), !data.turn, true);
    list += btn("pick", t("back"), r.loc);
  } else {
    if (f.kind === "password") {
      description = t(f.passed ? "passed" : "blocked");
      if (!f.passed)
        list =
          chip("breach", t("breach"), "", price, off, true) +
          (f.known
            ? chip("password", t("enterPass"), "", t("free"), !data.turn)
            : "");
    } else if (f.kind === "file") {
      description = f.read ? f.text : t("fileHint");
      if (!f.copied)
        list = chip("copy", t("copy"), "", t("free"), !data.turn, true);
      if (!f.read) list += chip("read", t("read"), "", price, off);
    } else if (f.kind === "controlnode") {
      description = t(f.owned ? "yours" : f.held ? "occupied" : "controlHint");
      if (!f.owned) list = chip("control", t("control"), "", price, off, true);
    } else description = t("iceHint");
    risk += runnerDuel(data, r, off);
    for (const g of [
      ...f.ice.map((g, i) => (f.ice.length > 1 ? { ...g, ordinal: i + 1 } : g)),
      ...(r.demon?.rez ? [{ ...r.demon, id: "demon", daemon: true }] : []),
    ]) {
      risk +=
        heat(g) +
        msg(t(g.daemon ? "demonHint" : g.chase ? "chase" : "waitingIce"));
      const attacks = data.programs.filter(
        (p) => p.attacker && !r.disabled.includes(p.id),
      );
      risk += attacks
        .map((p) =>
          chip(
            "attack",
            p.name,
            g.id + "|" + p.id,
            p.damage + " · 1",
            off || r.used.includes(p.id),
          ),
        )
        .join("");
      risk += chip("attack", t("zap"), g.id, "1d6 · 1", off);
      if (g.chase)
        risk += chip("slide", t("slide"), g.id, t("one"), off || r.slid);
    }
    for (const ctrl of r.nodes.filter((n) => n.owned)) {
      if (ctrl.gun) {
        list += aimPanel(ctrl, app, off);
        continue;
      }
      list += chip(
        "use",
        (ctrl.dynamic || ctrl.command || t(ctrl.device)) + " · " + titled(ctrl),
        ctrl.id,
        t(ctrl.used ? "spent" : "one"),
        off || ctrl.used,
        ctrl.id === f.id,
      );
    }
    if (f.root) {
      const v = r.virus;
      list += v
        ? msg(t(v.state) + " · " + v.text) +
          (v.state === "approved"
            ? chip(
                "virus",
                t("virus"),
                "",
                t("remaining") + " " + v.remaining,
                off,
              )
            : "")
        : chip("request", t("request"), "", t("gm"), !data.turn);
    }
  }
  const toggles = data.programs.filter(
    (p) => p.toggle && !r.disabled.includes(p.id),
  );
  const bar2 =
    '<div class="ns-bar">' +
    btn("scan", t("scan") + " · 1", "", "", off, "tower-broadcast") +
    btn("cloak", t("cloak") + " · 1", "", "", off, "eye-slash") +
    tip(r.cloak !== null ? t("cloak") + " " + r.cloak : "") +
    "</div>";
  return (
    top +
    error +
    `<div class="ns-work ns-two"><section class="ns-map"><div class="ns-bar"><b>${esc(r.name)}</b><span class="ns-fill"></span>${tip((r.distance ?? "—") + " / " + r.range + " " + t("m"))}</div>${map(app, r.nodes, f.id, r.loc, r.companions)}${bar2}${last}</section>
 <section class="ns-scroll ns-detail">${tip(t("floor") + " " + f.level + " · " + t(f.kind))}${head(titled(f))}${msg(description)}
 ${r.lock ? msg(t("locked") + " · " + r.lock) : ""}${data.burning ? msg(t("fire")) + chip("putOut", t("putOut"), "", t("physicalLabel"), off || vm.netActions !== vm.maxNetActions) : ""}
 ${risk ? '<div class="ns-danger">' + risk + "</div>" : ""}${list}
 ${here ? icePanel(data, r, off) : ""}
 ${here && toggles.length ? head(t("programs")) + toggles.map((p) => chip("program", p.name, p.id, t(r.active.includes(p.id) ? "off" : "on") + " · 1", off || (!r.active.includes(p.id) && (r.used.includes(p.id) || r.once.includes(p.id))))).join("") : ""}
 ${r.brief ? head(t("goal")) + msg(r.brief) : ""}${msg(t("selectHint"))}${msg(t("cardHelp"))}</section></div>` +
    bar
  );
}
function pane(app) {
  return app._boundRoot?.querySelector('[data-nd-part="site"]');
}
export function paintSite(app, focus = false) {
  const el = pane(app);
  if (!el || app.viewMode !== "site") return;
  const room = app.siteData?.connected;
  app.audio.network(
    !!room,
    !!room?.nodes.find((n) => n.id === room.loc)?.ice?.length,
  );
  tint(el, room?.palette);
  el.classList.toggle("ni-muted", !!app.netView?.still);
  keep(el, player(app, app._buildViewModel()), focus, () =>
    initMap(app, el, () => paintSite(app, true)),
  );
  el.classList.toggle("ns-busy", !!app.siteBusy);
}
export async function fetchSite(app, op = "view", extra = {}) {
  if (!pane(app) || app.viewMode !== "site") return;
  if (app.siteBusy) {
    if (op === "view") app.siteAgain = true;
    return;
  }
  app.siteBusy = true;
  app.siteError = "";
  paintSite(app);
  try {
    const result = await send(app.actor, op, {
      rev: app.siteData?.rev,
      luck: app.luckSpend,
      ...extra,
    });
    effect(app, app.siteData, result, op, extra);
    app.siteData = result;
    if (result.spent) app.luckSpend = 0;
    if (op !== "view") {
      app.sitePick = null;
      app.siteAim = null;
      app.refreshUi();
    }
  } catch (e) {
    app.siteError = e.message;
    if (op === "view") app.siteData = null;
    else app.siteAgain = true;
    ui.notifications.warn(e.message);
  } finally {
    app.siteBusy = false;
    paintSite(app, op !== "view");
    if (app.siteAgain) {
      app.siteAgain = false;
      void fetchSite(app);
    }
  }
}
async function prompt(title, content) {
  return DialogV2.prompt({
    window: { title },
    content,
    ok: {
      label: t("ok"),
      callback: (_, button) => button.form.querySelector("[data-answer]").value,
    },
    rejectClose: false,
  });
}
// Capture the click without changing token ownership, selection or the user's targets.
async function pickToken(app) {
  const screen = canvas.app.canvas || canvas.app.view;
  await app.minimize();
  const ctrl = new AbortController(),
    options = { capture: true, signal: ctrl.signal };
  const cursor = screen.style.cursor;
  screen.style.cursor = "crosshair";
  let timer;
  try {
    ui.notifications.info(t("clickTarget"));
    return await new Promise((resolve) => {
      timer = setTimeout(() => resolve(null), 60000);
      window.addEventListener(
        "keydown",
        (event) => {
          if (event.key === "Escape") {
            event.stopImmediatePropagation();
            resolve(null);
          }
        },
        options,
      );
      screen.addEventListener(
        "pointerdown",
        (event) => {
          event.stopImmediatePropagation();
          event.preventDefault();
          if (event.button !== 0) return resolve(null);
          const box = screen.getBoundingClientRect();
          const point = canvas.stage.toLocal({
            x: event.clientX - box.left,
            y: event.clientY - box.top,
          });
          const found = canvas.tokens.placeables.filter(
            (token) =>
              token.visible &&
              !token.document.hidden &&
              token.bounds.contains(point.x, point.y),
          );
          if (found.length === 1) resolve(found[0]);
          else
            ui.notifications.warn(t(found.length ? "overlap" : "clickTarget"));
        },
        options,
      );
    });
  } finally {
    clearTimeout(timer);
    ctrl.abort();
    screen.style.cursor = cursor;
    if (app.rendered) await app.maximize();
  }
}
async function aimAt(app, id, current, token) {
  app.siteAim = null;
  const target = token
    ? canvas.tokens.get(token)
    : current
      ? [...game.user.targets][0]
      : await pickToken(app);
  if (!target || !app.rendered || app.viewMode !== "site") return;
  if (!target.visible || target.document.hidden) throw Error("badTarget");
  const rev = app.siteData.rev;
  const aim = await send(app.actor, "aim", {
    id,
    target: target.id,
    rev,
    luck: app.luckSpend,
  });
  app.siteAim = { ...aim, id, target: target.id, rev };
}
export async function siteClick(app, b) {
  const op = b.dataset.site,
    id = b.dataset.id;
  if (op === "mix") {
    const ru = game.i18n.lang.startsWith("ru");
    const slider = (key, label) =>
      '<div class="form-group"><label>' +
      label +
      '</label><div class="form-fields"><input name="' +
      key +
      '" type="range" min="0" max="100" step="1" value="' +
      app.audio.mix[key] +
      '"></div></div>';
    const levels = await DialogV2.prompt({
      window: { title: ru ? "Звук сети" : "Network audio" },
      content:
        slider("effects", ru ? "Эффекты" : "Effects") +
        slider("ambience", ru ? "Атмосфера" : "Ambience"),
      ok: {
        label: t("ok"),
        callback: (_, button) => ({
          effects: button.form.elements.effects.valueAsNumber,
          ambience: button.form.elements.ambience.valueAsNumber,
        }),
      },
      rejectClose: false,
    });
    if (levels && app.rendered) {
      app.audio.levels(levels);
      app._saveClientPrefs();
      app.audio.cue("pick");
    }
    return;
  }
  if (op === "editor") return openEditor();
  if (op === "refresh") return fetchSite(app);
  if (op === "page" || op === "pick") {
    if (op === "page") app.sitePage = id;
    else {
      app.sitePick = id;
      app.audio.cue("pick");
    }
    paintSite(app, true);
    return;
  }
  const data = app.siteData;
  if (!data || app.siteBusy) return;
  if (op === "aim" || op === "aimCurrent" || op === "radar") {
    try {
      await aimAt(app, id, op === "aimCurrent", b.dataset.token);
    } finally {
      paintSite(app, true);
    }
    return;
  }
  if (op === "clearAim") {
    app.siteAim = null;
    paintSite(app);
    return;
  }
  if (op === "fireGun") {
    const aim = app.siteAim;
    app.siteAim = null;
    if (!aim || aim.id !== id || !canvas.tokens.get(aim.target)?.visible) {
      paintSite(app);
      throw Error("reaim");
    }
    return fetchSite(app, "use", {
      id,
      target: aim.target,
      ticket: aim.ticket,
    });
  }
  if (op === "locate") {
    const p = data.sites.find((s) => s.id === id);
    if (p) {
      await app.minimize();
      await canvas.animatePan({ x: p.x, y: p.y, duration: 350 });
      await canvas.controls.drawPing(
        { x: p.x, y: p.y },
        { color: game.user.color },
      );
    }
    return;
  }
  const extra = { id };
  if (op === "in") extra.site = id;
  if (op === "password" || op === "request") {
    extra.text = await prompt(
      t(op),
      '<input data-answer maxlength="250" required>',
    );
    if (!extra.text) return;
  }
  if (op === "duel" || op === "launch")
    [extra.target, extra.program, extra.mark] = id.split("|");
  if (op === "recall") extra.program = id;
  if (op === "attack") [extra.id, extra.program] = id.split("|");
  if (op === "slide") {
    const choices = data.connected.nodes
      .filter((f) => f.near)
      .map((f) => [f.id, f.level + " · " + titled(f)]);
    extra.to = await prompt(
      t("slide"),
      "<select data-answer>" + opts(choices) + "</select>",
    );
    if (!extra.to) return;
  }
  if (op === "clipboard" || op === "agent") {
    const f = data.files.find((x) => x.uid === id),
      text = (f.name || t("file")) + "\n" + f.text;
    if (op === "clipboard") {
      await navigator.clipboard.writeText(text);
      ui.notifications.info(t("clipboardDone"));
      return;
    }
    const api = feature("cpr-agent-net")?.api,
      me = api?.getActivePersona?.();
    const chats =
      api
        ?.getWorldState?.()
        ?.chats?.filter((c) => !c.isPublic && c.memberIds?.includes(me?.id)) ||
      [];
    if (!chats.length) throw Error("noChat");
    const chatId = await prompt(
      t("send"),
      msg(t("confirmSend")) +
        "<select data-answer>" +
        opts(chats.map((c) => [c.id, c.name || c.title || c.id])) +
        "</select>",
    );
    if (!chatId) return;
    const sent = await api.dispatch("sendMessage", { chatId, text });
    if (sent?.ok === false) throw Error("noChat");
    return api.openChat(chatId);
  }
  if (op === "unsafe" && !(await confirm(t("unsafeWarn")))) return;
  if (op === "search" && !(await confirm(t("searchHint")))) return;
  if (
    op === "next" &&
    app._getPersistedState().netActions &&
    !(await confirm(t("endWarn")))
  )
    return;
  await fetchSite(app, op, extra);
}
export function registerSite(mod, openDeck) {
  registerService(mod);
  Hooks.once("ready", () => {
    const api = Object.freeze({
      editor: openEditor,
      open: (actor) => openDeck(actor || game.user.character),
    });
    game.system.siteNet = api;
  });
  Hooks.on("renderItemDirectory", (_, html) => {
    if (!game.user.isGM || html.querySelector("[data-site-launch]")) return;
    const b = document.createElement("button");
    b.type = "button";
    b.dataset.siteLaunch = "yes";
    b.textContent = t("editor");
    b.onclick = openEditor;
    (html.querySelector(".directory-footer") || html).append(b);
  });
  Hooks.once("init", () => {
    game.keybindings.register(game.system.id, "siteDeck", {
      name: "CPR.site.site",
      editable: [{ key: "KeyN", modifiers: ["Alt"] }],
      onDown: () => {
        const actor =
          canvas.tokens?.controlled?.[0]?.actor || game.user.character;
        if (actor) openDeck(actor);
        else ui.notifications.warn(t("token"));
        return true;
      },
    });
    game.keybindings.register(game.system.id, "siteEditor", {
      name: "CPR.site.editor",
      restricted: true,
      editable: [{ key: "KeyN", modifiers: ["Shift", "Alt"] }],
      onDown: () => {
        openEditor();
        return true;
      },
    });
  });
}
