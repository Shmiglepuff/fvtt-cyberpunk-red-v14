import { updateVisible } from "./instance-updates.js";
import * as T from "../../vendor/three.module.min.js";
import { activity } from "./activity.js";
import { STREET_MESH } from "../data/street-mesh.js";
import { slot } from "./street-art.js";

import { carTime } from "./street-flow.js";

import { CURB } from "../data/curb-mesh.js";
export function streetClose(id) {
  const pos = [],
    norm = [],
    ink = [],
    power = [],
    idx = [];
  for (const [name, [verts, tris]] of Object.entries(CURB[1][id])) {
    const offset = pos.length / 3,
      col = new T.Color("#" + CURB[0][name]);
    const e = ["red", "aqua", "blue", "gold"].includes(name)
      ? 1.48
      : name === "coat"
        ? -2
        : name === "glass"
          ? -4
          : ["chrome", "trim", "iron"].includes(name)
            ? -3
            : -1;
    for (let i = 0; i < verts.length; i += 6) {
      pos.push(verts[i] * 1e-6, verts[i + 1] * 1e-6, verts[i + 2] * 1e-6);
      norm.push(verts[i + 3] / 1023, verts[i + 4] / 1023, verts[i + 5] / 1023);
      ink.push(col.r, col.g, col.b);
      power.push(e);
    }
    for (const j of tris) idx.push(j + offset);
  }
  const g = new T.BufferGeometry();
  for (const [k, ar, size] of [
    ["position", pos, 3],
    ["normal", norm, 3],
    ["tint", ink, 3],
    ["energy", power, 1],
  ])
    g.setAttribute(k, new T.Float32BufferAttribute(ar, size));
  g.setIndex(idx);
  return g;
}

export function contactShade(max) {
  const g = new T.PlaneGeometry(1, 1);
  g.rotateX(-Math.PI * 0.5);
  const mat = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
    vertexShader: `varying vec2 v;void main(){v=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);}`,
    fragmentShader: `varying vec2 v;void main(){float a=dot(v,v);gl_FragColor=vec4(.002,.004,.011,.81*pow(max(0.,1.-a),1.9));}`,
  });
  const m = new T.InstancedMesh(g, mat, max);
  m.renderOrder = 1;
  return m;
}

// Transform original Blender meshes once. Preserve the material slots as
// vertex colours so each street object takes just one draw per instance set.
const paint = {
  darkMetal: 0x182439,
  concrete: 0x8596a7,
  steel: 0xadb8c2,
  leaf: 0x29886c,
  rust: 0x9d462d,
  obsidian: 0x16385f,
  red: 0xff1a0d,
  aqua: 0xc9f8ff,
  blue: 0x4ab6ff,
  gold: 0xff9f33,
};
export function propGeometry(model) {
  const pos = [],
    rgb = [],
    energy = [];
  for (const [name, [v, idx]] of Object.entries(STREET_MESH[model])) {
    const col = new T.Color(paint[name]);
    for (const i of idx) {
      pos.push(v[3 * i] * 0.0001, v[3 * i + 1] * 0.0001, v[3 * i + 2] * 0.0001);
      rgb.push(col.r, col.g, col.b);
      energy.push(["red", "aqua", "gold", "blue"].includes(name) ? 1 : 0);
    }
  }
  const g = new T.BufferGeometry();
  g.setAttribute("position", new T.Float32BufferAttribute(pos, 3));
  g.setAttribute("tint", new T.Float32BufferAttribute(rgb, 3));
  g.setAttribute("energy", new T.Float32BufferAttribute(energy, 1));
  g.computeVertexNormals();
  return g;
}

