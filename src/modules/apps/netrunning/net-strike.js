import { studio, pivot, PI, TAU, beast, crimson } from "./net-sculpt.js";
import { turnDelta } from "./net-spatial.js";

const frost = 0x9ffff6,
  ice = 0xeaffff,
  amber = 0xffb031;
const clamp = (x) => Math.min(1, Math.max(0, x));
const rise = (x, a, b) => {
  const u = clamp((x - a) / (b - a));
  return u * u * (3 - 2 * u);
};
const pulse = (u, a, b, c, d) => rise(u, a, b) * (1 - rise(u, c, d));
const size = (part, s) => part.scale.setScalar(Math.max(0.0001, s));

// Each skeleton has a different reach. Leave room for the beak, horns and
// jaws at full extension. Spell casters attack from the far side of the floor.
const moves = {
  raven: { z: 2.86, arc: 0.72, bank: 0.47, art: "talons" },
  asp: { z: 2.58, arc: -0.32, bank: -0.65, art: "fangs" },
  giant: { z: 2.53, arc: 0.16, bank: 0.12, art: "quake" },
  hellhound: { z: 2.73, arc: 0.43, bank: -0.2, art: "flame" },
  kraken: { z: 1.55, arc: 0.36, bank: 0.21, art: "snare" },
  liche: { z: 0.86, arc: 0.57, bank: 0.11, art: "hex" },
  scorpion: { z: 2.23, arc: 0.08, bank: -0.23, art: "sting" },
  skunk: { z: 0.77, arc: 0.13, bank: 0.23, art: "mist" },
  wisp: { z: 2.17, arc: 0.42, bank: 0.86, art: "vortex" },
  dragon: { z: 1.39, arc: 0.77, bank: -0.36, art: "breath" },
  killer: { z: 2.34, arc: -0.39, bank: 1.13, art: "saw" },
  sabertooth: { z: 2.45, arc: 0.68, bank: 0.32, art: "bite" },
};
function blade(kit, root) {
  const { bar, part, spike } = kit;
  const edge = pivot(root);
  bar(edge, [0, -0.65, 0], [0, 0.12, 0], 0.095, 0x293950);
  bar(edge, [-0.37, 0, 0], [0.37, 0, 0], 0.06, frost, true, "block");
  part(edge, "block", 0x15748b, 0, 1.08, 0, 0.15, 2.1, 0.048, true);
  spike(edge, [0, 2.09, 0], [0.079, 2.52, 0], 0.165, frost, true);
  bar(
    edge,
    [0.075, 0.07, 0.031],
    [0.075, 2.49, 0.031],
    0.044,
    ice,
    true,
    "block",
  );
  for (let i = 0; i < 9; i++)
    part(
      edge,
      "block",
      frost,
      0,
      0.17 + i * 0.175,
      0.035,
      0.067,
      0.039,
      0.02,
      true,
    );
  // Nested blade trails follow the same curved cut at staggered times.
  const trail = Array.from({ length: 14 }, (_, i) =>
    bar(root, [0, 0, 0], [0, 1, 0], 0.02, i < 3 ? ice : frost, true, "block"),
  );
  return (u) => {
    const angle = (p) => -1.11 + 3.46 * rise(p, 0.255, 0.645);
    const sweep = rise(u, 0.255, 0.645);
    edge.rotation.set(-0.35, 0.17, angle(u));
    edge.position.set(
      1.34 - 2.67 * sweep,
      -1.16 + 0.2 * sweep,
      3.8 - 2.32 * Math.sin(PI * sweep),
    );
    size(edge, pulse(u, 0.055, 0.23, 0.62, 0.75));
    trail.forEach((v, i) => {
      const a = angle(u - i * 0.009);
      const s = pulse(u - i * 0.009, 0.31, 0.38, 0.55, 0.63) * (1 - i / 15);
      v.position.set(
        -Math.sin(a) * 2.22,
        Math.cos(a) * 1.6 - 0.42,
        0.73 + 0.13 * Math.cos(a),
      );
      v.rotation.z = a;
      v.scale.set(0.068 * s, 0.9 * s, 0.053 * s);
    });
  };
}
function hammer(kit, root) {
  const { part, bar } = kit;
  const shaft = pivot(root);
  bar(shaft, [0, -1.86, 0], [0, 0.32, 0], 0.12, 0x354152);
  bar(shaft, [0.065, -1.72, 0], [0.065, -0.3, 0], 0.024, amber, true);
  part(shaft, "block", 0x34212a, 0, 0, 0, 1.45, 0.59, 0.65);
  for (const s of [-1, 1]) {
    part(shaft, "block", 0x75502e, s * 0.68, 0, 0, 0.44, 0.82, 0.82);
    for (const x of [0.48, 0.79, 0.9])
      part(shaft, "block", amber, s * x, 0, 0, 0.043, 0.86, 0.84, true);
    for (let i = 0; i < 3; i++)
      bar(
        shaft,
        [s * (0.1 + 0.106 * i), -0.16, 0.343],
        [s * (0.21 + 0.106 * i), 0.16, 0.343],
        0.045,
        amber,
        true,
        "block",
      );
  }
  return (u) => {
    const fall = rise(u, 0.29, 0.525),
      bounce = rise(u, 0.54, 0.76);
    size(shaft, pulse(u, 0.03, 0.24, 0.63, 0.79));
    shaft.position.set(
      1.57 * (1 - fall),
      1.33 - 1.7 * fall + 0.35 * bounce,
      2.93 - 2.42 * fall + 1.6 * bounce,
    );
    shaft.rotation.set(-0.26 - fall * 0.99, 0.28, 0.81 * (fall - 1));
  };
}
function bolt(kit, root, name) {
  // A custom program's label selects its helix, core colour and number of rays.
  let seed = 0;
  for (const ch of name || "") seed = (seed * 31 + ch.codePointAt(0)) >>> 0;
  const group = pivot(root),
    n = name ? 3 + (seed % 5) : 3;
  const tone = name ? 0x6080ff | (seed & 0x9f7f00) : 0x60baff;
  const rays = [];
  for (let j = 0; j < n; j++) {
    const ray = pivot(group);
    ray.rotation.z = (TAU * j) / n;
    let last = [0, 0, 0];
    for (let i = 1; i <= 13; i++) {
      const v = i / 13;
      const r = Math.sin(v * PI);
      const point = [
        r * (0.09 + 0.38 * Math.abs(Math.cos(i * 13.8 + j))),
        r *
          (name
            ? 0.35 * Math.sin(v * (7 + (seed % 15)))
            : 0.24 * Math.sin(i * 17 + j)),
        4.27 * v,
      ];
      kit.bar(
        ray,
        last,
        point,
        j ? 0.023 : 0.048,
        j ? tone : ice,
        true,
        "block",
      );
      last = point;
    }
    rays.push(ray);
  }
  return (u) => {
    const power = pulse(u, 0.195, 0.45, 0.53, 0.73);
    size(group, power);
    group.position.z = (1 - power) * 4.27;
    group.rotation.z = u * (name ? 12 : 19);
    for (const [i, r] of rays.entries())
      r.scale.x = 1 + 0.38 * Math.sin(i + u * 95);
  };
}

