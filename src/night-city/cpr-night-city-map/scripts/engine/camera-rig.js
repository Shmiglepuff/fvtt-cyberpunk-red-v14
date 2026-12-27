/**
 * Cyberpunk 2077-inspired damped 3D camera controller:
 * - Zooming in automatically tilts smoothly from high overview down into low-angle
 *   3D streetscape perspective so towers and megastructures rise dramatically around you.
 * - Left-drag pans smoothly across the city ground plane.
 * - Right-drag (or Q/E/R/F) freely orbits 360 deg and adjusts tilt pitch manually.
 * - Wheel zooms smoothly toward the exact 3D point under the cursor.
 */

import { WORLD_HEIGHT, WORLD_WIDTH } from "./coords.js";

export const CAMERA_LIMITS = Object.freeze({
  minDistance: 0.53,
  maxDistance: 215,
  minPolar: 0.18, // ~10 deg from vertical (nearly top-down)
  maxPolar: 1.71, // Let the street camera look up from the sidewalk.
  defaultDistance: 155,
  defaultAzimuth: -0.18,
  defaultPolar: 0.54,
});

/**
 * Clamp a scalar into `[min, max]`.
 */
function clamp(v, min, max) {
  return Math.min(max, Math.max(min, v));
}

// A street-sized near plane at city altitude quantizes the ground, asphalt
// and soffit to the same depth. Precision loss grows quadratically with
// distance. Use actual eye height so a low manual orbit still sees façades.
export const STREET_NEAR = 0.037;
export function nearForAltitude(height) {
  const clearance = Math.max(0, height - 18);
  return STREET_NEAR + Math.min(32, clearance * clearance * 0.00125);
}

/**
 * Compute Cyberpunk-style automatic pitch angle from zoom distance:
 * far overview -> high tactical view; close zoom -> dramatic low 3D street angle.
 *
 * @param {number} distance
 * @returns {number} Polar angle in radians from +Y vertical
 */
export function computeAutoPolarForDistance(distance) {
  const t = clamp(
    (distance - CAMERA_LIMITS.minDistance) / (CAMERA_LIMITS.maxDistance - CAMERA_LIMITS.minDistance),
    0,
    1,
  );
  // Smooth ease-out curve so tilting becomes dramatic once you zoom into districts
  const eased = Math.pow(t, 0.68);
  return 1.12 * (1 - eased) + 0.36 * eased + 0.25 * Math.max(0, 1 - t * 15);
}

/**
 * Damped 3D map camera rig operating on a Three.js PerspectiveCamera.
 */
export class NightCityCameraRig {
  /**
   * @param {object} options
   * @param {object} options.THREE - Three.js module namespace
   * @param {object} options.camera - THREE.PerspectiveCamera
   * @param {HTMLElement} options.domElement - WebGL canvas element
   * @param {() => boolean} [options.isClickConsumed]
   * @param {(event: PointerEvent) => void} [options.onCanvasClick]
   * @param {(event: PointerEvent) => void} [options.onPointerMove]
   */
  constructor(options) {
    this.THREE = options.THREE;
    this.camera = options.camera;
    this.domElement = options.domElement;
    this.onCanvasClick = options.onCanvasClick ?? (() => {});
    this.onPointerMove = options.onPointerMove ?? (() => {});

    this.onReset = options.onReset;
    this.autoTilt = true;

    // Target (desired) camera state
    this.target = new this.THREE.Vector3(4, 0, 2);
    this.distance = CAMERA_LIMITS.defaultDistance;
    this.azimuth = CAMERA_LIMITS.defaultAzimuth;
    this.polar = CAMERA_LIMITS.defaultPolar;

    // Smoothed live state (damped every frame)
    this.currentTarget = this.target.clone();
    this.currentDistance = this.distance;
    this.currentAzimuth = this.azimuth;
    this.currentPolar = this.polar;

    this._mode = null; // "pan" | "orbit"
    this._pointerId = null;
    this._startX = 0;
    this._startY = 0;
    this._lastX = 0;
    this._lastY = 0;
    this._moved = false;
    this._keys = new Set();
    this._abort = new AbortController();
    this._raycaster = new this.THREE.Raycaster();
    this._groundPlane = new this.THREE.Plane(new this.THREE.Vector3(0, 1, 0), 0);

    this.syncImmediate();
    this.#bindEvents();
  }

