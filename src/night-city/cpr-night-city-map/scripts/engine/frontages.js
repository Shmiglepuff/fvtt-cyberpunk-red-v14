import { createSeededRng } from "./city-textures.js";
import { pixelToWorld } from "./coords.js";
import { otherDistricts } from "./district-scenes.js";
import { furnish } from "./shopfront.js";
import { buildArcade, cable } from "./arcade.js";
import { phosphor } from "./street-art.js";

const catalogue = {
  "city-center": [[0, 1, 2, 3, 22], [26, 37], 0x62dafa],
  watson: [[4, 5, 6, 7, 0, 18], [28, 30, 32, 34], 0xff7651],
  westbrook: [[8, 9, 10, 11, 5], [24, 25, 26, 28, 29, 31], 0xff2a99],
  heywood: [[12, 13, 14, 15], [27, 33, 37, 38], 0xff9349],
  "santo-domingo": [[16, 17, 18, 7], [35, 36, 38], 0xff9d3e],
  pacifica: [[19, 20, 10], [24, 27, 36], 0x55dfea],
  dogtown: [[21, 22, 18, 2], [36, 27, 30], 0xff4a1f],
};
const iron = 0x35465b,
  trim = 0x65768a,
  basalt = 0x131e30,
  pane = 0x11324b,
  bronze = 0xad6034;
