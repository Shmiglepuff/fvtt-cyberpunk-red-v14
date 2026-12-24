import * as T from "../../../assets/three-net.js";

export const V = (...v) => new T.Vector3(...v);
export const PI = Math.PI,
  TAU = PI * 2;
const up = V(0, 1, 0);
export function pivot(parent, x = 0, y = 0, z = 0) {
  const node = new T.Group();
  node.position.set(x, y, z);
  node.userData.hostile = parent.userData.hostile;
  parent.add(node);
  return node;
}
// Instanced holographic panels and the data crystal share one clock.
function hologram(seconds) {
  return new T.ShaderMaterial({
    uniforms: { seconds },
    transparent: true,
    depthWrite: false,
    side: T.DoubleSide,
    blending: T.AdditiveBlending,
    forceSinglePass: true,
    vertexShader: `
    varying vec2 st;
    varying vec3 tint, nView, eye;
    void main(){
      st=uv;tint=instanceColor;
      vec4 mv=modelViewMatrix*instanceMatrix*vec4(position,1.);
      nView=normalMatrix*mat3(instanceMatrix)*normal;
      eye=-mv.xyz;
      gl_Position=projectionMatrix*mv;
    }`,
    fragmentShader: `
    uniform float seconds;
    varying vec2 st;
    varying vec3 tint,nView,eye;
    float hash(float x){return fract(sin(x*71.36)*4323.07);}
    void main(){
      float rim=pow(1.-abs(dot(normalize(nView),normalize(eye))),2.1);
      float y=st.y;
      float sweep=fract(y-seconds*.21);
      float scan=exp(-sweep*24.)+.09*step(.81,fract(y*94.));
      float u=st.x*47.;
      float id=floor(u);
      float t=fract(y*.92-seconds*(.12+.32*hash(id))+hash(id+7.));
      float stream=smoothstep(.69,1.,t)*step(.36,hash(id+25.));
      stream*=step(.72,fract(u))*step(.25,fract(t*62.));
      float field=.027+rim*.42+.16*scan+.55*stream;
      float haze=exp(-.005*dot(eye,eye));
      gl_FragColor=vec4(tint,field*haze);
    }`,
  });
}
function responsive(material, seconds, emissive) {
  material.onBeforeCompile = (shader) => {
    shader.uniforms.seconds = seconds;
    shader.vertexShader =
      "attribute float guard; uniform float seconds; varying float threat;\n" +
      shader.vertexShader.replace(
        "#include <project_vertex>",
        `
    #include <project_vertex>
    threat=guard;
    if(guard>.5){
      float frame=floor(seconds*19.);
      float stripe=floor(gl_Position.y/max(.01,gl_Position.w)*46.);
      float noise=fract(sin(stripe*93.7+frame*4.3)*2341.23);
      float glitch=step(3.43,mod(seconds,3.8))*step(.69,noise);
      gl_Position.x+=glitch*(noise-.82)*.145*gl_Position.w;
    }`,
      );
    shader.fragmentShader =
      "varying float threat;uniform float seconds;\n" +
      shader.fragmentShader.replace(
        "#include <opaque_fragment>",
        `
    float pulse=.5+.5*sin(seconds*3.35);
    ${
      emissive
        ? `outgoingLight*=mix(1.,.72+.65*pulse,threat);`
        : `
      float rim=pow(1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.),3.);
      outgoingLight+=rim*mix(vec3(.015,.033,.044),vec3(.69,.007,.023)*(.52+.48*pulse),threat);
      outgoingLight+=threat*diffuseColor.rgb*(.18+.26*pulse);
    `
    }
    #include <opaque_fragment>
    ${emissive ? "gl_FragColor.a=0.;" : ""}
  `,
      );
  };
}
// Articulated parts are transformed by their bones, then submitted in batches.
// Lights and solid faces share immutable primitive geometry across the arena.
export function studio(scene) {
  const root = new T.Group(),
    parts = new Map(),
    motions = [];
  const shapes = {
    veil: new T.PlaneGeometry(),
    crystal: new T.OctahedronGeometry(1),
    block: new T.BoxGeometry(),
    plate: new T.RoundedBoxGeometry(1, 1, 1, 2, 0.19),
    gem: new T.IcosahedronGeometry(0.545, 2),
    oval: new T.SphereGeometry(0.535, 20, 14),
    tip: new T.CylinderGeometry(0.009, 0.53, 1, 16),
    rod: new T.CylinderGeometry(0.47, 0.52, 1, 16),
    disk: new T.CylinderGeometry(0.5, 0.52, 1, 64),
    ring: new T.TorusGeometry(1, 0.007, 6, 96),
    triangular: new T.OctahedronGeometry(0.65),
  };
  const seconds = { value: 0 },
    glass = hologram(seconds);
  const solid = new T.MeshPhongMaterial({ shininess: 16, specular: 0x101419 });
  const neon = new T.MeshBasicMaterial();
  responsive(solid, seconds, false);
  responsive(neon, seconds, true);
  const meshes = [];
  function part(p, key, color, x, y, z, w, h, d, lit = false) {
    const b = pivot(p, x, y, z);
    b.scale.set(w, h, d);
    const shape =
      key === "block" && !lit && Math.max(w, h, d) < 1.9 ? "plate" : key;
    const channel = shape + (lit ? "L" : "S");
    if (!parts.has(channel))
      parts.set(channel, {
        shape: shapes[shape],
        mat: ["veil", "crystal"].includes(key) ? glass : lit ? neon : solid,
        list: [],
      });
    parts.get(channel).list.push([b, new T.Color(color)]);
    return b;
  }
  function bar(p, a, b, r, color, lit = false, shape = "rod") {
    const v = V(...a),
      end = V(...b),
      mid = v.clone().lerp(end, 0.5),
      l = v.distanceTo(end);
    const m = part(p, shape, color, mid.x, mid.y, mid.z, r, l, r, lit);
    m.quaternion.setFromUnitVectors(up, end.sub(v).normalize());
    return m;
  }
  const spike = (p, a, b, r, c, lit = false) => bar(p, a, b, r, c, lit, "tip");
  function ring(p, r, y, c, width = 1) {
    const m = part(p, "ring", c, 0, y, 0, r, r, width * r, true);
    m.rotation.x = PI / 2;
    return m;
  }
  function build() {
    for (const { shape, mat, list } of parts.values()) {
      // Each batch owns its per-instance membership, even for shared shapes.
      const geometry = shape.clone();
      geometry.setAttribute(
        "guard",
        new T.InstancedBufferAttribute(
          new Float32Array(list.map(([b]) => (b.userData.hostile ? 1 : 0))),
          1,
        ),
      );
      const batch = new T.InstancedMesh(geometry, mat, list.length);
      batch.frustumCulled = false;
      batch.instanceMatrix.setUsage(T.DynamicDrawUsage);
      list.forEach(([, c], i) => batch.setColorAt(i, c));
      meshes.push({ batch, list });
      scene.add(batch);
    }
  }
  function update(time) {
    seconds.value = time;
    for (const motion of motions) motion(time);
    root.updateMatrixWorld();
    for (const { batch, list } of meshes) {
      for (let i = 0; i < list.length; i++)
        batch.setMatrixAt(i, list[i][0].matrixWorld);
      batch.instanceMatrix.needsUpdate = true;
    }
  }
  function dispose() {
    for (const { batch } of meshes) {
      scene.remove(batch);
      batch.geometry.dispose();
      batch.dispose();
    }
    Object.values(shapes).forEach((g) => g.dispose());
    solid.dispose();
    neon.dispose();
    glass.dispose();
  }
  return {
    root,
    part,
    bar,
    spike,
    ring,
    build,
    update,
    dispose,
    animate: (fn) => motions.push(fn),
  };
}
const night = 0x090d11,
  armor = 0x1b242a,
  steel = 0x384750,
  white = 0xeaffff;
