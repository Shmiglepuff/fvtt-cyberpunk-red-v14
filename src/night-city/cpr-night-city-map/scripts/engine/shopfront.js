import { designLot } from "./parcels.js";
import { createSeededRng } from "./city-textures.js";

const iron = 0x465667,
  dark = 0x142331,
  trim = 0x81919b,
  bronze = 0xad6034;
export function furnish(lot, face, signs, data) {
  const { w, d, h, x, z, rotY, district } = lot,
    b = lot.facade ?? designLot(lot);
  const { shop, advert, fixtures, accent, decks, industrial, rural, paint } = b;
  const f = face(x, lot.base ?? 0, z, rotY);
  const r = createSeededRng(b.seed ^ 0xb33609a);

  const bank = data?.[0] ?? [0, 2, 5, 16];
  const vertical = data?.[1] ?? [26, 29, 30];
  const choose = (pool) => {
    const i = Math.floor(r() * pool.length);
    for (let n = 0; n < pool.length; n++) {
      const k = pool[(n + i) % pool.length];
      if (!signs.some(([X, , Z, , , , ad]) => ad === k && (x - X) ** 2 + (z - Z) ** 2 < 12)) return k;
    }
  };
  for (const a of fixtures) f.box(...a);
  for (const a of b.vents) f.vent(...a);
  // Balcony dimensions are local to the uninterrupted wall between two
  // reveals. The ramp at the base cannot extend into an adjacent lot.
  for (const [u, y, v, W, D, lit] of decks) {
    f.box(u, y, v + D / 2, W, 0.038, D, trim);
    const p = v + D - 0.016,
      rail = lit ? accent : iron;
    for (const side of [-1, 1]) {
      f.box(u + side * (W / 2 - 0.022), y + 0.081, p, 0.019, 0.124, 0.022, iron);
      f.box(u + side * (W / 2 - 0.022), y + 0.151, v + D * 0.47, 0.019, 0.016, D * 0.94, trim);
    }
    f.box(u, y + 0.151, p, W, 0.018, 0.024, rail, lit ? 0.75 : 0);
    if (b.variant % 2) f.box(u, y + 0.075, p, W - 0.073, 0.112, 0.014, paint);
    else
      for (let j = 1; j < 5; j++)
        f.box(u + (W - 0.054) * (j / 5 - 0.5), y + 0.081, p, 0.011, 0.124, 0.015, dark);
  }
  const worn = district === "dogtown" || district === "pacifica";
  const executive = district === "city-center";
  const west = district === "westbrook";
  if (!shop) return;
  const { x: u, y, front: v, w: W, top } = shop;
  const H = top - y;
  if (H < 0.103 || W < 0.123) return;
  const extent = 0.484 * d - v;
  const D = Math.min(extent, 0.184);
  const port = district === "morro-rock";
  const warehouse = industrial && !lot.infill;
  const shutter = warehouse || (worn && r() < 0.32);
  const awning = rural || worn || b.variant === 2 || b.variant === 5;
  const depth = Math.min(0.042, D * 0.38);
  const frame = Math.min(0.032, W * 0.053, H * 0.082);
  const right = b.variant % 2 === 0 ? 1 : -1;
  const height = Math.min(H - 0.019, Math.max(0.257, H * (warehouse ? 0.787 : rural ? 0.89 : 0.577)));
  const bottom = y + 0.008;
  const mid = bottom + height * 0.5;
  const jamb = Math.min(height, 0.369),
    grip = bottom + jamb * 0.5;
  const lobby = Math.min(
    0.324,
    W * 0.46,
    Math.max(0.155, W * (warehouse ? 0.247 : executive ? 0.258 : 0.243 + 0.086 * r())),
  );
  const door = u + (right * (W - lobby)) / 2,
    store = u - (right * lobby) / 2;
  const margin = frame * 0.56;
  // The complete entrance fits the straight part of the footprint. A narrow
  // mechanical frame surrounds a recessed threshold and a separate shop bay.
  f.box(u, mid, v + depth * 0.19, W, height, 0.38 * depth, dark);
  f.box(
    door,
    grip,
    v + depth * 0.478,
    lobby - 2 * margin,
    jamb - margin * 2,
    depth * 0.198,
    shutter ? iron : accent,
    -6 - (b.variant % 3),
  );
  f.box(
    door + right * lobby * 0.236,
    grip,
    v + depth * 0.662,
    frame * 0.45,
    jamb * 0.348,
    depth * 0.17,
    trim,
  );
  const retail = W - lobby - 2 * frame;
  const K = shutter
    ? Math.min(11, Math.max(3, Math.floor(height / 0.055)))
    : Math.max(1, Math.min(6, Math.round(retail / 0.174)));
  if (shutter) {
    f.box(store, mid, v + depth * 0.56, retail, height - margin, depth * 0.36, paint);
    for (let j = 0; j < K; j++)
      f.box(
        store,
        bottom + ((j + 0.5) * height) / K,
        v + depth * 0.824,
        retail - 0.006,
        (height / K) * 0.24,
        depth * 0.168,
        j === K - 2 ? accent : trim,
        j === K - 2 ? 0.387 : 0,
      );
  } else {
    for (let j = 0; j < K; j++) {
      const U = store + retail * ((j + 0.5) / K - 0.5);
      f.box(
        U,
        mid,
        v + depth * 0.483,
        (retail / K) * 0.921,
        height * 0.789,
        depth * 0.206,
        rural ? 0xffbe6f : executive ? 0xb5eaff : r() > 0.53 ? accent : 0xffbd67,
        rural ? -3.2 : executive ? -4.5 : -1 - 0.17 * j,
      );
    }
    f.box(store, mid - height * 0.41, v + 0.78 * depth, retail, 0.14 * height, 0.704 * depth, iron);
  }
  for (const center of [u - W / 2, u + W / 2, door - (right * lobby) / 2])
    f.box(center, mid, v + depth * 0.772, frame, height * 0.999, depth * 0.786, executive ? trim : iron);
  f.box(u, bottom + 0.003, v + depth * 1.14 + 0.006, W + 0.043, 0.017, depth * 2.28, trim);
  // Backlit house number, optical reader, jamb lights and threshold. Separate
  // emissive surfaces keep the glazing readable in blackout and raid modes.
  const gateWidth = lobby - 2 * margin;
  const code = (b.seed >>> 0) % 128;
  if (gateWidth > 0.051 && height > 0.096) {
    if (height > jamb + 0.055) {
      const extra = height - jamb - 0.014;
      f.box(
        door,
        bottom + jamb + extra * 0.5 + 0.008,
        v + 0.498 * depth,
        gateWidth,
        extra,
        0.21 * depth,
        paint,
      );
      for (let j = 0; j < 4; j++)
        f.box(
          door,
          bottom + jamb + extra * (0.18 + j * 0.16),
          v + 0.683 * depth,
          gateWidth * 0.88,
          Math.min(0.013, extra * 0.096),
          0.16 * depth,
          iron,
        );
    }
    const tagW = Math.min(gateWidth * 0.76, 0.146),
      tagH = Math.min(height * 0.21, tagW * 0.43);
    f.box(door, bottom + jamb * 0.804, v + depth * 0.643, tagW + 0.005, tagH + 0.005, depth * 0.132, dark);
    f.address(door, bottom + jamb * 0.804, v + depth * 0.71 + 0.0008, tagW, tagH, code, accent);
    const lock = door - right * (gateWidth * 0.5 - 0.012);
    f.box(lock, grip, v + 0.692 * depth, 0.019, jamb * 0.22, 0.23 * depth, iron);
    f.box(lock, grip + 0.012, v + 0.85 * depth, 0.013, 0.012, 0.086 * depth, 0x68ffd3, 0.909);
    f.box(door, bottom + 0.014, v + depth * 0.616, gateWidth * 0.93, 0.019, depth * 0.078, iron);
    f.box(
      door,
      bottom + jamb + 0.004,
      v + depth * 0.933,
      gateWidth + 0.014,
      0.008,
      depth * 0.44,
      accent,
      1.08,
    );
    if (height > 0.24 && lobby > 0.175)
      for (const j of [-1, 1]) {
        f.box(
          door + j * gateWidth * 0.499,
          mid,
          v + depth * 1.221,
          0.007,
          height * 0.83,
          depth * 0.112,
          accent,
          0.428,
        );
      }
  }
  if (lot.yard)
    forecourt(f, lot, b, createSeededRng(b.seed ^ 0x77832), door, lobby, v + 0.006 + depth * 2.28);
  const Y = bottom + height + 0.021;
  const roof = D * (rural ? 0.949 : awning ? 0.93 : 0.674);
  if (H > 0.167) {
    const R = awning ? 0.149 : 0,
      t = 0.029,
      drop = roof * Math.sin(R);
    f.box(u, Y + drop / 2, v + roof * 0.5, W + 0.025, t, roof, awning ? paint : iron, 0, 0, R);
    f.box(u, Y - 0.003, v + roof - 0.002, W + 0.022, 0.014, 0.013, accent, 0.825);
    for (const side of [-1, 1]) {
      const X = u + side * (W * 0.46);
      if (rural) f.box(X, mid, v + roof - 0.009, 0.021, height, 0.021, trim);
      else if (roof > 0.081 && height > 0.21)
        f.box(X, bottom + height - 0.034, v + roof * 0.405, 0.014, 0.014, roof * 0.921, trim, 0, 0, -0.483);
    }
  }
  // Face-mounted fascia below the illuminated lip. It occupies the window
  // bay only, leaving the full transom and the door reader unobstructed.
  if (!rural && retail > 0.247 && height > 0.217 && roof > 0.062) {
    const labels = [
      "westbrook",
      "city-center",
      "watson",
      "heywood",
      "santo-domingo",
      "pacifica",
      "dogtown",
      "morro-rock",
      "badlands",
    ];
    const tag = 128 + Math.max(0, labels.indexOf(district)) * 4 + (code % 4);
    const L = Math.min(retail * 0.829, 0.971),
      hh = Math.min(0.088, L * 0.141);
    const fasciaY = Y - 0.014 - hh * 0.5;
    f.box(store, fasciaY, v + roof - 0.009, L + 0.012, hh + 0.009, 0.016, dark);
    f.address(store, fasciaY, v + roof + 0.0006, L, hh, tag, accent);
  }
  // Tall frames flank the warehouse shutters. Short residences get
  // door lights and low planter boxes instead of a second oversized window.
  if (warehouse) {
    for (let i = 0; i < 4; i++) {
      const W1 = Math.min(0.158, W * 0.139);
      const X = u + W1 * (i - 1.5) * 0.51;
      f.box(
        X,
        Y + 0.012,
        v + roof * 0.6,
        W1 * 0.176,
        0.013,
        0.036,
        accent,
        0.82,
        0,
        0,
        i % 2 ? 0.453 : -0.48,
      );
    }
  } else if (rural && d > 1.17) {
    const U = u - right * W * 0.236;
    f.box(U, 0.078, 0.426 * d, W * 0.394, 0.06, 0.073, iron);
    for (let k = 0; k < 4; k++) {
      const size = 0.046 + r() * 0.041;
      f.prop(
        "foliage",
        U + (k - 1.5) * W * 0.092,
        0.108,
        0.426 * d,
        Math.min(0.705, W * 0.74) * (0.67 + size * 3.1),
        k * 1.126,
        0x467c32,
      );
    }
  }
  const tone = rural ? 0xffb965 : accent;
  if (warehouse || r() < 0.56)
    f.glow(
      store,
      mid,
      v + roof + 0.016,
      tone,
      Math.min(1.35, W + 0.05),
      0.161,
      Math.min(1.42, W + 0.19),
      0.316,
    );
  // A blade or banner has its own wall band, never one crossing the balcony.
  if (advert) {
    const [U, bottom, z0, W0, H0, blade] = advert;
    const slot = choose(blade ? vertical : bank);
    const HH = Math.min(H0, blade ? W0 * 4.68 : W0 * 0.459);
    const WW = Math.min(W0, blade ? HH * 0.272 : HH * 2.11);
    const distance = Math.min(0.487 * d - z0, 0.091);
    if (slot !== undefined && HH > 0.099 && WW > 0.078 && distance > 0.066) {
      const a = bottom + HH * 0.5;
      f.ad(slot, U, a, z0 + distance, WW, HH, 0.89);
      if (blade)
        for (const j of [0.16, 0.84]) f.box(U, bottom + j * HH, z0 - 0.067, WW * 0.47, 0.033, 0.162, iron);
    }
  } else if (!rural && !warehouse && H > 0.313 && r() < (west ? 0.986 : 0.89)) {
    const slot = choose(bank);
    const room = H - (Y - y) - 0.064;
    if (slot !== undefined && room > 0.074) {
      // Dedicated lightbox above the door. Short storefront fascias carry
      // a luminous stripe rather than a compressed full-size poster.
      const HH = Math.min(room, W * 0.34);
      if (HH > 0.102) f.ad(slot, u, top - HH / 2 - 0.028, v + 0.062, HH * 2.01, HH, worn ? 0.63 : 1);
      else f.box(u, Y + 0.043, v + 0.018, W * 0.67, 0.021, 0.036, accent, 0.691);
    }
  }
  if (port || warehouse) {
    for (const s of [-1, 1]) {
      const px = u + s * (W * 0.5 + 0.039);
      f.box(px, y + height * 0.364, v + 0.038, 0.032, height * 0.69, 0.046, port ? trim : bronze);
      f.box(px, y + height * 0.711, v + 0.038, 0.046, 0.026, 0.057, tone, 0.632);
    }
  }
}

