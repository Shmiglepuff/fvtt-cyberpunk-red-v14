// SiteNET scores are local to the deck. Times are seconds relative to the
// rendered action. No timers, fetching, game data mutations or additional rolls.
const hashName = (name) =>
  Array.from(name || "").reduce((n, c) => (n * 31 + c.codePointAt(0)) >>> 0, 0);
function score() {
  const voices = [];
  function add(
    wave,
    at,
    length,
    from,
    to,
    volume,
    attack = 0.006,
    pan = 0,
    mod = 0,
  ) {
    voices.push({ wave, at, length, from, to, volume, attack, pan, mod });
  }
  const tone = (...args) => add("sine", ...args);
  const metal = (...args) => add("triangle", ...args);
  const air = (...args) => add("noise", ...args);
  const growl = (...args) => add("growl", ...args);
  return { voices, tone, metal, air, growl };
}
function chime({ tone }, at, hz, vol, pan = 0) {
  tone(at, 0.76, hz, hz * 0.995, vol, 0.006, pan);
  tone(at, 0.45, hz * 2.013, hz * 2, vol * 0.36, 0.002, -pan);
  tone(at, 0.25, hz * 3.88, hz * 3.72, vol * 0.11, 0.001, pan);
}

export function approach(event, seconds) {
  const s = score(),
    { tone, air, growl, metal } = s;
  const t = seconds * 0.46;
  const art =
    event.phase === "attack"
      ? event.program
        ? event.art || "custom"
        : "zap"
      : event.kind;
  // Layer breath, resonances and amplitude modulation instead of pitching
  // one sample up/down for different enemies.
  switch (art) {
    case "sword":
      chime(s, 0.06, 1108, 0.068, 0.48);
      metal(0.07, t * 0.85, 442, 892, 0.049, 0.12, 0.34);
      air(t - 0.39, 0.52, 485, 7650, 0.5, 0.31, 0.52);
      air(t - 0.124, 0.36, 5800, 620, 0.43, 0.018, -0.63);
      tone(t - 0.23, 0.24, 1690, 297, 0.075, 0.08, -0.32);
      break;
    case "hammer":
      for (let i = 0; i < 3; i++) {
        const x = 0.08 + i * 0.135;
        air(x, 0.098, 2570, 320, 0.29, 0.003, 0.48);
        metal(x, 0.21, 162 + i * 62, 66, 0.105, 0.003, 0.35);
      }
      growl(0.13, t - 0.1, 54, 149, 0.14, 0.56, 0.14, 29);
      air(t - 0.41, 0.55, 2480, 95, 0.7, 0.28, 0.2);
      tone(t - 0.33, 0.48, 197, 35, 0.29, 0.29);
      break;
    case "zap":
      tone(0.03, t, 220, 1470, 0.079, t * 0.82, -0.32);
      for (let i = 0; i < 14; i++) {
        const p = i / 14,
          x = 0.11 + (t - 0.11) * Math.sqrt(p);
        metal(
          x,
          0.058,
          870 + 1660 * p,
          130,
          0.047,
          0.001,
          Math.sin(i * 12) * 0.55,
        );
        air(x, 0.085, 7500, 930, 0.26, 0.004, -0.53 * Math.cos(i));
      }
      growl(t - 0.19, 0.34, 223, 51, 0.135, 0.11, 0, 124);
      break;
    case "deckkrash":
      for (let i = 0; i < 8; i++) {
        growl(
          0.055 * i,
          0.14,
          720 / (i + 1),
          110 / (1 + i * 0.25),
          0.113,
          0.003,
          i % 2 ? 0.38 : -0.38,
          34 + i * 17,
        );
        air(0.055 * i, 0.074, 4300, 192, 0.27);
      }
      tone(0.41, 0.44, 119, 32, 0.21);
      break;
    case "hellbolt":
      growl(0.01, 0.47, 87, 404, 0.14, 0.24, 0.1, 61);
      air(0.16, 0.66, 164, 4810, 0.56, 0.27, -0.23);
      air(0.46, 0.51, 3900, 237, 0.41);
      tone(0.43, 0.48, 169, 42, 0.22);
      break;
    case "nervescrub":
      for (let i = 0; i < 11; i++) {
        const f = 476 + Math.sin(i * 1.78) * 241;
        metal(i * 0.046, 0.083, f, f * 2.9, 0.068, 0.017, Math.sin(i) * 0.78);
      }
      air(0.35, 0.47, 390, 4900, 0.184, 0.083);
      break;
    case "poisonflatline":
      for (const at of [0.02, 0.28]) {
        tone(at, 0.142, 140, 51, 0.197, 0.012);
        tone(at + 0.085, 0.103, 113, 46, 0.13);
      }
      tone(0.49, 0.71, 880, 873, 0.068, 0.046);
      tone(0.49, 0.61, 886, 874, 0.038, 0.03);
      break;
    case "superglue":
      for (let i = 0; i < 5; i++) {
        tone(
          0.078 * i,
          0.32,
          99 + i * 39,
          486 - i * 65,
          0.079,
          0.095,
          0.5 - 0.23 * i,
        );
        air(0.078 * i + 0.071, 0.128, 490, 124, 0.22);
      }
      growl(0.33, 0.56, 207, 54, 0.09, 0.061, 0, 9);
      break;
    case "vrizzbolt":
      for (const side of [-1, 1]) {
        tone(0.04, 0.44, 766 + side * 25, 119, 0.082, 0.036, side * 0.6);
        for (let i = 0; i < 5; i++)
          air(
            0.083 * i + 0.024 * side + 0.025,
            0.112,
            7500,
            1260,
            0.29,
            0.006,
            side * 0.64,
          );
      }
      metal(0.29, 0.384, 312, 1443, 0.095, 0.021);
      break;
    case "custom": {
      const key = hashName(event.program);
      for (let i = 0; i < 7; i++) {
        const hz = 165 + ((key >>> (i * 4)) & 15) * 49;
        metal(
          (t * i) / 8,
          0.203,
          hz,
          hz * 1.94,
          0.075,
          0.024,
          0.52 * Math.sin(i + key),
        );
      }
      air(t - 0.34, 0.49, 400, 3200, 0.24, 0.25);
      break;
    }
    case "raven":
      // Two wingbeats, followed by a descending, split-throat cry.
      for (const p of [-1, 1]) {
        air(0.036, 0.36, 1450, 161, 0.41, 0.068, p * 0.78);
        air(t - 0.43, 0.55, 370, 1800, 0.5, 0.27, p * 0.66);
        growl(
          0.22,
          t * 0.73,
          737 + p * 17,
          214 + p * 15,
          0.073,
          0.092,
          p * 0.23,
          74,
        );
      }
      growl(0.34, 0.48, 369, 161, 0.114, 0.044, -0.1, 46);
      metal(0.25, 0.55, 840, 392, 0.057, 0.088, -0.22);
      growl(0.396, 0.376, 671, 319, 0.068, 0.043, 0.15, 113);
      air(t - 0.14, 0.39, 2210, 340, 0.49, 0.063, -0.51);
      break;
    case "giant":
      for (let i = 0; i < 2; i++) {
        const x = 0.04 + i * 0.407;
        tone(x, 0.5, 111, 34, 0.24, 0.021);
        air(x, 0.38, 423, 71, 0.71, 0.023, i ? 0.42 : -0.42);
        growl(x, 0.42, 89, 44, 0.128, 0.045, 0, 17);
      }
      growl(t - 0.49, 0.55, 48, 98, 0.19, 0.41, 0, 22);
      break;
    case "hellhound":
      growl(0.01, t, 81, 138, 0.179, 0.35, 0, 38);
      growl(0.19, t * 0.87, 181, 70, 0.155, 0.095, -0.26, 48);
      for (let i = 0; i < 12; i++)
        air(
          0.32 + i * 0.053,
          0.29,
          320 + 211 * (i % 5),
          227,
          0.26,
          0.037,
          0.46 * Math.cos(i * 13.8),
        );
      break;
    case "kraken":
      for (let i = 0; i < 6; i++) {
        const x = 0.017 + i * 0.131;
        tone(
          x,
          0.51,
          90 + 52 * i,
          38 + i * 8,
          0.11,
          0.08,
          Math.sin(i * 2) * 0.79,
        );
        air(x, 0.34, 233, 910, 0.23, 0.165, -Math.sin(i * 2) * 0.9);
      }
      growl(0.18, t, 51, 36, 0.104, 0.38, 0, 11);
      break;
    case "asp":
      air(0.05, t, 3640, 6950, 0.29, 0.46, 0.53);
      for (let i = 0; i < 12; i++)
        air(0.046 + 0.043 * i, 0.04, 6600, 1760, 0.28, 0.002, -0.37);
      metal(t - 0.24, 0.258, 170, 1520, 0.081, 0.13, -0.57);
      air(t - 0.191, 0.31, 5600, 430, 0.48, 0.06);
      break;
    case "scorpion":
      for (let i = 0; i < 5; i++) {
        const x = 0.048 + i * 0.115;
        metal(x, 0.084, 958 - i * 85, 172, 0.116, 0.001, i % 2 ? 0.63 : -0.63);
        air(x, 0.07, 3183, 526, 0.36, 0.002, i % 2 ? 0.6 : -0.6);
      }
      tone(t - 0.36, 0.405, 245, 2060, 0.086, 0.29);
      growl(t - 0.15, 0.23, 560, 42, 0.115, 0.013, 0, 113);
      break;
    case "liche":
      for (const [i, f] of [146.83, 155.56, 220, 293.66, 440].entries()) {
        tone(0.035 * i, t * 1.25, f * 0.67, f, 0.065, t * 0.76, (i - 2) * 0.36);
        air(0.08 * i, t, f * 5, f * 2, 0.115, 0.5, (i - 2) * 0.34);
      }
      chime(s, t - 0.235, 622, 0.067);
      break;
    case "skunk":
      for (let i = 0; i < 3; i++) {
        const x = 0.06 + i * 0.25;
        air(x, 0.53, 320, 3260, 0.42, 0.18, 0.51 - i * 0.49);
        growl(x, 0.39, 160, 52, 0.097, 0.022, 0, 19);
      }
      air(t - 0.34, 0.82, 3720, 137, 0.32, 0.27);
      break;
    case "wisp":
      for (let i = 0; i < 10; i++) {
        const x = i * 0.076;
        tone(
          x,
          0.36,
          444 + 111 * i,
          702 + 118 * i,
          0.072,
          0.062,
          0.78 * Math.sin(i * 1.24),
        );
      }
      tone(0.12, t, 1540, 102, 0.044, 0.6);
      break;
    case "dragon":
      growl(0.02, t, 68, 181, 0.176, 0.33, 0.13, 29);
      growl(0.18, 0.84, 134, 442, 0.085, 0.38, -0.1, 67);
      air(0.23, t, 226, 2230, 0.66, 0.57);
      air(t - 0.26, 0.7, 2500, 217, 0.56, 0.12, 0.21);
      break;
    case "killer":
      for (let i = 0; i < 13; i++) {
        const x = 0.048 + (t - 0.12) * Math.sqrt(i / 13);
        growl(
          x,
          0.112,
          152 + 44 * i,
          79,
          0.102,
          0.016,
          i % 2 ? -0.56 : 0.56,
          71,
        );
        air(x, 0.079, 2286, 127, 0.23, 0.004);
      }
      metal(0.09, t, 115, 498, 0.065, 0.66);
      break;
    case "sabertooth":
      growl(0.06, 0.68, 107, 55, 0.21, 0.115, -0.24, 21);
      for (const p of [-1, 1]) {
        const x = t - 0.43 + (p + 1) * 0.063;
        air(x, 0.33, 136, 4350, 0.48, 0.24, p * 0.73);
        metal(x, 0.46, 680 + p * 41, 123, 0.095, 0.15, p * 0.53);
      }
      break;
    default: {
      const root = { imp: 246.94, efreet: 164.81, balron: 98 }[art] || 196;
      for (let i = 0; i < 4; i++)
        growl(
          0.177 * i,
          0.33,
          root * (i + 1),
          root,
          0.081,
          0.063,
          i % 2 ? 0.46 : -0.46,
          41,
        );
      break;
    }
  }
  return s.voices;
}

