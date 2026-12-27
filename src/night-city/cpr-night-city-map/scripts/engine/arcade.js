// The expressway corridor uses tabletop units in the same XZ frame as the street layer.
// Local +Z points out of a storefront. All heights are unscaled.
const steel = 0x7890a0,
  iron = 0x35475d,
  dark = 0x172432,
  glass = 0x214458,
  copper = 0xb45530,
  saffron = 0xffac37,
  cyan = 0x52eadf,
  rose = 0xff2467,
  ivory = 0xffe6ad,
  scarlet = 0xe72e21;
export const PLATFORM = [22.2, 11.75, -0.63, 2.5];
export function trainPoint(t) {
  const [x, z, a, y] = PLATFORM;
  return [x + Math.sin(a) * t, y, z + Math.cos(a) * t, a];
}
export function stairs(f, x, z, base, top, w, span, n, accent) {
  const dy = (top - base) / n,
    dz = span / n;
  f.flight(x, z, base, top, w, span, n, iron);
  for (let i = 0; i < n; i++) {
    const h = top - dy * i,
      v = z + (i + 0.5) * dz;

    f.box(x, h, v + 0.49 * dz, w - 0.004, 0.006, 0.011, i % 4 ? steel : accent, i % 4 ? 0 : 0.65);
    if (i % 4 === 0) for (let s of [-1, 1]) f.box(x + s * w * 0.475, h + 0.068, v, 0.014, 0.15, 0.014, steel);
  }
  for (let s of [-1, 1])
    for (let [h, col] of [
      [-0.06, dark],
      [0.15, accent],
    ]) {
      f.box(
        x + s * w * 0.475,
        (base + top + dy) / 2 + h,
        z + span / 2,
        0.029,
        h > 0 ? 0.019 : 0.128,
        Math.hypot(span, top - base),
        col,
        h > 0 ? 0.46 : 0,
        0,
        Math.atan2(top - base, span),
      );
    }
}
export function fence(f, u, v, y, w, h, accent = steel) {
  f.box(u, y + h, v, w, 0.02, 0.023, accent, accent === steel ? 0 : 0.6);
  f.box(u, y + 0.045, v, w, 0.024, 0.021, iron);
  const n = Math.ceil(w / 0.31);
  for (let i = 0; i <= n; i++) f.box(u + w * (i / n - 0.5), y + h / 2, v, 0.018, h, 0.024, steel);
}
export function cable(f, x, y, z, w, drop, num, lit) {
  for (let j = 0; j < num; j++) {
    const u = (j + 0.5) / num - 0.5,
      h = y + 4 * drop * u * u;
    const a = Math.atan((8 * drop * u) / w);
    f.box(x + u * w, h, z, w / num / Math.cos(a) + 0.002, 0.009, 0.009, dark, 0, 0, 0, a);
    if (lit && j % 3 === 1) {
      f.box(x + u * w, h - 0.05, z, 0.008, 0.102, 0.008, dark);
      f.prop("lantern", x + u * w, h - 0.25, z, 1, 0, 0xffffff);
      f.glow(x + u * w, h - 0.15, z, saffron, 0.47, 0.23, 0.55, 0.13);
    }
  }
}
export function stop(f, u, v) {
  f.box(u, 0.038, v, 1.9, 0.075, 0.64, iron);
  f.box(u, 0.629, v, 1.89, 0.087, 0.711, dark);
  f.box(u, 0.669, v, 1.97, 0.024, 0.748, steel);
  f.box(u, 0.606, v + 0.356, 1.95, 0.023, 0.023, cyan, 1);
  for (let s of [-1, 1]) {
    f.box(u + 0.876 * s, 0.337, v - 0.244, 0.058, 0.598, 0.096, steel);
    f.box(u + 0.436 * s, 0.361, v - 0.26, 0.81, 0.39, 0.031, glass);
    f.box(u + 0.41 * s, 0.179, v - 0.114, 0.69, 0.041, 0.197, steel);
    f.box(u + 0.41 * s, 0.119, v - 0.114, 0.096, 0.102, 0.11, dark);
  }
  f.plate("JAPANTOWN", u, 0.536, v + 0.36, 0.87, 0.185, cyan, "NCART    •    EAST   03");
  f.glow(u, 0.53, v + 0.3, cyan, 1.58, 0.32, 1.3, 0.46);
}
export function buildArcade(face) {
  const [x, z, a, Y] = PLATFORM,
    F = face(x, 0, z, a);
  // The passenger rail runs above the existing elevated carriageway.
  for (const s of [-1, 1]) {
    F.box(0.196 * s, Y - 0.025, 0, 0.041, 0.047, 16, steel);
    F.box(0.27 * s, Y - 0.076, 0, 0.038, 0.129, 16, iron);
    F.box(0.292 * s, Y - 0.054, 0, 0.017, 0.018, 15.874, cyan, 0.8);
  }
  F.box(0, Y - 0.127, 0, 0.536, 0.129, 15.986, dark);
  for (let i = -16; i < 16; i++) {
    F.box(0, Y - 0.056, i * 0.495, 0.527, 0.041, 0.047, steel);
    if (i % 5 === 0) {
      F.box(0, Y - 0.236, i * 0.495, 0.595, 0.094, 0.142, steel);
      for (let s of [-1, 1]) {
        const u = 0.776 * s;
        F.box(u, 1.12, i * 0.495, 0.115, 2.24, 0.15, iron);
        F.box(u, 1.97, i * 0.495, 0.147, 0.079, 0.173, saffron, 0.48);
        F.box(0.546 * s, 2.199, i * 0.495, 0.638, 0.107, 0.116, steel, 0, 0, 0, -s * 0.414);
      }
    }
  }
  F.box(0.892, Y - 0.068, 0, 1.21, 0.171, 4.35, iron);
  F.box(0.882, Y + 0.026, 0, 1.18, 0.023, 4.33, steel);
  for (let j = -10; j < 11; j++) F.box(0.358, Y + 0.04, j * 0.201, 0.086, 0.009, 0.17, saffron, 0.88);
  for (let s of [-1, 1]) {
    F.box(0.942, Y + 0.682, s * 0.497, 1.313, 0.052, 0.993, iron, 0, 0, 0, 0.103);
    F.box(0.97, Y + 0.671, s * 0.914, 1.35, 0.052, 0.082, steel, 0, 0, 0, 0.103);
    F.box(1.29, Y + 0.356, s * 0.91, 0.073, 0.68, 0.064, steel);
    F.box(0.327, Y + 0.601, s * 0.49, 0.02, 0.025, 0.97, ivory, 1);
    F.crowd(0.74, Y + 0.04, s * 0.773, 1.57);
    F.crowd(0.9, Y + 0.04, s * 1.199, 2.3);
    fence(F, 0.911, s * 2.15, Y + 0.04, 1.13, 0.14);
  }
  const east = face(x, 0, z, a + Math.PI / 2);
  east.plate("NCART", 0, Y + 0.655, 1.623, 1.562, 0.361, saffron, "JAPANTOWN    •    EAST   03");
  east.plate("03", 0.828, Y + 0.339, 1.364, 0.217, 0.28, cyan, "");
  east.plate("WESTBROOK", -1.602, Y + 0.284, 1.422, 0.794, 0.192, cyan, "STREET   EXIT     ↓");
  for (let j of [-1, 1]) {
    east.box(j * 0.895, Y + 0.615, 1.612, 0.201, 0.064, 0.045, saffron, 0.79);
    east.box(j * 0.895, Y + 0.701, 1.612, 0.201, 0.023, 0.045, cyan, 1);
    east.box(j * 0.897, Y + 0.35, 1.291, 0.111, 0.68, 0.12, iron);
    east.box(j * 0.897, Y + 0.286, 1.356, 0.033, 0.396, 0.02, cyan, 0.94);
    east.box(j * 0.825, Y + 0.563, 1.289, 0.22, 0.036, 0.087, steel, 0, 0, 0, -j * 0.74);
    east.glow(j * 1.193, Y + 0.164, 1.403, cyan, 0.81, 0.235, 0.77, 0.27);
    for (let i = 0; i < 5; i++) {
      east.box(j * (1.145 + i * 0.207), Y - 0.051, 1.508, 0.19, 0.075, 0.026, i % 2 ? dark : saffron, 0.39);
    }
  }
  east.box(0, Y - 0.06, 1.508, 2.053, 0.052, 0.025, cyan, 0.626);
  east.box(0, Y - 0.169, 1.31, 4.217, 0.083, 0.162, iron);
  for (let j = 0; j < 20; j++) {
    east.box(j * 0.208 - 1.97, Y - 0.166, 1.402, 0.024, 0.094, 0.04, steel, 0, 0, 0, (-1) ** j * 0.47);
    east.box(j * 0.208 - 1.97, Y + 0.04, 1.231, 0.176, 0.007, 0.033, saffron, 0.64);
  }
  east.box(0, Y + 0.224, 1.425, 1.691, 0.021, 0.029, steel);
  for (let j = -4; j <= 4; j++) east.box(0.206 * j, Y + 0.128, 1.425, 0.018, 0.189, 0.024, iron);
  for (let u of [-7.93, 7.93]) {
    F.box(0, Y + 0.176, u, 0.768, 0.384, 0.132, dark);
    for (let j = -2; j <= 2; j++) F.box(0.134 * j, Y + 0.145, u, 0.069, 0.083, 0.168, scarlet, 0.81);
    for (let s of [-1, 1]) {
      F.box(0.292 * s, Y / 2, u, 0.112, Y, 0.161, steel);
      F.box(0.292 * s, Y + 0.491, u, 0.048, 0.977, 0.057, steel);
    }
    F.box(0, Y + 0.964, u, 0.656, 0.059, 0.053, saffron, 0.77);
  }
  F.plate("NCART", 0.962, Y + 0.556, 1.013, 1.234, 0.29, saffron, "03     •     JAPANTOWN");
  F.glow(0.781, Y + 0.39, 0.81, saffron, 1.78, 0.31, 1.23, 0.43);
  F.box(1.744, Y - 0.052, 1.593, 0.594, 0.17, 0.641, steel);
  const R = face(x, 0, z, a + Math.PI);
  stairs(R, -1.727, -1.28, 0.074, Y + 0.035, 0.606, 4.098, 60, cyan);
  // The underpass has a public exit on the west and a service path on the east.
  const P = face(23.2, 0, -7.2);
  const G = face(23, 0, 0);
  G.box(0.16, 0.024, 8.059, 1.172, 0.07, 4.83, iron);
  G.box(0.13, 0.027, 2.004, 1.298, 0.066, 5.55, iron);
  G.box(1.614, 0.025, 9.96, 2.41, 0.077, 1.181, steel);
  for (const [x, z, t] of [
    [23.078, 5.39, -0.684],
    [23.061, 11, -0.262],
  ]) {
    const f = face(x, 0, z, t);
    for (let j = -3; j <= 3; j++) f.box(0, 0.082, j * 0.112, 0.806, 0.008, 0.059, ivory, 0.23);
    for (let s of [-1, 1]) {
      f.box(s * 0.487, 0.077, 0, 0.047, 0.015, 0.867, saffron, 0.48);
      f.box(s * 0.557, 0.086, 0, 0.011, 0.013, 0.867, ivory, 0.35);
    }
  }
  for (let i = 0; i < 32; i++) {
    const v = i * 0.348 - 0.89;
    if (Math.abs(v - 5.451) < 0.7) continue;
    G.box(-0.247, 0.067, v, 0.092, 0.012, 0.329, saffron, 0.43);
    for (let j of [-1, 1]) G.box(0.136 + 0.568 * j, 0.067, v, 0.029, 0.012, 0.31, steel);
    if (i % 4 === 0) {
      G.box(0.641, 0.15, v, 0.056, 0.176, 0.052, iron);
      G.box(0.641, 0.234, v, 0.064, 0.019, 0.059, cyan, 1);
      G.glow(0.647, 0.184, v, cyan, 0.348, 0.24, 0.591, 0.36);
    }
  }
  stop(G, -1.253, 9.691);
  G.crowd(-1.04, 0.075, 9.861, 1.244);
  G.crowd(-0.72, 0.075, 9.84, -1.4);
  G.prop("bike", 0.963, 0.067, 9.91, 1.16, 0.52, 0xc94739);
  // Split-level side passage, small retail bays under the gallery and rear service lift.
  P.box(2.777, 0.064, 6.639, 1.162, 0.109, 4.818, iron);
  P.box(1.966, 0.044, 6.48, 1.704, 0.08, 1.006, steel);
  P.box(0.118, 0.023, 6.56, 2.572, 0.081, 1.127, iron);
  for (let s of [-1, 1]) {
    const u = s * 1.67;
    P.box(u, 0.044, 4.972, 1.49, 0.066, 3.54, iron);
    for (let j = 0; j < 14; j++) {
      P.box(u, 0.079, 3.362 + j * 0.246, 1.468, 0.007, 0.239, j % 4 ? 0x485567 : 0x5b6674);
      P.box(s * 1.052, 0.085, 3.362 + j * 0.246, 0.034, 0.012, 0.206, s < 0 ? rose : cyan, 0.57);
    }
    for (let j = 0; j < 4; j++) {
      P.box(s * (1.343 + j * 0.249), 0.087, 6.483, 0.01, 0.011, 0.263, ivory, 0.18);
      P.box(s * (1.343 + j * 0.249), 0.09, 6.368, 0.12, 0.011, 0.02, ivory, 0.29);
    }
    P.box(s * (s < 0 ? 1.72 : 2.31), 0.747, 4.27, 0.048, 1.38, 0.05, iron);
    P.box(s * (s < 0 ? 1.72 : 2.309), 1.324, 4.05, 0.049, 0.043, 0.55, iron);
    P.prop("lantern", s * (s < 0 ? 1.72 : 2.308), 0.94, 4.293, 1.62, 0);
    P.glow(s * (s < 0 ? 1.72 : 2.31), 1.092, 4.28, saffron, 1.02, 0.37, 1.2, 0.39);
  }
  // Kitchen and neon noodle counter on the left. Vary the profile of the awning.
  const kitchen = face(21.019, 0, -2.841, Math.PI / 2);
  kitchen.box(0, 0.55, -0.142, 1.87, 1.11, 0.363, dark);
  kitchen.windowBay(0, 0.507, 0.064, 1.749, 0.688, 0xff9637, 5);
  kitchen.box(0, 0.301, 0.255, 1.848, 0.062, 0.374, steel);
  kitchen.box(0, 0.175, 0.131, 1.739, 0.252, 0.161, copper);
  kitchen.box(0, 0.803, 0.307, 1.929, 0.057, 0.69, scarlet, 0, 0, 0.18);
  for (let j = -5; j <= 5; j++) {
    kitchen.box(
      j * 0.168,
      0.662,
      0.631,
      0.154,
      0.146 + (j % 3) * 0.008,
      0.013,
      j % 2 ? 0xa32025 : 0xe7462d,
      0.16,
    );
    kitchen.box(j * 0.168, 0.659, 0.639, 0.081, 0.017, 0.009, ivory, 0.62);
  }
  for (let j = -2; j <= 2; j++) {
    kitchen.box(j * 0.321, 0.122, 0.507, 0.049, 0.125, 0.043, dark);
    kitchen.box(j * 0.321, 0.191, 0.507, 0.162, 0.026, 0.118, scarlet);
  }
  kitchen.plate("夜市   RAMEN", 0, 1.01, 0.108, 1.76, 0.359, ivory, "JAPANTOWN   /   24 H");
  kitchen.glow(0, 0.623, 0.639, 0xff7926, 1.838, 0.361, 1.615, 0.81);
  kitchen.crowd(0.483, 0.085, 0.696, 0);
  kitchen.crowd(0.063, 0.085, 0.71, 0.167);
  P.prop("cart", -1.773, 0.081, 5.827, 1.477, -0.44, 0xf35a38);
  P.prop("bike", 1.415, 0.082, 5.816, 1.55, -0.471, 0x68b6d2);
  P.prop("bike", 1.765, 0.082, 5.897, 1.44, -0.561, 0xbb354e);

  // A side flight leads to the upper landing independently of the main staircase.
  stairs(P, 2.887, 4.112, 0.119, 1.157, 0.647, 2.269, 32, saffron);
  P.box(2.889, 1.102, 3.801, 0.648, 0.109, 0.639, iron);
  P.box(1.947, 1.098, 3.658, 1.942, 0.118, 0.377, iron);
  fence(P, 1.81, 3.835, 1.16, 1.449, 0.15);
  P.plate("02   ↗", 2.837, 1.376, 3.847, 0.722, 0.211, saffron, "STAFF   ACCESS");
  P.box(3.2, 0.691, 3.685, 0.055, 1.367, 0.079, steel);
  P.glow(2.86, 1.017, 4.101, saffron, 0.904, 0.321, 1.016, 0.46);
  for (let s of [-1, 1]) {
    P.box(2.37 * s, 3.737, 3.373, 0.062, 0.987, 0.394, iron);
    P.box(2.37 * s, 4.217, 3.373, 0.085, 0.044, 0.443, scarlet, 0.85);
  }
  for (let j = 0; j < 4; j++) {
    const h = 3.401 + j * 0.13;
    cable(P, 0, h, 3.238 + j * 0.094, 4.74, 0.22 + j * 0.106, 25, j === 2);
  }
  for (let s of [-1, 1]) {
    for (let i = 0; i < 3; i++) {
      const u = s * (1.245 + i * 0.246);
      P.prop("lantern", u, 0.778, 3.445, 0.934, 0);
      P.box(u, 0.988, 3.448, 0.013, 0.121, 0.012, dark);
    }
    for (let i = 0; i < 5; i++) {
      P.box(s * 0.923, 0.128 + i * 0.216, 3.668, 0.08, 0.048, 0.3, iron);
      P.box(s * 0.921, 0.129 + i * 0.216, 3.821, 0.067, 0.027, 0.018, s > 0 ? cyan : rose, 0.86);
    }
  }
  for (let i = 0; i < 7; i++) P.box(0.126 + i * 0.128, 0.078, 6.218, 0.072, 0.014, 0.403, 0xf3daac, 0.23);
  P.plate("入口    ENTER", -1.54, 1.223, 3.467, 0.994, 0.178, saffron, "NIGHT   MARKET");
  // Lantern alley terminates at the lift core. The dark slot between the doors
  // is recessed behind a deep steel lintel.
  P.box(0, 1.103, -3.85, 1.97, 0.116, 0.84, iron);
  P.box(0, 1.858, -4.186, 1.928, 1.446, 0.19, dark);
  for (let s of [-1, 1]) {
    P.box(0.342 * s, 1.625, -4.054, 0.459, 0.91, 0.121, steel);
    P.box(0.336 * s, 1.795, -3.982, 0.338, 0.343, 0.048, glass);
    P.box(0.598 * s, 1.635, -3.974, 0.031, 0.92, 0.032, saffron, 0.92);
    P.box(0.744 * s, 1.993, -4.011, 0.209, 1.795, 0.233, iron);
    P.box(0.743 * s, 1.661, -3.877, 0.086, 0.165, 0.053, cyan, 0.71);
    for (let i = 0; i < 5; i++) {
      const v = -2.565 + i * 1.25;
      P.box(s * 0.902, 2.978, v, 0.096, 1.14, 0.304, iron);
      for (let j = 0; j < 7; j++) P.box(s * 0.837, 2.53 + j * 0.14, v, 0.062, 0.025, 0.225, steel, 0.14);
      P.box(s * 0.897, 2.57, v, 0.072, 0.047, 1.245, dark);
      P.prop("lantern", s * 0.687, 2.51, v - 0.317, 0.64, 0.04);
      P.box(s * 0.83, 2.672, v - 0.317, 0.327, 0.023, 0.022, iron);
    }
  }
  P.plate("LIFT    ↑", 0, 2.366, -3.968, 1.163, 0.347, cyan, "03    •    ROOF");
  P.glow(0, 2.049, -3.821, cyan, 1.076, 0.22, 1.04, 0.21);
  for (let j = 0; j < 4; j++)
    cable(P, 0, 2.868 + j * 0.071, -2.131 + j * 1.182, 1.879, 0.199, 17, j % 2 === 0);
  // Narrowest pitch of the underpass is kept free of overhead clutter.
  const D = face(23.18, 0, 2.21);
  for (let s of [-1, 1]) {
    const dx = s * 1.42;
    D.box(dx, 0.046, 0, 1.43, 0.096, 2.72, iron);
    D.box(dx, 0.615, -0.566, 1.49, 1.094, 1.29, dark);
    D.windowBay(dx, 0.392, 0.11, 1.396, 0.556, s < 0 ? cyan : saffron, 4, s > 0);
    D.hood(dx, 0.711, 0.074, 1.58, rose, 0.34);
    D.plate(
      s < 0 ? "BENTO" : "SERVICE",
      dx,
      0.927,
      0.158,
      1.19,
      0.318,
      s < 0 ? cyan : saffron,
      s < 0 ? "LATE HOURS" : "LOADING   07",
    );
    D.vent(dx, 1.162, -0.196, 1.144);
    D.crowd(dx + 0.2, 0.094, 0.48, s * 0.6);
    D.prop(s < 0 ? "cart" : "bike", dx - 0.31, 0.094, 0.788, 1.116, s * 0.4, 0xe73827);
  }
}
