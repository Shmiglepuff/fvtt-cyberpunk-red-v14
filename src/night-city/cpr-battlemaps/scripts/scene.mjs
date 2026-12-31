import { resolveMedia } from "../../../modules/night-city/legacy.js";
import { BASE, ID, CELL, props, sides, structure, bounds } from "./plan.mjs";
const uid = () => foundry.utils.randomID();
const flags = (data) => ({ [ID]: data });
const gm = () => {
  if (!game.user.isGM) throw Error("Действие доступно только мастеру.");
};
export const getPlan = (s) => resolveMedia(s?.flags?.[ID]?.["plan"]);
export const built = () =>
  game.scenes
    .filter((s) => getPlan(s))
    .sort((a, b) => b._stats.createdTime - a._stats.createdTime);

export function sceneData(plan) {
  const levels = plan.levels.map(({ name, bg, base, art }, i) => ({
    _id: uid(),
    name,
    sort: i * 1000,
    elevation: { bottom: i * 6, top: (i + 1) * 6 },
    background: {
      src: art || BASE + (bg ? bg + ".webp" : base + ".svg"),
      color: "#12151e",
    },
    textures: { fit: "fill" },
  }));
  const tiles = [],
    walls = [],
    tokens = [],
    lights = [],
    regions = [];
  const width = plan.cols * CELL,
    height = plan.rows * CELL;
  for (const [index, f] of plan.levels.entries()) {
    const level = levels[index]._id,
      elevation = index * 6,
      at = { levels: [level], elevation };
    function tile(key, x, y, w, h, rotation = 0, sort = 0, data = {}) {
      const t = {
        ...at,
        _id: uid(),
        texture: { src: BASE + key + ".svg", anchorX: 0.5, anchorY: 0.5 },
        name: props[key]?.[0] || key,
        width: Math.round(w),
        height: Math.round(h),
        x: Math.round(x + w / 2),
        y: Math.round(y + h / 2),
        rotation,
        sort,
        flags: flags(data),
      };
      tiles.push(t);
      return t;
    }
    function block(o, link) {
      for (const c of sides(o)) {
        walls.push({
          _id: uid(),
          levels: [level],
          c: c.map(Math.round),
          move: CONST.WALL_MOVEMENT_TYPES.NORMAL,
          sight: o.obscures ? 20 : 0,
          sound: 0,
          light: o.obscures ? 20 : 0,
          flags: flags({ cover: link || "" }),
        });
      }
    }
    let order = 0;
    for (const a of f.items) {
      const { x, y, w, h } = a;
      if (a.type === "room" || a.type === "floor")
        tile(a.base, x, y, w, h, 0, -5000 + order++);
      if (a.type === "block") block(a);
      if (a.type === "light")
        lights.push({
          ...at,
          _id: uid(),
          x,
          y,
          rotation: a.rotation || 0,
          config: a.light
            ? { ...a.light, color: a.color }
            : {
                color: a.color,
                alpha: 0.21,
                bright: 0,
                dim: a.radius,
                animation: { type: "pulse", speed: 2, intensity: 1 },
              },
          flags: flags({
            device: "light",
            name: "Неон " + (lights.length + 1),
          }),
        });
      if (a.type !== "prop" || a.key === "entry" || a.key === "smoke") continue;
      if (a.key === "stairs") {
        if (index + 1 >= levels.length) continue;
        const pair = [level, levels[index + 1]._id];
        regions.push({
          _id: uid(),
          name: "Лестница",
          levels: pair,
          color: "#06e2fd",
          shapes: [
            {
              type: "rectangle",
              x,
              y,
              width: w,
              height: h,
              anchorX: 0,
              anchorY: 0,
            },
          ],
          behaviors: [
            {
              _id: uid(),
              name: "Переход между этажами",
              type: "changeLevel",
              system: { movementActions: [] },
            },
          ],
        });
        if (!a.baked) tile(a.key, x, y, w, h, a.rotation, 1).levels = pair;
      } else if (a.device) {
        tokens.push({
          _id: uid(),
          level,
          elevation,
          x: Math.round(x + (w - CELL) / 2),
          y: Math.round(y + (h - CELL) / 2),
          name: a.name,
          texture: { src: BASE + a.key + ".svg", scaleX: 0.78, scaleY: 0.78 },
          rotation: a.rotation,
          lockRotation: false,
          disposition: 0,
          flags: flags({ device: a.device, name: a.name }),
        });
      } else {
        const t = tile(a.key, x, y, w, h, a.rotation, 100 + order++, {
          max: a.hp,
          hp: a.hp,
        });
        if (a.src) {
          t.texture.src = a.src;
          t.name = a.name;
          if (a.unit) t.sort = -6000 + order++;
        }
        if (a.hp) {
          const d = a.rotation % 180 ? (w - h) / 2 : 0;
          block(
            {
              x: x + d,
              y: y - d,
              w: w - d * 2,
              h: h + d * 2,
              obscures: ["rack", "van", "vending"].includes(a.key),
            },
            t._id,
          );
        }
      }
    }
    for (const { c, baked, door, wall } of structure(f.items)) {
      const [x, y, u, v] = c;
      walls.push({
        _id: uid(),
        c,
        levels: [level],
        ...wall,
        ...(door
          ? {
              door: wall?.door || 1,
              ds: door.open ? 1 : wall?.ds === 2 ? 2 : 0,
              flags: flags({
                name:
                  door.name ||
                  "Дверь " + (1 + walls.filter((w) => w.door).length),
                device: "door",
              }),
            }
          : {}),
      });
      if (!baked) {
        const size = Math.hypot(u - x, v - y);
        tile(
          door ? "door" : wall?.sight === 0 ? "glass" : "wall",
          (x + u - size) / 2,
          (y + v) / 2 - 6,
          size,
          12,
          x === u ? 90 : 0,
          10,
        );
      }
    }
  }
  return {
    name: plan.name,
    width,
    height,
    padding: 0,
    grid: {
      type: 1,
      size: CELL,
      distance: 2,
      units: "м",
      color: "#c1e7fa",
      alpha: 0.16,
    },
    tokenVision: true,
    environment: { darknessLevel: 0.12, globalLight: { enabled: true } },
    navigation: false,
    active: false,
    levels,
    initialLevel: levels[0]._id,
    tiles,
    lights,
    walls,
    regions,
    tokens,
    flags: flags({ plan: structuredClone(plan) }),
  };
}
export async function publish(plan) {
  gm();
  if (!plan.name.trim()) throw Error("Укажите название.");
  if (plan.levels.at(-1).items.some((a) => a.key === "stairs"))
    throw Error("Для лестницы нужен этаж выше.");
  const data = sceneData(plan);
  const scene = await foundry.documents.Scene.create(data, {
    keepEmbeddedIds: true,
    renderSheet: false,
  });
  if (!scene) throw Error("Не удалось создать сцену.");
  return scene;
}
export async function network(scene) {
  gm();
  if (
    game.system.id !== "cyberpunk-red-core" ||
    game.users.activeGM?.id !== game.user.id
  )
    throw Error("Подключить сеть может активный мастер системы Cyberpunk.");
  const { dbRead, edit } =
    await import("/systems/cyberpunk-red-core/modules/apps/netrunning/site-service.js");
  const key = "volt" + scene.id;
  const existing = dbRead().plans.find((p) => p.id === key);
  if (existing)
    throw Error("Сеть уже подключена. Её можно менять в редакторе сети.");
  const devices = [...scene.tokens, ...scene.walls, ...scene.lights].filter(
    (t) => t?.flags?.[ID]?.["device"],
  );
  if (!devices.length || devices.length > 94)
    throw Error("Добавьте от 1 до 94 устройств, дверей или источников света.");
  const point = devices.find(
    (t) =>
      t?.flags?.[ID]?.["device"] === "terminal" &&
      t._source.level === scene.firstLevel.id,
  );
  const start = spawn(scene);
  const nodes = [
    { id: "entry", name: "Шлюз", kind: "password", dv: 6 },
    {
      id: "guard",
      name: "Ворон",
      kind: "blackice",
      ice: "raven",
      parent: "entry",
      dv: 8,
    },
  ];
  for (const d of devices) {
    const device = d?.flags?.[ID]?.["device"];
    const lev = d._source.level || d._source.levels?.[0];
    const num = scene.levels.contents.findIndex((l) => l.id === lev) + 1;
    nodes.push({
      id: uid(),
      parent: ["turret", "camera"].includes(device) ? "guard" : "entry",
      kind: "controlnode",
      device,
      name: `${num} эт. · ${d?.flags?.[ID]?.["name"]} · ${nodes.length - 1}`,
      target: d.id,
      dv: device === "turret" ? 12 : 8,
    });
  }
  await edit("save", {
    id: key,
    name: scene.name,
    scene: scene.id,
    palette: "neon",
    active: true,
    show: true,
    range: 6,
    token: point?.id || "",
    point: point?.name || "Вход",
    x: start.x,
    y: start.y,
    nodes,
  });
  return nodes.length;
}
function spawn(scene) {
  const a = getPlan(scene).levels[0].items.find((o) => o.key === "entry");
  return a
    ? { x: a.x + 32, y: a.y + 32 }
    : { x: scene.width / 2, y: scene.height / 2 };
}
export function roster() {
  return game.users.filter((u) => !u.isGM && u.character);
}
export async function enter(scene, ids) {
  gm();
  const entry = spawn(scene),
    lvl = scene.firstLevel.id;
  const seen = new Set(scene.tokens.map((t) => t.actorId));
  const fresh = [],
    taken = new Set(
      scene.tokens
        .filter((t) => t._source.level === lvl)
        .map((t) => [Math.round(t.x / CELL), Math.round(t.y / CELL)].join()),
    );
  const slots = [];
  for (let y = 0; y < scene.height / CELL; y++)
    for (let x = 0; x < scene.width / CELL; x++) {
      if (taken.has([x, y].join())) continue;
      const px = (x + 0.5) * CELL,
        py = (y + 0.5) * CELL;
      if (Math.hypot(px - entry.x, py - entry.y) >= 5 * CELL) continue;
      const blocked = scene.walls.some((w) => {
        if (!w.move || w.ds === 1 || (w.levels.size && !w.levels.has(lvl)))
          return false;
        const [a, b, c, d] = w.c;
        const dx = px - entry.x,
          dy = py - entry.y,
          ex = c - a,
          ey = d - b,
          det = dx * ey - dy * ex;
        if (!det) return false;
        const t = ((a - entry.x) * ey - (b - entry.y) * ex) / det;
        const u = ((a - entry.x) * dy - (b - entry.y) * dx) / det;
        return t >= 0 && t <= 1 && u >= 0 && u <= 1;
      });
      const dist = Math.hypot(px - entry.x, py - entry.y);
      if (!blocked && dist < 5 * CELL)
        slots.push({ x: x * CELL, y: y * CELL, dist });
    }
  slots.sort((a, b) => a.dist - b.dist);
  for (const u of roster()) {
    if (!ids.includes(u.id) || seen.has(u.character.id)) continue;
    seen.add(u.character.id);
    const pos = slots.shift();
    if (!pos)
      throw Error("Недостаточно места для группы. Переместите точку входа.");
    const t = await u.character.getTokenDocument({
      x: pos.x,
      y: pos.y,
      level: lvl,
      elevation: 0,
      width: 1,
      height: 1,
      hidden: false,
      sight: { enabled: true, range: 60 },
    });
    fresh.push(t.toObject());
  }
  if (fresh.length) await scene.createEmbeddedDocuments("Token", fresh);
  if (!scene.active) await scene.activate();
  else await scene.view();
  return fresh.length;
}
export async function hit(scene, id, amount) {
  gm();
  const tile = scene.tiles.get(id),
    max = tile?.flags?.[ID]?.["max"];
  if (!max || !Number.isFinite(amount)) return;
  const hp = Math.min(max, Math.max(0, tile?.flags?.[ID]?.["hp"] - amount));
  const updates = scene.walls
    .filter((w) => w?.flags?.[ID]?.["cover"] === id)
    .map((w) => ({
      _id: w.id,
      move: hp ? CONST.WALL_MOVEMENT_TYPES.NORMAL : 0,
      sight: hp && ["Сервер", "Фургон", "Автомат"].includes(tile.name) ? 20 : 0,
      light: hp && ["Сервер", "Фургон", "Автомат"].includes(tile.name) ? 20 : 0,
    }));
  await scene.update({
    tiles: [{ _id: id, hidden: !hp, ["flags." + ID + ".hp"]: hp }],
    walls: updates,
  });
  return hp;
}