  /**
   * Snap camera immediately without damping (e.g. initial frame or reduced motion).
   */
  syncImmediate() {
    this.currentTarget.copy(this.target);
    this.currentDistance = this.distance;
    this.currentAzimuth = this.azimuth;
    this.currentPolar = this.polar;
    this.#applyCameraTransform();
  }

  /**
   * Reset camera to sweeping Night City 3D hero overview.
   */
  reset() {
    this._returnView = null;
    this.autoTilt = true;
    this.target.set(4, 0, 2);
    this.distance = CAMERA_LIMITS.defaultDistance;
    this.azimuth = CAMERA_LIMITS.defaultAzimuth;
    this.polar = CAMERA_LIMITS.defaultPolar;
  }

  /**
   * Switch between dramatic 3D angled cityscape and near top-down tactical view.
   *
   * @param {"3d"|"top"} preset
   */
  setViewPreset(preset) {
    if (preset === "top") {
      // Preserve the actual street bearing and focus height. The generic
      // overview angle can place the returning camera behind a shop wall.
      this._returnView = { polar: this.polar, azimuth: this.azimuth, autoTilt: this.autoTilt };
      this.autoTilt = false;
      this.polar = 0.025;
      this.azimuth = 0;
    } else {
      const previous = this._returnView;
      this._returnView = null;
      this.autoTilt = previous?.autoTilt ?? true;
      this.polar = previous?.polar ?? computeAutoPolarForDistance(this.distance);
      this.azimuth = previous?.azimuth ?? -0.32;
    }
  }

  /**
   * Smoothly fly to a 3D world point and tilt into dramatic 3D close-up!
   *
   * @param {number} wx
   * @param {number} wz
   * @param {number} [targetDistance=42]
   */
  flyTo(wx, wz, targetDistance = 42) {
    this.target.set(
      clamp(wx, -WORLD_WIDTH * 0.48, WORLD_WIDTH * 0.48),
      0,
      clamp(wz, -WORLD_HEIGHT * 0.48, WORLD_HEIGHT * 0.48),
    );
    this.distance = clamp(targetDistance, CAMERA_LIMITS.minDistance, CAMERA_LIMITS.maxDistance);
    if (this.autoTilt) {
      this.polar = computeAutoPolarForDistance(this.distance);
    }
  }

  /**
   * Zoom smoothly by a multiplicative factor (`< 1` zooms in, `> 1` zooms out).
   *
   * @param {number} factor
   */
  zoomBy(factor) {
    this.distance = clamp(this.distance * factor, CAMERA_LIMITS.minDistance, CAMERA_LIMITS.maxDistance);
    if (this.autoTilt) {
      this.polar = computeAutoPolarForDistance(this.distance);
    }
  }

  /**
   * Per-frame update with silky exponential damping and optional keyboard navigation.
   *
   * @param {number} dt - Frame delta seconds
   */
  update(dt) {
    const clampedDt = Math.min(0.05, Math.max(0.001, dt));
    this.#applyKeyboard(clampedDt);

    const reduceMotion =
      typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;
    const damp = reduceMotion ? 1 : 1 - Math.exp(-10.5 * clampedDt);

    this.currentTarget.lerp(this.target, damp);
    this.currentDistance += (this.distance - this.currentDistance) * damp;
    this.currentAzimuth += (this.azimuth - this.currentAzimuth) * damp;
    this.currentPolar += (this.polar - this.currentPolar) * damp;

    this.#applyCameraTransform();
  }