export function planFrontages(lots, roads, heightAt) {
  const signs = [],
    lamps = [],
    details = [],
    glows = [],
    vents = [],
    kiosks = [],
    visitors = [],
    walkers = [],
    props = {},
    plates = [],
    flights = [],
    paths = [],
    addresses = [];
  const costumes = [0xf28d39, 0x6570a2, 0xf5535a, 0x3d6471, 0x292f3f, 0x84e8dc, 0xf593cc, 0xe9c9b9, 0x4c334f];
  const rng = createSeededRng(211);
  function light(x, y, z, color, w, intensity, r = w, power = 0.46) {
    lamps.push([x, z, r, color, power]);
    glows.push([x, y, z, color, Math.min(w, 2.52), Math.min(w, 1.93) * 0.61, intensity * 0.79]);
  }
  function face(x, y, z, angle = 0) {
    const c = Math.cos(angle),
      s = Math.sin(angle);
    const shift = (u, v) => [x + c * u + s * v, z - s * u + c * v];
    const pos = (u, h, v) => {
      const [X, Z] = shift(u, v);
      return [X, y + h, Z];
    };
    const box = (u, h, v, w, H, d, color = iron, lit = 0, a = 0, pitch = 0, roll = 0) =>
      details.push([...pos(u, h, v), w, H, d, angle + a, color, lit, pitch, roll]);
    function prop(kind, u, h, v, size = 1, orientation = 0, tint = 0xffffff) {
      (props[kind] ??= []).push([...pos(u, h, v), size, angle + orientation, tint]);
    }
    function plate(title, u, h, v, w, H, col, sub = "") {
      box(u, h, v - 0.025, w + 0.035, H + 0.035, 0.046, basalt);
      plates.push([...pos(u, h, v + 0.003), w, H, angle, title, col, sub]);
      glow(u, h, v + 0.032, col, w, 0.197, 0.83 * w, 0.29);
    }
    function glow(u, h, v, color, w, brightness = 0.3, r = w, power = 0.44) {
      light(...pos(u, h, v), color, w, brightness, r, power);
    }
    function ad(index, u, h, v, w, H, brightness = 1) {
      const center = pos(u, h, v + 0.007);
      box(u, h, v - 0.041, w + 0.052, H + 0.055, 0.087, basalt);
      const col = Number.parseInt(phosphor(index).slice(1), 16);
      box(u, h - H * 0.5 - 0.015, v, w * 0.92, 0.012, 0.02, col, 0.79);
      signs.push([...center, w, H, angle, index, brightness]);
      glow(
        u,
        h,
        v + 0.057,
        col,
        Math.max(w, H) * 1.36,
        0.24 * brightness,
        Math.max(0.94, w * 1.25),
        brightness * 0.42,
      );
    }
    function windowBay(u, h, v, w, H, col, number = 3, shade = false) {
      box(u, h, v, w, H, 0.074, basalt);
      box(u, h, v + 0.044, w * 0.935, H * 0.874, 0.018, pane);
      const step = (w * 0.934) / number;
      for (let i = 0; i < number; i++) {
        const p = u + (i - (number - 1) * 0.5) * step;
        box(p, h, v + 0.067, step * 0.86, H * 0.78, 0.018, shade ? iron : col, shade ? 0 : -1 - i * 0.15);
        if (shade)
          for (let k = -2; k <= 2; k++) box(p, h + k * H * 0.136, v + 0.084, step * 0.9, 0.014, 0.026, trim);
        else {
          box(p, h + H * 0.307, v + 0.078, step * 0.81, 0.017, 0.024, col, 0.96);
          box(p, h - H * 0.16, v + 0.08, step * 0.92, 0.016, 0.033, basalt);
          box(p - step * 0.33, h - H * 0.04, v + 0.08, 0.013, H * 0.53, 0.018, basalt);
        }
      }
      box(u, h - H * 0.46, v + 0.093, w, 0.042, 0.076, trim);
    }
    function hood(u, h, v, w, col, depth = 0.145) {
      box(u, h, v + depth * 0.5, w, 0.066, depth, iron);
      box(u, h - 0.022, v + depth, w * 0.986, 0.019, 0.016, col, 1);
      box(u, h - 0.048, v + depth * 0.52, w * 0.82, 0.018, 0.039, col, 1);
      glow(u, h - 0.087, v + depth, col, w * 0.82, 0.29, Math.max(0.82, w * 0.9), 0.43);
    }
    function vent(u, h, v, size = 1) {
      vents.push([...pos(u, h, v), size, angle]);
    }
    function kiosk(u, h, v, index = 7) {
      kiosks.push([...pos(u, h, v), 1, angle]);
      signs.push([...pos(u, h + 0.285, v + 0.139), 0.214, 0.284, angle, index, 0.9]);
      glow(u, h + 0.26, v + 0.204, phosphor(index), 0.57, 0.26, 0.56, 0.58);
    }
    function crowd(u, h, v, yaw = 0, stride = false) {
      const size = 0.94 + rng() * 0.39;
      const tint = costumes[Math.floor(rng() * costumes.length)];
      (stride ? walkers : visitors).push([...pos(u, h, v), size, yaw + angle, tint]);
    }
    function flight(u, v, base, top, w, span, n, color, solid = false) {
      const [x0, z0] = shift(u, v);
      flights.push({ x: x0, z: z0, base: y + base, top: y + top, w, span, n, color, solid, angle });
    }
    function walk(u, v, U, V, h, zone) {
      const [x, y, z] = pos(u, h, v),
        [X, Z] = shift(U, V);
      paths.push({ x, y, z, X, Z, zone });
    }
    function address(u, h, v, w, H, n, col) {
      addresses.push([...pos(u, h, v), w, H, angle, n, col]);
    }
    return { walk, address, flight, box, glow, ad, hood, windowBay, vent, kiosk, crowd, prop, plate };
  }
  function at(px, py, angle = 0, Y = 0) {
    const { x, z } = pixelToWorld(px, py);
    return face(x, Y, z, angle);
  }
  for (const [x, y, z] of roads.lights) {
    const color = x > 14 && z < 14 ? 0x93dfff : x > 5 && z > 37 ? 0xff822f : 0xffbd69;
    light(x, y + 0.019, z, color, 0.615, 0.39, 1.32, 0.61);
  }
  special(at, face, heightAt);
  buildArcade(face);
  otherDistricts(at, face, heightAt);
  function furnishLots(list) {
    for (const lot of list) furnish(lot, face, signs, catalogue[lot.district]);
  }
  furnishLots(lots);
  const layout = {
    details,
    lamps,
    glows,
    signs,
    vents,
    kiosks,
    visitors,
    walkers,
    props,
    plates,
    flights,
    paths,
    addresses,
  };
  Object.defineProperty(layout, "furnishLots", { value: furnishLots });
  return layout;
}