export function impact(event) {
  const s = score(),
    { tone, metal, air, growl } = s;
  if (!event.hit || event.idle) {
    air(0, 0.39, 3350, 184, 0.36, 0.027, 0.88);
    tone(0, 0.23, 407, 88, 0.061, 0.018, 0.68);
  } else if (event.blocked) {
    for (const f of [440, 659, 882]) chime(s, 0.01, f, 0.057);
    tone(0, 0.42, 137, 264, 0.093);
  } else {
    const out = event.phase === "attack",
      heavy = event.art === "hammer" || event.kind === "giant";
    const power = Math.min(1, 0.46 + (event.damage || 0) * 0.05);
    tone(
      0,
      heavy ? 0.68 : 0.41,
      heavy ? 162 : 235,
      heavy ? 32 : 54,
      0.36 * power,
      0.004,
    );
    air(0, 0.36, heavy ? 1700 : 4400, 135, 0.67 * power, 0.003);
    if (out) {
      if (event.art === "hammer") {
        growl(0.01, 0.56, 122, 45, 0.153, 0.015, 0, 36);
        for (const f of [233, 499, 732]) chime(s, 0, f, 0.055);
      } else if (event.art === "sword") {
        metal(0.006, 0.29, 1194, 194, 0.087, 0.002, -0.5);
        chime(s, 0.014, 932, 0.078, 0.34);
      } else
        for (let i = 0; i < 6; i++)
          air(i * 0.03, 0.077, 6221, 611, 0.4, 0.003, Math.sin(i) * 0.45);
    } else if (event.program || event.lost || event.destroyed) {
      for (let i = 0; i < 6; i++)
        metal(
          0.043 * i,
          0.117,
          1240 / (1 + i * 0.36),
          94,
          0.069,
          0.004,
          i % 2 ? 0.32 : -0.32,
        );
    } else {
      growl(0.01, 0.27, 112, 39, 0.154, 0.009, 0, 97);
      tone(0.19, 0.42, 76, 45, 0.119, 0.047);
      if (event.fire) air(0.075, 0.73, 323, 1630, 0.21, 0.23);
      if (event.penalty) metal(0.09, 0.4, 972, 134, 0.051);
    }
    if (event.remaining === 0 || event.destroyed) {
      for (let i = 0; i < 13; i++) {
        const p = Math.sin(i * 9.817);
        tone(
          0.033 * i,
          0.5,
          710 + i * 143,
          163 + i * 47,
          0.054,
          0.003,
          p * 0.93,
        );
        air(0.024 * i, 0.164, 3600 + 179 * i, 414, 0.142, 0.006, p * 0.71);
      }
      tone(0.1, 0.79, 117, 32, 0.215, 0.1);
    }
    if (event.kind === "giant" && !out) air(0.18, 0.67, 6200, 94, 0.54);
  }
  return s.voices;
}
export function corridor(path) {
  const s = score(),
    { tone, air, metal } = s;
  const d = path.stride / 1000,
    b = path.turnIn / 1000;
  for (const p of [-1, 1]) {
    // Pressure swell between the two lattice doors.
    air(b, d, 154, 1200, 0.31, d * 0.58, p * 0.88);
    tone(b, d, 55 + p, 88 + p, 0.057, d * 0.56, p * 0.52);
    for (const at of [b + d * 0.11, b + d * 0.55]) {
      air(at, 0.695, 3290, 126, 0.36, 0.078, p * 0.74);
      metal(at, 0.51, 186 + p * 8, 57, 0.079, 0.03, p * 0.48);
      tone(at + 0.35, 0.275, 97, 46, 0.102, 0.017, p * 0.52);
    }
  }
  for (let i = 0; i < 8; i++) {
    const at = b + d * (0.313 + 0.051 * i),
      p = i % 2 ? 1 : -1;
    air(at, 0.137, 2389, 442, 0.151, 0.046, p * 0.72);
    tone(at, 0.167, 277 + 34 * (i % 3), 141, 0.037, 0.021, p * 0.56);
  }
  if (!path.slide)
    for (let i = 0; i < 10; i++) {
      const at = b + d * (0.13 + i * 0.082);
      const p = i % 2 ? 0.23 : -0.23;
      tone(at, 0.196, 100, 44, 0.075, 0.011, p);
      air(at, 0.116, 704, 167, 0.18, 0.01, p);
    }
  else air(b, d, 3410, 98, 0.38, d * 0.37);
  chime(s, b + d * 0.84, 493.88, 0.059);
  return s.voices;
}
const motifs = {
  connect: [110, 220, 329.63, 493.88],
  exit: [330, 165, 82],
  scan: [659, 988, 1318],
  cloak: [293.66, 220, 110],
  read: [330, 493.88],
  copy: [440, 659, 440, 880],
  control: [164.81, 329.63, 415.3],
  breach: [123.47, 185, 493.88],
  password: [247, 370, 494],
  virus: [98, 155.56, 116.54, 207.65],
  use: [185, 370],
  pick: [739.99],
  armor: [110, 165, 220],
  shield: [293.66, 440, 587.33],
  flak: [1244, 622, 311],
  speed: [392, 494, 587, 784],
  worm: [196, 233, 311, 392],
  program: [247, 494],
  miss: [220, 164.81],
  move: [110, 220],
  slide: [392, 784],
  shot: [82, 41],
};
export function action(key, program, off = false) {
  const s = score();
  let notes = motifs[key] || [330];
  if (program) {
    notes = Object.hasOwn(motifs, program.rule)
      ? motifs[program.rule]
      : [196, 294, 391 + (hashName(program.name) % 302)];
    if (program.rule === "scan") notes = [493.88, 739.99, 987.77, 1479.98];
    if (program.rule === "cloak") notes = [329.63, 246.94, 164.81, 123.47];
  }
  if (off) notes = [...notes].reverse();
  if (key === "shot") {
    s.air(0, 0.39, 4200, 112, 0.49);
    s.growl(0.01, 0.28, 173, 43, 0.16);
  }
  if (["scan", "cloak", "move", "exit", "slide", "connect"].includes(key))
    s.air(
      0,
      0.73,
      key === "scan" ? 303 : 2650,
      key === "scan" ? 3310 : 120,
      0.19,
      0.16,
    );
  notes.forEach((f, i) =>
    chime(
      s,
      0.073 * i,
      off ? f * 0.75 : f,
      key === "pick" ? 0.024 : 0.057,
      i % 2 ? 0.24 : -0.24,
    ),
  );
  return s.voices;
}

