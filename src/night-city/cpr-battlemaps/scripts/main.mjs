import { feature } from "../../../modules/night-city/registry.js";
// VOLT
import { Editor, city, playScene } from "./editor.mjs";
import { getPlan, built } from "./scene.mjs";
import { PIN, ID } from "./plan.mjs";
let app;
async function open(source) {
  if (!game.user?.isGM) return;
  if (app?.rendered) {
    if (source) await app.handle("library");
    app.bringToFront();
    return;
  }
  app = new Editor({
    position: {
      width: Math.min(innerWidth - 28, 1440),
      height: Math.min(innerHeight - 48, 940),
    },
  });
  app.initial = source;
  await app.render({ force: true });
  return app;
}
export function register() {
  feature(ID).api = Object.freeze({ open });
  game.keybindings.register(game.system.id, "openVoltMaps", {
    name: "VOLT · Батлмапы",
    restricted: true,
    editable: [{ key: "KeyB", modifiers: ["Shift"] }],
    onDown: () => {
      open();
      return true;
    },
  });

Hooks.on("getSceneControlButtons", (buttons) => {
  if (!game.user?.isGM || !buttons.tokens) return;
  const t = buttons.tokens.tools;
  t.voltMaps = {
    name: "voltMaps",
    title: "Батлмапы · Shift+B",
    order: Object.keys(t).length + 2,
    icon: "fa-solid fa-layer-group",
    button: true,
    onChange: () => open(),
  };
});
Hooks.on("renderSceneDirectory", (_, html) => {
  if (!game.user.isGM) return;
  const area =
    html.querySelector(".directory-header") || html.querySelector("header");
  if (!area || area.querySelector(".vb-launch")) return;
  const b = document.createElement("button");
  b.type = "button";
  b.className = "vb-launch";
  b.innerHTML = '<i class="fa-solid fa-layer-group"></i> Батлмапы · VOLT';
  b.onclick = () => open();
  area.append(b);
});
function attach(card) {
  if (!card || card.dataset.vbBound) return;
  card.dataset.vbBound = "true";
  const paint = () => {
    if (
      !card.isConnected ||
      card.hidden ||
      card.querySelector("[data-volt-map]")
    )
      return;
    const title = card.querySelector(".ncm3d-card-title")?.textContent;
    const pin = city()
      ?.getPins()
      .find((p) => p.name === title);
    if (!pin) return;
    const related = built().filter((s) => getPlan(s).pin === pin.id);
    if (pin.id !== PIN && !related.length) return;
    const div = document.createElement("div");
    div.dataset.voltMap = pin.id;
    const add = (label, fn) => {
      const b = document.createElement("button");
      b.className = "ncm3d-mini";
      b.type = "button";
      b.textContent = label;
      b.onclick = (e) => {
        e.stopPropagation();
        fn().catch((err) => ui.notifications.error(err.message));
      };
      div.append(b);
    };
    const scene = related[0];
    add("Батлмапа • " + (scene ? "Открыть" : "Создать"), async () => {
      await city().close();
      if (scene) await scene.view();
      else await open("club");
    });
    if (scene)
      add("Вывести группу", async () => {
        await city().close();
        await playScene(scene);
      });
    card.append(div);
  };
  new MutationObserver(paint).observe(card, {
    childList: true,
    attributes: true,
    attributeFilter: ["hidden"],
  });
  paint();
}
Hooks.once("ready", () => {
  if (!game.user.isGM) return;
  const check = () => attach(document.querySelector("[data-ncm-card]"));
  Hooks.on("cprNcmSyncTopBar", check);
  new MutationObserver(check).observe(document.body, { childList: true });
  check();
});

// Local screen overlay projected from the current level. No updates sent to players over the network.
let dispose;
function weather() {
  dispose?.();
  dispose = null;
  const scene = canvas.scene,
    plan = getPlan(scene);
  if (!plan || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const floor =
    plan.levels[scene.levels.sorted.findIndex((l) => l.id === canvas.level.id)];
  const zones =
    floor?.items.filter((o) => o.type === "rain" || o.key === "smoke") || [];
  if (!zones.length) return;
  const el = document.createElement("canvas");
  el.className = "vb-weather";
  canvas.app.canvas?.after(el);
  if (!el.isConnected) document.querySelector("#board")?.after(el);
  const ctx = el.getContext("2d");
  let timer;
  dispose = () => {
    clearInterval(timer);
    el.remove();
  };
  function tick() {
    if (!canvas.ready || document.hidden || canvas.scene !== scene) return;
    if (el.width !== innerWidth) el.width = innerWidth;
    if (el.height !== innerHeight) el.height = innerHeight;
    const time = performance.now() / 1000;
    ctx.clearRect(0, 0, el.width, el.height);
    const a = canvas.stage.toGlobal({ x: 0, y: 0 }),
      b = canvas.stage.toGlobal({ x: 1, y: 0 });
    ctx.save();
    ctx.translate(a.x, a.y);
    ctx.scale(b.x - a.x, b.x - a.x);
    for (const z of zones) {
      ctx.save();
      ctx.beginPath();
      ctx.rect(z.x, z.y, z.w, z.h);
      ctx.clip();
      if (z.type === "rain") {
        ctx.beginPath();
        ctx.strokeStyle = "rgba(176,216,253,.41)";
        ctx.lineWidth = 1.3;
        for (let i = 0; i < Math.min(380, (z.w * z.h) / 2150); i++) {
          const x = z.x + ((z.w + ((i * 383.1 - time * 62) % z.w)) % z.w),
            y = z.y + ((i * 271.38 + time * (350 + (i % 6) * 28)) % z.h);
          ctx.moveTo(x, y);
          ctx.lineTo(x - 3, y + 17);
        }
        ctx.stroke();
      } else {
        for (let i = 0; i < 5; i++) {
          const x = z.x + z.w / 2 + Math.sin(time + i * 3) * 16,
            y = z.y + z.h * 0.75 - ((time * 12 + i * 13) % 60);
          const g = ctx.createRadialGradient(x, y, 0, x, y, 32);
          g.addColorStop(0, "#a3c4d747");
          g.addColorStop(1, "#a3c4d700");
          ctx.fillStyle = g;
          ctx.fillRect(x - 32, y - 32, 64, 64);
        }
      }
      ctx.restore();
    }
    ctx.restore();
  }
  timer = setInterval(tick, 42);
}
Hooks.on("canvasReady", weather);
Hooks.on("canvasTearDown", () => {
  dispose?.();
  dispose = null;
});

}
