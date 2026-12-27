import { updateVisible } from "./instance-updates.js";
import * as T from "../../vendor/three.module.min.js";
import { walkerPose } from "./street-flow.js";
import { trainPoint } from "./arcade.js";
// Insets leave a transparent gutter between separate, mipmapped signs.
export function* plateAtlas(rows) {
  const c = document.createElement("canvas"),
    n = 4,
    lines = Math.max(1, Math.ceil(rows.length / n));
  c.width = n * 512;
  c.height = lines * 128;
  const g = c.getContext("2d", { willReadFrequently: true });
  const uv = [];
  for (const [i, [, , , , , , title, col, sub]] of rows.entries()) {
    if (!(i % 4)) yield;
    const j = i % n,
      k = (i / n) | 0;
    g.save();
    g.translate(j * 512, k * 128);
    const accent = "#" + col.toString(16).padStart(6, "0");
    g.fillStyle = "#091424";
    g.fillRect(0, 0, 512, 128);
    g.fillStyle = accent;
    g.fillRect(9, 8, 7, 111);
    g.fillRect(22, 9, 477, 2);
    for (let b = 0; b < 5; b++) g.fillRect(484 - 8 * b, 97, 5, 14);
    g.font = '900 72px "Segoe UI","Yu Gothic",Arial,sans-serif';
    g.fillText(title, 31, 78, 458);
    g.fillStyle = "#d0ebe7";
    g.font = "bold 25px Consolas, monospace";
    g.fillText(sub, 33, 111, 396);
    g.restore();
    uv.push((j + 0.004) / n, 1 - (k + 0.98) / lines, 0.991 / n, 0.96 / lines);
  }
  const tex = new T.CanvasTexture(c);
  tex.colorSpace = T.SRGBColorSpace;
  tex.anisotropy = 4;
  return { tex, uv };
}