// Extrude one closed side profile. No back-to-back boxes at the risers.
// Vertical offsets are local to the stair base, so the same mesh can be
// placed on a raised landing or inset into the terrain.
export function flightGeometry({ base, top, w, span, n, solid }) {
  const points = [],
    uv = [],
    rise = top - base,
    tread = span / n,
    step = rise / n;
  // Triangulate each tread bay directly. Ear clipping the long zig-zag
  // sometimes creates zero-area triangles on the two sides after Float32 rounding.
  function point(s, [z, y]) {
    points.push((s * w) / 2, y, z);
    uv.push(z / span, y / rise);
  }
  function skin(a, b) {
    point(-1, a);
    point(-1, b);
    point(1, b);
    point(-1, a);
    point(1, b);
    point(1, a);
  }
  function sides(a, b, c) {
    point(1, a);
    point(1, b);
    point(1, c);
    point(-1, a);
    point(-1, c);
    point(-1, b);
  }
  const bottom = (i) => [i * tread, solid ? -0.023 : (rise - 0.096) * (1 - i / n) - (0.023 * i) / n];
  for (let i = 0; i < n; i++) {
    const a = [i * tread, rise - i * step],
      b = [(i + 1) * tread, a[1]],
      d = bottom(i + 1),
      e = bottom(i);
    const c = i === n - 1 ? d : [d[0], rise - (i + 1) * step];
    skin(a, b);
    skin(b, c);
    skin(d, e);
    if (!i) skin(e, a);
    sides(a, b, c);
    if (c !== d) sides(a, c, d);
    sides(a, d, e);
  }
  const g = new T.BufferGeometry();
  g.setAttribute("position", new T.Float32BufferAttribute(points, 3));
  g.setAttribute("uv", new T.Float32BufferAttribute(uv, 2));
  g.computeVertexNormals();
  return g;
}

