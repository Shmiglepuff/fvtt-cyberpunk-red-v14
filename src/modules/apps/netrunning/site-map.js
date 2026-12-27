import { spatialData } from "./net-spatial.js";
import { iceModel } from "./site-ice.js";
import { layout, enemies, feedback } from "./site-layout.js";
import { esc, t } from "./site-strings.js";
import { iceTypes, networks, demons } from "./site-engine.js";
import { shotLine } from "./site-turret.js";

const glyph = {
  password: "lock",
  file: "file-lines",
  controlnode: "sliders",
  blackice: "shield",
  fog: "question",
  door: "door-open",
  camera: "video",
  light: "lightbulb",
  turret: "crosshairs",
  manual: "sliders",
};
const icon = (k) => '<i class="fa-solid fa-' + k + '" aria-hidden="true"></i>';
export function tint(element, palette) {
  element.dataset.network = networks.includes(palette) ? palette : "neon";
}
export function heat(g) {
  const max = (g.daemon ? demons[g.kind]?.[1] : iceTypes[g.kind]?.[4]) ?? g.rez;
  return (
    '<div class="ni-heat">' +
    (g.daemon ? icon("microchip") : iceModel(g.kind)) +
    "<div><b>" +
    (g.ordinal ? "[" + g.ordinal + "] " : "") +
    esc(t(g.kind)) +
    "</b><small>" +
    g.rez +
    " / " +
    max +
    ' REZ</small><meter min="0" max="' +
    max +
    '" value="' +
    g.rez +
    '"></meter></div></div>'
  );
}
const base =
  '<svg viewBox="-70 -40 140 95" class="ni-base" aria-hidden="true"><path class="ni-lower" d="M-65 0v12L0 45l65-33V0ZM-65 6 0 39 65 6M0 33v12"/><path class="ni-top" d="M-65 0 0-33 65 0 0 33Z"/><path class="ni-edge" d="M-53 0 0-27 53 0 0 27Z"/><path class="ni-focus" d="M-54-10-72 0-54 10M-18 28 0 38 18 28M54 10 72 0 54-10M-18-28 0-38 18-28"/></svg>';
const action = (cmd, ico, label) =>
  '<button type="button" data-map="' +
  cmd +
  '" title="' +
  esc(t(label)) +
  '" aria-label="' +
  esc(t(label)) +
  '">' +
  icon(ico) +
  "</button>";