// A single atlas for all thresholds. Reuse 128 glyph cells instead of
// allocating one canvas or draw call per house.
export function* addresses(rows) {
  const c = document.createElement("canvas"),
    g = c.getContext("2d", { willReadFrequently: true });
  c.width = 2048;
  c.height = 1920;
  const names = [
    "KITSUNE",
    "NIGHT RAMEN",
    "HOSHI 9",
    "PINK NOISE",
    "VAULT",
    "ORBITAL",
    "GRADIENT",
    "AXIOM",
    "CIRCUIT",
    "NOODLE BOX",
    "STATIC FM",
    "DISK CITY",
    "EL SOL",
    "BARRIO 24",
    "CAFE ORO",
    "LA ROSA",
    "TURBINE",
    "VOLT",
    "DYNAMO",
    "IRONWORKS",
    "MIRAGE",
    "COAST CLUB",
    "ATLANTIS",
    "TIDELINE",
    "SALVAGE",
    "BLACKWIRE",
    "THE PIT",
    "FIREWALL",
    "FREIGHT",
    "AIR CARGO",
    "TRANSIT",
    "GATE 07",
    "MOTH",
    "RED DUST",
    "PIT STOP",
    "FUEL 24",
  ];
  const colors = [
    "#ff529f",
    "#7adcff",
    "#ff8c43",
    "#ffc353",
    "#ff9954",
    "#47ffd5",
    "#ff5934",
    "#7bcdff",
    "#ffb456",
  ];
  for (const [i, title] of names.entries()) {
    if (!(i % 4)) yield;
    g.save();
    g.translate((i % 4) * 512, 1280 + Math.floor(i / 4) * 70);
    const c = colors[i >> 2];
    g.fillStyle = "#09101b";
    g.fillRect(0, 0, 512, 70);
    g.fillStyle = c;
    g.fillRect(5, 5, 4, 60);
    g.fillRect(18, 6, 476, 2);
    g.fillRect(18, 62, 476, 2);
    g.font = "900 italic 42px Tektur, Arial";
    g.textBaseline = "middle";
    g.fillStyle = c;
    g.shadowColor = c;
    g.shadowBlur = 6;
    g.fillText(title, 21, 35, 333);
    g.shadowBlur = 0;
    g.fillStyle = "#dbeaf3";
    g.font = "bold 17px Consolas, monospace";
    g.fillText(
      [
        "営業中",
        "N C   2 4 H",
        "SERVICE",
        "ABIERTO",
        "SECTOR 06",
        "OCEAN VIEW",
        "REPAIRS",
        "ARRIVALS",
        "OUTPOST",
      ][i >> 2],
      378,
      26,
      113,
    );
    g.fillStyle = c;
    for (let j = 0; j < 20; j++) g.fillRect(378 + j * 5.55, 42, ((i + j * 7) % 4) + 1, 9);
    g.restore();
  }
  for (let i = 0; i < 128; i++) {
    if (!(i % 16)) yield;
    const x = (i % 8) * 192,
      y = (i >> 3) * 80;
    g.fillStyle = "#091424";
    g.fillRect(x, y, 192, 80);
    g.fillStyle = ["#ff9b48", "#49fddd", "#ff6690", "#85bfff"][i % 4];
    g.fillRect(x + 6, y + 5, 7, 70);
    g.fillRect(x + 21, y + 67, 156, 3);
    g.font = "bold 53px Consolas, monospace";
    g.fillText("ABCEFGHK"[i >> 4] + "-" + String(1 + (i % 16)).padStart(2, "0"), x + 23, y + 54, 149);
  }
  const uv = [];
  for (const [, , , , , , i] of rows) {
    if (i < 128)
      uv.push(
        (((i % 8) + 0.009) * 192) / 2048,
        1 - (((i >> 3) + 0.986) * 80) / 1920,
        (0.982 * 192) / 2048,
        (0.972 * 80) / 1920,
      );
    else {
      const j = i - 128;
      uv.push(
        ((j % 4) + 0.003) / 4,
        1 - (1280 + ((j >> 2) + 0.976) * 70) / 1920,
        0.994 / 4,
        (0.95 * 70) / 1920,
      );
    }
  }
  const tex = new T.CanvasTexture(c);
  tex.colorSpace = T.SRGBColorSpace;
  tex.anisotropy = 4;
  return { tex, uv };
}
export function activity(group, geometry, prop, clock, scene, flow, streetClose, contactShade, walking) {
  const dummy = new T.Object3D(),
    color = new T.Color(),
    street = flow.people;
  const assets = [];
  function inst(id, count, mat = prop) {
    const mesh = new T.InstancedMesh(
      ["visitor", "coupe"].includes(id) ? streetClose(id) : geometry(id),
      mat,
      count,
    );
    mesh.setColorAt(0, new T.Color());
    mesh.frustumCulled = false;
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
    group.add(mesh);
    assets.push(mesh);
    return mesh;
  }
  function put(mesh, i, x, y, z, yaw, s, c) {
    dummy.position.set(x, y, z);
    dummy.scale.setScalar(s);
    dummy.rotation.set(0, yaw, 0);
    dummy.updateMatrix();
    mesh.setMatrixAt(i, dummy.matrix);
    mesh.setColorAt(i, color.set(c));
  }
  const train = inst("shuttle", 2);
  // A short articulated stride in local space. The feet alternately plant
  // while the centre of mass follows the lane. Stationary visitors use a separate mesh.
  const pose = {};
  const shadow = contactShade(Math.max(1, street.length));
  shadow.frustumCulled = false;
  shadow.instanceMatrix.setUsage(T.DynamicDrawUsage);
  group.add(shadow);
  const fine = inst("walker", Math.max(1, street.length), walking),
    foot = new T.Matrix4();
  const local = inst("walker", Math.max(1, street.length), walking);
  local.geometry.dispose();
  local.geometry = streetClose("resident");
  fine.geometry.dispose();
  fine.geometry = streetClose("walker");
  const walkers = inst("walker", Math.max(1, street.length), walking);
  for (const person of [fine, local, walkers]) {
    person.geometry.setAttribute(
      "gait",
      new T.InstancedBufferAttribute(new Float32Array(2 * Math.max(1, street.length)), 2).setUsage(
        T.DynamicDrawUsage,
      ),
    );
  }
  const blockade = inst("coupe", Math.max(1, flow.police.length)),
    patrol = inst("visitor", Math.max(1, flow.police.length));
  blockade.count = patrol.count = flow.police.length;
  for (const [i, { car, cop }] of flow.police.entries()) {
    const [x, y, z, k, a, c] = car,
      [u, h, v, m, r, t] = cop;
    put(blockade, i, x, y, z, a, k, c);
    put(patrol, i, u, h, v, r, m, t);
  }
  return {
    walking,
    shadow,
    update(view, radius) {
      const t = clock.value,
        raid = scene.value === 1,
        black = scene.value === 2;
      const near = (x, z) => radius > 0 && (x - view.x) ** 2 + (z - view.z) ** 2 < radius * radius;
      const u = (t + 10) % 24;
      const v = u <= 8 ? 7.04 * (1 - u / 8) ** 2 : u < 16 ? 0 : -7.04 * ((u - 16) / 8) ** 2;
      train.visible = !black && near(22, 11);
      if (train.visible) {
        train.count = 0;
        for (let i of [-1, 1]) {
          let p = v + i * 0.943;
          const s = T.MathUtils.smoothstep(7.91 - Math.abs(p), 0, 1.44);
          if (s < 0.01) continue;
          put(train, train.count++, ...trainPoint(p), s, 0xd7e9ef);
        }
        updateVisible(train, train.count);
      }
      let n = 0,
        j = 0,
        k = 0;
      for (const [i, a] of street.entries()) {
        if (!near(a.x, a.z) || ((raid || black) && i % 3)) continue;
        walkerPose(a, t, pose);
        const close = (pose.x - view.x) ** 2 + (pose.y - view.y) ** 2 + (pose.z - view.z) ** 2 < 27;
        shadow.setMatrixAt(
          n + j + k,
          foot.makeScale(0.196 * a.k, 1, 0.218 * a.k).setPosition(pose.x, pose.y + 0.004, pose.z),
        );
        const resident = close && i % 3 === 1,
          mesh = resident ? local : close ? fine : walkers;
        const idx = resident ? k++ : close ? j++ : n++;
        mesh.geometry.attributes.gait.setXY(idx, pose.phase, pose.strength);
        put(mesh, idx, pose.x, pose.y, pose.z, pose.a, a.k, a.c);
      }
      updateVisible(fine, j, fine.geometry.attributes.gait);
      updateVisible(local, k, local.geometry.attributes.gait);
      updateVisible(walkers, n, walkers.geometry.attributes.gait);
      updateVisible(shadow, n + j + k);
      blockade.visible = patrol.visible = raid && radius > 0;
    },
  };
}