export function* streetMeshes(roads, layout, { sidewalks, flow }, { plan, relief }, kit) {
  const group = new T.Group(),
    tiles = [],
    dummy = new T.Object3D();
  const { clock, scene, screen, panel, prop, board, plaque, tags, numbers, walking, vehicle, lightMat } = kit;
  group.name = "Street lighting and façades";
  const geo = new T.PlaneGeometry(),
    mesh = new T.InstancedMesh(geo, screen, layout.signs.length);
  const uv = [],
    powers = [];
  function place(mesh, i, x, y, z, w, h, d, a, pitch = 0, roll = 0) {
    dummy.position.set(x, y, z);
    dummy.scale.set(w, h, d);
    dummy.rotation.set(pitch, a, roll, "YXZ");
    dummy.updateMatrix();
    mesh.setMatrixAt(i, dummy.matrix);
  }
  layout.signs.forEach(([x, y, z, w, h, a, index, power], i) => {
    place(mesh, i, x, y, z, w, h, 1, a);
    uv.push(...slot(index));
    powers.push(power);
  });
  geo.setAttribute("tile", new T.InstancedBufferAttribute(new Float32Array(uv), 4));
  geo.setAttribute("power", new T.InstancedBufferAttribute(new Float32Array(powers), 1));
  group.add(mesh);
  yield;
  const boards = new T.InstancedMesh(new T.PlaneGeometry(), plaque, layout.plates.length);
  layout.plates.forEach(([x, y, z, w, h, a], i) => place(boards, i, x, y, z, w, h, 1, a));
  boards.geometry.setAttribute("tile", new T.InstancedBufferAttribute(new Float32Array(board.uv), 4));
  boards.geometry.setAttribute(
    "power",
    new T.InstancedBufferAttribute(new Float32Array(boards.count).fill(1.05), 1),
  );
  group.add(boards);
  yield;
  const tagsMesh = new T.InstancedMesh(new T.PlaneGeometry(), numbers, layout.addresses.length);
  layout.addresses.forEach(([x, y, z, w, h, a], i) => place(tagsMesh, i, x, y, z, w, h, 1, a));
  tagsMesh.geometry.setAttribute("tile", new T.InstancedBufferAttribute(new Float32Array(tags.uv), 4));
  tagsMesh.geometry.setAttribute(
    "power",
    new T.InstancedBufferAttribute(new Float32Array(tagsMesh.count).fill(0.93), 1),
  );
  group.add(tagsMesh);
  yield;
  const bins = new Map(),
    cell = 9;
  let processed = 0;
  for (const p of layout.details) {
    if ((++processed & 4095) === 0) yield;
    const x = Math.floor(p[0] / cell),
      z = Math.floor(p[2] / cell),
      key = x * 128 + z;
    if (!bins.has(key)) bins.set(key, { x: (x + 0.5) * cell, z: (z + 0.5) * cell, entries: [] });
    bins.get(key).entries.push(p);
  }
  const col = new T.Color();
  for (const { x, z, entries } of bins.values()) {
    yield;
    const geom = new T.BoxGeometry(),
      blocks = new T.InstancedMesh(geom, panel, entries.length);
    const energy = new Float32Array(entries.length);
    entries.forEach(([a, b, c, w, h, d, r, color, light, pitch, roll], i) => {
      place(blocks, i, a, b, c, w, h, d, r, pitch, roll);
      blocks.setColorAt(i, col.set(color));
      energy[i] = light;
    });
    geom.setAttribute("energy", new T.InstancedBufferAttribute(energy, 1));
    blocks.userData.maxRange = 20;
    group.add(blocks);
    // The visibility pass prepares the bounds before attaching the group.
    const priority = entries.length > 280 ? 5 : 0;
    tiles.push({ x, z, mesh: blocks, range: 29 + priority + Math.abs(Math.sin(x * 11 + z) * 11) });
  }
  for (const flight of layout.flights) {
    yield;
    const { x, z, base, angle, color } = flight,
      geom = flightGeometry(flight);
    const stairs = new T.InstancedMesh(geom, panel, 1);
    place(stairs, 0, x, base, z, 1, 1, 1, angle);
    stairs.setColorAt(0, col.set(color));
    geom.setAttribute("energy", new T.InstancedBufferAttribute(new Float32Array(1), 1));
    group.add(stairs);
    tiles.push({ x, z, mesh: stairs, range: 43 });
  }
  const units = [],
    contacts = [];
  for (const [id, list] of [
    ["cooler", layout.vents],
    ["kiosk", layout.kiosks],
    ["visitor", layout.visitors.filter((_, i) => i % 3 === 1)],
    ["resident", layout.visitors.filter((_, i) => i % 3 !== 1)],
    ["walker", layout.walkers],
    ...Object.entries(layout.props),
  ]) {
    if (!list.length) continue;
    yield;
    const dims = {
      resident: [0.21, 0.17],
      bollard: [0.13, 0.14],
      bistro: [0.61, 0.39],
      walker: [0.235, 0.174],
      visitor: [0.211, 0.175],
      coupe: [0.354, 0.619],
      bike: [0.26, 0.511],
      cart: [1, 0.8],
      kiosk: [0.5, 0.51],
    }[id];
    if (dims)
      for (const [x, y, z, s, a] of list) contacts.push([x, y + 0.004, z, dims[0] * s, 1, dims[1] * s, a]);
    for (const high of ["foliage", "counter", "bollard"].includes(id)
      ? [true]
      : CURB[1][id]
        ? [true, false]
        : [false]) {
      const props = new T.InstancedMesh(
        high ? streetClose(id) : propGeometry(id === "resident" ? "visitor" : id),
        prop,
        list.length,
      );
      if (CURB[1][id]) props.userData.nearModel = high;
      props.userData.maxRange = ["palm", "kiosk", "coupe", "bistro"].includes(id)
        ? 25
        : ["foliage", "bollard", "cooler"].includes(id)
          ? 12
          : 17;
      props.name = id + (high ? " close" : " distant");
      list.forEach(([x, y, z, s, a, c = 0xffffff], i) => {
        place(props, i, x, y, z, s, s, s, a);
        props.setColorAt(i, col.set(c));
      });
      group.add(props);
      units.push(props);
    }
  }
  const shade = contactShade(contacts.length);
  contacts.forEach((v, i) => place(shade, i, ...v));
  shade.userData.maxRange = 11;
  group.add(shade);
  units.push(shade);
  yield;
  const moving = activity(group, propGeometry, prop, clock, scene, flow, streetClose, contactShade, walking);
  yield;
  const traffic = buildTraffic(flow.cars, prop, vehicle, lightMat);
  group.add(traffic.group);
  const counts = {
    signs: mesh.count,
    signsLocal: boards.count,
    props: Object.fromEntries(Object.entries(layout.props).map(([id, list]) => [id, list.length])),
    boxes: layout.details.length,
    lamps: roads.lights.length,
    vents: layout.vents.length,
    kiosks: layout.kiosks.length,
    people: layout.walkers.length + layout.visitors.length,
    sidewalks,
    vehicles: traffic.count,
    pedestrians: flow.people.length,
    police: flow.police.length,
    flow: flow.counts,
    doors: layout.addresses.filter((a) => a[6] < 128).length,
    fascias: layout.addresses.filter((a) => a[6] >= 128).length,
  };
  return {
    group,

    counts,
    flights: layout.flights,
    glows: layout.glows,
    relief,
    plan,
    applyDistrictPalette() {},
    update(engine, now) {
      const camera = engine.camera.position;
      const dist = engine.cameraRig.currentDistance;
      group.visible = engine.mode === "night" || engine.mode === "agent";
      if (!group.visible) return false;
      const night = engine.mode === "night",
        budget = engine.economy;
      const live = night && dist < 33 && !budget && engine._diorama && !engine._reduced?.matches;
      if (live) clock.value = now;
      scene.value = night ? (engine.mood ?? 0) : 0;
      prop.uniforms.uPower.value = panel.uniforms.uPower.value = engine._power ?? 1;
      const radius = budget ? 12 : 19;
      for (const t of tiles) {
        const pad = t.mesh.visible ? 1.45 : 0;
        const r = radius + cell * 0.71 + pad;
        t.mesh.visible =
          dist < (budget ? 22 : t.range) + pad && (t.x - camera.x) ** 2 + (t.z - camera.z) ** 2 < r * r;
      }
      tagsMesh.visible = dist < (budget ? 9 : 17);
      boards.visible = dist < (budget ? 19 : 36);
      for (const u of units) u.visible = dist < (budget ? 17 : 31);
      moving.update(camera, dist < (budget ? 19 : 30) ? radius : 0);
      mesh.visible = dist < 64;
      traffic.group.visible = night && engine._diorama && dist < (budget ? 18 : 48);
      if (traffic.group.visible) traffic.update(clock.value, engine.camera, budget);
      return live;
    },
    dispose() {
      group.traverse((o) => {
        if (o.isInstancedMesh) {
          o.geometry.dispose();
          o.dispose();
        }
      });
      for (const r of [shade.material, moving.shadow.material, traffic.shade.material]) r.dispose();
      kit.dispose();
    },
  };
}