function mapState(app) {
  return (app.netView ??= {
    flat: false,
    zoom: 0,
    still: globalThis.matchMedia("(prefers-reduced-motion: reduce)").matches,
  });
}
export function mapView(
  app,
  flat,
  titled,
  nodes,
  pick,
  loc = "",
  members = [],
  guards = null,
  edit = false,
) {
  const state = mapState(app);
  state.audio = app.audio;
  const key = loc ? "runnerMode" : "gmMode";
  const mode = state[key] ?? (loc ? "first" : "iso");
  state.modeKey = key;
  state.flat = mode === "flat";
  state.spaceData = null;
  const tools =
    '<div class="ni-tools">' +
    (loc ? action("first", "eye", "first") : "") +
    action("orbit", "cube", "orbit") +
    action("iso", "cubes", "isometric") +
    action("flat", "sitemap", "compact") +
    (state.flat
      ? ""
      : action("minus", "minus", "zoomOut") +
        action("fit", "expand", "fitNet") +
        action("plus", "plus", "zoomIn")) +
    action(
      "motion",
      state.still ? "play" : "pause",
      state.still ? "animate" : "freeze",
    ) +
    "</div>";
  const start =
    '<div class="ni-frame ' + (state.still ? "ni-still" : "") + '">' + tools;
  if (mode === "first" || mode === "orbit") {
    state.spaceData = {
      nodes: spatialData(nodes, loc, members, guards, titled),
      loc,
      pick,
      first: mode === "first",
    };
    return start + '<div class="nv-space"></div></div>';
  }
  if (state.flat) return start + flat(nodes, pick, loc, members) + "</div>";
  const { points, width, height } = layout(nodes, !loc);
  let tiles = "",
    lines = "";
  for (const f of nodes) {
    const { x, y, level } = points.get(f.id),
      parent = points.get(f.parent),
      known = f.kind !== "fog",
      here = f.id === loc;
    const ice = enemies(f, guards),
      monster = ice[0];
    const who = members
      .filter((m) => m.loc === f.id)
      .map((m) => m.name)
      .join(", ");
    const title = titled(f),
      sub = here
        ? t("here")
        : who ||
          (!known
            ? t("fog")
            : f.owned || f.copied || f.passed
              ? t("done")
              : f.kind === "controlnode"
                ? t(f.device === "manual" ? "controlnode" : f.device)
                : f.kind === "blackice" && !monster
                  ? t("cleared")
                  : t(f.kind));
    const status = monster
      ? t(monster.kind) +
        " · " +
        monster.rez +
        " REZ" +
        (ice.length > 1 ? " +" + (ice.length - 1) : "")
      : who && here
        ? who
        : "";
    const hint = [title, sub, status, who, edit ? t("dragFloor") : ""]
      .filter(Boolean)
      .join(" · ");
    if (parent) {
      const d = "M" + parent.x + " " + parent.y + " L" + x + " " + y;
      lines +=
        '<g class="' +
        (monster ? "ni-hostile" : !known ? "ni-unseen" : "") +
        '"><path d="' +
        d +
        '"/><path class="ni-stream" d="' +
        d +
        '"/></g>';
    }
    const ico =
      f.owned || f.passed || f.copied
        ? "check"
        : glyph[f.kind === "controlnode" ? f.device : f.kind] || "circle";
    tiles +=
      '<button type="button" data-site="pick" data-id="' +
      esc(f.id) +
      '" aria-pressed="' +
      (pick === f.id) +
      '" title="' +
      esc(hint) +
      '" style="left:' +
      (x - 75) / 16 +
      "rem;top:" +
      (y - 78) / 16 +
      'rem" class="ns-node ni-tile ' +
      (monster ? "ns-hot " : "") +
      (!known ? "ns-fog " : "") +
      (here ? "ns-here " : "") +
      (pick === f.id ? "ns-selected" : "") +
      '">' +
      base +
      '<span class="ni-model">' +
      (monster ? iceModel(monster.kind) : icon(ico)) +
      '</span><span class="ni-caption"><small>' +
      String(level).padStart(2, "0") +
      " / " +
      esc(sub) +
      "</small><b>" +
      esc(title) +
      "</b>" +
      (status ? "<em>" + esc(status) + "</em>" : "") +
      "</span>" +
      (here ? '<span class="ni-marker"></span>' : "") +
      "</button>";
  }
  return (
    start +
    '<div class="ns-canvas ni-plane"><div class="ni-wrap"><div class="ni-field" style="width:' +
    width / 16 +
    "rem;height:" +
    height / 16 +
    'rem"><svg class="ni-lines" width="100%" height="100%" viewBox="0 0 ' +
    width +
    " " +
    height +
    '" aria-hidden="true">' +
    lines +
    "</svg>" +
    tiles +
    "</div></div></div></div>"
  );
}
function links(editor, src, to) {
  const nodes = editor.p.nodes,
    child = nodes.find((n) => n.id === to);
  if (
    !child ||
    nodes.findIndex((n) => n.id === src) >= nodes.indexOf(child) ||
    src === to
  )
    return ui.notifications.warn(t("earlier"));
  if (child.parent === src) return;
  editor.backup();
  child.parent = src;
  editor.pick = to;
  editor.paint(true);
}
function gestures(app, plane, field, scale, edit) {
  plane.onpointerdown = (e) => {
    if (e.button !== 0) return;
    const tile = e.target.closest(".ni-tile");
    if (tile && !edit) return;
    const sx = e.clientX,
      sy = e.clientY,
      left = plane.scrollLeft,
      top = plane.scrollTop;
    const abort = new AbortController(),
      settings = { capture: true, signal: abort.signal };
    let moved = false;
    const cancel = () => {
      abort.abort();
      tile?.style.removeProperty("transform");
      tile?.classList.remove("ni-drag");
      field.querySelector(".ni-rubber")?.remove();
      plane.classList.remove("ni-panning");
    };
    const connect = tile && e.shiftKey;
    window.addEventListener(
      "pointermove",
      (ev) => {
        const dx = ev.clientX - sx,
          dy = ev.clientY - sy;
        if (!moved && Math.hypot(dx, dy) < 5) return;
        moved = true;
        if (!tile) {
          plane.classList.add("ni-panning");
          plane.scrollTo(left - dx, top - dy);
          return;
        }
        if (connect) {
          let line = field.querySelector(".ni-rubber");
          if (!line) {
            line = document.createElement("div");
            line.className = "ni-rubber";
            field.append(line);
          }
          const rect = field.getBoundingClientRect();
          Object.assign(line.style, {
            left: (sx - rect.left) / scale + "px",
            top: (sy - rect.top) / scale + "px",
            width: Math.hypot(dx, dy) / scale + "px",
            transform: "rotate(" + Math.atan2(dy, dx) + "rad)",
          });
        } else {
          tile.classList.add("ni-drag");
          tile.style.transform =
            "translate(" + dx / scale + "px," + dy / scale + "px)";
        }
      },
      settings,
    );
    window.addEventListener(
      "keydown",
      (ev) => {
        if (ev.key === "Escape") {
          ev.stopImmediatePropagation();
          cancel();
        }
      },
      settings,
    );
    window.addEventListener("pointercancel", cancel, settings);
    window.addEventListener("blur", cancel, { signal: abort.signal });
    window.addEventListener(
      "pointerup",
      (ev) => {
        cancel();
        if (!moved || !tile || !plane.isConnected) return;
        const node = app.p.nodes.find((n) => n.id === tile.dataset.id);
        if (!node) return;
        if (connect) {
          const dest = document
            .elementFromPoint(ev.clientX, ev.clientY)
            ?.closest(".ni-tile");
          if (dest && plane.contains(dest))
            links(app, node.id, dest.dataset.id);
          return;
        }
        const { points, left: x, top: y } = layout(app.p.nodes, true),
          p = points.get(node.id);
        const unit =
          Number.parseFloat(
            getComputedStyle(document.documentElement).fontSize,
          ) / 16;
        const dx = Math.round((ev.clientX - sx) / scale / unit),
          dy = Math.round((ev.clientY - sy) / scale / unit);
        if (
          [...points.values()].some(
            (q) =>
              q !== p &&
              Math.abs(q.x - p.x - dx) < 238 &&
              Math.abs(q.y - p.y - dy) < 101,
          )
        ) {
          ui.notifications.warn(t("floorOverlap"));
          return;
        }
        app.backup();
        node.pos = [x + p.x + dx, y + p.y + dy];
        app.pick = node.id;
        app.paint(true);
      },
      settings,
    );
  };
}
export function initMap(app, root, repaint, edit = false) {
  const frame = root.querySelector(".ni-frame");
  const fx = app.netView?.fx;
  if (fx && !app.netView.still && performance.now() - fx.start < 600) {
    const age = performance.now() - fx.start;
    if (fx.key === "exit" && !fx.onEnd) {
      const pulse = document.createElement("div");
      pulse.className = "ni-echo" + (fx.safe ? " ni-safe" : "");
      pulse.style.setProperty("--ni-delay", -age + "ms");
      root.append(pulse);
      pulse.addEventListener("animationend", () => pulse.remove(), {
        once: true,
      });
    }
    if (fx.key === "shot") {
      const pin = [...root.querySelectorAll(".ni-pin")].find(
        (b) => b.dataset.id === fx.id && b.dataset.token === fx.target,
      );
      if (pin) {
        const path = document.createElementNS(
          "http://www.w3.org/2000/svg",
          "path",
        );
        path.setAttribute("class", "ni-trajectory");
        path.setAttribute(
          "d",
          "M150 78 L" +
            parseFloat(pin.style.left) * 3 +
            " " +
            parseFloat(pin.style.top) * 1.56,
        );
        path.style.setProperty("--ni-delay", -age + "ms");
        pin.parentElement.querySelector("svg").append(path);
      }
    }
  }
  if (!frame) return;
  const plane = frame.querySelector(".ni-plane");
  const state = mapState(app);
  function size() {
    if (!plane?.clientWidth) return;
    const field = plane.querySelector(".ni-field");
    const fit = Math.min(
      (plane.clientWidth - 12) / field.offsetWidth,
      (plane.clientHeight - 12) / field.offsetHeight,
    );
    const scale = state.zoom || Math.max(0.77, Math.min(1.38, fit));
    field.style.transform = "scale(" + scale + ")";
    field.parentElement.style.cssText =
      "width:" +
      Math.ceil(scale * field.offsetWidth) +
      "px;height:" +
      Math.ceil(scale * field.offsetHeight) +
      "px";
    gestures(app, plane, field, scale, edit);
    return scale;
  }
  size();
  if (plane) {
    const observer = new ResizeObserver(() => {
      if (plane.isConnected) size();
      else observer.disconnect();
    });
    observer.observe(plane);
    plane.stopNetResize = () => observer.disconnect();
  }
  frame.querySelectorAll("[data-map]").forEach(
    (b) =>
      (b.onclick = (e) => {
        e.preventDefault();
        e.stopPropagation();
        const cmd = b.dataset.map;
        if (["first", "orbit", "iso", "flat"].includes(cmd)) {
          if (b.getAttribute("aria-pressed") !== "true")
            state.audio?.cue("tab");
          state[state.modeKey] = cmd;
          repaint();
          return;
        }
        if (cmd === "motion") {
          state.still = !state.still;
          state.audio?.cue(state.still ? "disable" : "enable");
          frame.classList.toggle("ni-still", state.still);
          repaint();
          return;
        }
        state.audio?.cue("tap");
        if (state.spaceData) {
          state.viewport?.command(cmd);
          return;
        }
        const scale = size() || 1;
        state.zoom =
          cmd === "fit"
            ? 0
            : Math.min(
                2.4,
                Math.max(0.38, scale * (cmd === "plus" ? 1.23 : 0.82)),
              );
        size();
        frame
          .querySelector(".ns-selected,.ns-here")
          ?.scrollIntoView({ block: "center", inline: "center" });
      }),
  );
  const mode =
    state[state.modeKey] ?? (state.modeKey === "runnerMode" ? "first" : "iso");
  const button = frame.querySelector('[data-map="' + mode + '"]');
  if (button) {
    button.setAttribute("aria-pressed", "true");
    button.style.color = "var(--ns-cyan)";
    button.style.borderColor = "var(--ns-line)";
  }
  const host = frame.querySelector(".nv-space");
  if (host) {
    const fail = (reason) => {
      if (!host.isConnected) return;
      console.warn("NET 3D", reason);
      state[state.modeKey] = "iso";
      repaint();
      ui.notifications.warn(t("noRender"));
    };
    import("./net-space.js")
      .then(({ mount }) => {
        if (host.isConnected) mount(host, state, fail);
      })
      .catch(fail);
  } else state.viewport?.dispose();
  const bar = frame.previousElementSibling;
  if (bar?.matches(".ns-bar")) {
    bar.append(frame.querySelector(".ni-tools"));
    size();
  }
  if (state.fx && !state.still) playFx(frame, state.fx);
}
export function effect(app, prior, result, op, extra) {
  const state = mapState(app),
    key = feedback(prior, result, op, extra);
  const exchange = result.exchange;
  // A passive refresh can carry a GM combat round. Never replay a stale
  // exchange on opening the deck or after an actor or token repaint.
  const fresh =
    exchange && prior && exchange.rev > prior.rev && exchange.rev <= result.rev;
  if (!key && !fresh) return;
  // First-person clips start on their first rendered frame, after any walk.
  // Static and alternate maps get the same confirmed sounds without a camera.
  const first =
    !state.still &&
    (state.runnerMode ?? "first") === "first" &&
    (!app.sitePage || app.sitePage === "map");
  const walk = key === "move" || key === "slide";
  if (op === "program") {
    const program = result.programs.find((p) => p.id === extra.id);
    app.audio?.cue(
      "program",
      program,
      !result.connected?.active.includes(extra.id),
    );
  } else if (key && !(walk && first) && (!fresh || key === "connect" || walk)) {
    app.audio?.cue(key);
  }
  if (fresh && !first) {
    exchange.bouts.forEach((event, index) =>
      app.audio?.strike(event, 2, index * 1.35),
    );
  }
  if (state.still) return;
  state.fx = {
    key: result.connected ? key || "strike" : "exit",
    bouts: fresh ? exchange.bouts : null,
    start: performance.now(),
    from: prior?.connected?.loc,
    to: result.connected?.loc,
    id: extra.id,
    target: extra.target,
    safe: op === "out",
    chase: prior?.connected?.nodes.some(
      (n) =>
        n.id === prior.connected.loc &&
        n.ice?.some(
          (g) =>
            g.chase &&
            result.connected?.nodes
              .find((d) => d.id === result.connected.loc)
              ?.ice?.some((d) => d.id === g.id && d.chase),
        ),
    ),
  };
}
function playFx(frame, fx) {
  const age = performance.now() - fx.start;
  if (age > 760) return;
  const k = fx.key;
  const find = (id) =>
    [...frame.querySelectorAll(".ni-tile")].find((b) => b.dataset.id === id);
  const dest =
    (["shot", "use"].includes(k) ? find(fx.id) : null) || find(fx.to);
  if (!dest) return;
  const burst = document.createElement("span");
  burst.className = "ni-burst ni-" + k;
  burst.style.setProperty("--ni-delay", -age + "ms");
  burst.innerHTML = Array.from(
    { length: 10 },
    (_, i) => '<i style="--ni-angle:' + i * 36 + 'deg"></i>',
  ).join("");
  dest.append(burst);
  const src = find(fx.from);
  if (src && dest !== src && (k === "move" || k === "slide")) {
    burst.style.setProperty("--ni-x", src.offsetLeft - dest.offsetLeft + "px");
    burst.style.setProperty("--ni-y", src.offsetTop - dest.offsetTop + "px");
    if (fx.chase && age < 540) {
      const creature = dest.querySelector(".ni-model:has(.ni-beast)");
      creature?.animate(
        [
          {
            translate:
              src.offsetLeft -
              dest.offsetLeft +
              "px " +
              (src.offsetTop - dest.offsetTop) +
              "px",
          },
          { translate: "0 0" },
        ],
        { duration: 540, delay: -age, easing: "ease-out" },
      );
    }
  }
  if (k === "cloak" || k === "slide") dest.classList.add("ni-phase");
}

