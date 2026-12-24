import * as T from "../../../assets/three-net.js";
import { studio, pivot, V, PI } from "./net-sculpt.js";
import { turnDelta } from "./net-spatial.js";

export const radius = 9.6;
const bay = 1.83;
const length = bay * 8;
export const distance = 2 * radius + length;
const smooth = (a, b, x) => {
  const u = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return u * u * (3 - 2 * u);
};

// Rooms each have a canonical local frame. Keep the destination at the origin
// and rotate the previous room until the two portal normals face one another.
export function route(previous, next, fx, view) {
  if (
    !previous?.first ||
    !next.first ||
    !fx ||
    !["move", "slide"].includes(fx.key) ||
    fx.from !== previous.loc ||
    fx.to !== next.loc ||
    fx.to === fx.from
  )
    return null;
  const exit = previous.doors.find((d) => d.id === fx.to);
  const entry = next.doors.find((d) => d.id === fx.from);
  if (!exit || !entry) return null;
  const heading = turnDelta(PI, entry.angle);
  const align = turnDelta(exit.angle, view.yaw);
  const slide = fx.key === "slide";
  const turnIn = 110 + Math.abs(align) * 142;
  const turnOut = Math.abs(heading) * 205;
  const stride = slide ? 2100 : 3790;
  return {
    exit,
    entry,
    heading,
    align,
    view,
    slide,
    turnIn,
    turnOut,
    stride,
    oldNode: previous.display.position,
    oldColor: previous.color,
    rotation: exit.angle - heading,
    origin: V(-Math.sin(heading) * distance, 0, Math.cos(heading) * distance),
    duration: turnIn + stride + turnOut,
  };
}

export function sample(path, ms) {
  const { turnIn, stride, duration, align, heading, view, slide } = path;
  const turn = smooth(0, turnIn + 200, ms);
  const u = Math.max(0, Math.min(1, (ms - turnIn) / stride));
  // Cosine ease at the ends, constant speed through the ribbed middle section.
  const ramp = 0.18,
    cruise = 1 / (1 - ramp);
  const run = (t) =>
    cruise * (t * 0.5 - (ramp * Math.sin((PI * t) / ramp)) / (2 * PI));
  const progress =
    u < ramp
      ? run(u)
      : u > 1 - ramp
        ? 1 - run(1 - u)
        : (u - ramp * 0.5) * cruise;
  const speed = smooth(0, ramp, u) * (1 - smooth(1 - ramp, 1, u));
  const arrive = smooth(turnIn + stride - 680, duration, ms);
  const face = 1 - smooth(0.81, 1, progress);
  const step = progress * PI * (slide ? 7 : 10);
  const sway = slide ? 0 : Math.sin(step) * 0.061 * speed;
  const remaining = distance * (1 - progress);
  const x = -Math.sin(heading) * remaining + Math.cos(heading) * sway;
  const z = Math.cos(heading) * remaining + Math.sin(heading) * sway;
  return {
    x,
    z,
    y: 1.72 + speed * (slide ? -0.31 : 0.033 * Math.sin(2 * step)),
    yaw: heading * (1 - arrive) + align * (1 - turn),
    pitch:
      -0.095 +
      (view.pitch + 0.095) * (1 - turn) +
      0.076 * turn * face -
      0.004 * speed * Math.cos(2 * step),
    roll: slide ? -0.027 * speed : -0.004 * Math.sin(step) * speed,
    zoom: 1 + (view.zoom - 1) * (1 - turn),
    fov: speed * (slide ? 6 : 2.6),
    progress,
    travelled: distance * progress,
    exitOpen: smooth(0.015, 0.205, progress),
    entryOpen:
      smooth(0.38, 0.655, progress) * (1 - smooth(0.79, 0.945, progress)),
    done: ms >= duration,
  };
}

