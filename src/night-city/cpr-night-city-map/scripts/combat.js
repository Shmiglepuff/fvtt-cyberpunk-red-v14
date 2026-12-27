import { citySettings } from "../../../modules/night-city/registry.js";
import { MODULE_ID as ID } from "./data/constants.js";
const keys = ["pistol", "burst", "heavy", "tech", "rifle", "blade", "punch", "metal", "blast"];
const melee = ["punch", "blade", "metal"];
const get = (k) => citySettings.get(ID, k);
const seen = new Set(),
  live = new Map();
export function classify(item, mode = "", title = "") {
  const s = item?.system ?? {},
    type = [s.weaponType, s.type, item?.name, title].join(" ").toLowerCase();
  if (/autofire|suppressive|burst/i.test(mode)) return "burst";
  if (/rocket|grenade|гранатом|ракетниц/.test(type)) return "blast";
  if (mode === "charged" || s.weaponTechType === "tech") return "tech";
  if (/shotgun|дробов|sniper|снайпер|launch|heavyweapon/.test(type)) return "heavy";
  if (/pistol|handgun|пистолет|револьвер/.test(type)) return "pistol";
  if (
    /knife|blade|sword|machete|katana|razor|monowire|нож|меч|лезви|клин|катан|мачете|топор|монострун|когт/.test(
      type,
    )
  )
    return "blade";
  if (/fist|punch|unarmed|кулак|рукопаш|brawl|martial|боевы[ех] искусств/.test(type)) return "punch";
  if (s.isRanged === false || /melee|baton|hammer|дубин|молот/.test(type)) return "metal";
  return "rifle";
}
const visible = (t) =>
  !!t?.center && t.visible !== false && t.isVisible !== false && (!t.document.hidden || game.user.isGM);
