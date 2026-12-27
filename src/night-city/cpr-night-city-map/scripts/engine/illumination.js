import * as T from "../../vendor/three.module.min.js";

// A single pass of local light halos. Keep UI, glass and road markings sharp.
// World-oriented signs occlude the light. The falloff faces the camera.
export function lightHalos(sites, fixtures = []) {
  const pos = [],
    rgb = [],
    offset = [],
    index = [];
  function lamp(x, y, z, c, w, h, watt) {
    const base = pos.length / 3,
      ink = new T.Color(c);
    for (const [a, b] of [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ]) {
      pos.push(x, y, z);
      rgb.push(ink.r, ink.g, ink.b, watt);
      offset.push(a * w, b * h, a, b);
    }
    index.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }
  for (const s of [-1, 1]) {
    for (const z of [-1, 1]) {
      for (const y of [5, 10, 14]) lamp(s * 0.84, y, -8.6 + z * 1.82, 0xff1234, 1.3, 4, 0.27);
      lamp(0, 18.3, -8.6 + z * 1.82, 0xff1025, 3.8, 1.92, 0.17);
    }
    lamp(s * 2.965, 7.3, -8.6, 0xf71f41, 1.75, 7, 0.35);
    lamp(s * 0.94, 22.94 + 0.41 * s, -8.6, 0xff1848, 1, 1, 0.65);
    lamp(0.5 + s * 1.18, 1.67, -24.89, 0x04ffae, 2.1, 1.66, 0.47);
    lamp(0.5 + s * 1.9, 0.13, -24.5, 0x06ffc1, 2.4, 0.74, 0.38);
  }
  for (let i = 0; i < 32; i++) {
    const a = (i * Math.PI) / 16;
    if ([1, 6, 9, 17, 22, 26, 30].includes(i))
      lamp(
        7.6 + 5.8 * Math.cos(a),
        3.22 + 0.18 * Math.cos(2 * a),
        57 - 4.7 * Math.sin(a),
        0x6ffaff,
        1.54,
        1.43,
        0.67,
      );
    if (i < 12 || i > 14)
      lamp(7.6 + 6.32 * Math.cos(a), 1.16, 57 - 5.12 * Math.sin(a), 0xff390c, 2, 0.81, 0.45);
  }
  lamp(7.6, 1.08, 57, 0xff6a14, 7, 3, 0.6);
  for (const y of [7.85, 10.36, 11.74]) lamp(0.7, y, 55.55, 0xff9a27, 3, 1, 0.49);
  lamp(7.5, 4.3, 45.9, 0x21ffcd, 2.2, 2.2, 0.52);
  lamp(7.5, 1.4, 48.2, 0x10ffc0, 3.8, 1.84, 0.4);
  lamp(0, 1.28, 2, 0x2a88ff, 6.4, 3.4, 0.42);
  lamp(12, 1.79, -30.3, 0xff427c, 5.2, 2.1, 0.38);
  lamp(23.2, 2.9, -6.2, 0xff2099, 3.52, 3.18, 0.28);
  for (const b of sites)
    if (b.h > 3.32) {
      const west = b.district === "westbrook",
        watson = b.district === "watson";
      const color = west ? 0xff1a92 : watson ? 0x19e8ff : 0xff7731;
      if (b.facade?.advert) {
        const [u, y, v, , h] = b.facade.advert,
          c = Math.cos(b.rotY),
          s = Math.sin(b.rotY);
        lamp(
          b.x + c * u + s * (v + 0.116),
          b.base + y + h * 0.5,
          b.z - s * u + c * (v + 0.116),
          color,
          1.57,
          0.79,
          0.142,
        );
      }
    }
  for (const entry of fixtures) lamp(...entry);
  const geo = new T.BufferGeometry();
  geo.setAttribute("position", new T.Float32BufferAttribute(pos, 3));
  geo.setAttribute("glow", new T.Float32BufferAttribute(rgb, 4));
  geo.setAttribute("corner", new T.Float32BufferAttribute(offset, 4));
  geo.setIndex(index);
  const mat = new T.ShaderMaterial({
    transparent: true,
    blending: T.AdditiveBlending,
    depthTest: true,
    depthWrite: false,
    vertexShader: `
    attribute vec4 glow,corner;
    varying vec2 vUV;
    varying vec4 vLight;
    void main(){
      vec4 mv=modelViewMatrix*vec4(position,1.);
      float under=smoothstep(.78,4.8,-mv.z);
      mv.xy+=corner.xy*max(.15,under);
      mv.z+=.08;
      vUV=corner.zw;
      vLight=vec4(glow.rgb,glow.a*under);
      gl_Position=projectionMatrix*mv;
    }`,
    fragmentShader: `
    varying vec2 vUV;
    varying vec4 vLight;
    void main(){
      float r=dot(vUV,vUV);
      float halo=pow(max(0.,1.-r),3.)/(1.+r*5.);
      gl_FragColor=vec4(vLight.rgb,vLight.a*halo);
    }`,
  });
  const mesh = new T.Mesh(geo, mat);
  mesh.renderOrder = 2;
  mesh.name = "Signs and floodlights";
  mesh.dispose = () => {
    mat.dispose();
    geo.dispose();
  };
  return mesh;
}