// Shapes grow from the attacking model toward the visor, in room coordinates.
function incoming(kit, root, art) {
  const { part, ring, bar, spike } = kit;
  const group = pivot(root),
    pieces = [];
  if (["talons", "fangs", "bite", "sting"].includes(art)) {
    const count = art === "talons" ? 3 : art === "sting" ? 1 : 2;
    for (let i = 0; i < count; i++) {
      const x = (i - (count - 1) * 0.5) * 0.265;
      spike(
        group,
        [x, 0.66, 0],
        [x, -0.74, 0.34],
        art === "bite" ? 0.18 : 0.057,
        crimson,
        true,
      );
      bar(group, [x, 0.3, 0.11], [x, -0.72, 0.35], 0.018, ice, true, "block");
      if (art === "bite")
        spike(group, [x, -0.87, 0], [x, -0.35, 0.24], 0.13, crimson, true);
    }
    group.rotation.z =
      art === "talons"
        ? -0.81
        : art === "sting"
          ? 0.27
          : art === "fangs"
            ? 0.48
            : 0;
    return (u) => {
      const v = rise(u, 0.385, 0.56);
      group.position.set(
        art === "talons" ? 0.74 - v * 1.48 : 0,
        0.74 - v * 1.21,
        2.38 + v * 1.85,
      );
      size(group, pulse(u, 0.36, 0.46, 0.54, 0.675));
    };
  }
  if (["mist", "flame", "breath"].includes(art)) {
    const mist = art === "mist",
      fire = art === "flame";
    for (let i = 0; i < 66; i++) {
      const tone = mist ? 0xb4e84d : fire ? 0xff850f : 0xff37ad;
      const shard = part(
        group,
        mist ? "triangular" : "tip",
        i % 3 ? tone : crimson,
        0,
        0,
        0,
        0.06,
        0.12,
        0.064,
        true,
      );
      pieces.push(shard);
    }
    return (u) => {
      const s = pulse(u, 0.19, 0.41, 0.545, 0.82);
      pieces.forEach((v, i) => {
        const f = (i * 0.618 + u * 2.7) % 1;
        const a = i * 13.4 + u * (fire ? 4 : 11);
        const r = mist
          ? 0.16 + 1.23 * f
          : fire
            ? 0.07 + 0.69 * f
            : 0.24 + 0.23 * Math.sin(f * 12);
        v.position.set(
          Math.sin(a) * r,
          Math.cos(a) * r + (fire ? -0.22 : 0.14),
          1 + f * 3.35,
        );
        v.rotation.set(1.59 + 0.4 * Math.cos(a), 0.16 * Math.sin(a), a);
        v.scale.set(0.085 * s, (mist ? 0.22 : 0.68) * s, 0.065 * s);
      });
      size(group, s);
    };
  }
  if (art === "snare") {
    for (let i = 0; i < 6; i++) {
      const arm = pivot(group);
      arm.rotation.z = (TAU * i) / 6;
      for (let j = 0; j < 15; j++) {
        const f = j / 15;
        const part = pivot(
          arm,
          0.46 + Math.sin(PI * f) * 0.8,
          0,
          0.26 + j * 0.26,
        );
        bar(part, [0, 0, 0], [0.03, 0, 0.29], 0.13, 0x65132d);
        bar(part, [-0.06, 0, 0], [-0.046, 0, 0.31], 0.033, crimson, true);
        pieces.push(part);
      }
    }
    return (u) => {
      const s = pulse(u, 0.2, 0.485, 0.585, 0.83);
      group.scale.z = s;
      group.rotation.z = u * 2.5;
      pieces.forEach((v, i) => {
        v.position.x =
          0.42 +
          Math.sin((PI * (i % 15)) / 15) * (0.86 + 0.32 * Math.sin(u * 19 + i));
        v.scale.x = s;
        v.scale.y = s;
      });
    };
  }
  if (art === "saw") {
    for (let j = 0; j < 16; j++) {
      const fin = pivot(group);
      fin.rotation.z = (TAU * j) / 16;
      spike(fin, [0, 0.27, 0], [0.32, 0.78, 0], 0.18, crimson, true);
    }
  }
  const quake = art === "quake",
    hex = art === "hex",
    spin = art === "vortex";
  for (let i = 0; i < 5; i++) {
    const hoop = pivot(group);
    ring(hoop, 0.6, 0, i === 0 ? ice : crimson, 3);
    if (!quake) hoop.rotation.x = PI / 2;
    if (hex || spin) {
      for (let j = 0; j < 6; j++) {
        const s = pivot(hoop);
        s.rotation.y = (TAU * j) / 6;
        bar(
          s,
          [0, 0, 0.59],
          [0.5, 0, hex ? -0.29 : 0.33],
          0.025,
          crimson,
          true,
          "block",
        );
      }
    }
    pieces.push(hoop);
  }
  return (u) => {
    const power = pulse(u, 0.18, 0.39, 0.61, 0.8);
    group.rotation.z = quake ? 0 : u * (spin ? 25 : 16);
    group.position.z = rise(u, 0.26, 0.56) * 3.95;
    group.position.y = quake ? -1.31 : 0;
    pieces.forEach((v, i) => {
      v.position.z = -i * 0.36;
      v.rotation.y = u * (i % 2 ? 7 : -7);
      size(v, (quake ? 3.7 : 1.04 - i * 0.1) * power);
    });
    size(group, power);
  };
}
function impact(kit, base, color, shatter) {
  const { part, ring } = kit;
  const burst = pivot(base),
    fragments = [];
  const front = ring(burst, 1, 0, color, 2);
  front.rotation.x = 0;
  const ripple = ring(base, 1, -1.34, color, 2.5);
  for (let i = 0; i < (shatter ? 85 : 37); i++) {
    const shard = part(
      burst,
      "triangular",
      i % 4 ? color : ice,
      0,
      0,
      0,
      1,
      1,
      1,
      true,
    );
    fragments.push(shard);
  }
  return (u) => {
    const power = pulse(u, 0.46, 0.505, 0.56, 0.815);
    const flight = rise(u, 0.46, 0.89);
    size(front, 0.0001 + power * (0.35 + flight * 2.4));
    size(ripple, power * (0.64 + flight * 3.9));
    fragments.forEach((f, i) => {
      const a = i * 2.39996,
        r = 0.18 + flight * (1.74 + (i % 4) * 0.41);
      const s = power * (shatter ? 0.103 : 0.036);
      f.position.set(
        Math.cos(a) * r,
        Math.sin(a) * r - flight * flight * 0.82,
        flight * (i % 7) * 0.36,
      );
      f.rotation.set(a + u * 11, 0, a + PI * 0.5);
      f.scale.set(s, (shatter ? 3.26 : 7.8) * s, s);
    });
  };
}