const alias = (t) => [
  t.name,
  t.document.name,
  t.actor?.getFlag?.("cyberpunk-red-core", "hiddenName"),
  t.document.getFlag?.("cyberpunk-red-core", "hiddenName"),
];
function getToken(id, aid) {
  const t = id ? canvas.tokens.get(id) : undefined;
  if (t && (!aid || t.actor?.id === aid)) return t;
  return (
    canvas.tokens.controlled.find((x) => x.actor?.id === aid) ??
    canvas.tokens.placeables.find((x) => x.actor?.id === aid && visible(x))
  );
}
function cueFor(msg) {
  if (
    !canvas?.ready ||
    !msg.rolls?.length ||
    msg.whisper?.length ||
    msg.blind ||
    (msg.speaker?.scene && msg.speaker.scene !== canvas.scene.id)
  )
    return;
  const html = document.createElement("template");
  html.innerHTML = msg.content;
  const link = html.content.querySelector('[data-action="rollDamage"]')?.dataset;
  const r = msg.rolls[0],
    name = r.constructor?.name || "",
    info = r.entityData ?? {};
  const text = html.content.querySelector("b, strong")?.textContent ?? "";
  const a = getToken(
    link?.tokenId || info.token || msg.speaker?.token,
    link?.actorId || info.actor || msg.speaker?.actor,
  );
  if (!a || !a.isOwner || !visible(a)) return;
  let mode = link?.attackType ?? name;
  let item = a.actor?.items?.get(link?.itemId || info.item || "");
  let targets = Array.from(game.user.targets ?? []).filter((t) => t !== a && visible(t));
  let hit = null;
  if (!link && !/CPR(AimedAttack|Attack|Autofire|SuppressiveFire)Roll/.test(name)) {
    if (
      !game.user.isGM ||
      !text.includes(" → ") ||
      !msg.speaker?.token ||
      !text.includes(" · ") ||
      !html.content.querySelector("b")
    )
      return;
  }
  if (!link && game.user.isGM && text.includes(" → ")) {
    const [to, weapon] = text.split(" → ").at(-1).split(" · ");
    targets = canvas.tokens.placeables.filter((t) => visible(t) && alias(t).includes(to));
    if (targets.length !== 1) return;
    item = a.actor?.items.find((i) => i.name === weapon);
    if (!item && !/Auto|Attack/.test(name)) mode = "unarmed";
    if (html.content.querySelector("strong"))
      hit = msg.rolls.some((x) => x.constructor.name === "CPRDamageRoll");
  } else if (!link && game.user.isGM && /Suppressive/.test(name)) targets = [];
  else if (!link && game.user.isGM && !info.actor && !msg.speaker?.actor) targets = [];
  if (item?.type === "program" || item?.type === "cyberdeck" || /Program|DamageRoll/.test(name)) return;
  const kind = mode === "unarmed" ? "punch" : classify(item, mode, r.weaponType ?? r.rollTitle);
  if (a.document.hidden) return;
  const target = targets.find((t) => !t.document.hidden);
  return { scene: canvas.scene.id, source: a.id, target: target?.id ?? null, kind, hit };
}
const duration = (k) => (k === "burst" ? 670 : k === "blast" ? 720 : melee.includes(k) ? 385 : 340);
function draw(c, p, q, kind, t, size, hit, hasTarget) {
  const close = melee.includes(kind);
  const dx = q.x - p.x,
    dy = q.y - p.y,
    L = Math.hypot(dx, dy);
  const hue = {
    blade: "#75ffe8",
    tech: "#50eaff",
    blast: "#ff7852",
    punch: "#ffe2b6",
    metal: "#f7b478",
    burst: "#ffc679",
    rifle: "#ffbe69",
    heavy: "#ff8757",
    pistol: "#ffd381",
  }[kind];
  const line = (x, y, u, v, col, w) => {
    c.beginPath();
    c.moveTo(x, y);
    c.lineTo(u, v);
    c.strokeStyle = col;
    c.lineWidth = w;
    c.stroke();
  };
  const flare = (x, y, r, power) => {
    if (r <= 0) return;
    const g = c.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, "#ffffed");
    g.addColorStop(0.21, hue);
    g.addColorStop(1, hue + "00");
    c.save();
    c.globalAlpha *= power;
    c.fillStyle = g;
    c.fillRect(x - r, y - r, r * 2, r * 2);
    c.restore();
  };
  const sparks = (x, y, f, rad, num) => {
    if (f < 0 || f > 1) return;
    c.save();
    c.globalAlpha *= 1 - f;
    for (let i = 0; i < num; i++) {
      const a = 2.4 * i,
        r = rad * (0.44 + Math.sin(i * 81) * 0.28) * Math.sqrt(f),
        u = Math.cos(a) * r,
        v = Math.sin(a) * r;
      line(
        x + u,
        y + v + rad * f * f * 0.25,
        x + u * 0.58,
        y + v * 0.58 + rad * f * f * 0.25,
        i % 3 ? hue : "#fffde7",
        Math.max(1, size * 0.032 * (1 - f)),
      );
    }
    c.restore();
  };
  c.save();
  c.translate(p.x, p.y);
  c.rotate(Math.atan2(dy, dx));
  c.globalCompositeOperation = "lighter";
  c.lineCap = "round";
  const muzzle = Math.min(size * 0.34, L * 0.4),
    impact = hasTarget && hit !== false;
  if (close) {
    const reach = hasTarget ? L : Math.max(L, size * 0.6);
    const blade = kind === "blade",
      swing = Math.min(1, t * 1.6);
    const arc = Math.min(size * 0.86, reach * 0.67);
    const x = reach - arc * 0.72;
    for (let j = 0; j < 12; j++) {
      const v = Math.max(0, swing - j * 0.037);
      c.globalAlpha = (1 - t) * Math.pow(1 - j / 12, 1.3);
      c.strokeStyle = j === 0 ? "#fffcef" : hue;
      c.lineWidth = Math.max(1, (blade ? 0.042 : 0.08) * size);
      c.beginPath();
      if (kind === "punch") {
        c.moveTo(muzzle, 0);
        c.lineTo(muzzle + (reach - muzzle) * v, 0);
      } else c.arc(x, 0, arc * (1 - j * 0.009), -1.42 + v * 2.85 - 0.37, -1.42 + v * 2.85);
      c.stroke();
    }
    c.globalAlpha = 1;
    if (impact) {
      const k = (t - (kind === "punch" ? 0.52 : 0.29)) * 2;
      if (k >= 0) {
        flare(reach, 0, size * 0.53, Math.max(0, 1 - k));
        sparks(reach, 0, k, size, blade ? 14 : 10);
      }
    }
  } else {
    const burst = kind === "burst",
      beam = kind === "tech",
      big = kind === "blast";
    for (let j = 0; j < (burst ? 5 : 1); j++) {
      const k = (t - j * 0.14) * (burst ? 2.45 : 1);
      if (k < 0 || k > 1) continue;
      c.save();
      c.globalAlpha = 1 - k;
      const y = burst ? Math.sin(j * 21) * size * 0.09 : 0;
      const a = Math.min(1, k * 2.65),
        b = Math.max(0, a - 0.45);
      const v = muzzle + (L - muzzle) * a,
        u = muzzle + (L - muzzle) * b;
      if (k < 0.48) {
        flare(muzzle, 0, size * (kind === "heavy" ? 0.69 : 0.44) * (1 - k), Math.max(0, 1 - k * 2));
        line(muzzle, 0, muzzle + size * 0.22, 0, hue, size * 0.08);
      }
      if (k < 0.66) {
        c.globalAlpha = (1 - k) * 0.27;
        line(beam ? muzzle : u, y * b, v, y * a, hue, size * (beam ? 0.16 : 0.085));
        c.globalAlpha = 1 - k;
        line(beam ? muzzle : u, y * b, v, y * a, hue, Math.max(1.7, size * 0.043));
        line(u, y * b, v, y * a, "#fff9e9", Math.max(1, size * 0.016));
      }
      if (impact && k >= 0.36) {
        const f = (k - 0.36) / 0.64;
        flare(L, y, size * (big ? 1.7 : 0.34), 1 - f);
        sparks(L, y, f, size * (big ? 2 : 0.78), big ? 27 : 9);
        if (big) {
          c.beginPath();
          c.arc(L, y, size * 1.2 * Math.sqrt(f), 0, 2 * Math.PI);
          c.strokeStyle = hue;
          c.lineWidth = size * 0.05;
          c.stroke();
        }
      }
      c.restore();
    }
  }
  c.restore();
}
function play(kind, a, b, hit, preview = false) {
  if (!keys.includes(kind) || !visible(a)) return;
  const quiet = get("combatVolume") / 100;
  if (quiet > 0)
    foundry.audio.AudioHelper.play(
      {
        src: foundry.utils.getRoute("systems/cyberpunk-red-core/night-city/" + ID + "/assets/combat/" + kind + ".ogg"),
        volume: quiet,
        loop: false,
        autoplay: true,
      },
      false,
    ).catch((error) => console.warn(ID, "combat sound", error));
  if (!get("combatVisuals") || (!preview && game.modules.get("autoanimations")?.active && get("preferAA")))
    return;
  const renderer = canvas.app.renderer,
    view = canvas.app.canvas ?? canvas.app.view;
  if (!view || !renderer) return;
  const fx = document.createElement("canvas");
  fx.className = "nca-combat";
  fx.setAttribute("aria-hidden", "true");
  document.body.appendChild(fx);
  const ctx = fx.getContext("2d");
  const start = performance.now(),
    scene = canvas.scene;
  const end = () => {
    cancelAnimationFrame(live.get(fx));
    live.delete(fx);
    fx.remove();
  };
  const animate = () => {
    const t = (performance.now() - start) / duration(kind);
    if (
      t > 1 ||
      !canvas.ready ||
      canvas.scene !== scene ||
      !visible(a) ||
      a.destroyed ||
      (b && (!visible(b) || b.destroyed))
    ) {
      end();
      return;
    }
    const rect = view.getBoundingClientRect(),
      ratio = Math.min(2, window.devicePixelRatio || 1);
    const dest = b?.center;
    const grid = canvas.dimensions.size;
    const toScreen = (pt) => canvas.stage.worldTransform.apply(pt);
    const p = toScreen(a.center),
      q = dest ? toScreen(dest) : toScreen({ x: a.center.x + grid * 0.75, y: a.center.y - grid * 0.45 });
    const size = Math.max(22, Math.min(186, grid * canvas.stage.scale.x));
    if (hit === false) {
      q.x += size * 0.6;
      q.y -= size * 0.5;
    }
    const left = Math.floor(Math.min(p.x, q.x) - size * 2),
      top = Math.floor(Math.min(p.y, q.y) - size * 2);
    const w = Math.min(rect.width + size * 4, Math.abs(p.x - q.x) + size * 4),
      h = Math.min(rect.height + size * 4, Math.abs(p.y - q.y) + size * 4);
    fx.style.cssText =
      "position:fixed;pointer-events:none;z-index:29;left:" +
      (rect.left + left) +
      "px;top:" +
      (rect.top + top) +
      "px;width:" +
      w +
      "px;height:" +
      h +
      "px";
    if (fx.width !== Math.ceil(w * ratio) || fx.height !== Math.ceil(h * ratio)) {
      fx.width = Math.ceil(w * ratio);
      fx.height = Math.ceil(h * ratio);
    }
    ctx.setTransform(ratio, 0, 0, ratio, -left * ratio, -top * ratio);
    ctx.clearRect(left, top, w, h);
    draw(ctx, p, q, kind, t, size, hit, !!b);
    live.set(fx, requestAnimationFrame(frame));
  };
  const frame = () => {
    try {
      animate();
    } catch {
      end();
    }
  };
  frame();
}
export function registerCombat() {
  const ru = game.i18n.lang === "ru";
  const add = (key, r, en, scope, type, value, extra = {}) =>
    citySettings.register(ID, key, {
      name: ru ? r : en,
      scope,
      config: true,
      type,
      default: value,
      ...extra,
    });
  add("combatFX", "Боевые эффекты для группы", "Party combat effects", "world", Boolean, true);
  add("combatVisuals", "Анимации выстрелов и ударов", "Weapon animations", "client", Boolean, true);
  add("combatVolume", "Громкость боевых эффектов, %", "Combat SFX volume, %", "client", Number, 38, {
    range: { min: 0, max: 100, step: 1 },
  });
  add(
    "preferAA",
    "Использовать анимации Automated Animations при его включении",
    "Prefer Automated Animations when active",
    "client",
    Boolean,
    true,
  );
  Hooks.on("preCreateChatMessage", (msg) => {
    try {
      if (!get("combatFX")) return;
      const cue = cueFor(msg);
      if (cue) msg.updateSource({ ["flags." + ID + ".cue"]: cue });
    } catch (err) {
      console.warn(ID, "Attack cue", err);
    }
  });
  Hooks.on("createChatMessage", (msg) => {
    try {
      const f = msg.flags?.[ID]?.cue;
      if (
        !f ||
        !get("combatFX") ||
        !canvas?.ready ||
        msg.whisper?.length ||
        msg.blind ||
        !msg.visible ||
        f.scene !== canvas.scene.id ||
        seen.has(msg.id)
      )
        return;
      const a = canvas.tokens.get(f.source),
        b = f.target ? canvas.tokens.get(f.target) : null;
      if (
        !visible(a) ||
        (f.target && !visible(b)) ||
        !msg.author ||
        !a.actor?.testUserPermission(msg.author, "OWNER")
      )
        return;
      seen.add(msg.id);
      if (seen.size > 512) seen.delete(seen.values().next().value);
      play(f.kind, a, b, f.hit);
    } catch (err) {
      console.warn(ID, "Playback", err);
    }
  });
  Hooks.on("canvasTearDown", () => {
    for (const [el, id] of live) {
      cancelAnimationFrame(id);
      el.remove();
    }
    live.clear();
  });
}
export function previewEffect(kind = "pistol") {
  const a = canvas?.tokens?.controlled?.[0],
    b = [...game.user.targets].find((x) => x !== a && visible(x));
  if (a?.isOwner) play(kind, a, b, true, true);
}
