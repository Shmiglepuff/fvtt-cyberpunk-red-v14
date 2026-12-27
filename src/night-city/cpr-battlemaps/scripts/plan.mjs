export const ID = "cpr-battlemaps";
export const BASE = "systems/cyberpunk-red-core/night-city/" + ID + "/assets/";
export const CELL = 64;
export const PIN = "nc-dark-matter";
export const props = {
  car: ["Купе", 136, 62, 20],
  van: ["Фургон", 152, 70, 30],
  booth: ["Диван", 104, 54, 10],
  bar: ["Стойка", 132, 42, 18],
  table: ["Стол", 60, 60, 8],
  crate: ["Контейнер", 64, 64, 15],
  divider: ["Блок", 124, 32, 25],
  vending: ["Автомат", 70, 42, 15],
  rack: ["Сервер", 48, 100, 20],
  palm: ["Пальма", 72, 72],
  trash: ["Бак", 86, 54, 12],
  bike: ["Байк", 92, 40, 12],
  camera: ["Камера", 52, 52, 0, "camera"],
  turret: ["Турель", 58, 58, 0, "turret"],
  terminal: ["Терминал", 56, 56, 0, "terminal"],
  stairs: ["Лестница", 96, 142],
  smoke: ["Дым", 108, 108],
  entry: ["Вход отряда", 64, 64],
};
export const floors = {
  carbon: "Графит",
  concrete: "Бетон",
  wood: "Орех",
  asphalt: "Асфальт",
  red: "Бархат",
  steel: "Сталь",
};
export const item = (type, x, y, w = 0, h = 0, more = {}) => ({
  type,
  x,
  y,
  w,
  h,
  ...more,
});
export function prop(key, x, y, more = {}) {
  if (typeof key === "object") {
    const { w = CELL, h = CELL, label, src } = key;
    return item("prop", Math.round(x - w / 2), Math.round(y - h / 2), w, h, {
      key: "custom",
      ...(Array.isArray(key.hit) &&
      key.hit.length === 4 &&
      key.hit.every((n) => Number.isFinite(n) && n >= 0 && n <= 1)
        ? { hit: key.hit }
        : {}),
      src,
      name: label,
      rotation: 0,
      hp: 0,
    });
  }
  const [name, w, h, hp, device] = props[key];
  return item("prop", x - w / 2, y - h / 2, w, h, {
    key,
    name,
    rotation: 0,
    hp: hp || 0,
    device: device || "",
    ...more,
  });
}
export function blank(
  name = "Новая локация",
  cols = 24,
  rows = 16,
  base = "carbon",
) {
  return {
    name,
    pin: "",
    cols,
    rows,
    levels: [{ name: "Первый этаж", base, bg: "", items: [] }],
  };
}
export function club() {
  const plan = blank("Тёмная материя · Джапан-таун");
  plan.pin = PIN;
  plan.levels = [
    { name: "01  Клуб и переулок", bg: "club", base: "carbon", items: [] },
    { name: "02  VIP и серверная", bg: "vip", base: "carbon", items: [] },
  ];
  let list = plan.levels[0].items;
  const line = (x, y, u, v, type = "wall", more = {}) =>
    list.push(item(type, x, y, u - x, v - y, { baked: true, ...more }));
  const box = (x, y, u, v, obscures = false) =>
    list.push(item("block", x, y, u - x, v - y, { obscures }));
  const lamp = (x, y, color, radius = 7) =>
    list.push(item("light", x, y, 0, 0, { color, radius }));
  const door = (x, y, u, v, name, open = false) =>
    line(x, y, u, v, "door", { name, open });
  const lightA = "#fe2059",
    lightB = "#14defa",
    gold = "#ffa144";
  line(6, 5, 1328, 5);
  line(6, 5, 6, 712);
  line(6, 712, 616, 712);
  door(616, 712, 780, 712, "Двойные двери", true);
  line(780, 712, 1328, 712);
  line(1328, 5, 1328, 414);
  door(1328, 414, 1328, 502, "Служебный вход", true);
  line(1328, 502, 1328, 712);
  box(12, 65, 68, 565, true);
  box(182, 65, 244, 620);
  box(135, 12, 242, 80);
  box(105, 607, 237, 663);
  box(451, 7, 520, 108, true);
  box(873, 7, 940, 108, true);
  box(540, 45, 847, 135);
  for (const y of [100, 298, 492]) {
    box(1130, y + 18, 1193, y + 158);
    box(1058, y + 5, 1130, y + 52);
  }
  box(1452, 347, 1535, 573, true);
  box(1420, 500, 1452, 551);
  lamp(213, 364, lightB, 10);
  lamp(699, 159, lightA, 10);
  lamp(693, 751, lightA, 9);
  lamp(1425, 320, "#9792ff", 7);
  lamp(1095, 400, gold, 7);
  list.push(
    prop("stairs", 1270, 184, { x: 1222, y: 84, w: 96, h: 212, baked: true }),
    prop("entry", 672, 864),
    prop("camera", 418, 38),
    prop("terminal", 949, 687),
    prop("turret", 1174, 60),
    prop("crate", 1376, 608),
    prop("smoke", 1400, 717),
    item("rain", 0, 780, 1536, 244),
    item("rain", 1340, 0, 196, 780),
  );
  list = plan.levels[1].items;
  line(10, 6, 1334, 6);
  line(10, 6, 10, 739);
  line(10, 739, 648, 739);
  door(648, 739, 708, 739, "Выход на крышу", true);
  line(708, 739, 1334, 739);
  line(1334, 6, 1334, 248);
  door(1334, 248, 1334, 321, "Технический выход", true);
  line(1334, 321, 1334, 739);
  for (const y of [306, 470]) {
    line(10, y, 322, y);
    door(322, y, 428, y, y === 306 ? "VIP · Сакура" : "VIP · Волна");
    line(428, y, 903, y);
    door(903, y, 1006, y, y === 306 ? "Серверная" : "Кабинет управляющего");
    line(1006, y, y === 306 ? 1213 : 1334, y);
  }
  line(692, 6, 692, 306);
  line(1213, 6, 1213, 306);
  line(646, 470, 646, 739);
  box(150, 90, 492, 144);
  box(26, 45, 113, 237);
  box(268, 182, 397, 234);
  box(104, 596, 202, 706);
  box(293, 516, 471, 552);
  box(828, 594, 1063, 660);
  box(1183, 507, 1269, 600, true);
  for (const x of [793, 889, 992]) box(x, 78, x + 48, 239, true);
  box(1090, 160, 1190, 248);
  box(1420, 445, 1528, 579, true);
  box(1100, 805, 1250, 913, true);
  box(86, 813, 233, 906, true);
  box(7, 970, 1531, 1024);
  lamp(350, 160, lightA);
  lamp(310, 596, lightB);
  lamp(928, 148, lightB, 9);
  lamp(1002, 562, gold);
  lamp(724, 390, lightA, 10);
  lamp(683, 807, lightB);
  list.push(
    prop("camera", 1220, 355),
    prop("terminal", 1151, 197),
    item("rain", 0, 748, 1536, 276),
    item("rain", 1340, 0, 196, 748),
  );
  return plan;
}