export function rivalModel(kit, actor) {
  const torso = pivot(actor, 0, 1.3, 0);
  const plate = (x, y, z, w, h, d) =>
    kit.part(torso, "plate", 0x13182b, x, y, z, w, h, d);
  plate(0, 0.61, 0, 0.4, 0.48, 0.39);
  plate(0, 0.04, 0, 0.62, 0.65, 0.38);
  kit.part(torso, "plate", crimson, 0, 0.64, 0.204, 0.38, 0.034, 0.018, true);
  kit.part(torso, "crystal", crimson, 0, 0.13, 0.2, 0.08, 0.14, 0.05, true);
  for (const s of [-1, 1]) {
    const shoulder = plate(s * 0.42, 0.23, 0, 0.25, 0.32, 0.4);
    shoulder.rotation.z = s * 0.3;
    kit.bar(torso, [s * 0.44, 0.2, 0], [s * 0.55, -0.16, 0.06], 0.11, 0x29304d);
    kit.bar(
      torso,
      [s * 0.55, -0.16, 0.06],
      [s * 0.34, 0.02, 0.48],
      0.09,
      0x252a3d,
    );
    kit.bar(
      torso,
      [s * 0.55, -0.12, 0.13],
      [s * 0.34, 0.065, 0.51],
      0.015,
      crimson,
      true,
    );
    kit.spike(torso, [s * 0.16, -0.25, 0], [s * 0.26, -1.23, 0], 0.2, 0x212845);
    for (let i = 0; i < 6; i++)
      kit.bar(
        torso,
        [s * 0.31, -0.23 - i * 0.09, 0],
        [s * 0.37, -0.23 - i * 0.09, 0.07],
        0.009,
        crimson,
        true,
      );
  }
  kit.animate((t) => {
    torso.position.y = 1.3 + 0.045 * Math.sin(t * 3);
    torso.rotation.y = 0.095 * Math.sin(t * 2);
  });
}