  /**
   * Intersect a client pointer position with the horizontal `y = 0` map plane.
   *
   * @param {number} clientX
   * @param {number} clientY
   * @returns {object|null} THREE.Vector3 intersection point
   */
  raycastGround(clientX, clientY) {
    const rect = this.domElement.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;
    const ndc = new this.THREE.Vector2(
      ((clientX - rect.left) / rect.width) * 2 - 1,
      -((clientY - rect.top) / rect.height) * 2 + 1,
    );
    this._raycaster.setFromCamera(ndc, this.camera);
    const hit = new this.THREE.Vector3();
    return this._raycaster.ray.intersectPlane(this._groundPlane, hit) ? hit : null;
  }

  get moving() {
    return (
      this._keys.size > 0 ||
      this.currentTarget.distanceToSquared(this.target) > 0.000001 ||
      Math.abs(this.distance - this.currentDistance) > 0.001 ||
      Math.abs(this.azimuth - this.currentAzimuth) > 0.00005 ||
      Math.abs(this.polar - this.currentPolar) > 0.00005
    );
  }
  destroy() {
    this._abort.abort();
    this._mode = this._pointerId = null;
    this._keys.clear();
  }

  resume() {
    if (!this._abort.signal.aborted) return;
    this._abort = new AbortController();
    this.#bindEvents();
  }

  #applyCameraTransform() {
    const sinP = Math.sin(this.currentPolar);
    const cosP = Math.cos(this.currentPolar);
    const offsetX = this.currentDistance * sinP * Math.sin(this.currentAzimuth);
    const offsetY = this.currentDistance * cosP;
    const offsetZ = this.currentDistance * sinP * Math.cos(this.currentAzimuth);

