import { citySettings } from "../../../../modules/night-city/registry.js";
import { roadGraph } from "../engine/road-graph.js";
import { MODULE_ID, SETTINGS_KEYS } from "../data/constants.js";
const steps = ["expressway", "platform", "walk", "passage", "jig-jig", "gallery"];
export const moods = ["normal", "raid", "blackout"];
export function toolsHTML(ru, gm) {
  const w = ru
    ? [
        "Проезд",
        "Маршрут по дорогам",
        "Прогулка",
        "Эстакада → Джиг-Джиг",
        "Состояние города для всей группы",
        "Ночная жизнь",
        "Облава",
        "Отключение",
        "Условная схема NCART",
      ]
    : [
        "Drive",
        "Road directions",
        "Walk",
        "Expressway → Jig-Jig",
        "City state for the whole party",
        "Nightlife",
        "Lockdown",
        "Blackout",
        "NCART diagram",
      ];
  const key = (a, title, label) =>
    '<button type="button" data-ncm-act="' +
    a +
    '" title="' +
    title +
    '" aria-label="' +
    title +
    '" aria-pressed="false">' +
    label +
    "</button>";
  return (
    key("guide", w[3], w[2]) +
    key("drive", w[1], w[0]) +
    key("metro", w[8], "NCART") +
    (gm
      ? '<select data-mood title="' +
        w[4] +
        '" aria-label="' +
        w[4] +
        '">' +
        moods.map((v, i) => '<option value="' + v + '">' + w[5 + i] + "</option>").join("") +
        "</select>"
      : "")
  );
}
export function updateMood(map) {
  const e = map.engine;
  if (!e) return;
  const i = Math.max(0, moods.indexOf(citySettings.get(MODULE_ID, SETTINGS_KEYS.MOOD)));
  const field = map.rootEl?.querySelector("[data-mood]");
  if (field) field.value = moods[i];
  e.mood = i;
  e.wake();
}
export function toggleLayer(map, action, ru) {
  const e = map.engine,
    h = map.hud;
  if (action === "guide") {
    const n = (steps.indexOf(map.activeDistrict) + 1) % steps.length;
    const field = map.rootEl.querySelector("[data-ncm-tours]");
    field.value = steps[n];
    field.dispatchEvent(new Event("change", { bubbles: true }));
    return;
  }
  if (action === "metro") {
    h.metro = !h.metro;
    if (h.metro) {
      e.frame();
      e.cameraRig.distance = 111;
      e.cameraRig.target.set(3, 0, -8);
      e.cameraRig.polar = 0.31;
      e.cameraRig.azimuth = 0;
    }
  } else if (action === "drive") {
    h.trip = h.trip ? null : {};
    e.setPlaceMode(!!h.trip);
    if (h.trip)
      ui.notifications.info(
        ru
          ? "Укажите начало и конец пути на дорогах. Ctrl выбирает землю."
          : "Pick two road points. Ctrl selects ground level.",
      );
  }
  syncButtons(map);
  e.wake();
}
export function syncButtons(map) {
  for (const [name, state] of [
    ["drive", map.hud?.trip],
    ["metro", map.hud?.metro],
  ]) {
    map.rootEl?.querySelector('[data-ncm-act="' + name + '"]')?.setAttribute("aria-pressed", !!state);
  }
}
export function roadClick(map, p, ru) {
  const t = map.hud?.trip,
    r = map.engine._roads;
  if (!t || !r || t.path) return false;
  if (!t.start) {
    t.start = p;
    map.engine.wake();
    return true;
  }
  const graph = (r.graph ??= roadGraph(r.routes));
  const path = graph.route(t.start, p);
  if (path.length < 2) {
    ui.notifications.warn(
      ru
        ? "Нет связного пути. Выберите две другие точки на полосах."
        : "No connected route. Choose two other road points.",
    );
    t.start = null;
  } else {
    t.path = path;
    map.engine.setPlaceMode(false);
  }
  map.engine.wake();
  return true;
}
export function drawLayers(h, e, scale) {
  const c = h.ctx,
    ru = h.lang === "ru";
  if (!h.metro && !h.trip && e.tour !== "walk") return;
  function poly(pts, color, style = [], size = 3) {
    c.save();
    c.lineWidth = size;
    c.strokeStyle = color;
    c.lineCap = "round";
    c.lineJoin = "round";
    c.setLineDash(style);
    c.beginPath();
    let start = true;
    for (let [x, z, y] of pts) {
      const p = h.project(x, z, y * scale);
      if (!p) {
        start = true;
        continue;
      }
      if (start) c.moveTo(...p);
      else c.lineTo(...p);
      start = false;
    }
    c.stroke();
    c.restore();
  }
  function badge(p, name, color) {
    const q = h.project(p[0], p[1], p[2] * scale);
    if (!q || q[0] < 14 || q[1] < h.top || q[1] > h.h - 51 || q[0] > h.w - 47) return;
    c.fillStyle = color;
    c.beginPath();
    c.arc(...q, 6, 0, Math.PI * 2);
    c.fill();
    if (h.fits(q[0], q[1] - 22, c.measureText(name).width + 18, 24))
      h.label(q[0], q[1] - 22, name, "#07111ef7", color);
  }
  if (h.metro) {
    const list = ["watson", "corpo", "glen", "japantown"]
      .map((id) => h.stops?.find((p) => p.id === "nc-ncart-" + id))
      .map((p) => p && [p.x, p.y, 0.3, p.name.split(/: | — /).at(-1)]);
    const east = [1566, 873, 2.52, ru ? "Восточная платформа" : "East platform"];
    for (const ids of [
      [0, 1, 2],
      [1, 4, 3],
    ]) {
      const line = ids.map((i) => (i === 4 ? east : list[i]));
      if (line.every(Boolean)) poly(line, ids[0] ? "#ffa349" : "#68f3de", [9, 4], 4);
    }
    for (const p of [...list, east]) if (p) badge(p, "M  " + p[3], "#81e9e2");
  }
  if (e.tour === "walk" && !h.trip && !h.metro && !h.planning) {
    const pts = [
      [1575, 882, 2.55],
      [1572, 894, 2.55],
      [1576, 894, 2.55],
      [1597, 862, 0.08],
      [1591, 856, 0.08],
      [1576, 856, 0.08],
      [1576, 813, 0.09],
      [1576, 762, 0.08],
      [1576, 738, 0.09],
      [1576, 719, 1.158],
      [1576, 682, 1.16],
    ];
    poly(pts, "#04131a", [], 7);
    poly(pts, "#ffd675", [9, 6]);
    poly(
      [pts[7], [1605, 754, 0.078], [1605, 726, 0.129], [1605, 721, 1.16], [1576, 720, 1.16]],
      "#74ffe3",
      [6, 5],
    );
    badge(pts[0], "NCART", "#ffd675");
    badge(pts[7], ru ? "Рынок" : "Market", "#ffd675");
    badge(pts[10], "JIG-JIG", "#ffd675");
    badge([1605, 732, 1.1], ru ? "Обход" : "Side access", "#74ffe3");
  }
  if (h.trip) {
    const { start, path } = h.trip;
    if (path) {
      poly(path, "#04101e", [], 7);
      poly(path, "#6cffdc", h.trip.result&&!h.trip.result.connected?[9,5]:[], 3.5);
      badge(path.at(-1), ru ? "Финиш" : "End", "#6cffdc");
    }
    if (start) badge(path?.[0] ?? [start.x, start.y, start.elevation], ru ? "Старт" : "Start", "#6cffdc");
  }
}