// The gate, free approach and furnishing bay share the door's actual local centre.
// Leave the outer band continuous for walkers, including when a patio is furnished.
function forecourt(f, lot, b, r, door, lobby, threshold) {
  const { D, min } = lot.yard,
    w = lot.w * 0.92,
    t = lot.d * 0.5 + 0.027;
  const { rural, industrial, accent, paint } = b,
    X = lot.district;
  const dock = X === "morro-rock",
    slum = X === "dogtown",
    coast = X === "pacifica",
    arcade = X === "westbrook",
    barrio = X === "heywood",
    office = X === "city-center";
  const base = rural ? 0x8c715e : industrial ? 0x535f68 : office ? 0x7d91a2 : coast ? 0x6a8687 : 0x536378;
  const y = 0.052,
    foot = Math.min(-0.036, min - 0.019),
    side = door >= 0 ? 1 : -1;
  const gate = Math.max(-w * 0.5 + 0.128, Math.min(w * 0.5 - 0.128, door));
  const lane = Math.max(0.225, Math.min(0.33, lobby + 0.055));
  const edge = t + D,
    band = X === "badlands" ? 0.255 : D > 0.68 ? 0.259 : D > 0.39 ? 0.175 : 0.123;
  const depth = D - band - 0.029;
  const mid = t + 0.012 + depth * 0.5;
  const inner = side * gate - lane * 0.5 - 0.025,
    span = w * 0.5 + inner - 0.049;
  const bay = side * (inner - span * 0.5);
  // Individual concrete pavers on a darker continuous subbase. The front
  // kerb is interrupted by a flush, wheelchair-width cut at the entrance.
  f.box(0, (y - 0.014 + foot) * 0.5, t + D * 0.5, w, y - 0.014 - foot, D, 0x263345);
  const rows = Math.max(1, Math.round((D - 0.042) / 0.26)),
    cols = Math.max(2, Math.round(w / (industrial ? 0.42 : 0.335)));
  const dz = (D - 0.042) / rows,
    dx = w / cols;
  for (let i = 0; i < cols; i++)
    for (let j = 0; j < rows; j++) {
      f.box(
        (i + 0.5 - cols * 0.5) * dx,
        y - 0.007,
        t + (j + 0.5) * dz,
        dx - 0.003,
        0.014,
        dz - 0.003,
        r() > 0.78 ? base + 0x060503 : base,
        -10,
      );
    }
  const pier = Math.min(lane, w - 2 * Math.abs(gate) - 0.01);
  for (const s of [-1, 1]) {
    const len = w / 2 - s * gate - pier / 2;
    if (len > 0.005)
      f.box(
        s * (w - len) * 0.5,
        y - 0.009,
        edge - 0.021,
        len - 0.003,
        0.026,
        0.041,
        industrial || slum ? 0xc68a42 : 0x88939c,
      );
  }
  f.box(gate, y - 0.012, edge - 0.021, pier, 0.021, 0.041, 0x44576a);
  // Bridge the foundation setback at the door, ending at the sill.
  const extent = t - threshold;
  if (extent > 0.004) {
    f.box(door, y - 0.011, t - extent / 2, Math.min(lane, lobby + 0.026), 0.022, extent, trim);
    if (extent > 0.056)
      f.box(
        door,
        y + 0.0015,
        threshold + extent * 0.45,
        lobby * 0.88,
        0.003,
        Math.min(0.083, extent * 0.72),
        0x212d38,
        -11,
      );
  }
  f.box(
    gate,
    y + 0.0016,
    t + (D - 0.088) * 0.5,
    0.039,
    0.0032,
    D - 0.088,
    industrial || rural ? 0xeeb15a : 0x9ca9a2,
    -12,
  );
  for (let j = 0; j < 2; j++)
    f.box(
      gate,
      y + 0.0017,
      edge - 0.058 - j * 0.013,
      pier * 0.87,
      0.0034,
      0.009,
      industrial ? 0xffab33 : accent,
      0.31,
    );
  const drain = -side * (w * 0.5 - 0.115);
  if (w > 0.74) f.box(drain, y + 0.0014, edge - 0.097, 0.16, 0.0028, 0.063, dark, -11);
  if (D > 0.386 && w > 0.82) {
    const u = side * (w * 0.5 - 0.046);
    if (Math.abs(u - gate) > 0.166) {
      f.prop("bollard", u, y, edge - 0.099, 0.837, 0, accent);
    }
  }
  if (depth > 0.12 && span > 0.27) {
    const size = Math.min(1.37, (depth - 0.016) / 0.334, (span - 0.04) / 0.41);
    const v = b.variant;
    if ((industrial || rural || slum) && size > 0.83 && (v % 3 === 0 || dock || r() < 0.32)) {
      f.prop("coupe", bay, y, mid, size, 0, r() < 0.5 ? 0xc86237 : 0xb6d2e0);
      for (const s of [-1, 1])
        f.box(bay + s * 0.16 * size, y + 0.0012, mid, 0.012, 0.0024, depth - 0.009, 0xeed999);
    } else if (industrial || slum) {
      const n = Math.max(1, Math.min(3, Math.floor(span / 0.209)));
      const l = Math.min(0.181, depth - 0.013);
      for (let i = 0; i < n; i++)
        for (let j = 0; j < (i === v % n ? 2 : 1); j++) {
          const u = bay + (i - (n - 1) * 0.5) * 0.198,
            h = y + j * 0.151;
          f.box(u, h + 0.072, mid, 0.189, 0.144, l, (i + j) % 2 ? paint : 0x99624a);
          f.box(u, h + 0.1475, mid, 0.193, 0.007, l + 0.005, iron);
          for (const s of [-1, 1])
            f.box(u + s * 0.052, h + 0.072, mid + l * 0.5 + 0.004, 0.012, 0.141, 0.008, trim);
        }
    } else if ((arcade || barrio || coast) && span > 0.496 && depth > 0.263 && v % 3 !== 1) {
      const k = Math.min(0.92, (depth - 0.012) / 0.276, (span - 0.018) / 0.489);
      f.prop("bistro", bay, y, mid, k, 0, arcade ? 0xf27a75 : 0x70b6a4);
      if (depth > 0.493) f.crowd(bay, y, mid + 0.228, 0.15);
      if (coast && span > 0.683 && depth > 0.456) {
        const p = bay - side * (span / 2 - 0.078);
        f.box(p, y + 0.044, mid, 0.138, 0.088, 0.144, trim);
        f.prop("palm", p, y + 0.088, mid, 0.291, 0, 0x779355);
      }
    } else if ((X === "watson" || arcade || barrio) && depth > 0.232 && span > 0.394 && v % 2 === 0) {
      const color = arcade ? 0xeb3e7d : 0x28bfc4;
      const back = mid - 0.076;
      f.box(bay, y + 0.184, back, 0.225, 0.368, 0.136, iron);
      f.box(bay, y + 0.21, back + 0.073, 0.196, 0.269, 0.01, dark);
      for (let j = 0; j < 3; j++) {
        f.box(
          bay - 0.022,
          y + 0.153 + 0.05 * j,
          back + 0.082,
          0.128,
          0.041,
          0.008,
          j % 2 ? 0xff8344 : color,
          -1.3,
        );
      }
      f.box(bay + 0.067, y + 0.195, back + 0.085, 0.028, 0.04, 0.014, color, 0.83);
      f.box(bay, y + 0.32, back + 0.085, 0.177, 0.024, 0.014, color, 0.68);
      f.box(bay, y + 0.084, back + 0.084, 0.161, 0.028, 0.012, 0x070b12);
    } else if (depth > 0.321 && span > 0.264 && v % 3 === 1) {
      f.prop("bike", bay, y, mid, Math.min(1.35, (depth - 0.009) / 0.324), 0.035, paint);
    } else if ((office || barrio || coast || v % 3 === 2) && depth > 0.179 && span > 0.353) {
      const L = Math.min(0.526, span - 0.02);
      const wood = barrio || coast ? 0xc58557 : trim;
      for (const s of [-1, 1]) f.box(bay + s * L * 0.358, y + 0.029, mid, 0.029, 0.058, 0.099, iron);
      for (let j = -1; j < 2; j++) f.box(bay, y + 0.066, mid + j * 0.037, L, 0.016, 0.034, wood);
      for (const s of [-1, 1]) f.box(bay + s * L * 0.358, y + 0.088, mid - 0.069, 0.017, 0.176, 0.019, iron);
      for (let j = 0; j < 2; j++) f.box(bay, y + 0.119 + 0.041 * j, mid - 0.048, L, 0.035, 0.021, wood);
    } else {
      const L = Math.min(span - 0.026, 0.624),
        l = Math.min(depth - 0.019, 0.263);
      f.box(bay, y + 0.046, mid, L, 0.092, l, office ? trim : iron);
      f.box(bay, y + 0.095, mid, L - 0.012, 0.006, l - 0.013, 0x392c28);
      if (coast && l > 0.122 && span > 0.336) f.prop("palm", bay, y + 0.098, mid, 0.174, 0, 0x779355);
      const n = Math.max(2, Math.floor(L / 0.107));
      for (let j = 0; j < n; j++) {
        const scale = Math.min(1.09, (L / n) * 8.6, l * 7.2) * (0.73 + 0.32 * r());
        f.prop(
          "foliage",
          bay + ((j - (n - 1) * 0.5) * L) / n,
          y + 0.098,
          mid,
          scale,
          j * 2.35,
          j % 2 ? 0x64953d : 0x2d894f,
        );
      }
    }
  }
  if ((band > 0.152 || X === "badlands") && w > 0.69) {
    const z = edge - Math.max(0.129, band * 0.51 + 0.023);
    if (band > 0.24 || X === "badlands" || r() < 0.53) f.walk(-w * 0.5 + 0.112, z, w * 0.5 - 0.112, z, y, X);
    else if (depth > 0.193) f.crowd(gate, y, t + 0.109, side * 0.26);
  }
}