// Mount a single resolved attack. Move the actual guard's joints and root.
// Lethal hits use a short-lived copy because projection already removed it.
export function strike(scene, level, event) {
  const kit = studio(scene),
    out = event.phase === "attack",
    demon = event.id === "demon";
  const move = moves[event.kind] || { art: "beam", z: 0.6, arc: 0.16, bank: 0 };
  const hit = event.hit && !event.idle;
  const runner = event.kind === "runner";
  const shatter = out && !runner && event.remaining === 0;
  const art = out ? (event.program ? event.art || "custom" : "zap") : move.art;
  const tint = out
    ? art === "hammer"
      ? amber
      : frost
    : event.blocked
      ? frost
      : crimson;
  kit.root.position.copy(level.display.position);
  kit.root.rotation.y = -level.offset;
  const existing = level.actors.get(event.id);
  const actor = existing || pivot(kit.root);
  if (!existing) {
    if (event.kind === "runner") {
      rivalModel(kit, actor);
    } else if (demon) {
      const heart = pivot(actor, 0, 1.43, 0);
      kit.part(heart, "crystal", crimson, 0, 0, 0, 0.61, 0.97, 0.61, true);
      for (let i = 0; i < 3; i++) {
        const halo = kit.ring(heart, 0.84 + i * 0.12, 0, crimson, 2);
        halo.rotation.x = i * 0.88;
      }
      kit.animate((t) => (heart.rotation.y = t * 1.7));
    } else beast(kit, actor, event.kind);
  }
  const start = actor.position.clone(),
    rotation = actor.rotation.clone(),
    scale = actor.scale.x;
  const others = runner
    ? [...level.actors.values()]
        .filter((o) => o !== actor)
        .map((o) => [o, o.scale.x])
    : [];
  const cast = pivot(kit.root, 0, 1.36, 0);
  const weapon = pivot(cast);
  const attack = out
    ? art === "sword"
      ? blade(kit, weapon)
      : art === "hammer"
        ? hammer(kit, weapon)
        : bolt(kit, weapon, event.program)
    : incoming(kit, weapon, art);
  const point = pivot(cast, 0, 0, out ? 0.34 : 3.34);
  const programTarget = runner
    ? event.mark || event.blocked || event.destroyed
    : !out && (event.program || event.blocked || event.destroyed);
  const collapse = shatter || event.remaining === 0 || !!event.destroyed;
  const sparks = hit
    ? impact(
        kit,
        point,
        programTarget ? frost : shatter ? crimson : tint,
        collapse,
      )
    : null;
  // Program REZ is a separate target in front of the runner's visor.
  const shield = programTarget ? pivot(point) : null;
  if (shield) {
    for (let i = 0; i < 6; i++) {
      const side = pivot(shield);
      side.rotation.z = (TAU * i) / 6;
      kit.bar(side, [0, 0.4, 0], [0.345, 0.2, 0], 0.021, frost, true, "block");
      kit.bar(side, [0, 0.34, 0], [0.153, 0.25, 0], 0.011, ice, true, "block");
    }
    kit.part(shield, "crystal", frost, 0, 0, 0, 0.165, 0.252, 0.165, true);
  }
  const charge = pivot(cast);
  for (let i = 0; i < 24; i++) {
    const tick = pivot(charge);
    tick.rotation.z = (i * TAU) / 24;
    kit.bar(
      tick,
      [0, 0.9, 0],
      [0, i % 3 ? 0.97 : 1.13, 0],
      0.024,
      tint,
      true,
      "block",
    );
  }
  kit.build();
  let disposed = false;
  return {
    art,
    duration: art === "hammer" || art === "quake" ? 2320 : out ? 1970 : 2110,
    update(u, time, camera) {
      const focus = pulse(u, 0, 0.242, 0.791, 1);
      const wind = pulse(u, 0.055, 0.27, 0.27, 0.425);
      const reach = pulse(u, 0.25, 0.49, 0.52, 0.827);
      const kick = pulse(u, 0.46, 0.51, 0.51, 0.7);
      const dodge = hit ? 0 : pulse(u, 0.297, 0.49, 0.551, 0.806);
      const recoil = out && hit ? kick : 0;
      const surge = out ? 0 : reach;
      const broken = shatter ? rise(u, 0.48, 0.667) : 0;
      const angle = level.offset;
      // Centre even a far-off guard on a crowded floor without shifting its peers.
      const x = start.x * (1 - focus);
      actor.position.set(
        x + (out ? 1.27 * dodge : move.bank * wind + dodge * 1.29),
        (out
          ? 0
          : wind * move.arc +
            surge * (event.kind === "scorpion" ? 0.36 : 0.08)) +
          0.12 * recoil,
        surge * move.z - wind * (out ? 0 : 0.32) - 0.63 * recoil,
      );
      actor.rotation.set(
        surge * 0.096 - recoil * 0.32,
        -dodge * 0.57,
        out ? -0.31 * dodge + recoil * 0.53 : move.bank * (wind - 0.48 * reach),
      );
      actor.userData.thrust = surge - 0.52 * wind * (out ? 0 : 1);
      size(actor, (scale + (1 - scale) * focus) * (1 - broken));
      if (!existing || runner)
        size(level.consoleModel, shatter ? broken : 1 - focus);
      for (const [object, k] of others) size(object, k * (1 - 0.98 * focus));
      charge.rotation.z = time * 1.74;
      size(charge, (0.51 + wind * 0.67) * pulse(u, 0.08, 0.23, 0.278, 0.422));
      weapon.position.x = out ? -0.55 * dodge : 1.59 * dodge;
      attack(u);
      if (shield) {
        size(
          shield,
          pulse(
            u,
            0.055,
            0.27,
            collapse ? 0.47 : 0.68,
            collapse ? 0.55 : 0.885,
          ),
        );
        shield.rotation.y = 0.17 * Math.sin(u * TAU);
        shield.rotation.z = u * 1.24;
      }
      sparks?.(u);
      kit.update(time);
      const direct = !out && hit && !event.blocked && !programTarget;
      const jolt = kick * (direct ? 1 : out && hit ? 0.32 : 0.08);
      const strafe = out ? 0 : -0.34 * dodge;
      const depth = out ? 0.34 * reach : -0.21 * jolt;
      camera.position.set(
        Math.sin(angle) * depth + Math.cos(angle) * strafe,
        1.72 - 0.11 * jolt,
        -Math.cos(angle) * depth + Math.sin(angle) * strafe,
      );
      const yaw = -camera.rotation.y;
      camera.rotation.set(
        camera.rotation.x * (1 - focus) - 0.056 * focus + 0.061 * jolt,
        -yaw - turnDelta(yaw, angle) * focus,
        0.062 * jolt - 0.087 * dodge,
        "YXZ",
      );
      camera.fov += (65 - camera.fov) * focus + 5.8 * jolt;
      return direct ? kick : event.blocked && hit ? -kick : 0;
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      actor.position.copy(start);
      actor.rotation.copy(rotation);
      for (const [object, k] of others) size(object, k);
      actor.userData.thrust = 0;
      size(actor, scale);
      size(level.consoleModel, 1);
      kit.dispose();
    },
  };
}
