import * as T from "../../../assets/three-net.js";
import { passage, route, sample } from "./net-passage.js";
import { iceTypes } from "./site-engine.js";
import { studio, V, PI, crimson } from "./net-sculpt.js";
import { combat } from "./net-combat.js";
import { optics } from "./net-optics.js";
import { construct } from "./net-room.js";
import { turnDelta, headingStep } from "./net-spatial.js";
import { t } from "./site-strings.js";

const clamp = (v, min, max) => Math.min(max, Math.max(min, v));
function element(parent, tag, style, text) {
  const el = document.createElement(tag);
  el.className = style;
  if (tag === "button") el.type = "button";
  if (text) el.textContent = text;
  parent.append(el);
  return el;
}
function light(scene, x, y, z, color, intensity) {
  const source = new T.DirectionalLight(color, intensity);
  source.position.set(x, y, z);
  scene.add(source);
}
function viewport(state) {
  const renderer = new T.WebGLRenderer({ antialias: false, alpha: false });
  const canvas = renderer.domElement;
  const camera = new T.PerspectiveCamera(64, 1, 0.04, 2200);
  canvas.tabIndex = 0;
  const scene = new T.Scene();
  scene.background = new T.Color(0x04060a);
  const lens = optics(renderer, scene);
  const lamps = Array.from(
    { length: 3 },
    () => new T.PointLight(0xffffff, 0, 9, 1.8),
  );
  scene.add(...lamps);
  scene.add(new T.HemisphereLight(0xc8eeff, 0x708590, 0.65));
  light(scene, -3, 6, 5, 0xc8e3f3, 1.22);
  light(scene, 4, 2, -3, 0x739bb9, 0.88);
  light(scene, -1, 1, -2, 0x93dffa, 1.26);
  const center = V(),
    pan = V(),
    temp = V();
  let host,
    fail,
    kit,
    level,
    model,
    signature,
    frame,
    last = 0,
    detached = 0,
    dirty = true;
  let yaw = 0,
    target = 0,
    pitch = 0,
    zoom = 1,
    span = 1,
    w = 0,
    h = 0,
    drag = null,
    stopped = false;
  const anchors = [];
  let expanded = false,
    hover = false,
    alarm = 0;
  let slowFrames = 0,
    reduced = false,
    deadline = 0;
  // Presentation is local. The GM has already resolved the action by the time
  // a route is built. Skipping and cancellation never send a second command.
  let flight = null,
    lastMotion = null,
    compass = null,
    progressBar = null;
  let fight = null,
    pendingFight = null,
    impact = 0;
  function endFight() {
    pendingFight = null;
    fight?.dispose();
    fight = null;
    impact = 0;
    host?.classList.remove("nv-fighting");
    dirty = true;
  }
  function finish() {
    if (!flight) return;
    flight.cancelSound?.();
    flight.dispose();
    flight = null;
    host.classList.remove("nv-moving");
    host.querySelector(".nv-transit")?.remove();
    progressBar = null;
    dirty = true;
  }
  function travelHud() {
    host.classList.toggle("nv-moving", !!flight);
    if (!flight) return;
    const strip = element(host, "div", "nv-transit");
    const names = element(strip, "div", "nv-route");
    for (const n of [flight.before, model.nodes.find((x) => x.here)]) {
      const label = element(
        names,
        "span",
        "",
        String(n.level).padStart(2, "0") + " / " + n.name,
      );
      label.title = n.name;
    }
    const rail = element(names, "div", "nv-distance");
    progressBar = element(rail, "span", "");
    const skip = element(strip, "button", "nv-skip", t("skipWalk"));
    element(skip, "i", "fa-solid fa-forward-step");
    skip.onclick = (e) => {
      e.stopPropagation();
      finish();
    };
  }
  function compassHud() {
    compass = null;
    if (!model.first) return;
    const scale = element(host, "div", "nv-heading");
    scale.setAttribute("aria-hidden", "true");
    const tape = element(scale, "div", "nv-tape");
    const marks = level.doors.map((d) => {
      const mark = element(scale, "span", "nv-bearing");
      mark.style.backgroundColor = "#" + new T.Color(d.color).getHexString();
      if (d.id === model.pick) mark.classList.add("nv-direction");
      return { angle: d.angle, mark };
    });
    compass = (angle) => {
      tape.style.transform =
        "translateX(" + (((-angle * 96) / PI) % 12) + "px)";
      for (const m of marks) {
        const x = (turnDelta(angle, m.angle) * 96) / PI;
        m.mark.style.transform = "translateX(" + x + "px)";
      }
    };
  }
  function dispose() {
    if (stopped) return;
    stopped = true;
    cancelAnimationFrame(frame);
    canvas.removeEventListener("webglcontextlost", lost);
    finish();
    endFight();
    kit?.dispose();
    lens.dispose();
    renderer.dispose();
    renderer.forceContextLoss();
    canvas.remove();
    state.viewport = null;
  }
  function lost(e) {
    dispose();
    fail(e);
  }
  canvas.addEventListener("webglcontextlost", lost);
  function reset() {
    yaw = target = model.first ? 0 : -0.96;
    pitch = model.first ? -0.095 : 0.51;
    zoom = 1;
    pan.set(0, 0, 0);
    dirty = true;
  }
  function command(cmd) {
    finish();
    endFight();
    if (cmd === "fit") return reset();
    if (cmd === "plus" || cmd === "minus") {
      zoom = clamp(
        zoom * (cmd === "plus" ? 1.14 : 1 / 1.14),
        model.first ? 0.79 : 0.45,
        model.first ? 1.86 : 24,
      );
    } else {
      const dir = cmd === "left" ? -1 : 1;
      target = model.first
        ? headingStep(level.doors, target, dir)
        : target + 0.39 * dir;
      if (model.first) pitch = -0.095;
    }
    dirty = true;
  }
  function bind(el, entry, shortcut) {
    const n = entry.node;
    el.dataset.site = "pick";
    el.dataset.id = n.id;
    el.title = n.name;
    el.classList.toggle("nv-danger", !!n.ice.length);
    el.classList.toggle("nv-fog", n.kind === "fog");
    el.classList.toggle("nv-chosen", n.id === model.pick);
    el.classList.toggle("nv-here", n.here);
    const mark = n.ice.length
      ? "triangle-exclamation"
      : entry.back
        ? "arrow-turn-up"
        : n.kind === "fog"
          ? "question"
          : n.here
            ? "crosshairs"
            : "angle-right";
    const line = element(el, "span", "nv-ident");
    element(line, "i", "fa-solid fa-" + mark).setAttribute(
      "aria-hidden",
      "true",
    );
    element(
      line,
      "span",
      "nv-num",
      "[" + String(n.level).padStart(2, "0") + "]",
    );
    element(line, "b", "", shortcut && entry.back ? t("returnGate") : n.name);
    if (!shortcut && n.ice.length) {
      if (n.ice.length > 2)
        element(line, "span", "nv-count", "+" + (n.ice.length - 2));
      for (const [index, g] of n.ice.entries()) {
        const max = iceTypes[g.kind]?.[4] ?? Math.max(1, g.rez);
        const stat =
          (n.ice.length > 1 ? "[" + (index + 1) + "] " : "") +
          g.rez +
          "/" +
          max +
          " REZ";
        const title = t(g.kind) + " · " + stat;
        el.title += "\n" + title;
        if (index > 1) continue;
        const row = element(el, "span", "nv-rez");
        row.title = title;
        row.setAttribute("aria-label", title);
        const track = element(row, "span", "nv-track");
        const charge = element(track, "span", "nv-charge");
        charge.style.width = clamp((g.rez / max) * 100, 0, 100) + "%";
        element(row, "span", "", stat);
      }
    }
    if (n.ice.length) {
      el.onpointerenter = el.onfocus = () => {
        hover = true;
        dirty = true;
      };
      el.onpointerleave = el.onblur = () => {
        hover = false;
        dirty = true;
      };
    }
    el.addEventListener("click", () => {
      expanded = false;
      if (!model.first) return;
      if (!n.here || Math.abs(turnDelta(yaw, entry.angle)) > 0.85)
        target = yaw + turnDelta(yaw, entry.angle);
      pitch = -0.095;
      dirty = true;
    });
  }
  function attach(next, onError) {
    host = next;
    hover = false;
    alarm = 0;
    fail = onError;
    detached = 0;
    drag = null;
    dirty = true;
    host.prepend(canvas);
    const data = state.spaceData;
    if (
      model?.loc !== data.loc ||
      model?.first !== data.first ||
      model?.pick !== data.pick
    )
      expanded = false;
    data.accent = new T.Color(
      getComputedStyle(host).getPropertyValue("--ns-cyan").trim() || "#54ffe5",
    ).getHex();
    const key = JSON.stringify([data.first, data.loc, data.accent, data.nodes]);
    if (state.still || (flight && state.fx !== lastMotion)) finish();
    if (
      state.still ||
      signature !== key ||
      (fight && state.fx !== fight.fx) ||
      (pendingFight && state.fx !== pendingFight)
    )
      endFight();
    if (signature !== key) {
      finish();
      const previousKit = kit,
        previousLevel = level,
        previousModel = model;
      const changed =
        !model ||
        model.first !== data.first ||
        (data.first && model.loc !== data.loc);
      signature = key;
      model = data;
      kit = studio(scene);
      anchors.length = 0;
      scene.fog = model.first ? new T.FogExp2(0x04060a, 0.082) : null;
      try {
        level = construct(kit, model, (node, point, angle, back) =>
          anchors.push({ node, point, angle, back }),
        );
        kit.build();
        const fx = state.fx;
        const path =
          !state.still &&
          fx &&
          fx !== lastMotion &&
          performance.now() - fx.start < 2500
            ? route(previousLevel, level, fx, { yaw, pitch, zoom })
            : null;
        if (path) {
          lastMotion = fx;
          flight = passage(scene, path, previousKit);
          flight.before = previousModel.nodes.find((x) => x.here);
          flight.start = null;
        }
      } finally {
        if (!flight) previousKit?.dispose();
      }
      for (const source of lamps) source.intensity = 0;
      if (model.first) {
        const core = lamps[0];
        core.position.copy(level.display.position);
        core.position.y = 2.9;
        core.position.z += 1.2;
        core.color.setHex(
          model.nodes.find((n) => n.here).ice.length ? crimson : model.accent,
        );
        core.intensity = 4;
        level.doors.slice(0, 2).forEach(({ id, angle }, i) => {
          const source = lamps[i + 1];
          source.position.set(
            Math.sin(angle) * 8.34,
            2.1,
            -Math.cos(angle) * 8.34,
          );
          source.color.setHex(
            model.nodes.find((n) => n.id === id).ice.length
              ? crimson
              : model.accent,
          );
          source.intensity = 5;
        });
      }
      if (changed) reset();
      if (!model.first) {
        const positions = Array.from(level.positions.values());
        const lo = V(Infinity, Infinity, Infinity),
          hi = V(-Infinity, -Infinity, -Infinity);
        for (const pos of positions) {
          lo.min(pos);
          hi.max(pos);
        }
        center.copy(lo).lerp(hi, 0.5);
        center.y += 0.56;
        span = Math.max(2.5, lo.distanceTo(hi) * 0.4 + 1.06);
      }
    }
    model.pick = data.pick;
    host.classList.toggle("nv-first", model.first);
    canvas.setAttribute("aria-label", t(model.first ? "aimGate" : "orbitHelp"));
    for (const entry of anchors) {
      entry.leader = element(
        host,
        "span",
        "nv-leader" + (entry.node.ice.length ? " nv-danger" : ""),
      );
      entry.el = element(host, "button", "nv-tag");
      bind(entry.el, entry, false);
    }
    const hud = element(host, "div", "nv-hud");
    const help = t(model.first ? "aimGate" : "orbitHelp");
    element(hud, "span", "nv-help", help);
    const wide = element(hud, "button", "nv-wide");
    const symbol = element(wide, "i", "");
    function expand(active) {
      expanded = active;
      host.classList.toggle("nv-expanded", active);
      symbol.className =
        "fa-solid " +
        (active
          ? "fa-down-left-and-up-right-to-center"
          : "fa-up-right-and-down-left-from-center");
      wide.title = t(active ? "shrinkNet" : "expandNet");
      wide.setAttribute("aria-label", wide.title);
      wide.setAttribute("aria-pressed", String(active));
    }
    expand(expanded);
    wide.onclick = () => expand(!host.classList.contains("nv-expanded"));
    const strip = element(host, "div", "nv-nav");
    function arrow(cmd, symbol) {
      const btn = element(strip, "button", "nv-turn", symbol);
      btn.title = t(cmd + "Turn");
      btn.setAttribute("aria-label", btn.title);
      btn.onclick = () => command(cmd);
    }
    arrow("left", "‹");
    if (model.first) {
      const row = element(strip, "div", "nv-exits");
      for (const entry of anchors
        .filter((a) => a.back)
        .concat(anchors.filter((a) => !a.back && !a.node.here))) {
        bind(element(row, "button", "nv-link"), entry, true);
      }
      element(host, "div", "nv-reticle");
    }
    arrow("right", "›");
    const fx = state.fx,
      age = fx ? performance.now() - fx.start : Infinity;
    compassHud();
    travelHud();
    if (fx?.bouts?.length && fx !== state.lastFight) {
      state.lastFight = fx;
      if (model.first && !state.still && age < 2500) pendingFight = fx;
      else if (fx.onEnd) queueMicrotask(fx.onEnd);
    }
    fight?.attach(host);
    if (!flight && !fight && !pendingFight && age < 720 && !state.still) {
      const hit = anchors.find((a) => a.node.id === fx.to);
      const pulse = element(hit?.el || host, "span", "ni-burst ni-" + fx.key);
      pulse.style.setProperty("--ni-delay", -age + "ms");
      for (let i = 0; i < 10; i++)
        element(pulse, "i", "").style.setProperty("--ni-angle", i * 36 + "deg");
    }
    if (!frame) frame = requestAnimationFrame(loop);
  }
  function position(now) {
    const first = model.first,
      fx = state.fx;
    const amount =
      state.still || !fx ? 0 : clamp(1 - (now - fx.start) / 570, 0, 1);
    const walk =
      amount && ["move", "slide", "connect"].includes(fx.key)
        ? amount * amount
        : 0;
    const kick =
      amount && ["blade", "zap", "destroy", "miss", "shot"].includes(fx.key)
        ? Math.sin(amount * PI)
        : 0;
    const diff = target - yaw;
    yaw =
      state.still || Math.abs(diff) < 0.002
        ? target
        : yaw + diff * (1 - Math.exp(-Math.min(now - last, 80) / 80));
    camera.aspect = w / h;
    camera.fov = first
      ? clamp(Math.max(63, 90 / camera.aspect) / zoom, 34, 106)
      : 46;
    if (first) {
      if (flight) {
        if (flight.start === null) {
          flight.start = now;
          flight.cancelSound = state.audio?.walk(flight.path);
        }
        const pose = sample(flight.path, now - flight.start);
        if (pose.done) finish();
        else {
          camera.fov =
            clamp(Math.max(63, 90 / camera.aspect) / pose.zoom, 34, 106) +
            pose.fov;
          camera.position.set(pose.x, pose.y, pose.z);
          camera.rotation.set(pose.pitch, -pose.yaw, pose.roll, "YXZ");
          flight.update(pose, now / 1000);
          progressBar.style.transform = "scaleX(" + pose.progress + ")";
          camera.updateProjectionMatrix();
          camera.updateMatrixWorld();
          return;
        }
      }
      if (pendingFight) {
        fight = combat(
          scene,
          level,
          pendingFight,
          element,
          endFight,
          state.audio,
        );
        pendingFight = null;
        fight.attach(host);
      }
      camera.position.set(
        0,
        1.72 + (fight ? 0 : kick * 0.05),
        fx?.key === "connect" ? walk * 2.7 : 0,
      );
      camera.rotation.set(pitch + (fight ? 0 : kick * 0.042), -yaw, 0, "YXZ");
      impact = fight?.update(now, camera) || 0;
      compass?.(yaw);
    } else {
      const d = Math.max(
        2.7,
        span /
          (Math.sin((camera.fov * PI) / 360) *
            Math.min(camera.aspect / 1.49, 1) *
            zoom),
      );
      camera.position
        .set(
          Math.sin(yaw) * Math.cos(pitch),
          Math.sin(pitch),
          Math.cos(yaw) * Math.cos(pitch),
        )
        .multiplyScalar(d);
      temp.copy(center).add(pan);
      camera.position.add(temp);
      camera.lookAt(temp);
      if (model.hero) {
        model.hero.position.set(-0.84, 0.01, 0.12);
        const start = level.positions.get(fx?.from);
        if (walk && start)
          model.hero.position.addScaledVector(
            temp.copy(start).sub(level.positions.get(model.loc)),
            walk,
          );
      }
    }
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
  }
  function project() {
    const occupied = [];
    for (const a of anchors) {
      const p = temp.copy(a.point).project(camera);
      a.x = ((p.x + 1) * w) / 2;
      a.y = ((1 - p.y) * h) / 2;
      const visible =
        Math.abs(p.z) < 1 && Math.abs(p.y) < 0.96 && Math.abs(p.x) < 0.99;
      a.el.hidden = !visible;
      a.leader.hidden = !visible;
      if (!visible) continue;
      const here = a.node.here,
        side = a.x < w / 2 ? -1 : 1;
      const shift = model.first
        ? here
          ? 0
          : side * Math.min(48, w * 0.054)
        : 0;
      const gap = model.first
        ? here
          ? Math.min(47, h * 0.095)
          : -Math.min(54, h * 0.116)
        : 13;
      const margin = Math.min(w * 0.17, 92);
      const x = clamp(a.x + shift, margin, w - margin);
      const y = clamp(
        a.y + gap,
        model.first ? 58 : 32,
        h - (a.node.ice.length ? 70 : 55),
      );
      const length = Math.hypot(y - a.y, x - a.x);
      a.leader.style.transform =
        "translate(" +
        a.x +
        "px," +
        a.y +
        "px) rotate(" +
        Math.atan2(y - a.y, x - a.x) +
        "rad)";
      a.leader.style.width = length + "px";
      a.el.classList.toggle(
        "nv-small",
        occupied.some(
          ([u, v]) => Math.abs(u - x) < 86 && Math.abs(v - y) < 28,
        ) && a.node.id !== model.pick,
      );
      occupied.push([x, y]);
      a.el.style.left = x + "px";
      a.el.style.top = y + "px";
    }
  }
  function loop(now) {
    if (!host.isConnected) {
      detached ||= now;
      if (now - detached > 250) {
        dispose();
        return;
      }
    } else if (
      now + 0.65 >= deadline &&
      document.visibilityState !== "hidden"
    ) {
      // Preserve the fractional deadline on high refresh rate displays. A
      // missed frame never forces a second full interval or a burst of draws.
      const period = 1000 / 60;
      deadline =
        (deadline > 0 && now - deadline < period ? deadline : now) + period;
      const width = host.clientWidth,
        height = host.clientHeight;
      if (width && height) {
        try {
          if (!state.still && !reduced && last) {
            const ms = now - last;
            slowFrames =
              ms > 34 && ms < 500
                ? slowFrames + 1
                : Math.max(0, slowFrames - 1);
            if (slowFrames > 9) {
              reduced = true;
              w = 0;
            }
          }
          if (w !== width || h !== height) {
            w = width;
            h = height;
            renderer.setPixelRatio(
              Math.min(
                reduced ? 0.86 : 1.5,
                Math.max(1, window.devicePixelRatio),
                Math.sqrt(1050000 / (w * h)),
              ),
            );
            renderer.setSize(w, h, false);
            dirty = true;
          }
          if (!state.still || dirty) {
            position(now);
            const time = state.still ? 0 : now / 1000;
            kit.update(time);
            if (!flight && !fight) project();
            const lock =
              !flight &&
              !fight &&
              (hover || hitTest(w * 0.5, h * 0.5)?.node.ice.length > 0);
            alarm = state.still
              ? 0
              : alarm +
                ((lock ? 1 : 0) - alarm) *
                  (1 - Math.exp(-Math.min(now - last, 80) / 130));
            host.classList.toggle("nv-lock", lock);
            lens.draw(camera, level, time, alarm, flight?.path, impact);
            dirty = false;
          }
          last = now;
        } catch (error) {
          lost(error);
          return;
        }
      }
    }
    frame = requestAnimationFrame(loop);
  }
  canvas.onpointerdown = (e) => {
    if (e.button !== 0) return;
    e.stopPropagation();
    canvas.focus({ preventScroll: true });
    if (fight) {
      endFight();
      return;
    }
    if (flight) {
      finish();
      return;
    }
    canvas.setPointerCapture(e.pointerId);
    hover = false;
    drag = {
      id: e.pointerId,
      x: e.clientX,
      y: e.clientY,
      moved: false,
      pan: e.shiftKey && !model.first,
    };
  };
  canvas.onpointermove = (e) => {
    if (flight || fight) return;
    if (!drag) {
      const rect = canvas.getBoundingClientRect();
      const hit = hitTest(
        ((e.clientX - rect.x) * w) / rect.width,
        ((e.clientY - rect.y) * h) / rect.height,
      );
      canvas.style.cursor = hit ? "pointer" : "";
      hover = !!hit?.node.ice.length;
      return;
    }
    if (drag?.id !== e.pointerId) return;
    const dx = e.clientX - drag.x,
      dy = e.clientY - drag.y;
    if (!drag.moved && Math.hypot(dx, dy) < 4) return;
    drag.x = e.clientX;
    drag.y = e.clientY;
    drag.moved = true;
    if (drag.pan) {
      const factor = (span * 2.2) / h / zoom;
      pan.addScaledVector(
        temp.setFromMatrixColumn(camera.matrixWorld, 0),
        -dx * factor,
      );
      pan.addScaledVector(
        temp.setFromMatrixColumn(camera.matrixWorld, 1),
        dy * factor,
      );
    } else {
      target = yaw -= (dx * 0.005) / Math.min(zoom, 2);
      pitch = clamp(
        pitch + dy * 0.004,
        model.first ? -0.85 : 0.04,
        model.first ? 0.8 : 1.55,
      );
    }
    dirty = true;
  };
  canvas.onpointerleave = () => {
    hover = false;
  };
  canvas.onpointercancel = () => {
    drag = null;
  };
  canvas.onpointerup = (e) => {
    if (drag?.id !== e.pointerId) return;
    const moved = drag.moved;
    drag = null;
    if (moved) return;
    const rect = canvas.getBoundingClientRect();
    const x = ((e.clientX - rect.x) * w) / rect.width,
      y = ((e.clientY - rect.y) * h) / rect.height;
    hitTest(x, y)?.el.click();
  };
  function hitTest(x, y) {
    let closest = null,
      best = 1;
    for (const a of anchors) {
      if (a.el.hidden) continue;
      const distance = model.first
        ? a.node.here
          ? 4.95
          : 9.6
        : camera.position.distanceTo(a.point);
      const unit = h / (2 * Math.tan((camera.fov * PI) / 360) * distance);
      const score = Math.hypot(
        (x - a.x) / Math.max(14, unit * (model.first ? 1.84 : 1.25)),
        (y - a.y + (model.first && !a.node.here ? -1.55 : 1.17) * unit) /
          Math.max(15, unit * (model.first ? 2.36 : 1.4)),
      );
      if (score < best) {
        best = score;
        closest = a;
      }
    }
    return closest;
  }
  canvas.onwheel = (e) => {
    e.preventDefault();
    e.stopPropagation();
    command(e.deltaY < 0 ? "plus" : "minus");
  };
  canvas.onkeydown = (e) => {
    if ((flight || fight) && e.key === "Enter") {
      e.preventDefault();
      e.stopPropagation();
      if (fight) endFight();
      else finish();
      return;
    }
    const cmd = {
      ArrowLeft: "left",
      ArrowRight: "right",
      Home: "fit",
      ArrowUp: "plus",
      ArrowDown: "minus",
    }[e.key];
    if (cmd) {
      e.preventDefault();
      e.stopPropagation();
      command(cmd);
    }
  };
  return { attach, command, dispose };
}
export function mount(host, state, fail) {
  try {
    state.viewport ??= viewport(state);
    state.viewport.attach(host, fail);
  } catch (error) {
    state.viewport?.dispose();
    fail(error);
  }
}
