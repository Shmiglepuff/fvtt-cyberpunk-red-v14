import { stairs, cable, fence } from "./arcade.js";
const dark = 0x172638,
  iron = 0x3e5164,
  steel = 0x8297a2,
  rust = 0xa44930,
  red = 0xe92c26,
  gold = 0xffac37,
  cyan = 0x42dbff,
  white = 0xe3f6ff;
function curb(f, x, z, w, y = 0.032) {
  f.box(x, y - 0.038, z, w, 0.072, 0.118, steel);
  for (let i = 0; i < Math.floor(w / 0.244); i++) {
    const k = x - w / 2 + 0.116 + i * 0.244;
    f.box(k, y + 0.007, z, 0.211, 0.015, 0.082, i % 2 ? dark : gold, 0.17);
  }
}
function crates(f, x, y, z, n) {
  for (let j = 0; j < n; j++) {
    const v = x + j * 0.306;
    for (let i = 0; i <= j % 2; i++) {
      const top = y + 0.112 + i * 0.228;
      f.box(v, top, z, 0.289, 0.218, 0.298, j % 2 ? iron : rust);
      for (const s of [-1, 1]) {
        f.box(v + s * 0.099, top, z + 0.153, 0.027, 0.221, 0.016, steel);
        f.box(v, top + s * 0.091, z + 0.149, 0.287, 0.026, 0.016, dark);
      }
      f.box(v, top + 0.018, z + 0.151, 0.124, 0.037, 0.014, 0xd1ae62, 0.12);
    }
  }
}
function mast(f, x, y, z, h, col) {
  f.box(x, y + 0.094, z, 0.114, 0.188, 0.104, iron);
  f.box(x, y + (h + 0.151) / 2, z, 0.034, h - 0.151, 0.038, steel);
  f.box(x, y + h, z, 0.43, 0.076, 0.073, iron);
  f.box(x, y + h - 0.018, z + 0.038, 0.384, 0.048, 0.025, col, 1);
  f.glow(x, y + h - 0.045, z + 0.046, col, 0.901, 0.48, 1.477, 0.68);
}
export function otherDistricts(at, face, terrain) {
  // Kabuki. Uneven canvas stalls hang from the market ring.
  for (let k = 0; k < 19; k++) {
    const a = (k * Math.PI * 2) / 19,
      F = at(1464, 453, a);
    for (let tier = 0; tier < 3; tier++) {
      if (
        (tier === 1 && (k === 0 || k === 1 || k === 18)) ||
        (k + 4 * tier) % 10 === 0 ||
        (k * tier + 3 * k + 2 * tier) % 5 === 0
      )
        continue;
      const r = 2.61 - tier * 0.36,
        y = 0.275 + tier * 0.67,
        col = [0xd53634, 0x236e74, 0xc36819, 0x8c233f][(k + 3 * tier) % 4];
      const w = r * 0.294;
      for (let j = 0; j < 6; j++) {
        const u = ((j - 2.5) * w) / 6;
        F.box(u, y + 0.632, r + 0.195, w / 6 - 0.0008, 0.022, 0.51, j % 3 ? col : 0xe9a869, 0.12, 0, 0.26);
        F.box(u, y + 0.51, r + 0.427, w / 6 - 0.006, 0.105 + (k % 2) * 0.023, 0.022, col, 0.17);
      }
      F.box(-0.463 * w, y + 0.301, r + 0.356, 0.019, 0.596, 0.019, steel);
      if ((k + tier) % 4 === 1) F.prop("lantern", 0.287 * w, y + 0.289, r + 0.441, 0.932, 0.2);
      if ((k + tier) % 3 === 1) F.glow(0, y + 0.423, r + 0.384, gold, 0.78, 0.28, 0.88, 0.36);
    }
    if (k % 3 === 2) {
      F.box(0, 0.122, 2.677, 0.78, 0.243, 0.567, dark);
      // This bay already has a permanent counter, so set the food on it.
      F.prop("counter", -0.078, 0.44, 2.733, 0.89, 0, k % 2 ? 0x46aaaf : 0xff5d4d);
    }
  }
  const K = at(1464, 453);
  cable(K, 0, 1.979, 2.451, 4.18, 0.362, 25, true);
  for (let s of [-1, 1]) K.box(2.07 * s, 1.166, 2.467, 0.047, 2.35, 0.052, rust);
  const KR = at(1464, 453, 0.88);
  stairs(KR, 0, 2.026, 0.061, 0.942, 0.41, 1.226, 17, gold);
  KR.plate("MARKET", 0, 1.225, 2.473, 0.712, 0.229, gold, "LEVEL    02");
  // Corporate arrival court and two security lanes.
  const C = at(1344, 670, 0, 0.177);
  C.box(0, -0.071, 3.073, 5.351, 0.231, 1.89, dark);
  C.flight(0, 4.021, -0.131, 0.053, 2.14, 0.375, 5, steel);
  C.box(0, 1.269, 2.738, 4.463, 0.16, 1.371, iron);
  C.box(0, 1.19, 3.396, 4.323, 0.027, 0.018, white, 0.77);
  C.plate("CORPO   PLAZA", 0, 1.323, 3.441, 1.927, 0.261, white, "AUTHORIZED   PERSONNEL");
  for (let s of [-1, 1]) {
    C.box(s * 2.166, 0.631, 3.12, 0.191, 1.188, 0.538, dark);
    C.box(s * 2.069, 0.628, 3.12, 0.029, 1.12, 0.452, red, 0.762);
    C.box(s * 0.683, 0.484, 3.144, 0.076, 0.916, 0.161, steel);
    C.box(s * 0.39, 0.95, 3.146, 0.653, 0.062, 0.11, red, 0.77);
    C.box(s * 1.52, 0.208, 3.306, 0.94, 0.33, 0.741, iron);
    C.box(s * 1.52, 0.381, 3.306, 0.874, 0.021, 0.703, 0x374e48);
    C.crowd(s * 0.471, 0.049, 3.516, 1.71 * s);
    for (let i = 0; i < 7; i++) C.box(s * (0.19 + i * 0.386), 0.052, 3.786, 0.011, 0.007, 0.471, cyan, 0.63);
    mast(C, s * 2.528, 0.049, 3.306, 1.524, white);
  }
  C.glow(0, 0.845, 3.04, red, 1.786, 0.27, 2, 0.56);
  // Afterlife. A below-grade atmosphere with double rail and screening booths.
  const A = at(1349, 491);
  for (let s of [-1, 1]) {
    A.box(s * 1.165, 0.122, 2.07, 0.221, 0.248, 1.063, dark);
    A.box(s * 1.165, 0.251, 2.07, 0.081, 0.017, 1.029, 0x4effa9, 0.71);
    A.prop("bike", s * 1.791, 0.01, 2.443, 1.57, -s * 0.43, 0x61768e);
    A.crowd(s * 1.393, 0.017, 2.263, 1.44 * s);
    for (let j = 0; j < 4; j++) A.crowd(s * 0.707, 0.012, 1.89 + j * 0.229, 0.16 * j);
  }
  // Heywood. A shaded terrace with a neighbouring repair shop.
  const H = at(1277, 960);
  H.box(-0.291, 0.009, 1.887, 4.201, 0.041, 1.708, 0x935140);
  curb(H, -0.318, 2.735, 4.086);
  for (let i = 0; i < 3; i++) {
    H.prop("bistro", -1.191 + i * 0.895, 0.031, 2.238, 1.212, -0.641, 0xffd8be);
    H.prop("bike", -0.887 + i * 0.398, 0.012, 3.148, 1.29, -0.439, 0xcf4a2d);
  }
  H.box(-1.949, 0.641, 1.68, 0.846, 1.264, 1.286, rust);
  H.windowBay(-1.94, 0.492, 2.336, 0.756, 0.733, gold, 2, true);
  H.plate("MOTO", -1.931, 1.018, 2.394, 0.723, 0.332, gold, "TALLER");
  H.box(-1.953, 1.317, 1.72, 0.981, 0.095, 1.467, iron);
  H.prop("palm", 1.455, 0.033, 2.337, 0.547, 0.21, 0x6a8a47);
  for (let s of [-1, 1]) {
    H.box(s * 1.383, 0.674, 2.419, 0.029, 1.288, 0.029, rust);
    H.box(s * 1.383, 1.261, 1.851, 0.032, 0.03, 1.201, dark, 0, 0, -0.076);
  }
  cable(H, 0, 1.007, 2.413, 2.783, 0.236, 22, true);
  H.glow(0, 0.347, 2.171, gold, 1.623, 0.241, 1.537, 0.45);

  // Arroyo. Pipe bridge, loading yard and a signal tower.
  const S = at(1695, 1135);
  S.box(0, 0.011, 3.049, 6.021, 0.063, 1.108, iron);
  for (let s of [-1, 1]) {
    mast(S, 2.87 * s, 0.041, 2.861, 1.822, gold);
    S.box(2.612 * s, 0.974, 2.799, 0.114, 1.941, 0.108, rust);
    S.box(2.612 * s, 1.76, 2.799, 0.094, 0.071, 0.685, steel);
    for (let j = 0; j < 10; j++)
      S.box(s * 1.971, 0.05, 2.721 + j * 0.084, 0.63, 0.009, 0.038, gold, 0.34, -0.448);
  }
  for (let j = 0; j < 3; j++) {
    const v = 2.558 + j * 0.199;
    S.box(0.06, 1.871, v, 5.87, 0.124, 0.131, j === 1 ? steel : rust);
    for (let i = -5; i <= 5; i++) S.box(0.481 * i, 1.871, v, 0.031, 0.167, 0.171, iron);
  }
  S.plate("ARROYO   06", 0, 1.573, 2.879, 1.57, 0.356, gold, "KEEP   CLEAR   /   14 KV");
  S.box(0, 1.308, 2.779, 5.308, 0.094, 0.468, dark);
  fence(S, 0, 2.998, 1.361, 5.177, 0.198, gold);
  crates(S, -0.803, 0.048, 2.981, 4);
  S.prop("coupe", 1.94, 0.051, 3.201, 1.56, 1.532, 0xc08019);
  // Pacifica. A broken arcade canopy, boarded shops, security shutters and salt.
  const M = at(1134, 1293, -0.24);
  M.box(0, 0.009, 3.197, 6.46, 0.034, 1.987, 0x716966);
  for (let i = -3; i < 3; i++) {
    const u = (i + 0.5) * 0.96;
    M.box(u, 0.031, 3.592, 0.019, 0.009, 0.945, 0xd0ab78, 0.27);
    if (i !== 0 && i !== 1) {
      for (let s of [-1, 1]) M.box(u, 0.616, 2.262 + 0.036 * s, 0.903, 0.102, 0.069, rust, 0, 0, 0, 0.45 * s);
      M.box(u, 1.352, 2.475, 0.92, 0.059, 0.601, iron, 0, 0, 0.226, i === -2 ? 0.28 : 0);
    }
    if (i % 2 === 0) M.box(u - 0.447, 0.666, 2.71, 0.057, 1.309, 0.065, rust);
  }
  for (let j = 0; j < 25; j++)
    M.box(
      -2.526 + 0.081 * j,
      0.041,
      2.95 + 0.358 * Math.sin(j),
      0.073 + (j % 4) * 0.03,
      0.026 + (j % 5) * 0.011,
      0.091,
      iron,
      0,
      j * 0.593,
    );
  M.prop("coupe", 1.587, 0.032, 3.687, 1.592, -0.452, 0x75514a);
  M.plate("NO   ACCESS", -1.564, 1.038, 2.372, 1.162, 0.237, red, "13    /    CLOSED");
  M.vent(2.504, 0.039, 3.484, 1.31);
  for (let j = 0; j < 21; j++)
    M.box(
      2.468 - 0.095 * j,
      0.049,
      3.172 + 0.149 * Math.cos(j * 0.46),
      0.117,
      0.027,
      0.027,
      0xe68c47,
      0.131,
      0.56 * Math.sin(j * 0.46),
    );
  M.glow(0.416, 0.76, 2.527, cyan, 1.511, 0.314, 1.759, 0.41);
  // Dogtown. Checkpoint, observation cage, fencing and an open side lane.
  const D = at(1419, 1215, -0.11);
  D.box(0, 0.004, 3.66, 4.719, 0.037, 1.689, 0x4e5053);
  for (let s of [-1, 1]) {
    for (let i = 0; i < 3; i++) {
      const u = s * (0.772 + 0.538 * i);
      D.box(u, 0.143, 3.906, 0.496, 0.251, 0.18, steel, 0, 0.148 * s);
      for (let j = -1; j < 2; j++)
        D.box(u + j * 0.127, 0.156, 4.036, 0.052, 0.214, 0.011, j ? dark : gold, 0.169, 0, 0, -0.365);
    }
    D.box(s * 0.529, 0.483, 3.616, 0.057, 0.921, 0.083, dark);
    D.box(s * 0.549, 0.593, 3.616, 0.031, 0.395, 0.116, red, 0.866);
    D.crowd(s * 0.668, 0.028, 3.557, 0.242);
  }
  D.plate("CHECK", 0, 0.956, 3.631, 1.197, 0.242, gold, "ENTRY    /    01");
  D.glow(0, 0.596, 3.621, red, 1.021, 0.281, 1.597, 0.578);
  D.box(2.145, 1.234, 3.311, 0.81, 0.617, 0.794, rust);
  D.windowBay(2.145, 1.326, 3.718, 0.749, 0.356, gold, 3);
  D.box(2.145, 1.59, 3.339, 0.941, 0.064, 0.911, iron);
  for (let i = 0; i < 4; i++)
    D.box(1.857 + (i % 2) * 0.568, 0.508, 3.043 + (i >> 1) * 0.507, 0.076, 0.991, 0.072, iron);
  mast(D, 2.265, 1.621, 3.392, 0.589, white);
  crates(D, -2.059, 0.028, 3.282, 4);
  // Morro Rock. Passenger canopy, distinct curbside bays and departures spine.
  const N = at(779, 663, -0.14);
  // Kerb, taxi stands and a two-lane garage aligned to the bridge approach.
  N.box(0, 0.041, 3.416, 9.556, 0.112, 0.467, steel);
  N.box(-0.127, 0.023, 4.059, 10.43, 0.094, 0.854, 0x293746);
  for (let i = -5; i <= 5; i++) {
    N.box(i * 0.91, 0.073, 4.031, 0.02, 0.005, 0.706, white, 0.21);
    N.box(i * 0.91, 0.096, 3.624, 0.318, 0.016, 0.047, gold, 0.32);
  }
  N.box(-5.963, 0.78, 5.122, 2.127, 0.163, 1.949, iron);
  N.box(-6.984, 0.384, 5.122, 0.16, 0.768, 1.738, 0x050a16);
  for (const side of [-1, 1]) {
    N.box(-5.964, 0.351, 5.122 + side * 0.818, 2.071, 0.729, 0.19, dark);
    N.box(-5.947, 0.581, 5.122 + side * 0.711, 2.017, 0.041, 0.044, cyan, 0.95);
    N.box(-4.922, 0.422, 5.122 + side * 0.806, 0.189, 0.842, 0.192, steel);
    N.box(-4.821, 0.484, 5.122 + side * 0.808, 0.026, 0.434, 0.049, gold, 0.78);
    N.box(-5.221, 0.701, 5.122 + side * 0.328, 0.057, 0.091, 0.206, side > 0 ? cyan : red, 1);
  }
  N.plate("P   /   01", -5.877, 0.952, 6.105, 1.287, 0.297, cyan, "TERMINAL    •    NCX");
  N.box(-5.877, 0.917, 6.028, 1.337, 0.307, 0.106, dark);
  N.glow(-5.203, 0.552, 5.108, cyan, 0.79, 0.24, 0.911, 0.27);
  for (let i = -2; i <= 2; i++) {
    N.box(i * 0.128, 0.078, 4.072, 0.069, 0.009, 0.782, white, 0.14);
    N.box(i * 0.128, 0.076, 5.128, 0.069, 0.006, 1.259, white, 0.14);
  }
  // Skylight frames and service banks are seated on the roof ribs.
  for (let i = -2; i <= 2; i++) {
    const u = i * 0.768;
    N.box(u, 2.506, -0.29, 0.51, 0.071, 3.914, iron);
    N.box(u, 2.553, -0.29, 0.435, 0.048, 3.809, 0x1b4e60);
    for (let k = -3; k < 4; k++) N.box(u, 2.584, -0.29 + k * 0.55, 0.48, 0.026, 0.031, steel);
  }
  for (let i = -1; i <= 1; i++) N.vent(-2.31, 2.478, i * 0.68, 0.98);
  for (let j = -4; j <= 4; j++) {
    const u = j * 1.042;
    N.box(u, 1.132 + Math.abs(j) * 0.047, 2.95, 1.028, 0.105, 0.975 + Math.abs(j) * 0.121, iron);
    N.box(u, 1.13 + Math.abs(j) * 0.047, 3.442 + Math.abs(j) * 0.06, 1.031, 0.056, 0.024, cyan, 0.813);
    if (j % 2 === 0) {
      N.box(
        u,
        0.631 + Math.abs(j) * 0.023,
        3.026,
        0.071,
        1.103 + Math.abs(j) * 0.047,
        0.094,
        steel,
        0,
        0,
        0,
        0.194,
      );
      N.box(
        u,
        0.631 + Math.abs(j) * 0.023,
        3.124,
        0.071,
        1.103 + Math.abs(j) * 0.047,
        0.094,
        steel,
        0,
        0,
        0,
        -0.194,
      );
      N.box(u, 0.631 + Math.abs(j) * 0.023, 3.075, 0.119, 0.091, 0.205, dark);
      for (const s of [-1, 1])
        N.box(
          u + 0.347 * s,
          1.059 + 0.023 * Math.abs(j),
          3.327,
          0.021,
          0.129 + 0.047 * Math.abs(j),
          0.026,
          steel,
        );
      N.plate(
        j < 0 ? "ARRIVALS" : j ? "DEPARTURES" : "NCX",
        u,
        0.911,
        3.36,
        1.035,
        0.251,
        white,
        j < 0 ? "01    ↓" : j ? "02    ↑" : "LIFT",
      );
    }
    N.box(u, 0.141, 3.593, 0.041, 0.107, 0.041, cyan, 0.56);
    if (j % 2)
      N.prop(
        "coupe",
        Math.sign(u) * (Math.abs(j) === 1 ? 1.365 : 3.185),
        0.071,
        4.051,
        1.41,
        Math.PI / 2,
        j < 0 ? 0xc7d7e8 : 0xe3be55,
      );
  }
  for (let s of [-1, 1]) {
    mast(N, 4.519 * s, 0.071, 2.561, 3.123, cyan);
    N.box(3.86 * s, 2.896, 1.203, 0.11, 1.074, 2.754, steel, 0, 0, 0, -0.406 * s);
    N.box(4.076 * s, 3.377, 1.205, 0.139, 0.058, 2.788, cyan, 0.618, 0, 0, -0.406 * s);
    for (let j = 0; j < 6; j++)
      N.box(3.859 * s, 2.904, 0.118 + j * 0.429, 0.132, 1.09, 0.043, dark, 0, 0, 0, -0.406 * s);
  }
  // Sunset Motel. Extend the plinth into an apron and grade the driveway to the real road.
  const x = 96.4,
    z = 16.3,
    a = 1.09,
    base = terrain(x, z),
    B = face(x, base, z, a);
  const h = (u, v) =>
    terrain(x + u * Math.cos(a) + v * Math.sin(a), z - u * Math.sin(a) + v * Math.cos(a)) - base;
  B.box(0.684, -0.479, 2.572, 4.93, 1.044, 1.484, 0x806454);
  B.box(-2.317, -0.48, 2.31, 1.072, 1.046, 0.956, 0x806454);
  for (let j = 0; j < 6; j++) {
    const u = -2.51 + j * 1.032;
    B.box(u, 0.051, 2.397, 0.03, 0.01, 1.021, 0xd6c6ab, 0.131);
    B.box(u + 0.428, 0.071, 1.977, 0.512, 0.074, 0.071, steel);
    B.box(u, 0.789, 0.489, 0.037, 1.241, 0.046, steel);
    B.plate("0" + (j + 1), u, 0.993, 0.523, 0.171, 0.144, gold);
    if (j % 3 !== 0)
      B.prop("coupe", u + 0.446, 0.048, 2.518, 1.974, 0.112 * j - 0.31, j % 2 ? 0xcc6545 : 0xb6c4be);
  }
  // Short landings conform to the changing grade. Each reaches the actual ground.
  const foot = h(-3.382, 3.743) + 0.087,
    run = Math.hypot(1.5, 0.711),
    slope = Math.atan2(0.043 - foot, run);
  const rise = Math.hypot(run, 0.043 - foot);
  for (let j = 0; j < 12; j++) {
    const t = (j + 0.5) / 12,
      u = -1.882 - 1.5 * t,
      v = 3.032 + 0.711 * t;
    const H = 0.043 + t * (foot - 0.043),
      bottom = Math.min(h(u, v) - 0.218, H - 0.11);
    B.box(u, (bottom + H) / 2 - 0.053, v, run / 12 - 0.001, H - bottom - 0.054, 0.751, 0x53463f, 0, 0.443);
  }
  B.box(
    -2.632 + 0.039 * Math.sin(slope),
    (0.043 + foot) / 2 - 0.04 * Math.cos(slope),
    3.387 - 0.016 * Math.sin(slope),
    rise + 0.109,
    0.082,
    0.792,
    0x866852,
    0,
    0.443,
    0,
    slope,
  );
  for (const s of [-1, 1]) {
    B.box(
      -2.632 + s * 0.063,
      (0.043 + foot) / 2 + 0.008,
      3.387 + s * 0.134,
      rise + 0.047,
      0.009,
      0.05,
      0x4e413d,
      0,
      0.443,
      0,
      slope,
    );
    B.box(
      -2.632 + s * 0.151,
      (0.043 + foot) / 2 + 0.044,
      3.387 + s * 0.319,
      rise + 0.071,
      0.092,
      0.053,
      steel,
      0,
      0.443,
      0,
      slope,
    );
  }
  for (let i = 0; i < 9; i++) {
    const u = -1.566 + i * 0.563;
    B.box(u, 0.135, 3.342, 0.04, 0.191, 0.043, iron);
    B.box(u, -0.291, 3.345, 0.063, 0.583, 0.056, 0x64594e);
  }
  B.box(0.689, 0.232, 3.339, 4.547, 0.035, 0.038, steel);
  B.box(0.689, 0.114, 3.339, 4.547, 0.024, 0.021, dark);
  B.flight(0.432, 1.834, 0.032, 0.146, 0.583, 0.108, 3, steel, true);
  B.prop("bike", 2.566, 0.159, 1.46, 1.438, 1.312, 0xe55733);
  B.prop("bistro", 1.703, 0.157, 0.992, 1.138, 0, 0xc58859);
  mast(B, 2.977, 0.06, 3.132, 1.63, gold);
  B.plate("P   ↓", 2.963, 1.224, 3.192, 0.681, 0.335, gold, "VACANCY");
  for (let j = 0; j < 8; j++) {
    const v = 2.47 + j * 0.205,
      u = 3.448 + j * 0.067,
      y = h(u, v);
    B.box(u, y + 0.139, v, 0.064, 0.348, 0.073, rust, 0, 0.07, 0.092);
    B.box(u, y + 0.241, v, 0.048, 0.03, 0.207, steel, 0, 0.316);
  }
  // North Oak. Recessed retaining wall, pool deck and planted terraces.
  for (const [px, py, angle] of [
    [1849, 537, 0.47],
    [1892, 488, -0.6],
    [1853, 449, -0.42],
    [1796, 586, 0.9],
  ]) {
    const f = at(px, py, angle, terrain((px - 1344) / 10, (py - 756) / 10));
    f.windowBay(-0.61, 0.762, 0.499, 1.763, 0.644, gold, 4);
    f.box(0.652, 0.359, 0.979, 2.061, 0.014, 0.683, 0x21b4be, 0.361);
    f.box(0, -0.465, 1.753, 3.881, 1.574, 0.213, steel);
    f.box(0.651, 0.343, 0.981, 2.188, 0.025, 0.79, steel);
    fence(f, 0, 1.747, 0.322, 3.781, 0.146, cyan);
    f.prop("bistro", -0.956, 0.329, 1.067, 1.34, 0.322, 0xd1d6e0);
    f.prop("palm", -1.44, 0.329, 0.28, 1.08, 0, 0x68a777);
    f.glow(0.552, 0.364, 0.99, cyan, 1.29, 0.223, 1.478, 0.365);
  }
}
