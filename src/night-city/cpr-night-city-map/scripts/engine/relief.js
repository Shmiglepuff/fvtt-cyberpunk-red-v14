import * as T from "../../vendor/three.module.min.js";

// A single oblique depth pass for the static city. Project parallel to the
// key light onto XZ. Height is in unscaled model units across presentations.
const projection = `
vec2 groundUV(vec3 p){
  return (p.xz+vec2(.72,-.44)*p.y-vec2(11.,0.))/158.+.5;
}
`;
export const shadowGLSL =
  projection +
  `
uniform sampler2D uSunDepth;
uniform float uHeightScale;
float sunlight(vec3 p){
  if(uHeightScale<.01)return 1.;
  p.y/=uHeightScale;
  vec2 uv=groundUV(p);
  if(any(greaterThan(abs(uv-.5),vec2(.499))))return 1.;
  vec2 size=vec2(textureSize(uSunDepth,0));
  vec2 q=uv*size-.5, f=fract(q);
  vec2 st=(floor(q)+.5)/size;
  vec2 o=1./size;
  float ref=.96-(p.y+.105)/30.;
  vec4 z=vec4(texture2D(uSunDepth,st).r,texture2D(uSunDepth,st+vec2(o.x,0.)).r,
              texture2D(uSunDepth,st+vec2(0.,o.y)).r,texture2D(uSunDepth,st+o).r);
  vec4 lit=smoothstep(vec4(ref-.002),vec4(ref),z);
  return mix(mix(lit.x,lit.y,f.x),mix(lit.z,lit.w,f.x),f.y);
}
`;
export function shadowUniforms() {
  return { uSunDepth: { value: null }, uHeightScale: { value: 0 } };
}
export function captureCityDepth(renderer, parts) {
  const n = Math.min(2048, renderer.capabilities.maxTextureSize);
  const target = new T.WebGLRenderTarget(n, n, {
    depthTexture: new T.DepthTexture(n, n, T.UnsignedShortType),
  });
  const scene = new T.Scene(),
    camera = new T.OrthographicCamera(-150, 150, 150, -150, 0.1, 420);
  camera.position.set(0, 160, 0.01);
  camera.lookAt(0, 0, 0);
  const cast = new T.ShaderMaterial({
    vertexShader:
      projection +
      `
    void main(){
      vec4 p=vec4(position,1.);
      #ifdef USE_INSTANCING
        p=instanceMatrix*p;
      #endif
      p=modelMatrix*p;
      gl_Position=vec4(groundUV(p.xyz)*2.-1.,(.96-p.y/30.)*2.-1.,1.);
    }`,
    fragmentShader: "void main(){gl_FragColor=vec4(1.);}",
    side: T.DoubleSide,
    colorWrite: false,
  });
  const prev = renderer.getRenderTarget();
  try {
    // Proxies share buffers and transforms. No reparenting of live objects.
    for (const part of parts) {
      const root = part.group,
        scale = root.scale.y;
      root.scale.y = 1;
      root.updateMatrixWorld(true);
      root.traverse((m) => {
        if (!m.isMesh || m.material.map) return;
        const proxy = m.isInstancedMesh
          ? new T.InstancedMesh(m.geometry, cast, 0)
          : new T.Mesh(m.geometry, cast);
        if (m.isInstancedMesh) {
          proxy.instanceMatrix = m.instanceMatrix;
          proxy.count = m.count;
        }
        proxy.matrixAutoUpdate = false;
        proxy.matrix.copy(m.matrixWorld);
        proxy.frustumCulled = false;
        scene.add(proxy);
      });
      root.scale.y = scale;
      root.updateMatrixWorld(true);
    }
    renderer.setRenderTarget(target);
    renderer.render(scene, camera);
  } finally {
    renderer.setRenderTarget(prev);
    cast.dispose();
    // Disposing proxy instance buffers would invalidate the shared live ones.
    scene.clear();
  }
  return target;
}