    this.camera.position.set(
      this.currentTarget.x + offsetX,
      Math.max(
        0.165 + 2.835 * clamp((this.currentDistance - 2.85) / 1.65, 0, 1),
        this.currentTarget.y + offsetY,
      ),
      this.currentTarget.z + offsetZ,
    );
    const near = nearForAltitude(this.camera.position.y);
    if (this.camera.near !== near) {
      this.camera.near = near;
      this.camera.updateProjectionMatrix();
    }
    this.camera.lookAt(this.currentTarget);
  }

  #clampTarget() {
    this.target.x = clamp(this.target.x, -WORLD_WIDTH * 0.48, WORLD_WIDTH * 0.48);
    this.target.z = clamp(this.target.z, -WORLD_HEIGHT * 0.48, WORLD_HEIGHT * 0.48);
  }

  #panByPixels(dx, dy) {
    const rect = this.domElement.getBoundingClientRect();
    const scale = (this.currentDistance * 1.15) / Math.max(400, rect.height);
    const sinA = Math.sin(this.currentAzimuth);
    const cosA = Math.cos(this.currentAzimuth);

    // Move target in ground XZ coordinates aligned with camera heading
    const rightX = cosA;
    const rightZ = -sinA;
    const forwardX = -sinA;
    const forwardZ = -cosA;

    this.target.x -= (rightX * dx - forwardX * dy) * scale;
    this.target.z -= (rightZ * dx - forwardZ * dy) * scale;
    this.#clampTarget();
  }

  #applyKeyboard(dt) {
    if (this._keys.size === 0) return;
    const panSpeed = this.currentDistance * 0.72 * dt;
    const sinA = Math.sin(this.currentAzimuth);
    const cosA = Math.cos(this.currentAzimuth);

    if (this._keys.has("KeyW") || this._keys.has("ArrowUp")) {
      this.target.x -= sinA * panSpeed;
      this.target.z -= cosA * panSpeed;
    }
    if (this._keys.has("KeyS") || this._keys.has("ArrowDown")) {
      this.target.x += sinA * panSpeed;
      this.target.z += cosA * panSpeed;
    }
    if (this._keys.has("KeyA") || this._keys.has("ArrowLeft")) {
      this.target.x -= cosA * panSpeed;
      this.target.z += sinA * panSpeed;
    }
    if (this._keys.has("KeyD") || this._keys.has("ArrowRight")) {
      this.target.x += cosA * panSpeed;
      this.target.z -= sinA * panSpeed;
    }
    if (this._keys.has("KeyQ")) {
      this.azimuth -= 1.3 * dt;
    }
    if (this._keys.has("KeyE")) {
      this.azimuth += 1.3 * dt;
    }
    this.#clampTarget();
  }

  #bindEvents() {
    const { signal } = this._abort;
    const el = this.domElement;

    window.addEventListener("blur", () => this._keys.clear(), { signal });
    el.addEventListener("contextmenu", (e) => e.preventDefault(), { signal });

    el.addEventListener(
      "wheel",
      (event) => {
        event.preventDefault();
        const before = this.raycastGround(event.clientX, event.clientY);
        const factor = event.deltaY > 0 ? 1.15 : 1 / 1.15;
        const prevDist = this.distance;
        this.distance = clamp(this.distance * factor, CAMERA_LIMITS.minDistance, CAMERA_LIMITS.maxDistance);
        if (this.autoTilt) {
          this.polar = computeAutoPolarForDistance(this.distance);
        }
        // Pull target gently toward hovered ground point when zooming in
        if (before && this.distance < prevDist) {
          const pull = clamp(1 - this.distance / prevDist, 0, 0.32);
          this.target.x += (before.x - this.target.x) * pull;
          this.target.z += (before.z - this.target.z) * pull;
          this.#clampTarget();
        }
      },
      { passive: false, signal },
    );

    el.addEventListener(
      "pointerdown",
      (event) => {
        if (event.button !== 0 && event.button !== 2 && event.button !== 1) {
          return;
        }
        this._pointerId = event.pointerId;
        this._startX = event.clientX;
        this._startY = event.clientY;
        this._lastX = event.clientX;
        this._lastY = event.clientY;
        this._moved = false;
        this._mode = event.button === 2 || event.button === 1 || event.ctrlKey ? "orbit" : "pan";
        el.setPointerCapture?.(event.pointerId);
      },
      { signal },
    );

    el.addEventListener(
      "pointermove",
      (event) => {
        this.onPointerMove(event);
        if (this._pointerId === null || event.pointerId !== this._pointerId) {
          return;
        }
        const dx = event.clientX - this._lastX;
        const dy = event.clientY - this._lastY;
        this._lastX = event.clientX;
        this._lastY = event.clientY;

        if (!this._moved && Math.hypot(event.clientX - this._startX, event.clientY - this._startY) > 5) {
          this._moved = true;
        }
        if (!this._moved) return;

        if (this._mode === "orbit") {
          this.autoTilt = false;
          this.azimuth -= dx * 0.0055;
          this.polar = clamp(this.polar - dy * 0.005, CAMERA_LIMITS.minPolar, CAMERA_LIMITS.maxPolar);
        } else if (this._mode === "pan") {
          this.#panByPixels(dx, dy);
        }
      },
      { signal },
    );

    const endPointer = (event) => {
      if (this._pointerId === null || event.pointerId !== this._pointerId) {
        return;
      }
      const wasClick = !this._moved && event.button === 0;
      this._pointerId = null;
      this._mode = null;
      if (el.hasPointerCapture?.(event.pointerId)) {
        el.releasePointerCapture(event.pointerId);
      }
      if (wasClick) {
        this.onCanvasClick(event);
      }
    };

    el.addEventListener("pointerup", endPointer, { signal });
    el.addEventListener("pointercancel", endPointer, { signal });

    window.addEventListener(
      "keydown",
      (event) => {
        if (
          event.ctrlKey ||
          event.metaKey ||
          event.altKey ||
          event.target?.closest?.("input, textarea, select, dialog, [contenteditable=true]")
        )
          return;
        if (
          [
            "KeyW",
            "KeyA",
            "KeyS",
            "KeyD",
            "KeyQ",
            "KeyE",
            "ArrowUp",
            "ArrowDown",
            "ArrowLeft",
            "ArrowRight",
          ].includes(event.code)
        ) {
          this._keys.add(event.code);
        } else if (event.code === "KeyR") {
          if (this.onReset) this.onReset();
          else this.reset();
        }
      },
      { signal },
    );

    window.addEventListener(
      "keyup",
      (event) => {
        this._keys.delete(event.code);
      },
      { signal },
    );
  }
}