export const bounds = (o) => ({
  x: Math.min(o.x, o.x + o.w),
  y: Math.min(o.y, o.y + o.h),
  w: Math.abs(o.w),
  h: Math.abs(o.h),
});
export function sides({ x, y, w, h }) {
  return [
    [x, y, x + w, y],
    [x + w, y, x + w, y + h],
    [x, y + h, x + w, y + h],
    [x, y, x, y + h],
  ];
}
// Unify adjoining rooms, cutting genuine gaps in every wall crossed by a door.
export function structure(items) {
  const walls = [],
    doors = [];
  for (const a of items) {
    if (a.type === "room")
      for (const c of sides(a)) walls.push({ c, baked: false });
    if (a.type === "wall" || a.type === "door") {
      const { x, y, w, h } = bounds(a);
      (a.type === "door" ? doors : walls).push({
        c: a.wall ? [a.x, a.y, a.x + a.w, a.y + a.h] : [x, y, x + w, y + h],
        wall: a.wall,
        baked: a.baked,
        door: a.type === "door" ? a : null,
      });
    }
  }
  const result = [];
  for (const seg of [...doors, ...walls]) {
    if (seg.wall && seg.c[0] !== seg.c[2] && seg.c[1] !== seg.c[3]) {
      result.push(seg);
      continue;
    }
    const c = seg.c,
      i = c[0] === c[2] ? 1 : 0,
      j = 1 - i;
    const reverse = c[i] > c[i + 2];
    let chunks = [[Math.min(c[i], c[i + 2]), Math.max(c[i], c[i + 2])]];
    for (const { c: d, wall } of result) {
      // Imported walls may overlap deliberately for direction or visibility.
      if (seg.wall && wall) continue;
      if (c[j] !== d[j] || d[j] !== d[j + 2]) continue;
      const lo = Math.min(d[i], d[i + 2]),
        hi = Math.max(d[i], d[i + 2]);
      chunks = chunks
        .flatMap(([l, r]) => [
          [l, Math.min(lo, r)],
          [Math.max(l, hi), r],
        ])
        .filter(([a, b]) => b > a);
    }
    for (const [a, b] of chunks) {
      const part = c.slice();
      part[i] = reverse ? b : a;
      part[i + 2] = reverse ? a : b;
      result.push({ ...seg, c: part });
    }
  }
  return result;
}
// Ignore transparent padding without cropping the original tile in Foundry.
export function selectionBounds(o) {
  const r = bounds(o);
  if (o.type !== "prop" || o.unit) return r;
  const [l, t, right, bottom] = o.hit || [0, 0, 1, 1];
  const angle = ((o.rotation || 0) * Math.PI) / 180,
    c = Math.cos(angle),
    s = Math.sin(angle);
  const dx = ((l + right - 1) * r.w) / 2,
    dy = ((t + bottom - 1) * r.h) / 2;
  const w0 = (right - l) * r.w,
    h0 = (bottom - t) * r.h;
  const w = Math.abs(w0 * c) + Math.abs(h0 * s),
    h = Math.abs(w0 * s) + Math.abs(h0 * c);
  return {
    x: r.x + (r.w - w) / 2 + dx * c - dy * s,
    y: r.y + (r.h - h) / 2 + dx * s + dy * c,
    w,
    h,
  };
}
export function contains(o, x, y, slop = 9) {
  const r = selectionBounds(o);
  if (o.type === "light") return Math.hypot(o.x - x, o.y - y) < 15;
  if (o.unit)
    return (
      x >= o.x + CELL &&
      x < o.x + o.w - CELL &&
      y >= o.y + CELL &&
      y < o.y + o.h - CELL
    );
  if ((o.type === "wall" || o.type === "door") && o.w && o.h) {
    const t = Math.max(
      0,
      Math.min(1, ((x - o.x) * o.w + (y - o.y) * o.h) / (o.w ** 2 + o.h ** 2)),
    );
    return Math.hypot(x - o.x - t * o.w, y - o.y - t * o.h) <= slop;
  }
  return (
    x >= r.x - slop &&
    x <= r.x + r.w + slop &&
    y >= r.y - slop &&
    y <= r.y + r.h + slop
  );
}