// This is a traversable mesh aligned with the two existing portal frames.
// The running lights are tied to the camera's distance, not an independent timer.
function tunnel(kit, path) {
  const { root, part, bar } = kit;
  root.position.copy(path.origin);
  root.rotation.y = -path.heading;
  const track = pivot(root, 0, 0, -radius);
  const tint = path.exit.color;
  const dim = new T.Color(tint).multiplyScalar(0.22);
  const rail = (a, b, width, c) => bar(track, a, b, width, c, true, "block");
  const steel = 0x172633,
    carbon = 0x0b141d;
  const material = (x, y, z, w, h, d, c) =>
    part(track, "block", c, x, y, z, w, h, d);
  material(0, -0.076, -length * 0.5, 4.14, 0.16, length, carbon);
  material(0, 4.56, -length * 0.5, 4.14, 0.12, length, carbon);
  // Long parallel rails, recessed service panels and split overhead luminaires.
  for (const side of [-1, 1]) {
    const s = side;
    material(s * 2.045, 2.2, -length * 0.5, 0.17, 4.56, length, carbon);
    for (const [x, y, width] of [
      [1.63, 0.036, 0.038],
      [1.82, 0.38, 0.026],
      [1.84, 3.57, 0.026],
      [0.86, 4.22, 0.024],
    ]) {
      rail([x * s, y, 0], [x * s, y, -length], width, dim);
    }
    for (let j = 0; j < 8; j++) {
      const z = -bay * (j + 0.5);
      material(s * 1.95, 1.93, z, 0.065, 2.93, 1.61, steel);
      material(s * 1.895, 1.92, z, 0.048, 2.42, 1.35, carbon);
      material(s * 1.88, 0.21, z, 0.15, 0.27, 1.68, steel);
      material(s * 0.98, 0.012, z, 1.82, 0.018, 1.79, steel);
      rail(
        [s * 1.42, 0.029, z - 0.73],
        [s * 1.42, 0.029, z + 0.73],
        0.025,
        tint,
      );
      rail(
        [s * 0.62, 4.19, z - 0.58],
        [s * 0.62, 4.19, z + 0.58],
        0.061,
        j % 3 ? tint : 0xd9fbff,
      );
      rail([s * 1.83, 2.81, z + 0.42], [s * 1.83, 2.81, z - 0.42], 0.03, tint);
      for (let k = 0; k < 6; k++) {
        const y = 1.24 + k * 0.128;
        rail(
          [s * 1.83, y, z + 0.48],
          [s * 1.83, y, z + 0.16 - 0.42 * Math.abs(Math.sin(k * 17 + j))],
          0.018,
          k === 1 ? tint : dim,
        );
      }
      for (let k = 0; k < 4; k++) {
        const v = z - 0.42 + k * 0.14;
        rail([s * 0.94, 0.034, v], [s * 1.18, 0.034, v], 0.019, dim);
      }
    }
  }
  const gates = [];
  for (let j = 0; j <= 8; j++) {
    const z = -j * bay;
    const band = pivot(track, 0, 0, z);
    for (const s of [-1, 1]) {
      const profile = [
        [1.24, 0.03],
        [1.77, 0.57],
        [1.77, 3.44],
        [1.04, 4.12],
        [0, 4.12],
      ];
      for (let i = 1; i < profile.length; i++) {
        const from = profile[i - 1],
          to = profile[i];
        const point = (v, depth) => [s * v[0], v[1], depth];
        bar(track, point(from, z), point(to, z), 0.142, steel, false, "block");
        rail(point(from, z + 0.078), point(to, z + 0.078), 0.019, dim);
        bar(
          band,
          point(from, 0.088),
          point(to, 0.088),
          0.037,
          tint,
          true,
          "block",
        );
      }
      rail([0, 0.034, z - 0.14], [s * 0.26, 0.034, z + 0.064], 0.026, tint);
    }
    gates.push(band);
  }
  const streaks = [];
  for (let i = 0; i < 38; i++) {
    const s = i % 2 ? 1 : -1;
    const streak = part(
      track,
      "block",
      i % 3 ? dim : tint,
      s * (1.32 + (i % 6) * 0.06),
      0.5 + ((i * 3.47) % 2.87),
      0,
      0.014,
      0.014,
      0.07 + (i % 4) * 0.06,
      true,
    );
    streaks.push(streak);
  }
  return (travelled) => {
    const along = travelled - radius;
    gates.forEach((g, i) => {
      const lit = smooth(-4, -0.5, along - i * bay);
      g.position.z = -i * bay - 0.1 * (1 - lit);
    });
    streaks.forEach((s, i) => {
      s.position.z = -((travelled * 0.54 + i * 2.411) % length);
    });
  };
}

export function passage(scene, path, previousKit) {
  const kit = studio(scene);
  let retired = false;
  const advance = tunnel(kit, path);
  kit.build();
  previousKit.root.rotation.y = path.rotation;
  previousKit.root.position.copy(path.origin);
  return {
    path,
    update(pose, time) {
      path.exit.open(pose.exitOpen);
      path.entry.open(pose.entryOpen);
      advance(pose.travelled);
      // Once past the midpoint the closed entry and fog occlude the old chamber.
      if (pose.progress < 0.58) previousKit.update(time);
      else if (!retired) {
        previousKit.dispose();
        retired = true;
      }
      kit.update(time);
    },
    dispose() {
      path.entry.open(0);
      if (!retired) previousKit.dispose();
      kit.dispose();
    },
  };
}