// A conventional character-sheet attack is a roll to attack, not a confirmed
// hit. Use its launch cue only. Icon filenames survive translated item names.
export function programVoice(program) {
  const token = [
    program.img?.split("/").pop()?.split(".")[0],
    program.flags?.babele?.originalName,
    program.name,
  ].map((s) =>
    String(s || "")
      .toLowerCase()
      .replace(/[^a-z]/g, ""),
  );
  const known = [
    "sword",
    "banhammer",
    "deckkrash",
    "hellbolt",
    "nervescrub",
    "poisonflatline",
    "superglue",
    "vrizzbolt",
  ];
  const art = token.find((key) => known.includes(key));
  return {
    phase: "attack",
    program: program.name,
    art: art === "banhammer" ? "hammer" : art || "custom",
  };
}
export function guardVoice(label) {
  const name = String(label || "")
    .trim()
    .toLowerCase()
    .replace(/[\s-]/g, "");
  const guards = {
    asp: "аспид",
    giant: "великан",
    hellhound: "адскаягончая",
    kraken: "кракен",
    liche: "лич",
    raven: "ворон",
    scorpion: "скорпион",
    skunk: "скунс",
    wisp: "дух",
    dragon: "дракон",
    killer: "убийца",
    sabertooth: "саблезуб",
  };
  return Object.keys(guards).find((k) => k === name || guards[k] === name);
}
