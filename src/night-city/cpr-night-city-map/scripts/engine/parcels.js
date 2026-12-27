import { createSeededRng } from "./city-textures.js";

// Architectural sections use local XZ fractions of a parcel, and actual metres
// in Y. A ring is [height,width,depth,centre X,centre Z,material above].
// Axes can taper independently without scaling the door, rail or window module.
const concrete = 5,
  steel = 3,
  glass = 0,
  brick = 1,
  plaster = 2,
  trim = 4,
  neon = 6;
const square = [
  [-0.5, -0.5],
  [0.5, -0.5],
  [0.5, 0.5],
  [-0.5, 0.5],
];
function bevel(a, b = a) {
  return [
    [a - 0.5, -0.5],
    [0.5 - b, -0.5],
    [0.5, b - 0.5],
    [0.5, 0.5 - b],
    [0.5 - b, 0.5],
    [a - 0.5, 0.5],
    [-0.5, 0.5 - a],
    [-0.5, a - 0.5],
  ];
}
function ellipse(n = 16) {
  return Array.from({ length: n }, (_, i) => [
    0.5 * Math.cos((i * 2 * Math.PI) / n),
    0.5 * Math.sin((i * 2 * Math.PI) / n),
  ]);
}
function bow() {
  return [
    [-0.45, -0.5],
    [0.45, -0.5],
    [0.5, -0.45],
    [0.5, 0.17],
    ...Array.from({ length: 9 }, (_, i) => [
      0.5 * Math.cos((Math.PI * (i + 1)) / 10),
      0.17 + 0.33 * Math.sin((Math.PI * (i + 1)) / 10),
    ]),
    [-0.5, 0.17],
    [-0.5, -0.45],
  ];
}
const plans = {
  cut: bevel(0.117),
  blade: bevel(0.034, 0.32),
  soft: bevel(0.238),
  bow: bow(),
  court: [
    [-0.5, -0.5],
    [0.5, -0.5],
    [0.5, 0.5],
    [0.233, 0.5],
    [0.233, 0.02],
    [-0.173, 0.02],
    [-0.173, 0.5],
    [-0.5, 0.5],
  ],
  elbow: [
    [-0.5, -0.5],
    [0.5, -0.5],
    [0.5, 0.47],
    [0.16, 0.47],
    [0.16, 0.09],
    [-0.5, 0.09],
  ],
  offset: [
    [-0.48, -0.5],
    [0.19, -0.5],
    [0.19, -0.29],
    [0.5, -0.29],
    [0.5, 0.47],
    [-0.11, 0.47],
    [-0.11, 0.28],
    [-0.48, 0.28],
  ],
  drum: ellipse(),
  rect: square,
  bay: [
    [-0.5, -0.49],
    [0.5, -0.49],
    [0.5, 0.285],
    [0.285, 0.285],
    [0.18, 0.5],
    [-0.24, 0.5],
    [-0.345, 0.285],
    [-0.5, 0.285],
  ],
};
const finishes = {
  "city-center": [0x7dbad1, 0x356590, 0xa0e2e4, 0xc0ad8e, 0x4c6588],
  watson: [0xbc6742, 0x92a6ac, 0x657580, 0xc08f58, 0xb7af93, 0x326474],
  westbrook: [0xcb91ad, 0x565e8d, 0xcbd6cb, 0x5780ac, 0x937297],
  heywood: [0xd78f66, 0xe8c898, 0xa45b45, 0x4fa698, 0xe4b464],
  "santo-domingo": [0xae6d45, 0xd78c38, 0xc2b59b, 0x6a9083, 0x894944],
  pacifica: [0xc7c8b3, 0x5cafa9, 0xc49487, 0x788890, 0xc19846],
  dogtown: [0xcd6639, 0x517574, 0x848354, 0x97433c, 0xe0aa46],
  "morro-rock": [0xb6dfeb, 0x7396b7, 0xdae4dc, 0x65b3b0],
  badlands: [0xc78042, 0x98a39a, 0xd4ba91, 0x954e37],
};
const accents = {
  "city-center": [0x95e8ff, 0xffcf87, 0x43f9df],
  watson: [0xf87b33, 0x45e5f3, 0xffc763, 0xe84741],
  westbrook: [0xff247c, 0x45dbff, 0xe394ff, 0xffad48],
  heywood: [0xffbd63, 0xff643f, 0x5feacc],
  "santo-domingo": [0xffb335, 0xff6336, 0xccefff],
  pacifica: [0x60dac2, 0xf5c368, 0xfa7f83],
  dogtown: [0xf33f27, 0xfb9b41, 0x8fe6d2],
  "morro-rock": [0x6df4ff, 0xc3ebff],
  badlands: [0xff912d, 0xd5cfb5],
};
function vault(n = 10) {
  const arc = Array.from({ length: n + 1 }, (_, i) => [
    0.5 * Math.cos((i * Math.PI) / n),
    0.58 + 0.42 * Math.sin((i * Math.PI) / n),
  ]);
  return [[-0.5, 0], [0.5, 0], ...arc];
}
const roofs = {
  barrel: vault(),
  arch: vault(6),
  gable: [
    [-0.5, 0],
    [0.5, 0],
    [0.5, 0.69],
    [0, 1],
    [-0.5, 0.69],
  ],
  split: [
    [-0.5, 0],
    [0.5, 0],
    [0.5, 1],
    [0.12, 0.76],
    [-0.5, 0.894],
  ],
  lean: [
    [-0.5, 0],
    [0.5, 0],
    [0.5, 0.71],
    [-0.5, 1],
  ],
  monitor: [
    [-0.5, 0],
    [0.5, 0],
    [0.5, 0.62],
    [0.22, 0.78],
    [0.22, 1],
    [-0.22, 1],
    [-0.22, 0.78],
    [-0.5, 0.62],
  ],
  saw: [
    [-0.5, 0],
    [0.5, 0],
    [0.5, 0.76],
    [0.21, 1],
    [0.21, 0.76],
    [-0.135, 1],
    [-0.135, 0.76],
    [-0.5, 1],
  ],
  hip: [
    [-0.5, 0],
    [0.5, 0],
    [0.5, 0.64],
    [0.24, 1],
    [-0.24, 1],
    [-0.5, 0.64],
  ],
};