// Follow the actual sampled cross sections, including raised curves and grades.
export function lanePosition(deck, t, side, offset, o) {
  const f = (t - Math.floor(t)) * (deck.length - 1),
    k = Math.floor(f),
    p = deck[k],
    q = deck[k + 1],
    u = f - k;
  const X = q.x - p.x - side * (q.nx - p.nx) * offset,
    Z = q.z - p.z - side * (q.nz - p.nz) * offset,
    grade = q.y - p.y;
  const x = p.x + u * X - side * p.nx * offset;
  const z = p.z + u * Z - side * p.nz * offset;
  o.position.set(x, p.y + grade * u + 0.013, z);
  o.rotation.set(Math.atan2(grade * side, Math.hypot(X, Z)), Math.atan2(-side * X, -side * Z), 0, "YXZ");
  return o;
}
function buildTraffic(cars, mat, vehicle, lightMat) {
  const group = new T.Group();
  const close = new T.InstancedMesh(streetClose("coupe"), mat, cars.length);
  const bodies = new T.InstancedMesh(propGeometry("coupe"), mat, cars.length);
  for (const mesh of [bodies, close]) {
    mesh.material = vehicle;
    mesh.geometry.setAttribute(
      "coverage",
      new T.InstancedBufferAttribute(new Float32Array(cars.length), 1).setUsage(T.DynamicDrawUsage),
    );
  }
  const shade = contactShade(cars.length);
  shade.frustumCulled = false;
  shade.instanceMatrix.setUsage(T.DynamicDrawUsage);
  group.add(shade);
  const plane = new T.PlaneGeometry(1, 1);
  plane.rotateX(-Math.PI / 2);
  const lamps = new T.InstancedMesh(plane, lightMat, cars.length * 2);
  for (const m of [bodies, close, lamps]) {
    m.setColorAt(0, new T.Color());
    m.frustumCulled = false;
    m.instanceMatrix.setUsage(T.DynamicDrawUsage);
    group.add(m);
  }
  const clip = new T.Frustum(),
    vp = new T.Matrix4(),
    bounds = new T.Sphere(new T.Vector3(), 0.77);
  const dummy = new T.Object3D(),
    color = new T.Color(),
    local = new T.Matrix4(),
    result = new T.Matrix4();
  return {
    group,
    lightMat,
    vehicle,
    shade,
    count: cars.length,
    update(now, view, budget) {
      // Cull with some extra space for the projected pool of light.
      view.updateMatrixWorld();
      clip.setFromProjectionMatrix(vp.multiplyMatrices(view.projectionMatrix, view.matrixWorldInverse));
      const camera = view.position;
      let i = 0,
        fine = 0,
        far = 0;
      for (const c of cars) {
        const t = carTime(c, now);
        const place = c.first + c.span * t;
        const section = c.deck[Math.floor((place - Math.floor(place)) * (c.deck.length - 1))];
        if ((section.x - camera.x) ** 2 + (section.z - camera.z) ** 2 > (budget ? 14 : 26) ** 2) continue;
        lanePosition(c.deck, place, c.side, c.offset, dummy);
        if ((dummy.position.x - camera.x) ** 2 + (dummy.position.z - camera.z) ** 2 > (budget ? 13 : 24) ** 2)
          continue;
        bounds.center.copy(dummy.position);
        bounds.center.y *= group.parent.scale.y;
        if (!clip.intersectsSphere(bounds)) continue;
        const fade = c.loop ? 1 : T.MathUtils.smoothstep(Math.min(t, 1 - t) * c.length, 0, 0.423);
        if (fade < 0.03) continue;
        dummy.position.y -= 0.0105;
        dummy.updateMatrix();
        const near = bounds.center.distanceToSquared(camera) < (budget ? 7 : 21);
        const dst = near ? close : bodies,
          j0 = near ? fine++ : far++;
        dst.geometry.attributes.coverage.setX(j0, fade);
        if (near) {
          local.makeScale(0.346 * fade, 1, 0.566 * fade);
          local.setPosition(0, 0.002, 0);
          shade.setMatrixAt(j0, result.multiplyMatrices(dummy.matrix, local));
        }
        dst.setMatrixAt(j0, dummy.matrix);
        dst.setColorAt(j0, color.set(c.color));
        for (let j = 0; j < 2; j++) {
          local.makeScale(j ? 0.171 : 0.256, 1, j ? 0.21 : 0.618);
          local.setPosition(0, 0.015, j ? 0.219 : -0.363);
          lamps.setMatrixAt(2 * i + j, result.multiplyMatrices(dummy.matrix, local));
          lamps.setColorAt(2 * i + j, color.set(j ? 0xff1f01 : 0xb6edff).multiplyScalar(fade));
        }
        i++;
      }
      updateVisible(shade, fine);
      updateVisible(bodies, far, bodies.geometry.attributes.coverage);
      updateVisible(close, fine, close.geometry.attributes.coverage);
      updateVisible(lamps, i * 2);
    },
  };
}
