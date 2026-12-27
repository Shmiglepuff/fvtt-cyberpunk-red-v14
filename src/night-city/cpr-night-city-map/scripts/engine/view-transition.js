import * as T from "../../vendor/three.module.min.js";

// Orbiting between separated sidewalk viewpoints puts the lens inside walls and
// under the roadway. Keep ordinary aerial flights and continuous controls intact.
export function crossesStreet(rig) {
  const close = Math.min(rig.distance, rig.currentDistance) < 14;
  if (!close) return false;
  return (
    rig.target.distanceToSquared(rig.currentTarget) > 0.25 ||
    Math.abs(rig.distance - rig.currentDistance) > 0.5 ||
    Math.abs(rig.polar - rig.currentPolar) > 0.3 ||
    Math.abs(rig.azimuth - rig.currentAzimuth) > 0.35
  );
}

// Snapshot only on discrete changes. The default WebGL framebuffer is discarded
// after presentation, so render the outgoing pose once before copying on the GPU.
// No readPixels, persistent backbuffer, duplicate scene or second WebGL context.
export class ViewTransition {
  constructor(renderer) {
    this.renderer = renderer;
    this.size = new T.Vector2();
    this.scene = new T.Scene();
    this.camera = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.material = new T.ShaderMaterial({
      uniforms: { frame: { value: null }, amount: { value: 1 } },
      transparent: true,
      depthWrite: false,
      depthTest: false,
      toneMapped: false,
      vertexShader: `
        varying vec2 coord;
        void main() {
          coord = uv;
          gl_Position = vec4(position.xy, 0., 1.);
        }`,
      // The copy already contains display-encoded pixels.
      fragmentShader: `
        uniform sampler2D frame;
        uniform float amount;
        varying vec2 coord;
        void main() { gl_FragColor = vec4(texture2D(frame, coord).rgb, amount); }`,
    });
    this.quad = new T.Mesh(new T.PlaneGeometry(2, 2), this.material);
    this.quad.frustumCulled = false;
    this.scene.add(this.quad);
    if (renderer.extensions.has("KHR_parallel_shader_compile")) renderer.compile(this.scene, this.camera);
  }

  capture(scene, camera) {
    if (this.pending) return;
    const r = this.renderer;
    r.getDrawingBufferSize(this.size);
    const { x, y } = this.size;
    if (!x || !y || r.getContext().isContextLost()) return;
    if (this.image && (this.image.image.width !== x || this.image.image.height !== y)) this.reset();
    if (!this.image) {
      this.image = new T.FramebufferTexture(x, y);
      this.material.uniforms.frame.value = this.image;
    }
    r.render(scene, camera);
    // A second click must start from the last composite, even halfway through a fade.
    if (this.active) this.overlay();
    r.copyFramebufferToTexture(this.image);
    this.active = this.pending = true;
  }

  overlay() {
    const r = this.renderer;
    const clear = r.autoClear;
    const reset = r.info.autoReset;
    r.autoClear = false;
    r.info.autoReset = false;
    try {
      r.render(this.scene, this.camera);
    } finally {
      r.autoClear = clear;
      r.info.autoReset = reset;
    }
  }

  draw(now) {
    if (!this.active) return false;
    if (this.pending) {
      this.start = now;
      this.pending = false;
    }
    const t = Math.min(1, Math.max(0, (now - this.start) / 240));
    if (t >= 1) {
      this.active = false;
      return false;
    }
    this.material.uniforms.amount.value = 1 - t * t * (3 - 2 * t);
    this.overlay();
    return true;
  }

  reset() {
    this.active = this.pending = false;
    this.image?.dispose();
    this.image = this.material.uniforms.frame.value = null;
  }

  dispose() {
    this.reset();
    this.quad.geometry.dispose();
    this.material.dispose();
  }
}