export function designLot(b) {
  const { w, d, x, z, district: zone, infill } = b;
  const seed = ((Math.round(x * 1000) * 73856093) ^ (Math.round(z * 1000) * 19349663)) >>> 0;
  const r = createSeededRng(seed),
    pick = (a) => a[Math.floor(r() * a.length)];
  const variant = b.index ?? Math.floor(r() * 8),
    i = variant % 8,
    s = r() < 0.5 ? -1 : 1;
  const paint = pick(finishes[zone] ?? finishes.watson),
    accent = pick(accents[zone] ?? accents.watson);
  const iron = 0x485867,
    pale = 0xb3c3c6,
    graphite = 0x263344,
    oxide = 0x994735;
  const north = zone === "watson" && z < -41.6;
  const low = zone === "santo-domingo" && (x > 45.6 || z > 45.6);
  const industrial = north || (zone === "santo-domingo" && !low) || zone === "morro-rock";
  const rural = zone === "badlands" || low;
  const h = Math.max(0.405, industrial && zone !== "morro-rock" ? Math.min(b.h, w * 1.72, d * 1.82) : b.h);
  const parts = [],
    decks = [],
    fixtures = [];
  let kind,
    shop = null,
    advert = null;
  const vents = [];
  const height = b.base ?? 0;
  // One non-self-intersecting continuous skin per loft. A transition in
  // material shares the same ring. Only the two ends of the full loft are capped.
  function loft(plan, rings, tint = paint) {
    const outline = typeof plan === "string" ? plans[plan] : plan;
    const layers = rings.map(([y, W, D, X, Z, style = concrete]) => ({
      y: y + height,
      w: W * w,
      d: D * d,
      x: X * w,
      z: Z * d,
      style,
    }));
    parts.push({
      type: "loft",
      outline,
      layers,
      tint,
      h: layers.at(-1).y - layers[0].y,
      w: Math.max(...layers.map((l) => l.w)),
      d: Math.max(...layers.map((l) => l.d)),
    });
  }
  function block(plan, u, v, y, W, D, H, style = concrete, tint = paint) {
    loft(
      plan,
      [
        [y, W, D, u, v, style],
        [y + H, W, D, u, v, style],
      ],
      tint,
    );
  }
  // Extrusions are continuous from one gable end to the other.
  function shed(profile, u, v, y, W, D, H, style, tint = paint) {
    parts.push({
      type: "shed",
      outline: roofs[profile],
      x: u * w,
      z: v * d,
      y: y + height,
      w: W * w,
      d: D * d,
      h: H,
      style,
      tint,
    });
  }
  function plinth(H, material = steel) {
    loft(
      "cut",
      [
        [-(b.depth ?? 0.042), 0.979, 0.978, 0, 0, concrete],
        [0.024, 0.979, 0.978, 0, 0, trim],
        [0.042, 0.936, 0.929, 0, 0, trim],
        [0.045, 0.923, 0.79, 0, -0.061, material],
        [H, 0.923, 0.79, 0, -0.061, material],
      ],
      iron,
    );
    shop = { y: 0.045, top: H, front: 0.334 * d, x: 0, w: w * 0.695 };
  }
  function roofUnit(u, v, y, W, D, H = 0.153) {
    if (W * w > 0.214 && D * d > 0.134 && zone !== "city-center" && zone !== "dogtown")
      vents.push([u * w, y + H, v * d, Math.min(0.831, W * w * 1.64, D * d * 2.08)]);
    loft(
      "cut",
      [
        [y, W, D, u, v, steel],
        [y + H * 0.79, W, D, u, v, trim],
        [y + H, W * 0.89, D * 0.89, u, v, trim],
      ],
      iron,
    );
  }
  function platform(u, v, y, W, D, light = false) {
    block("cut", u, v, y, W, D, 0.042, trim, pale);
    if (light)
      fixtures.push([u * w, y + 0.019, (v + D / 2) * d + 0.004, W * w * 0.706, 0.013, 0.008, accent, 0.85]);
  }
  function tank(u, v, y, diameter, H, red = false) {
    const rad = diameter * Math.min(w, d);
    const ring = (t, k, m) => [y + t * H, (k * rad) / w, (k * rad) / d, u, v, m];
    loft(
      "drum",
      [
        ring(0, 0.92, trim),
        ring(0.045, 1, steel),
        ring(0.17, 1, trim),
        ring(0.197, 0.958, steel),
        ring(0.79, 0.958, trim),
        ring(0.807, 1, steel),
        ring(0.89, 1, trim),
        ring(0.984, 0.64, trim),
        ring(1, 0.27, concrete),
      ],
      red ? oxide : pale,
    );
  }
  function fin(u, v, y, W, D, H, ink = iron) {
    block("rect", u, v, y, W, D, H, steel, ink);
  }
  function balcony(u, y, face, width, depth, light = false) {
    if (0.486 * d - face < 0.051) return;
    decks.push([u * w, y, face, width * w, Math.min(depth, 0.486 * d - face), light]);
  }
  const doors = Math.max(0.349, Math.min(0.62, h * 0.306 + 0.045));
  const noStore = () => {
    block("cut", 0, 0, -(b.depth ?? 0.042), 0.971, 0.97, (b.depth ?? 0.042) + 0.048, concrete, iron);
  };
  if (industrial && !infill) {
    const port = zone === "morro-rock";
    const k = port ? [0, 1, 2, 4, 7, 5, 3][variant % 7] : i;
    kind =
      (port ? "flight-" : north ? "dock-" : "mill-") +
      ["vault", "sawtooth", "monitor", "battery", "chimney", "foundry", "silo", "depot"][k];
    noStore();
    const heavy = k === 3 || k === 6;
    if (heavy) {
      const n = k === 3 ? 2 : 3;
      const dist = Math.min(0.82 / n, 0.306);
      for (let j = 0; j < n; j++) {
        const u = ((j - (n - 1) / 2) * 0.91) / n;
        tank(u, -0.142, 0.048, dist, h * (k === 3 ? 0.67 + 0.12 * r() : 0.71 + r() * 0.32), j % 2);
      }
      // Inspection catwalk and guardrail between the silos and pump hall.
      const rim = 0.048 + 0.51 * h;
      platform(0, 0.054, rim, 0.912, 0.056);
      for (let j = 0; j <= 5; j++)
        fixtures.push([(j / 5 - 0.5) * 0.81 * w, rim + 0.096, 0.077 * d, 0.013, 0.108, 0.014, iron]);
      fixtures.push([0, rim + 0.157, 0.077 * d, w * 0.836, 0.015, 0.017, accent, 0.37]);
      for (let side of [-1, 1]) fin(side * 0.433, 0.052, 0.048, 0.026, 0.029, rim - 0.048, iron);
      shed("lean", 0, 0.215, 0.048, 0.883, 0.26, Math.max(0.465, Math.min(0.62, h * 0.33)), steel);
      shop = {
        x: 0,
        w: w * 0.725,
        front: 0.345 * d,
        y: 0.048,
        top: 0.048 + Math.max(0.465, Math.min(0.62, h * 0.33)) * 0.686,
      };
    } else {
      const main = port
        ? h
        : Math.max(
            0.496,
            Math.min(
              h * (k === 4 ? 0.54 : k === 5 ? 0.624 : 0.51 + r() * 0.24),
              w * (k === 4 || k === 5 || k === 7 ? 0.72 : 1.04),
            ),
          );
      const narrow = k === 4 || k === 5 || k === 7;
      const u = narrow ? -0.139 : 0,
        W = narrow ? 0.614 : 0.914;
      const type = ["barrel", "saw", "monitor", "hip", "gable", "split", "arch", "lean"][k];
      shed(type, u, -0.046, 0.048, W, 0.779, main, steel);
      const doorHeight = main * (k === 0 ? 0.563 : k === 2 ? 0.606 : 0.664);
      shop = { x: u * w, w: W * w * 0.818, front: 0.3435 * d, y: 0.048, top: 0.048 + doorHeight };
      if (narrow) {
        if (k === 4) {
          tank(0.319, -0.239, 0.048, 0.22, h * 0.986, true);
          tank(0.319, 0.082, 0.048, 0.208, h * 0.82);
        } else {
          const top = h * (k === 5 ? 1.07 : 0.4);
          loft(
            "cut",
            [
              [0.048, 0.25, 0.692, 0.321, -0.074, concrete],
              [top * 0.68, 0.25, 0.692, 0.321, -0.074, glass],
              [top, 0.25, 0.692, 0.321, -0.074, trim],
              [top + 0.047, 0.206, 0.606, 0.321, -0.074, trim],
            ],
            pale,
          );
          roofUnit(0.321, -0.124, top + 0.047, 0.142, 0.294, 0.133);
        }
      }
      const columns = port ? 7 : 4;
      // Keep a small truss-shadow line under each pitched roof strip.
      const ridges = roofs[type];
      for (let j = 2; j < ridges.length - 1; j++) {
        const [a, b0] = ridges[j],
          [c, e] = ridges[j + 1];
        const rise = (e - b0) * main,
          run = (c - a) * W * w;
        const angle = Math.atan2(-rise, -run);
        const length = Math.hypot(run, rise);
        if (length < 0.032) continue;
        for (const z1 of [-0.4355, 0.3435]) {
          const offset = z1 > 0 ? 0.012 : -0.012;
          fixtures.push([
            (u + W * 0.5 * (a + c)) * w,
            0.048 + (b0 + e) * 0.5 * main,
            z1 * d + offset,
            length * 0.974,
            0.026,
            0.024,
            port ? pale : iron,
            0,
            0,
            0,
            angle,
          ]);
        }
        if (Math.abs(run) > 0.086 && Math.abs(run) > Math.abs(rise) * 0.3) {
          const n = Math.max(2, Math.floor(length / 0.191));
          for (let e0 = 1; e0 < n; e0++)
            fixtures.push([
              (u + W * a) * w + (run * e0) / n,
              0.048 + main * b0 + (rise * e0) / n + 0.007,
              -0.046 * d,
              0.019,
              0.016,
              d * 0.758,
              port ? pale : iron,
              0,
              0,
              0,
              angle,
            ]);
        }
      }
      if (k === 7) {
        const ww = W * w * 0.462;
        fixtures.push([u * w, 0.048 + main * 0.663, 0.3435 * d + 0.012, ww, 0.042, 0.024, accent, 0.719]);
      }
      for (let j = 0; j < columns; j++) {
        const v = -0.36 + (0.606 * j) / (columns - 1);
        for (const side of [-1, 1])
          fin(u + side * (W / 2 + 0.011), v, 0.048, 0.022, 0.038, main * 0.555, pale);
      }
      if (!narrow && main > 0.804)
        advert = [
          u * w,
          0.048 + main * (k === 0 ? 0.572 : 0.62),
          0.3435 * d,
          W * w * 0.517,
          main * 0.142,
          false,
        ];
    }
  } else if (rural && !infill) {
    kind =
      (low ? "rancho-" : "roadside-") +
      ["gable", "duplex", "shed", "bungalow", "office", "porch", "barrel", "split"][i];
    noStore();
    const main = Math.max(0.582, h * (0.658 + r() * 0.228)),
      two = i === 1 || i === 4;
    const u = two ? -0.159 : 0,
      W = two ? 0.56 : 0.873;
    const type = ["gable", "hip", "lean", "hip", "monitor", "gable", "barrel", "split"][i];
    shed(type, u, -0.115, 0.048, W, 0.635, main, plaster);
    if (two) shed(i === 1 ? "gable" : "lean", 0.299, -0.015, 0.048, 0.271, 0.581, main * 0.683, steel, pale);
    const eave = main * (i === 6 ? 0.54 : 0.6);
    shop = { x: u * w, w: W * w * 0.782, front: 0.2025 * d, y: 0.048, top: 0.048 + eave };
    const profile = roofs[type];
    for (let j = 2; j < profile.length - 1; j++) {
      const [a, b0] = profile[j],
        [c, e] = profile[j + 1];
      const rise = (e - b0) * main,
        run = (c - a) * W * w;
      const angle = Math.atan2(-rise, -run);
      const n = Math.round(Math.abs(run) / 0.137);
      for (let k = 1; k < n; k++)
        fixtures.push([
          (u + W * a) * w + (run * k) / n,
          0.048 + main * b0 + (rise * k) / n + 0.005,
          -0.115 * d,
          0.012,
          0.014,
          0.63 * d,
          iron,
          0,
          0,
          0,
          angle,
        ]);
      fixtures.push([
        (u + W * (a + c) * 0.5) * w,
        0.048 + main * (b0 + e) * 0.5,
        0.2025 * d + 0.011,
        Math.hypot(run, rise) * 0.968,
        0.031,
        0.022,
        pale,
        0,
        0,
        0,
        angle,
      ]);
    }
    if (two) {
      const X = 0.299 * w;
      for (let j = 0; j < 4; j++)
        fixtures.push([X, 0.117 + j * main * 0.087, 0.2755 * d + 0.013, w * 0.21, 0.019, 0.026, iron]);
    }
    // Service meters on the gable, and a yard fence with a gate on the street.
    for (let side of [-1, 1]) {
      const X = side * 0.451 * w;
      for (const v of [0.278, 0.452]) fixtures.push([X, 0.124, v * d, 0.021, 0.152, 0.022, iron]);
      for (const t of [0.093, 0.152])
        fixtures.push([X, t, 0.365 * d, 0.025, 0.023, 0.151 * d, rural ? paint : iron]);
    }
    fixtures.push([u * w, 0.048 + eave + 0.016, 0.2025 * d + 0.007, 0.171 * w, 0.025, 0.014, accent, 0.741]);
    if (!two) {
      const col = s * 0.384;
      fin(col, -0.459, 0.048, 0.071, 0.049, main * 1.135, oxide);
      block("rect", col, -0.459, 0.048 + main * 1.135, 0.089, 0.066, 0.048, trim, pale);
    }
  } else if (infill) {
    kind = "street-" + ["deli", "repair", "laundry", "food", "clinic", "diner", "pawn", "garage"][i];
    noStore();
    const p = ["cut", "bay", "bow", "elbow", "soft", "blade", "offset", "cut"][i],
      Y = 0.048 + h * 0.71;
    const type = i % 3 === 0 ? brick : steel;
    if (i === 1 || i === 7)
      shed(i === 1 ? "split" : "barrel", 0, -0.083, 0.048, 0.901, 0.72, h * 0.931, type);
    else {
      const wall = ["elbow", "offset", "bow"].includes(p) ? "cut" : p;
      loft(
        wall,
        [
          [0.048, 0.875, 0.736, 0, -0.063, type],
          [Y, 0.875, 0.736, 0, -0.063, trim],
          [Y + 0.016, 0.929, 0.785, 0, -0.063, trim],
          [Y + 0.07, 0.929, 0.785, 0, -0.063, trim],
        ],
        paint,
      );
      block(p, s * 0.086, -0.132, Y + 0.07, 0.504, 0.42, 0.122 + r() * 0.21, i % 2 ? steel : glass, pale);
    }
    shop = {
      x: 0,
      w: w * (i === 4 ? 0.412 : i === 5 ? 0.486 : 0.616),
      front: (i === 1 || i === 7 ? 0.277 : 0.305) * d,
      y: 0.048,
      top: i === 1 || i === 7 ? 0.048 + h * 0.508 : Y,
    };
  } else {
    const H = doors;
    plinth(H);
    const L = Math.max(0.261, h - H),
      y = (t) => H + L * t;
    const ring = (t, W, D, X, Z, m) => [y(t), W, D, X, Z, m];
    if (zone === "city-center") {
      kind = "hq-" + ["twins", "obelisk", "lantern", "prow", "cylinder", "setback", "scissor", "exchange"][i];
      if (i === 0 || i === 6) {
        const shortTower = 0.64 + 0.16 * r();
        for (const side of [-1, 1]) {
          const k = side === s ? 1 : shortTower,
            u = side * 0.241,
            off = i === 6 ? 0.046 * side : 0;
          loft(i === 6 ? "blade" : "cut", [
            ring(0, 0.414, 0.71, u, -0.032, glass),
            ring(k * 0.778, 0.366, 0.632, u + off, -0.055, trim),
            ring(k * 0.802, 0.375, 0.652, u + off, -0.055, glass),
            ring(k, 0.301, 0.591, u + off, -0.08, trim),
            ring(k + 0.024, 0.288, 0.57, u + off, -0.08, trim),
          ]);
          roofUnit(u + off, -0.09, y(k + 0.024), 0.125, 0.242, 0.182);
        }
        // The link terminates on two structural uprights at the inner faces.
        if (i === 0) {
          const bridge = (t) => {
            const u = (side) => 0.241 - (0.414 - (0.048 * t) / ((side === s ? 1 : shortTower) * 0.778)) / 2;
            const left = u(-1),
              right = u(1);
            return ring(t, left + right, 0.168, (right - left) / 2, -0.074, trim);
          };
          loft("rect", [bridge(0.354), bridge(0.415)], pale);
        }
      } else {
        const p = ["cut", "soft", "bow", "blade", "drum", "cut", "cut", "bay"][i];
        if (i === 5 || i === 7) {
          const layers = [];
          for (let j = 0; j < 3; j++) {
            const W = 0.896 - j * 0.126,
              D = 0.79 - j * 0.114,
              X = s * j * 0.049,
              Z = -0.023 - j * 0.046;
            layers.push(
              ring(j / 3, W, D, X, Z, glass),
              ring((j + 1) / 3 - 0.049, W, D, X, Z, trim),
              ring((j + 1) / 3 - 0.025, W, D, X, Z, concrete),
            );
          }
          loft(p, layers);
          roofUnit(s * 0.086, -0.191, y(0.975), 0.326, 0.296, 0.238);
        } else {
          const top = i === 1 ? 0.421 : i === 2 ? 0.636 : 0.764,
            drift = s * (0.86 - top) * 0.34;
          loft(
            p,
            [
              ring(0, 0.736, 0.674, 0, -0.039, trim),
              ring(0.075, 0.897, 0.837, 0, -0.017, glass),
              ring(0.726, 0.828, 0.74, 0, -0.017, trim),
              ring(0.75, 0.858, 0.766, 0, -0.017, glass),
              ring(0.91, top, 0.645, drift, -0.06, trim),
              ring(0.954, top + 0.036, 0.692, drift, -0.063, steel),
              ring(1.015, top * 0.706, 0.553, drift, -0.082, trim),
            ],
            paint,
          );
          roofUnit(drift, -0.141, y(1.015), 0.17, 0.234, 0.15);
          if (i !== 4) fin(drift, -0.141, y(1.015) + 0.15, 0.023, 0.023, 0.26 + 0.36 * r(), pale);
        }
      }
      // Corporate spandrels have continuous strips on the recessed podium.
      for (const side of [-1, 1]) {
        fixtures.push([side * 0.462 * w, H * 0.571, -0.082 * d, 0.026, H * 0.694, 0.294 * d, pale]);
        fixtures.push([
          side * (0.462 * w + 0.016),
          H * 0.571,
          -0.091 * d,
          0.006,
          H * 0.657,
          0.024,
          accent,
          0.691,
        ]);
      }
      if (i === 0 || i === 6) {
        const x0 = s * 0.241 * w;
        advert = [x0, y(0.144), 0.323 * d, 0.242 * w, L * 0.468, true];
      } else if (i !== 4 && i !== 2)
        advert = [0, y(0.196), 0.407 * d, 0.419 * w, Math.min(0.768, L * 0.204), false];
    } else if (zone === "westbrook") {
      kind = "japan-" + ["pagoda", "fins", "capsule", "terrace", "hotel", "blade", "bay", "court"][i];
      const n = Math.max(2, Math.min(6, Math.round(L / (0.62 + 0.26 * r()))));
      const layers = [];
      for (let j = 0; j < n; j++) {
        const t = j / n,
          q = (j + 1) / n;
        const W = 0.819 - (i === 0 || i === 3 ? 0.24 : 0.076) * t,
          D = 0.691 - (i === 3 ? 0.258 : 0.066) * t;
        const X = i === 1 || i === 6 ? (j % 2 ? -0.048 : 0.048) * s : 0,
          Z = -0.062 - (i === 3 ? 0.126 : 0) * t;
        layers.push(
          ring(t, W, D, X, Z, j % 3 === 0 ? glass : plaster),
          ring(q - 0.184 / n, W, D, X, Z, trim),
          ring(q - 0.126 / n, W + 0.064, D + 0.121, X, Z, trim),
          ring(q - 0.054 / n, W + 0.064, D + 0.121, X, Z, concrete),
        );
        if (i === 0 || i === 4)
          fixtures.push([
            X * w,
            y(q - 0.09 / n),
            (Z + (D + 0.121) / 2) * d + 0.004,
            W * w * 0.674,
            Math.min(0.019, (0.046 * L) / n),
            0.009,
            accent,
            0.62,
          ]);
      }
      loft(["cut", "cut", "bow", "cut", "soft", "blade", "bay", "court"][i], layers);
      const last = layers.at(-1);
      if (i === 0 || i === 7)
        shed("hip", 0, last[4] - 0.132, last[0], last[1] * 0.726, 0.207, 0.257, steel, iron);
      else roofUnit(last[3], last[4] - 0.074, last[0], 0.358, 0.296, 0.235);
      if (i === 0 || i === 1 || i === 3 || i === 4 || i === 6) {
        const X = -s * 0.205 * w;
        advert = [X, H + 0.066, 0.366 * d, 0.224 * w, Math.min(1.88, L * 0.781), true];
      }
    } else if (zone === "heywood" || zone === "watson") {
      const barrio = zone === "heywood";
      kind =
        (barrio ? "barrio-" : "walkup-") +
        ["loggia", "courtyard", "corner", "split", "setback", "terrace", "walkway", "slab"][i];
      const plan = ["cut", "court", "elbow", "offset", "blade", "bay", "rect", "cut"][i];
      const materials = barrio ? plaster : i === 3 ? steel : brick;
      const heightFactor = i === 5 ? 0.837 : 0.956;
      loft(
        plan,
        [
          ring(0, 0.887, 0.746, 0, -0.043, materials),
          ring(heightFactor - 0.062, 0.887, 0.746, 0, -0.043, trim),
          ring(heightFactor - 0.044, 0.934, 0.796, 0, -0.043, trim),
          ring(heightFactor, 0.934, 0.796, 0, -0.043, trim),
        ],
        paint,
      );
      const cornice = y(heightFactor),
        over = i === 1 || i === 2 || i === 3;
      if (i === 5) {
        block("cut", 0.05, -0.164, cornice, 0.52, 0.325, L * 0.158, glass, pale);
        roofUnit(0.05, -0.177, cornice + L * 0.158, 0.226, 0.21, 0.091);
      } else {
        const cx = over ? -0.152 : s * 0.16;
        roofUnit(cx, -0.213, cornice, 0.346, 0.207, 0.131 + Math.min(0.195, h * 0.051));
        if (!over && i % 2 === 0) tank(-s * 0.212, 0.012, cornice, 0.194, 0.296 + r() * 0.181, true);
      }
      if (i === 0 || i === 4 || i === 6 || i === 7) {
        const n = Math.max(1, Math.min(7, Math.round((0.88 * L) / 0.501)));
        for (let j = 1; j < n; j++) {
          const u = (i === 6 ? 0.12 : i === 0 ? 0.077 * (j % 2) : -0.108) * s;
          const width = i === 4 ? 0.297 : i === 6 ? 0.55 : 0.59;
          if (i === 4) balcony(-0.121, y((0.87 * j) / n), 0.33 * d, width, 0.172, j === 2);
          else balcony(u, y((0.87 * j) / n), 0.33 * d, width, 0.177, j % 3 === 2 && barrio);
        }
        for (const side of [-1, 1]) {
          const offset = i === 4 ? (side === 1 ? 0.139 : -0.329) : side * (i === 6 ? 0.42 : 0.321);
          fin(offset, 0.348, H, 0.028, 0.036, L * (heightFactor - 0.062), barrio ? 0xddaa76 : iron);
        }
      } else if (i === 1 || i === 2) {
        const W = i === 1 ? 0.318 : 0.49,
          u = i === 1 ? 0 : -0.161,
          front = (-0.043 + 0.746 * (i === 1 ? 0.02 : 0.09)) * d;
        const n = Math.min(6, Math.floor(L / 0.463));
        for (let j = 1; j < n; j++) balcony(u, y((0.85 * j) / n), front, W, 0.174, barrio);
      } else if (i === 5)
        advert = [-0.025 * w, y(0.16), 0.33 * d, 0.268 * w, Math.min(0.862, L * 0.449), true];
      if ((i === 1 || i === 2 || i === 3) && L > 0.7) {
        const x0 = (i === 1 ? 0.325 : i === 2 ? 0.287 : 0.165) * w;
        advert = [x0, y(0.184), 0.336 * d, (i === 1 ? 0.178 : 0.211) * w, L * 0.54, true];
      }
      if (!barrio && i === 7) fin(0.395, -0.435, H, 0.072, 0.038, L * 0.822, oxide);
    } else if (zone === "pacifica") {
      kind =
        "coast-" + ["crescent", "seafront", "terraces", "gallery", "shell", "dunes", "derelict", "annex"][i];
      const skeleton = i === 4 || i === 6;
      const n = Math.min(7, Math.max(2, Math.round(L / 0.6)));
      const layers = [];
      for (let j = 0; j < n; j++) {
        const f = j / n,
          W = 0.881 - (i === 2 || i === 5 ? 0.372 : 0.043) * f,
          D = 0.617 - 0.085 * f;
        const X = i === 2 ? -0.166 * f : 0,
          Z = -0.084 - (i === 2 ? 0.117 : 0) * f;
        const t = f + 0.068 / n;
        layers.push(
          ring(f, W + 0.046, D + 0.221, X, Z + 0.079, trim),
          ring(t, W + 0.046, D + 0.221, X, Z + 0.079, concrete),
          ring(f + 0.093 / n, W, D, X, Z, j < 0.52 * n ? glass : plaster),
          ring(f + 0.977 / n, W, D, X, Z, concrete),
        );
      }
      if (skeleton) {
        const floors = Math.floor(n * 0.53);
        loft("cut", layers.slice(0, 4 * floors));
        const start = layers[floors * 4 - 1][0];
        for (let j = floors; j < n; j++) {
          const Y = j === floors ? start : y(j / n),
            end = y((j + 1) / n);
          platform(0, -0.01, Y, 0.915, 0.811);
          const braceH = end - Y - 0.042;
          const braceL = Math.hypot(w * 0.652, braceH);
          if (j % 2 === 0)
            fixtures.push([
              0,
              Y + 0.042 + braceH / 2,
              -0.287 * d,
              braceL,
              0.029,
              0.031,
              oxide,
              0,
              0,
              0,
              Math.atan2(braceH, w * 0.652),
            ]);
          for (let m = -3; m <= 3; m++)
            fixtures.push([
              m * w * 0.1,
              Y + 0.026,
              0.3955 * d,
              w * 0.067,
              0.022,
              0.015,
              m % 2 ? iron : 0xe98e36,
              0.23,
            ]);
          for (const side of [-1, 1])
            for (const v of [-1, 1]) {
              fin(side * 0.351, v * 0.289, Y + 0.042, 0.043, 0.039, end - Y - 0.042, pale);
            }
        }
        platform(0, -0.01, y(1), 0.909, 0.8);
        roofUnit(0.18, -0.171, y(1) + 0.042, 0.18, 0.27, 0.189);
      } else {
        loft(["bow", "soft", "cut", "bay", "cut", "bow", "cut", "blade"][i], layers);
        if (i === 1 || i === 2 || i === 7)
          for (let j = 0; j < n; j++) {
            const row = layers[4 * j],
              Y = row[0] + (L * 0.068) / n,
              D = (row[4] + row[2] / 2 - 0.037) * d;
            const width = row[1] * w * (i === 1 ? 0.481 : 0.463);
            const X = (row[3] - (i === 7 ? 0.13 : 0)) * w;
            const ht = Math.min(0.126, (L * 0.49) / n);
            for (let k = -2; k <= 2; k++)
              fixtures.push([X + width * 0.24 * k, Y + ht * 0.5, D, 0.011, ht, 0.014, pale]);
            fixtures.push([X, Y + ht + 0.006, D, width, 0.012, 0.017, accent, 0.42]);
          }
        const last = layers.at(-1);
        roofUnit(last[3], last[4] - 0.026, last[0], 0.306, 0.274, 0.184);
      }
    } else {
      kind = "fort-" + ["freight", "guard", "quarters", "cantilever", "clan", "bunker", "rig", "dorm"][i];
      const n = Math.max(2, Math.min(5, Math.round(L / 0.47)));
      for (let j = 0; j < n; j++) {
        const split = (i + j) % 3 === 1;
        const W = split ? 0.425 : 0.799,
          X = (r() - 0.5) * 0.136;
        const N = split ? 2 : 1;
        for (let k = 0; k < N; k++) {
          const u = split ? (k - 0.5) * 0.447 : X,
            v = -0.046 + (r() - 0.5) * 0.125;
          const Y = y(j / n),
            H = L / n;
          const tint = pick(finishes.dogtown);
          loft(
            i === 5 ? "soft" : "cut",
            [
              [Y, W, 0.716, u, v, trim],
              [Y + H * 0.113, W - 0.021, 0.689, u, v, j % 2 ? steel : brick],
              [Y + 0.91 * H, W - 0.021, 0.689, u, v, trim],
              [Y + H, W, 0.716, u, v, trim],
            ],
            tint,
          );
          if (H > 0.253)
            fixtures.push([
              u * w,
              Y + H * 0.804,
              (v + 0.3445) * d + 0.009,
              W * w * 0.628,
              0.021,
              0.018,
              accent,
              0.49,
            ]);
        }
      }
      roofUnit(0.171, -0.166, y(1), 0.254, 0.258, 0.217);
      if (i % 2 === 0) fin(0.171, -0.182, y(1) + 0.217, 0.025, 0.023, 0.351, pale);
    }
  }
  return {
    kind,
    parts,
    shop,
    advert,
    fixtures,
    decks,
    vents,
    accent,
    paint,
    rural,
    industrial,
    variant: i,
    seed,
  };
}