// The hand-built landmarks have their own frontage dimensions and loading bays.
function special(at, face, heightAt) {
  const cyan = 0x44faff,
    orange = 0xff952d,
    pink = 0xff2e82,
    red = 0xff351f;
  const a = at(1344, 670);
  for (const side of [-1, 1]) {
    const f = at(1344, 670, side === 1 ? 0 : Math.PI);
    f.windowBay(0, 0.676, 2.875, 3.54, 0.87, cyan, 8);
    f.hood(0, 1.14, 2.771, 3.85, red, 0.47);
    for (let j = 0; j < 5; j++) {
      const x = side * (0.35 + j * 0.263);
      f.box(x, 5.51, 1.79, 0.042, 8.52, 0.166, trim);
    }
    f.ad(side === 1 ? 0 : 2, 0, 3.46, 2.206, 2.32, 1.13, 0.77);
    f.box(0, 3.46, 1.854, 2.421, 1.246, 0.604, iron);
    a.glow(side * 2.35, 0.35, 1.95, red, 2.1, 0.29, 2.38, 0.8);
  }
  for (let i = 0; i < 24; i++) {
    const f = at(1344, 776, (i * Math.PI) / 12);
    f.box(0, 0.87, 3.36, 0.046, 0.83, 0.046, basalt);
    f.box(0, 1.29, 3.36, 0.089, 0.147, 0.089, cyan, 1);
    f.glow(0, 1.29, 3.36, cyan, 0.52, 0.33, 0.74, 0.45);
  }
  // Kabuki — window counters and staggered signs wrap both sides of the bazaar.
  for (let tier = 0; tier < 3; tier++)
    for (let k = 0; k < 19; k++) {
      if ((k + 4 * tier) % 10 === 0) continue;
      const f = at(1464, 453, (k * 2 * Math.PI) / 19),
        r = 2.61 - tier * 0.36,
        y = 0.27 + tier * 0.67;
      const col = [orange, cyan, pink, 0xb285ff][(k + tier) % 4];
      f.windowBay(0, y + 0.275, r - 0.071, r * 0.235, 0.284, col, 2);
      f.box(0, y + 0.144, r + 0.056, r * 0.267, 0.052, 0.25, trim);
      f.box(0, y + 0.059, r + 0.136, r * 0.028, 0.13, 0.048, iron);
      if (k % 2 === 0 && !(tier === 1 && (k === 0 || k === 18)))
        f.ad([4, 5, 6, 7, 8, 11][(k / 2 + tier) % 6], 0, y + 0.485, r + 0.204, r * 0.28, 0.201);
      f.glow(0, y + 0.38, r + 0.169, col, 0.65, 0.26, 1.02, 0.32);
      if (tier === 0 && k % 3 !== 0) {
        f.crowd(0.115, k % 3 === 2 ? 0.244 : 0.022, r + 0.289, 0.19);
        if (k % 2 === 0) f.crowd(-0.093, k % 3 === 2 ? 0.244 : 0.022, r + 0.27, -0.27, true);
      }
    }
  for (let j = 0; j < 2; j++) {
    const block = at(j ? 1591 : 1295, j ? 597 : 425);
    for (const side of [-1, 1]) {
      const f = at(j ? 1591 : 1295, j ? 597 : 425, side * 0.785);
      f.ad(j ? (side > 0 ? 8 : 9) : side > 0 ? 6 : 7, 0, 3.98, 2.475, 1.627, 0.938);
      for (let k = 0; k < 3; k++) {
        f.box(0, 5.31 + k * 1.117, 2.216, 1.572, 0.081, 0.385, iron);
        f.box(0, 5.33 + k * 1.117, 2.415, 1.453, 0.029, 0.026, j ? pink : orange, 0.91);
      }
    }
    block.hood(0, 1.46, 2.19, 3.1, j ? pink : orange, 0.47);
  }
  const club = at(1349, 491);
  for (let i = 0; i < 3; i++) club.vent(-0.82 + 0.81 * i, 2.5, -0.51, 1.41);
  club.kiosk(-1.68, 0.04, 1.84, 6);
  club.kiosk(1.71, 0.04, 1.84, 10);
  // A raised shopping arcade in Japantown.
  const alley = at(1576, 684);
  alley.box(0, 0.026, 5.31, 3.98, 0.089, 1.52, iron);
  for (let i = 0; i < 8; i++) {
    alley.box((i - 3.5) * 0.49, 0.072, 5.29, 0.482, 0.017, 1.49, trim);
    alley.box((i - 3.5) * 0.49, 0.082, 5.945, 0.456, 0.008, 0.025, orange, 0.54);
  }
  for (let s of [-1, 1]) {
    for (let i = 0; i < 5; i++)
      alley.crowd(
        s * (0.176 + (i % 2) * 0.232 + 0.083 * Math.sin(2 * i + s)),
        1.163,
        -2.55 + i * 1.249 + s * 0.32 * Math.cos(i * 1.76),
        i % 2 ? -1.57 * s : i % 3 === 0 ? 0 : Math.PI,
        i % 2 === 0,
      );
    alley.crowd(s * 1.211, 0.085, 5.23 + s * 0.14, -s * 0.44);
    alley.crowd(s * 0.53 - 0.35, 0.085, 5.715 + s * 0.1, s * 1.4, true);
    alley.crowd(s * 0.997, 0.085, 4.914, s * 0.19, true);
  }
  // Illuminated truss, utility runs and the archway over the market street.
  alley.box(0, 2.38, 3.396, 2.068, 0.457, 0.087, basalt);
  for (const side of [-1, 1]) {
    alley.box(side * 0.946, 1.86, 3.366, 0.089, 1.476, 0.09, trim);
    alley.box(side * 0.905, 1.64, 3.423, 0.022, 0.86, 0.021, cyan, 1);
    alley.box(0, 2.38 + side * 0.238, 3.438, 2.067, 0.025, 0.048, pink, 1);
    for (let n = 0; n < 6; n++) {
      const z = n - 2.5;
      alley.box(side * 0.831, 1.34, z, 0.047, 0.36, 0.045, trim);
      alley.box(side * 0.831, 1.523, z, 0.037, 0.035, 1, iron);
      alley.box(side * 0.847, 1.546, z, 0.02, 0.018, 0.878, orange, 1);
    }
  }
  // Three extra rows share the catenary kit with the lower gallery.
  for (let n = 0; n < 3; n++) cable(alley, 0, 3.456 + n * 0.19, -1.7 + n * 1.65, 1.874, 0.156, 17, true);
  // The main span is a single solid in the landmark layer.
  for (let j = -13; j <= 13; j++) {
    alley.box(0, 1.151, j * 0.249, 1.83, 0.014, 0.238, j % 3 ? iron : trim);
    for (let s of [-1, 1]) alley.box(0.72 * s, 1.162, j * 0.249, 0.033, 0.011, 0.197, pink, 1);
  }
  for (const s of [-1, 1]) {
    const f = at(1576, 684, (-s * Math.PI) / 2);
    for (let j = -2; j < 3; j++) {
      const u = j * 1.25,
        lit = [cyan, pink, orange, 0xc647ff, red][j + 2];
      f.windowBay(u, 1.555, -0.937, 1.09, 0.779, lit, 3);
      f.hood(u, 2.035, -0.966, 1.174, lit, 0.297);
      f.ad([5, 11, 8, 9, 10][j + 2], u, 2.269, -0.881, 1.069, 0.38);
      if (j % 2 === 0) {
        alley.ad(s < 0 ? 32 + j : 29 + j, s * 0.691, 2.19, u + 0.147, 0.231, 1.137);
        alley.box(s * 0.81, 2.64, u + 0.093, 0.52, 0.036, 0.087, trim);
      }
    }
    const x = s * 1.72;
    alley.windowBay(x, 0.564, 3.094, 1.362, 0.896, s < 0 ? pink : cyan, 4);
    alley.hood(x, 1.085, 3.082, 1.497, s < 0 ? cyan : pink, 0.262);
    alley.kiosk(x + s * 0.473, 0.044, 3.281, s > 0 ? 7 : 11);
    alley.ad(s < 0 ? 8 : 9, x, 1.554, 3.145, 1.282, 0.685);
    alley.ad(s < 0 ? 24 : 25, x, 2.951, 3.154, 0.422, 2.042);
    for (let i = 0; i < 2; i++)
      alley.box(x + s * (0.52 + i * 0.096), 2.68, 3.102, 0.045, 1.93, 0.086, i ? trim : iron);
    alley.glow(s * 0.642, 2.3, 2.859, pink, 2.41, 0.4, 2.2, 0.96);
  }
  // Continuous stringers, with the rails pitched at the same angle as the flight.
  alley.flight(0, 3.517, 0.081, 1.155, 1.77, 1.848, 28, iron, true);
  for (const s of [-1, 1]) {
    const pitch = Math.atan2(1.074, 1.848),
      len = Math.hypot(1.074, 1.848);
    alley.box(s * 0.845, 0.795, 4.441, 0.029, 0.035, len, trim, 0, 0, pitch);
    alley.box(s * 0.845, 0.818, 4.441, 0.012, 0.009, len, cyan, 0.88, 0, pitch);
  }
  for (let i = 0; i < 28; i++) {
    const h = 1.074 / 28,
      top = 1.155 - i * h,
      v = 3.55 + i * 0.066;

    alley.box(
      0,
      top - 0.003,
      v + 0.034,
      1.765,
      0.008,
      0.01,
      i % 4 === 0 ? pink : trim,
      i % 4 === 0 ? 0.81 : 0,
    );
    for (const s of [-1, 1]) {
      if (i % 4 === 0) alley.box(s * 0.845, top + 0.076, v, 0.018, 0.17, 0.028, trim);

      if ((s < 0 ? [4, 11, 13, 22] : [2, 14, 23, 26]).includes(i))
        alley.crowd(
          s * (0.19 + 0.108 * ((i * 3) % 5)),
          top + 0.003,
          v,
          s > 0 ? 0.081 : Math.PI - 0.082,
          true,
        );
    }
  }
  for (const s of [-1, 1]) {
    for (let i = 0; i < 3; i++) {
      alley.box(s * (2.18 + i * 0.095), 2.871, 3.126, 0.057, 1.832, 0.086, i ? trim : iron);
      for (const z of [2.28, 2.53, 3.32])
        alley.box(s * (2.18 + i * 0.095), z, 3.128, 0.074, 0.047, 0.115, bronze);
    }
    for (let i = 0; i < 3; i++)
      alley.vent(1.72 * s + (i - 1) * 0.359, 3.1 + ((2 + s + 4) % 3) * 0.65, 2.64, 0.736);
    alley.box(s * 1.72, 1.129, 3.29, 1.487, 0.051, 0.23, iron);
    for (let k = 0; k < 8; k++) alley.box(s * (1.09 + k * 0.18), 1.142, 3.372, 0.11, 0.015, 0.11, bronze);
  }
  // Heywood. A lit bar under the original fascia, terracotta balcony, rooftop plant.
  const bar = at(1277, 960);
  bar.windowBay(0, 0.347, 1.043, 2.81, 0.576, orange, 5);
  bar.hood(0, 0.683, 1.089, 3.06, orange, 0.276);
  for (let s of [-1, 1]) {
    bar.ad(s > 0 ? 12 : 15, 0.922 * s, 1.45, 1.187, 0.934, 0.46);
    bar.box(1.413 * s, 1.46, 1.133, 0.088, 0.748, 0.179, bronze);
    bar.kiosk(1.293 * s, 0.014, 1.268, s > 0 ? 12 : 13);
    bar.vent(s * 0.876, 1.992, -0.446, 1.3);
  }
  for (const [x, z, r] of [
    [-0.73, 1.49, -1.62],
    [-0.486, 1.552, 1.234],
    [0.38, 1.48, 2.2],
    [0.604, 1.631, -0.187],
    [0.13, 1.79, -0.938],
    [-0.97, 1.95, 1.696],
  ])
    bar.crowd(x, 0.032, z, r, x < -0.9);
  for (let s of [-1, 1]) {
    bar.box(s * 0.733, 0.313, 1.229, 0.072, 0.605, 0.085, bronze);
    bar.box(s * 1.446, 0.901, 1.143, 0.107, 1.758, 0.08, iron);
    for (let i = 0; i < 7; i++)
      bar.box(s * 1.446, 0.13 + i * 0.235, 1.192, 0.093, 0.052, 0.025, orange, 0.54);
  }
  bar.hood(0, 1.884, 1.074, 3.11, red, 0.187);
  bar.glow(0, 0.98, 1.257, orange, 3.1, 0.38, 2.56, 0.95);
  for (let j = -6; j <= 6; j++) bar.box(j * 0.238, 1.919, 1.132, 0.128, 0.189, 0.292, bronze);
  const works = at(1695, 1135);
  for (let s of [-1, 1]) {
    const x = s * 1.94;
    works.windowBay(x, 0.667, 2.436, 2.132, 0.629, orange, 5, true);
    works.ad(s < 0 ? 16 : 17, x, 0.779, 2.558, 1.226, 0.438, 0.85);
    works.hood(x, 1.107, 2.411, 2.24, orange, 0.21);
    for (let i = -2; i <= 2; i++) works.box(x + i * 0.451, 0.714, 2.487, 0.049, 0.845, 0.087, bronze);
    for (let i = 0; i < 12; i++) {
      const a = (i * Math.PI) / 6;
      const p = at(1695 + s * 16.3, 1128.1, a);
      const H = s < 0 ? 1 : 0.817;
      p.box(0, 0.252 + H * 1.24, 1.285, 0.36, 0.076, 0.085, trim);
      p.box(0, 0.252 + H * 1.24, 1.339, 0.244, 0.034, 0.023, orange, 1);
      if (i % 2 === 0) p.glow(0, 0.25 + H * 1.24, 1.352, orange, 0.63, 0.36, 1, 0.44);
      if (i % 3 === 0) p.glow(0, 0.25 + H * 5.56, 0.976, red, 0.99, 0.47, 0.74, 0.04);
    }
  }
  const mall = at(1134, 1293, -0.24);
  for (let j = -3; j < 3; j++) {
    const x = (j + 0.5) * 0.96;
    mall.windowBay(x, 0.62, 2.048, 0.804, 1.08, cyan, 3, j !== 0);
    mall.hood(x, 1.26, 2.09, 0.925, j === 0 ? cyan : 0x423e37, 0.174);
    if (j === 1 || j === -2) mall.ad(j > 0 ? 19 : 20, x, 0.814, 2.19, 0.751, 0.446, 0.72);
  }
  for (let j = -3; j <= 3; j++)
    mall.box(j * 0.96, 1.025, 2.185, 0.071, 0.795, 0.041, j % 3 === 0 ? cyan : trim, j % 3 === 0 ? 0.81 : 0);
  mall.kiosk(-2.87, 0.043, 2.254, 19);
  mall.kiosk(2.87, 0.043, 2.254, 20);
  const heart = at(1419, 1215, -0.11);
  for (let i = 0; i < 6; i++)
    heart.crowd(-0.646 + i * 0.231, 0.016, 2.85 + 0.36 * (i % 2), 0.29 * i, i % 2 === 0);
  for (let j = 0; j < 4; j++) mall.crowd(-1.122 + j * 0.44, 0.027, 2.56 + (j % 2) * 0.337, j - 1, true);
  heart.windowBay(0, 0.618, 2.231, 1.55, 0.59, cyan, 4);
  for (const s of [-1, 1]) {
    heart.ad(s > 0 ? 22 : 21, s * 1.362, 0.824, 2.808, 0.664, 0.41);
    heart.glow(s * 0.942, 0.762, 2.687, cyan, 1.45, 0.3, 1.77, 0.68);
    heart.kiosk(s * 1.16, 0.025, 2.976, 21);
  }
  const gate = at(1343, 1146, Math.PI);
  for (const s of [-1, 1]) gate.ad(s > 0 ? 17 : 21, s * 2.6, 1.78, 0.65, 1.67, 0.68);
  const terminal = at(779, 663, -0.14);
  terminal.hood(0, 0.965, 2.528, 8.21, cyan, 0.46);
  for (let j = -3; j <= 3; j++) {
    const x = j * 1.12;
    terminal.windowBay(x, 0.495, 2.621, 1.054, 0.72, cyan, 4);
    terminal.box(x - 0.55, 0.541, 2.831, 0.066, 0.865, 0.074, trim);
    terminal.glow(x, 0.92, 2.913, cyan, 0.83, 0.29, 1.41, 0.5);
  }
  for (let s of [-1, 1]) {
    terminal.ad(s > 0 ? 3 : 0, s * 3.59, 1.643, 2.53, 0.843, 0.514);
    terminal.kiosk(s * 2.682, 0.099, 2.947, 3);
  }
  for (let j = -4; j <= 4; j++)
    terminal.crowd(0.558 * j, 0.092, 2.961 + (j % 3) * 0.116, j * 0.9, j % 2 !== 0);
  const { x, z } = pixelToWorld(2308, 919);
  const inn = face(x, heightAt(x, z), z, 1.09);
  for (let j = -2; j <= 2; j++) {
    const col = j % 2 === 0 ? orange : cyan;
    inn.windowBay(j * 0.93, 0.828, 0.344, 0.809, 1.025, col, 2);
    inn.hood(j * 0.93, 1.41, 0.362, 0.895, col, 0.209);
    inn.vent(j * 0.93, 1.818, -0.75, 1.17);
  }
  inn.ad(23, 0.323, 2.159, -0.23, 1.846, 0.709);
  inn.box(0.323, 1.849, -0.36, 1.897, 0.215, 0.23, iron);
  inn.crowd(0.657, 0.155, 1.48, 1.74);
  inn.crowd(0.397, 0.155, 1.34, -0.88);
  inn.kiosk(2.46, 0.163, 0.998, 7);
  inn.glow(-2.61, 3.102, 1.699, orange, 3.42, 0.34, 2.09, 0.73);
}