// Local radar plots only visible scene tokens, never hidden walls, token
// records from another scene, or targets provided by the GM's view.
function landscape(scene, src, scale) {
  let lines = "",
    count = 0;
  for (const w of scene.walls) {
    if (!w.move || w.door === 2 || (w.door && w.ds === 1)) continue;
    const [x, y, a, b] = w.c;
    const X = (v) => 150 + (v - src.center.x) * scale,
      Y = (v) => 78 + (v - src.center.y) * scale;
    if (
      Math.max(X(x), X(a)) < 0 ||
      Math.min(X(x), X(a)) > 300 ||
      Math.max(Y(y), Y(b)) < 0 ||
      Math.min(Y(y), Y(b)) > 156
    )
      continue;
    if (++count > 100) break;
    if (!game.user.isGM && scene.tokenVision) {
      try {
        if (
          ![0, 0.25, 0.5, 0.75, 1].every((f) =>
            canvas.visibility.testVisibility(
              { x: x + (a - x) * f, y: y + (b - y) * f },
              { tolerance: 0 },
            ),
          )
        )
          continue;
      } catch {
        continue;
      }
    }
    lines +=
      '<path d="M' +
      X(x) +
      " " +
      Y(y) +
      " L" +
      X(a) +
      " " +
      Y(b) +
      '" stroke="var(--ns-mute)" opacity=".55" stroke-width="3"/>';
  }
  return lines;
}
export function radar(ctrl, aim, disabled) {
  const scene = canvas.scene,
    src = canvas.tokens?.get(ctrl.gun.source);
  if (!scene || !src?.visible || src.document.hidden) return "";
  const dots = canvas.tokens.placeables
    .filter(
      (v) =>
        v !== src &&
        v.visible &&
        !v.document.hidden &&
        ["character", "mook"].includes(v.document.actor?.type),
    )
    .map((v) => {
      const dx = v.center.x - src.center.x,
        dy = v.center.y - src.center.y;
      let error = "",
        distance;
      try {
        distance = shotLine(
          scene,
          { target: src.id, gun: ctrl.gun.gun },
          v.id,
        ).distance;
      } catch (e) {
        error = t(e.message) || t("badTarget");
      }
      return { v, dx, dy, error, distance, ally: v.document.disposition === 1 };
    });
  const scale = Math.min(
    (1 / scene.grid.size) * 30,
    128 / Math.max(1, ...dots.map((d) => Math.abs(d.dx))),
    62 / Math.max(1, ...dots.map((d) => Math.abs(d.dy))),
  );
  let paths = landscape(scene, src, scale),
    pins = "";
  for (const { v, dx, dy, error, distance, ally } of dots) {
    const x = 150 + scale * dx,
      y = 78 + scale * dy,
      active = v.id === aim?.target;
    const label =
      v.name +
      " · " +
      (error || distance + " " + t("m")) +
      (ally ? " · " + t("friendly") : "");
    if (!error && dots.length <= 6) {
      const offset = y < 37 ? 23 : -16;
      paths +=
        '<text x="' +
        Math.max(46, Math.min(x, 254)) +
        '" y="' +
        (y + offset) +
        '" text-anchor="middle" fill="var(--ns-ink)" style="font-size:10px;paint-order:stroke;stroke:var(--ns-bg);stroke-width:3">' +
        esc(
          v.document.displayName === 0 && !v.isOwner ? "" : v.name.slice(0, 14),
        ) +
        "</text>";
    }
    if (active) {
      const angle = (Math.atan2(dy, dx) * 180) / Math.PI;
      paths +=
        '<path d="M150 78 L310 40 V116Z" transform="rotate(' +
        angle +
        ' 150 78)" fill="currentColor" opacity=".14"/><path class="ni-aimline" d="M150 78 L' +
        x +
        " " +
        y +
        '" stroke="var(--ns-gold)" stroke-width="2" stroke-dasharray="4 3"/>';
    }
    pins +=
      '<button type="button" class="ni-pin ' +
      (active ? "ni-locked " : "") +
      (ally ? "ni-friend" : "") +
      '" style="left:' +
      x / 3 +
      "%;top:" +
      y / 1.56 +
      '%" data-site="radar" data-id="' +
      esc(ctrl.id) +
      '" data-token="' +
      esc(v.id) +
      '" title="' +
      esc(label) +
      '" aria-label="' +
      esc(label) +
      '" ' +
      (disabled || error ? "disabled" : "") +
      ">" +
      icon(error ? "ban" : ally ? "square" : "circle") +
      "</button>";
  }
  return (
    '<div class="ni-radar" data-source="' +
    esc(ctrl.id) +
    '"><svg viewBox="0 0 300 156" preserveAspectRatio="none" aria-hidden="true"><g fill="none" stroke="currentColor" opacity=".3"><circle cx="150" cy="78" r="35"/><circle cx="150" cy="78" r="65"/><path d="M150 0V156M0 78H300"/></g>' +
    paths +
    '<path d="M150 70l-7 14 7-3 7 3Z" fill="currentColor"/></svg>' +
    pins +
    "</div><small>" +
    esc(t("radarKey")) +
    "</small>"
  );
}