const sides = [-1, 1];
export function runner(kit, parent, light) {
  const { part, bar, animate } = kit;
  const body = pivot(parent);
  part(body, "oval", night, 0, 1.14, 0, 0.62, 0.65, 0.36);
  part(body, "gem", armor, 0, 1.22, 0.075, 0.59, 0.46, 0.36);
  part(body, "block", night, 0, 1.16, -0.19, 0.4, 0.52, 0.2);
  part(body, "rod", night, 0, 1.52, 0, 0.19, 0.28, 0.19);
  const helm = pivot(body, 0, 1.7, -0.02);
  part(helm, "oval", armor, 0, 0.02, 0, 0.435, 0.46, 0.43);
  part(helm, "gem", night, 0, -0.045, 0.1, 0.36, 0.33, 0.32);
  part(helm, "block", light, 0, 0.012, 0.245, 0.31, 0.057, 0.05, true);
  part(helm, "block", light, 0, -0.02, -0.212, 0.18, 0.036, 0.03, true);
  part(body, "rod", night, 0, 0.88, 0, 0.46, 0.21, 0.33);
  for (const s of sides) {
    bar(body, [0, 1.09, 0.255], [s * 0.21, 1.32, 0.194], 0.042, light, true);
    part(helm, "block", steel, s * 0.191, 0.02, 0.03, 0.075, 0.18, 0.14);
    bar(body, [s * 0.14, 0.91, 0], [s * 0.21, 0.48, s * 0.14], 0.217, armor);
    bar(
      body,
      [s * 0.21, 0.48, s * 0.14],
      [s * 0.24, 0.12, 0.17 * s - 0.07],
      0.158,
      night,
    );
    part(body, "block", armor, s * 0.24, 0.074, 0.17 * s, 0.194, 0.14, 0.32);
    part(
      body,
      "gem",
      steel,
      s * 0.21,
      0.49,
      0.14 * s + 0.06,
      0.167,
      0.172,
      0.12,
    );
    bar(
      body,
      [s * 0.225, 0.39, s * 0.14 + 0.075],
      [s * 0.23, 0.17, s * 0.14 + 0.035],
      0.023,
      light,
      true,
    );
    const coat = part(
      body,
      "block",
      armor,
      s * 0.195,
      0.705,
      -0.195,
      0.191,
      0.48,
      0.06,
    );
    coat.rotation.x = 0.39;
    coat.rotation.z = s * 0.28;
    bar(
      body,
      [s * 0.15, 1.36, -0.28],
      [s * 0.15, 0.99, -0.28],
      0.036,
      light,
      true,
    );
  }
  animate((t) => {
    helm.rotation.y = 0.27 * Math.sin(t * 0.81);
    helm.rotation.x = 0.12 + 0.08 * Math.sin(t * 1.4);
  });

  for (const s of sides) {
    const arm = pivot(body, s * 0.3, 1.33, 0);
    part(arm, "gem", steel, 0, 0, 0, 0.245, 0.235, 0.31);
    bar(arm, [0, 0, 0], [s * 0.09, -0.32, -0.06], 0.14, night);
    bar(arm, [s * 0.09, -0.32, -0.06], [s * 0.08, -0.53, 0.21], 0.162, armor);
    bar(
      arm,
      [s * 0.09, -0.31, 0.04],
      [s * 0.08, -0.47, 0.24],
      0.028,
      light,
      true,
    );
    animate((t) => {
      arm.rotation.x = Math.sin(t * 1.7 + s) * 0.12;
    });
    const hand = pivot(arm, s * 0.08, -0.55, 0.2);
    hand.rotation.x = -1.05;
    hand.scale.setScalar(0.85);
    part(hand, "oval", night, 0, 0, -0.064, 0.155, 0.095, 0.193);
    part(hand, "gem", armor, 0, 0.034, -0.068, 0.14, 0.046, 0.137);
    for (let f = 0; f < 4; f++) {
      const x = (f - 1.5) * 0.032 * s;
      const finger = pivot(hand, x, 0.004, -0.125 + Math.abs(f - 1) * 0.01);
      finger.rotation.y = -s * (f - 1.35) * 0.12;
      const len = [0.063, 0.071, 0.061, 0.048][f];
      bar(finger, [0, 0, 0], [0, 0.01, -len], 0.03, steel);
      part(finger, "oval", armor, 0, 0.003, 0, 0.034, 0.041, 0.045);
      part(finger, "oval", armor, 0, 0.01, -len, 0.031, 0.034, 0.033);
      part(finger, "oval", steel, 0, -0.019, -len * 1.77, 0.028, 0.029, 0.03);
      part(finger, "block", light, 0, 0.017, -0.015, 0.012, 0.003, 0.006, true);
      bar(finger, [0, 0.01, -len], [0, -0.019, -len * 1.77], 0.029, night);
      bar(
        finger,
        [0, -0.019, -len * 1.77],
        [0, -0.048, -len * 2.03],
        0.026,
        armor,
      );
      animate((t) => {
        finger.rotation.x = -0.62 + 0.1 * Math.sin(t * 2 + f * 0.42 + s);
      });
    }
    bar(
      hand,
      [-s * 0.044, -0.008, -0.021],
      [-s * 0.088, -0.028, -0.076],
      0.044,
      armor,
    );
    bar(
      hand,
      [-s * 0.088, -0.028, -0.076],
      [-s * 0.09, -0.038, -0.121],
      0.033,
      steel,
    );
  }
  return body;
}
export const crimson = 0xff1e42;
export function beast(kit, parent, kind, phase = 0) {
  const { part, bar, spike, animate, ring } = kit;
  parent.userData.hostile = true;
  const thrust = () => parent.userData.thrust || 0;
  const hot = crimson;
  const mid = new T.Color(hot).multiplyScalar(0.26);
  const dark = new T.Color(hot).multiplyScalar(0.036);
  const body = pivot(parent);
  const jewel = (p, c, x, y, z, w, h, d, l = false) =>
    part(
      p,
      kind === "raven" && !l ? "triangular" : "gem",
      c,
      x,
      y,
      z,
      w,
      h,
      d,
      l,
    );
  const glow = (p, x, y, z, w, h, d) => jewel(p, hot, x, y, z, w, h, d, true);
  const motion = (fn) => animate((t) => fn(t + phase));
  // Shards drift independently from the articulated skeleton.
  const swarm = pivot(parent, 0, 1.27, -0.23);
  for (let i = 0; i < 18; i++) {
    const a = (TAU * i) / 18;
    const r = 1.02 + 0.42 * Math.abs(Math.sin(i * 1.72));
    const shard = part(
      swarm,
      "triangular",
      i % 3 ? mid : hot,
      0,
      0,
      0,
      0.04 + (i % 4) * 0.026,
      0.16 + (i % 5) * 0.08,
      0.046,
      i % 3 === 0,
    );
    motion((t) => {
      const angle = a + 0.11 * t,
        radius = r + 0.11 * Math.cos(t * 2.7 + a);
      shard.position.set(
        radius * Math.cos(angle),
        radius * 0.78 * Math.sin(angle),
        0.48 * Math.sin(a * 7 + t * 0.7),
      );
      shard.rotation.set(t * 0.57 + a, t * 0.9, angle - 0.95);
    });
  }
  function head(p, size, y, z, animal = false) {
    const h = pivot(p, 0, y, z);
    h.scale.setScalar(size);
    jewel(h, mid, 0, 0, 0, 0.84, 0.72, 0.75);
    jewel(h, dark, 0, -0.05, 0.17, 0.79, 0.51, 0.63);
    for (const s of sides) {
      const visor = jewel(
        h,
        night,
        s * 0.169,
        0.003,
        0.366,
        0.463,
        0.177,
        0.155,
      );
      visor.rotation.z = s * 0.31;
      for (let j = 0; j < 3; j++)
        spike(
          h,
          [s * 0.295, 0.112 - j * 0.088, 0.13],
          [s * (0.53 - j * 0.031), 0.26 - j * 0.179, -0.33],
          0.14,
          j === 0 ? hot : mid,
        );
    }
    for (const s of sides) {
      const eye = jewel(
        h,
        white,
        s * 0.18,
        0.015,
        0.43,
        0.21,
        0.068,
        0.071,
        true,
      );
      eye.rotation.z = s * 0.32;
      bar(
        h,
        [s * 0.045, 0.05, 0.444],
        [s * 0.345, 0.155, 0.27],
        0.056,
        hot,
        true,
      );
      spike(h, [s * 0.28, -0.05, 0.08], [s * 0.42, -0.33, 0.16], 0.21, mid);
      if (animal)
        spike(h, [s * 0.255, 0.18, 0.01], [s * 0.42, 0.65, -0.18], 0.27, mid);
    }
    motion((t) => {
      h.rotation.y = 0.18 * Math.sin(t * 1.12);
      h.rotation.x = 0.058 * Math.cos(t * 2.4);
    });
    return h;
  }
  // A fan of swept, interleaved vanes with independent shoulder and wrist beats.
  function ravenWings(p) {
    for (const s of sides) {
      const shoulder = pivot(p, s * 0.19, 0.12, 0);
      const wrist = pivot(shoulder, s * 0.71, 0.45, -0.04);
      bar(
        shoulder,
        [0, 0, 0],
        [s * 0.78, 0.52, -0.04],
        0.32,
        dark,
        false,
        "triangular",
      );
      bar(
        shoulder,
        [s * 0.03, 0.08, 0.063],
        [s * 0.72, 0.56, 0.09],
        0.029,
        hot,
        true,
        "block",
      );
      for (let j = 0; j < 11; j++) {
        const f = j / 10;
        const a = [s * (0.12 - 0.69 * f), 0.05 - 0.39 * f, 0.055 * f];
        const b = [s * (1.16 - 1.42 * f), 0.49 - 1.42 * f, -0.21 - 0.48 * f];
        const vane = bar(
          wrist,
          a,
          b,
          j % 2 ? 0.212 : 0.28,
          j % 2 ? dark : mid,
          false,
          "triangular",
        );
        vane.scale.z *= 0.54;
        bar(
          wrist,
          [a[0], a[1], a[2] + 0.074],
          [b[0], b[1], b[2] + 0.022],
          j % 3 ? 0.014 : 0.031,
          hot,
          true,
          "block",
        );
        if (!(j % 2))
          bar(
            wrist,
            [a[0], a[1] - 0.12, a[2]],
            [b[0] + s * 0.08, b[1] - 0.11, b[2]],
            0.115,
            night,
            false,
            "triangular",
          );
      }
      motion((t) => {
        const f = t * 2.35;
        shoulder.rotation.z = s * (0.11 + 0.19 * Math.sin(f) + 0.62 * thrust());
        wrist.rotation.z = s * (-0.23 + 0.29 * Math.sin(f - 0.75));
        wrist.rotation.y = s * (0.11 + 0.19 * Math.cos(f) + 0.81 * thrust());
      });
    }
  }
  function wings(p) {
    for (const s of sides) {
      const hinge = pivot(p, s * 0.23, 0.18, 0);
      bar(hinge, [0, 0, 0], [s * 0.82, 0.51, -0.14], 0.17, mid);
      bar(hinge, [0, 0.04, 0.05], [s * 0.78, 0.55, -0.11], 0.042, hot, true);
      const elbow = pivot(hinge, s * 0.77, 0.47, -0.12);
      spike(elbow, [0, 0, 0], [s * 1.06, -0.47, -0.41], 0.3, hot);
      for (let i = 0; i < 8; i++) {
        const x = 0.11 * i;
        const a = [s * (0.14 - x * 0.98), 0.04 - x * 0.67, -0.05];
        const b = [s * (1.09 - x * 1.97), -0.7 - x * 1.59, -0.34 - x * 0.54];
        const vane = bar(elbow, a, b, 0.282, i % 2 ? dark : mid, false, "oval");
        vane.scale.z = 0.119;
        spike(
          elbow,
          [
            a[0] * 0.63 + b[0] * 0.37,
            a[1] * 0.63 + b[1] * 0.37,
            a[2] * 0.63 + b[2] * 0.37,
          ],
          [b[0] + s * 0.157, b[1] - 0.061, b[2] - 0.16],
          0.205,
          i % 2 ? mid : dark,
        );
        bar(
          elbow,
          [a[0], a[1], a[2] + 0.108],
          [b[0], b[1], b[2] + 0.051],
          0.024,
          hot,
          true,
        );
        motion((t) => {
          vane.scale.z = 0.13 + 0.028 * Math.sin(t * 4 - i * 0.38);
        });
        if (i % 2 === 0)
          spike(elbow, a, [b[0] + s * 0.08, b[1] - 0.28, b[2]], 0.115, hot);
      }
      motion((t) => {
        const f = t * 1.9;
        hinge.rotation.z = s * (0.24 * Math.sin(f) + 0.034 - 0.65 * thrust());
        elbow.rotation.z = s * 0.23 * Math.sin(f - 0.68);
      });
    }
  }
  function tail(p, base, count, turn, side, stinger = false) {
    let joint = pivot(p, ...base);
    for (let i = 0; i < count; i++) {
      const bone = joint,
        r = 0.245 - i * 0.014;
      bar(bone, [0, 0, 0], [0, 0, -0.32], r, i % 2 ? mid : dark);
      glow(bone, 0, 0, -0.31, r, 0.95 * r, 0.08);
      motion((t) => {
        bone.rotation.x =
          turn +
          0.085 * Math.cos(2 * t - i * 0.55) +
          thrust() * (stinger ? 0.126 : kind === "kraken" ? 0.18 : 0);
        bone.rotation.y = side + 0.14 * Math.sin(t * 1.7 - i * 0.4);
      });
      joint = pivot(bone, 0, 0, -0.31);
    }
    spike(joint, [0, 0, 0], [0, stinger ? 0.38 : 0.01, -0.52], 0.22, hot, true);
  }
  if (kind === "raven" || kind === "dragon") {
    const dragon = kind === "dragon";
    body.position.y = dragon ? 1.56 : 1.28;
    if (!dragon)
      motion((t) => {
        body.rotation.y = 0.13 + 0.12 * Math.sin(t * 0.95);
        body.rotation.x = 0.066 * Math.sin(t * 2.1);
      });
    jewel(body, dark, 0, 0, 0, 0.86, 1.03, 1.09);
    jewel(body, mid, 0, -0.1, 0.19, 0.69, 1.02, 0.87);
    for (let i = 0; i < 4; i++) {
      const plate = jewel(
        body,
        i % 2 ? dark : mid,
        0,
        0.12 - i * 0.128,
        0.451 - i * 0.009,
        0.68 - 0.078 * i,
        0.37,
        0.277,
      );
      plate.rotation.x = -0.44;
    }
    glow(body, 0, 0.02, 0.61, 0.19, 0.29, 0.085);
    if (dragon)
      for (const s of sides)
        for (let j = 0; j < 4; j++) {
          const blade = part(
            body,
            "triangular",
            j === 1 ? hot : mid,
            s * (0.42 + 0.18 * j),
            0.18 + j * 0.09,
            0.02,
            0.165,
            1.35 - j * 0.12,
            0.16,
            j === 1,
          );
          blade.rotation.z = -s * (0.5 + 0.081 * j);
        }
    if (dragon) wings(body);
    else ravenWings(body);
    if (!dragon)
      for (const s of sides) {
        for (let j = 0; j < 5; j++)
          spike(
            body,
            [s * 0.22, 0.25 - j * 0.078, 0.4],
            [s * (0.55 - j * 0.048), -0.14 - j * 0.093, 0.32],
            0.15,
            j % 2 ? dark : mid,
          );
      }
    const h = head(
      body,
      dragon ? 0.91 : 0.8,
      dragon ? 0.48 : 0.39,
      0.37,
      dragon,
    );
    if (!dragon) {
      for (const s of sides) {
        bar(
          h,
          [s * 0.07, -0.04, 0.49],
          [s * 0.405, 0.145, 0.22],
          0.083,
          night,
          false,
          "triangular",
        );
        bar(
          h,
          [s * 0.052, -0.05, 0.51],
          [s * 0.31, 0.071, 0.452],
          0.038,
          0xffd5d9,
          true,
          "block",
        );
        bar(
          h,
          [s * 0.114, 0.12, 0.19],
          [s * 0.283, 0.395, -0.43],
          0.21,
          dark,
          false,
          "triangular",
        );
        bar(
          h,
          [s * 0.095, -0.055, 0.43],
          [0, -0.52, 1.08],
          0.12,
          night,
          false,
          "triangular",
        );
        bar(
          h,
          [s * 0.094, -0.067, 0.45],
          [0, -0.532, 1.08],
          0.013,
          hot,
          true,
          "block",
        );
        for (let i = 0; i < 4; i++) {
          bar(
            body,
            [s * (0.39 - 0.052 * i), 0.08 - i * 0.114, 0.29],
            [0, -0.22 - i * 0.15, 0.49],
            0.188,
            i % 2 ? night : dark,
            false,
            "triangular",
          );
        }
      }
      part(body, "triangular", hot, 0, -0.153, 0.588, 0.11, 0.29, 0.12, true);
    }
    spike(
      h,
      [0, -0.09, 0.3],
      [0, dragon ? -0.26 : -0.43, dragon ? 0.85 : 0.94],
      dragon ? 0.52 : 0.32,
      dragon ? mid : night,
    );
    for (const s of sides) {
      spike(body, [s * 0.31, 0.31, 0.27], [0, -0.31, 0.59], 0.089, hot, true);
      spike(body, [s * 0.13, -0.22, 0.06], [s * 0.24, -0.71, 0.29], 0.17, mid);
      for (let i = 0; i < 3; i++)
        spike(
          body,
          [s * 0.24, -0.66, 0.25],
          [s * (0.15 + i * 0.08), -0.78, 0.53],
          0.057,
          dragon ? white : mid,
        );
      if (dragon)
        spike(h, [s * 0.22, 0.14, -0.12], [s * 0.43, 0.89, -0.82], 0.235, hot);
    }
    if (dragon) tail(body, [0, -0.15, -0.34], 8, -0.138, 0.19);
    else
      for (let i = -2; i <= 2; i++)
        spike(
          body,
          [0, -0.2, -0.33],
          [i * 0.185, -0.69, -1.47],
          0.23,
          i % 2 ? mid : dark,
        );
    motion(
      (t) =>
        (body.position.y = (dragon ? 1.54 : 1.29) + 0.106 * Math.sin(t * 2.1)),
    );
  } else if (["hellhound", "sabertooth", "skunk"].includes(kind)) {
    const cat = kind === "sabertooth",
      skunk = kind === "skunk";
    body.position.y = 0.94;
    jewel(body, dark, 0, 0, -0.18, 0.92, 0.95, 1.93);
    jewel(body, mid, 0, 0.12, 0.34, 1.05, 1, 1.02);
    const h = head(body, 1.16, 0.52, 0.69, true);
    jewel(h, mid, 0, -0.2, 0.43, 0.45, 0.28, 0.44);
    jewel(h, night, 0, -0.14, 0.6, 0.22, 0.11, 0.14);
    for (const s of sides) {
      spike(
        h,
        [s * 0.16, -0.2, 0.51],
        [s * 0.175, cat ? -0.83 : -0.45, 0.64],
        cat ? 0.142 : 0.084,
        white,
        true,
      );
      for (const z of [-0.62, 0.45]) {
        const leg = pivot(body, s * 0.333, 0.045, z);
        bar(
          leg,
          [0, 0, 0],
          [s * 0.12, -0.49, z > 0 ? -0.135 : 0.14],
          0.32,
          mid,
        );
        bar(
          leg,
          [s * 0.12, -0.49, z > 0 ? -0.135 : 0.14],
          [s * 0.14, -0.91, 0],
          0.21,
          dark,
        );
        jewel(leg, hot, s * 0.14, -0.915, 0.11, 0.33, 0.172, 0.45);
        motion((t) => {
          leg.rotation.x = 0.082 * Math.sin(t * 2.1 + s + z * 2);
        });
      }
      for (let i = 0; i < 5; i++) {
        const blade = spike(
          body,
          [s * 0.26, 0.27, 0.39 - i * 0.19],
          [s * 0.55, cat ? 0.52 : 1.06 - i * 0.084, -0.13 - i * 0.19],
          0.22,
          skunk ? white : hot,
          true,
        );
        if (!cat)
          motion((t) => (blade.scale.y = 0.74 + 0.25 * Math.sin(t * 4 + i)));
      }
    }
    if (skunk) {
      const plume = pivot(body, 0, 0, -0.75);
      jewel(plume, mid, 0, 0.86, -0.25, 1.11, 2.2, 0.99);
      jewel(plume, white, 0, 1.03, 0.095, 0.42, 1.83, 0.5, true);
      motion((t) => (plume.rotation.z = 0.58 * Math.sin(t * 1.5)));
    } else tail(body, [0, 0.12, -0.87], 6, 0.12, -0.26);
    motion((t) => {
      body.rotation.x = 0.063 * Math.sin(t * 2.1) - 0.21 * thrust();
    });
  } else if (kind === "scorpion") {
    body.position.y = 0.48;
    jewel(body, dark, 0, 0, 0, 1.06, 0.71, 1.56);
    head(body, 0.73, 0.11, 0.62);
    tail(body, [0, 0.05, -0.38], 10, 0.355, 0.05, true);
    for (const s of sides) {
      for (let i = 0; i < 4; i++) {
        const z = i * 0.25 - 0.51;
        bar(body, [s * 0.24, 0, z], [s * 0.91, 0.15, 1.56 * z], 0.12, mid);
        spike(
          body,
          [s * 0.91, 0.15, 1.56 * z],
          [s * 1.2, -0.48, z * 2.16],
          0.138,
          hot,
        );
      }
      const claw = pivot(body, s * 0.37, 0.02, 0.36);
      bar(claw, [0, 0, 0], [s * 0.49, 0.14, 0.63], 0.192, mid);
      jewel(claw, mid, s * 0.48, 0.18, 0.81, 0.62, 0.45, 0.61);
      for (const dir of sides)
        spike(
          claw,
          [s * 0.48 + dir * 0.18, 0.19, 0.91],
          [s * 0.47 + dir * 0.085, 0.15, 1.5],
          0.26,
          hot,
        );
      motion(
        (t) =>
          (claw.rotation.y =
            s * (0.19 * Math.sin(2.6 * t + s) - thrust() * 0.43)),
      );
    }
  } else if (kind === "kraken") {
    body.position.y = 1.36;
    jewel(body, mid, 0, 0.26, 0, 1.43, 1.85, 1.35);
    head(body, 1.28, -0.04, 0.26);
    for (let i = 0; i < 8; i++) {
      const arm = pivot(body, 0, -0.17, 0);
      arm.rotation.y = (i * PI) / 4;
      const elbow = pivot(arm, 0, 0, -0.34);
      elbow.rotation.x = -1.05;
      tail(elbow, [0, 0, 0], 7, 0.26, 0.1);
    }
    motion((t) => (body.position.y = 1.46 + 0.12 * Math.sin(t * 2)));
  } else if (kind === "asp") {
    for (let i = 0; i < 4; i++) {
      const coil = ring(
        body,
        0.79 - 0.09 * i,
        0.073 + i * 0.12,
        i % 2 ? hot : mid,
        4,
      );
      coil.scale.z = 5;
    }
    const neck = pivot(body, 0, 0.31, -0.3);
    bar(neck, [0, 0, 0], [0, 1.41, 0.2], 0.37, dark);
    for (const s of sides) {
      jewel(neck, mid, s * 0.346, 1.07, 0.08, 0.82, 1.27, 0.34);
      for (let i = 0; i < 4; i++)
        bar(
          neck,
          [s * 0.18, 0.75 + i * 0.17, 0.26],
          [s * 0.612, 1 + i * 0.141, 0.18],
          0.049,
          hot,
          true,
        );
    }
    const h = head(neck, 1.14, 1.42, 0.37);
    for (const s of sides)
      spike(
        h,
        [s * 0.14, -0.12, 0.36],
        [s * 0.092, -0.46, 0.57],
        0.082,
        white,
        true,
      );
    bar(h, [0, -0.2, 0.39], [0, -0.26, 0.98], 0.036, hot, true);
    motion(
      (t) => (neck.rotation.z = 0.21 * Math.sin(t * 1.9) + 0.37 * thrust()),
    );
  } else if (kind === "giant" || kind === "liche") {
    const giant = kind === "giant";
    body.position.y = 1.47;
    jewel(body, mid, 0, 0, 0, giant ? 1.57 : 0.8, 1.44, 0.78);
    const h = head(body, 1.01, 0.76, 0.14);
    if (!giant) {
      jewel(h, dark, 0, 0.12, -0.14, 1.15, 1.24, 0.95);
      jewel(h, white, 0, -0.14, 0.33, 0.32, 0.28, 0.2);
    }
    for (const s of sides) {
      const arm = pivot(body, s * (giant ? 0.8 : 0.43), 0.36, 0);
      jewel(arm, mid, 0, 0, 0, 0.65, 0.59, 0.65);
      bar(arm, [0, 0, 0], [s * 0.23, -0.52, 0.23], giant ? 0.54 : 0.155, dark);
      bar(
        arm,
        [s * 0.23, -0.52, 0.23],
        [s * 0.3, -0.48, 0.76],
        giant ? 0.49 : 0.172,
        hot,
      );
      jewel(arm, mid, s * 0.3, -0.48, 0.85, giant ? 0.58 : 0.24, 0.47, 0.37);
      for (let i = 0; i < 4; i++)
        spike(
          arm,
          [s * 0.3 + i * 0.06 - 0.1, -0.38, 0.9],
          [s * 0.31 + i * 0.08 - 0.12, -0.16, 1.06],
          0.08,
          hot,
          true,
        );
      motion(
        (t) =>
          (arm.rotation.x =
            0.22 * Math.sin(t * 1.69 + s) +
            (giant ? 0 : 0.46) -
            thrust() * (giant ? 1.67 : 1.04)),
      );
      if (giant) {
        bar(body, [s * 0.25, -0.36, 0], [s * 0.43, -1.23, 0.19], 0.57, dark);
        jewel(body, mid, s * 0.43, -1.34, 0.26, 0.6, 0.35, 0.76);
      } else
        for (let i = 0; i < 5; i++)
          spike(
            body,
            [s * 0.26, 0.17, -i * 0.09],
            [s * (0.22 + i * 0.147), -1.42 + 0.2 * (i % 2), -0.19 - i * 0.18],
            0.37,
            i % 2 ? mid : dark,
          );
    }
    if (!giant)
      motion((t) => (body.position.y = 1.62 + 0.14 * Math.sin(t * 1.7)));
    glow(body, 0, 0.18, 0.39, 0.39, 0.51, 0.14);
  } else {
    const killer = kind === "killer";
    body.position.y = 1.5;
    jewel(body, dark, 0, 0, 0, 1, 1, 1);
    glow(body, 0, 0, 0.29, 0.69, 0.69, 0.65);
    jewel(body, white, 0, 0, 0.57, 0.29, 0.36, 0.15, true);
    for (let j = 0; j < 2; j++) {
      const hoop = pivot(body);
      ring(hoop, 0.72 + j * 0.15, 0, hot, 1.6);
      for (let i = 0; i < 6; i++) {
        const blade = pivot(hoop);
        blade.rotation.y = (i * PI) / 3;
        spike(
          blade,
          [0, 0, 0.65],
          [killer ? 0.69 : 0.2, killer ? 0.2 : 0.8, killer ? 1.63 : 1.04],
          killer ? 0.37 : 0.17,
          i % 2 ? mid : hot,
        );
      }
      motion((t) => {
        hoop.rotation.x = j === 0 ? 0.6 : -0.6;
        hoop.rotation.y = (t + thrust() * 4.6) * (j ? 1 : -1);
        hoop.rotation.z = j ? -0.7 : 0.7;
      });
    }
    motion((t) => (body.position.y = 1.5 + 0.22 * Math.sin(t * 1.8)));
  }
  return body;
}
