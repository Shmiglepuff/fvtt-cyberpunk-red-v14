import { makeFinishes } from "./street-finish.js";
import { artworkStream, allowOverlap } from "./map-stream.js";
import { uploadArtwork } from "./map-upload.js";
import { loadSigns, streetPlan } from "./street-plan.js";
import { finishSteps, inSlices, nextFrame } from "./stream-work.js";
import { ViewTransition, crossesStreet } from "./view-transition.js";
import { viewBatches } from "./visibility.js";
import { barriers, fitSites, outposts } from "./site-fit.js";
import { planFrontages } from "./frontages.js";
import { faceStreets } from "./zoning.js";
import { surfaceAt } from "./levels.js";
import { DISTRICT_VIEWS } from "../data/views.js";
import { lightHalos } from "./illumination.js";
import { buildViaducts } from "./viaducts.js";
import { captureCityDepth } from "./relief.js";
import { applyPresentation, MODES } from "./presentation.js";
import { heightFor } from "../data/anchors.js";
/**
 * Main Three.js WebGL2 3D Night City Map Engine.
 * Orchestrates the textured Night City map ground plane, 3D Hero Landmarks,
 * pixel-sampled GPU-instanced 3D buildings, animated AV sky-lanes, 3D pins,
 * Cyberpunk 2077 zoom-tilting camera rig, and clean resource disposal.
 */

import * as THREE from "../../vendor/three.module.min.js";
import { detectDistrict, pixelToWorld, WORLD_HEIGHT, WORLD_WIDTH, worldToPixel } from "./coords.js";
import { NightCityCameraRig, STREET_NEAR } from "./camera-rig.js";
import { sampleCityBuildingsFromArtwork } from "./city-textures.js";
import { buildNightCityLandmarks } from "./city-landmarks.js";
import { OVERVIEW } from "../data/overview.js";
import { makeLightPlan, makeRelief } from "./surfaces.js";
import { buildInstancedSkyline } from "./city-buildings.js";
import { buildNightCityTerrain } from "./city-terrain.js";
import { buildDistrictHoloLabels, Pins3DLayer } from "./pins-3d.js";

/**
 * Interactive 3D WebGL2 engine mounting directly into a full-screen container.
 */
export class NightCity3DEngine {
  /**
   * @param {object} options
   * @param {HTMLElement} options.container
   * @param {string} options.mapImageUrl
   * @param {"ru"|"en"} [options.lang="en"]
   * @param {(pinId: string) => void} [options.onSelectPin]
   * @param {(coords: { x: number, y: number, district: string }, event: PointerEvent) => void} [options.onGroundClick]
   * @param {(info: { buildingCount: number }) => void} [options.onReady]
   */
  constructor(options) {
    this.container = options.container;
    this.baseMapUrl = options.mapImageUrl;
    this.previewUrl = options.previewUrl;
    this.mapImageUrl = this.previewUrl || this.baseMapUrl;
    this.lang = options.lang ?? "en";
    this.districtPalette = options.districtPalette ?? null;
    this.onSelectPin = options.onSelectPin ?? (() => {});
    this.onGroundClick = options.onGroundClick ?? (() => {});
    this.onReady = options.onReady ?? (() => {});

    this.mode = MODES.includes(options.mode) ? options.mode : "agent";
    this.onReset = options.onReset;
    this.onDetailError = options.onDetailError;
    this.economy = !!options.economy;
    this.onFrame = options.onFrame;
    this._paused = false;
    this._imageRevision = 0;
    this._diorama = true;
    this.placeMode = false;
    this._disposed = false;
    this._rafId = null;
    this._lastTime = performance.now();
    this._elapsed = 0;

    this._raycaster = new THREE.Raycaster();
    this._ndc = new THREE.Vector2();

    if (this.previewUrl && globalThis.createImageBitmap && globalThis.fetch)
      this._artwork = artworkStream(this.baseMapUrl);
    // Start the street packet once core modules have arrived, before the
    // synchronous scene setup. Reuse these exact module promises below.
    if (this.#backgroundDetails()) {
      this._packet = import("./street-renderer.js");
      // The overview link was requested by the map loader. With enough
      // bandwidth the decoder can already start alongside WebGL setup.
      if (allowOverlap(this.previewUrl)) this._artwork?.preload();
      Promise.allSettled([this._packet]).then(() => {
        if (this.#backgroundDetails()) this._artwork?.preload();
      });
    }
    this.#initScene();
    this.#loadArtworkAndBuildCity();
    if (this.renderer.extensions.has("KHR_parallel_shader_compile")) {
      this.renderer.compile(this.scene, this.camera);
      // Compile heavier street variants before creating the large sign atlases.
      this._finishes = makeFinishes(this.renderer, this.camera, this.scene, { plan: null, relief: null });
    }
  }

  #initScene() {
    const width = Math.max(320, this.container.clientWidth || window.innerWidth);
    const height = Math.max(240, this.container.clientHeight || window.innerHeight);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x0f1a24);
    this.scene.fog = new THREE.FogExp2(0x0f1a24, 0.0014);

    this.camera = new THREE.PerspectiveCamera(46, width / height, STREET_NEAR, 900);

    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: "high-performance",
    });
    // Three's per-material info logs synchronously drain the GPU queue on
    // ANGLE. Keep full diagnostics available to developers on demand.
    this.renderer.debug.checkShaderErrors = new URLSearchParams(location.search).has("ncmDebug");
    this.renderer.setPixelRatio(this.#pixelRatio());
    this.renderer.setSize(width, height);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this._transition = new ViewTransition(this.renderer);
    this.renderer.domElement.className = "ncm3d-canvas";
    this.container.appendChild(this.renderer.domElement);

    // Balanced cool-sky / warm-ground lighting for crisp solid architectural volumes
    const hemi = new THREE.HemisphereLight(0xaad8f5, 0x1a1e24, 0.9);
    this.scene.add(hemi);

    // Bespoke 3D Hero Landmarks
    this._landmarks = buildNightCityLandmarks(THREE, this.districtPalette);
    this.scene.add(this._landmarks.group);

    this._reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)");
    this._motionTimer = null;
    this._streetTime = 0;

    // District floating holographic labels
    this._districtLabels = buildDistrictHoloLabels(THREE, this.lang);
    this.scene.add(this._districtLabels.group);

    // 3D Pins & Pings layer
    this.pinsLayer = new Pins3DLayer(THREE);
    this.scene.add(this.pinsLayer.group);
    this.scene.add(this.pinsLayer.pingGroup);

    // Damped 3D Camera Rig
    this.cameraRig = new NightCityCameraRig({
      THREE,
      camera: this.camera,
      domElement: this.renderer.domElement,
      onReset: () => {
        this.frame();
        this.onReset?.();
      },
      onPointerMove: (event) => {
        if (event.buttons) this.wake();
        else this.#handlePointerHover(event);
      },
      onCanvasClick: (event) => this.#handleCanvasClick(event),
    });

    // Clear hovered pin label immediately when pointer leaves canvas
    this._onPointerLeave = () => {
      this._pendingHover = null;
      this.pickHint = null;
      this.pinsLayer?.setHovered(null);
      this.wake();
      if (this.renderer?.domElement) {
        this.renderer.domElement.style.cursor = "";
      }
    };
    this.renderer.domElement.addEventListener("pointerleave", this._onPointerLeave);

    this.#listen();
    this.frame();
    this.cameraRig.syncImmediate();
    applyPresentation(this);
  }

  #listen() {
    this._wakeEvents = new AbortController();
    // Resize listener
    this._resizeObserver = new ResizeObserver(() => this.#handleResize());
    this._resizeObserver.observe(this.container);

    const signal = this._wakeEvents.signal;
    this.renderer.domElement.addEventListener(
      "wheel",
      (e) => {
        if (e.deltaY < 0 && this.cameraRig.distance < 135 && (this.mode === "night" || this.mode === "agent"))
          this.prepareStreets();
      },
      { signal, passive: true },
    );
    const wake = () => this.wake();
    for (const ev of ["wheel", "pointerdown", "pointerup"])
      this.renderer.domElement.addEventListener(ev, wake, { signal, passive: true });
    for (const ev of ["keydown", "keyup", "focus"]) window.addEventListener(ev, wake, { signal });
    document.addEventListener("visibilitychange", wake, { signal });
  }

  #loadArtworkAndBuildCity() {
    const loader = new THREE.TextureLoader();
    loader.load(
      this.mapImageUrl,
      (texture) => {
        if (this._disposed) {
          texture.dispose();
          return;
        }
        texture.colorSpace = THREE.SRGBColorSpace;
        texture.generateMipmaps = true;
        texture.minFilter = THREE.LinearMipmapLinearFilter;
        texture.magFilter = THREE.LinearFilter;
        texture.anisotropy = Math.min(16, this.renderer.capabilities.getMaxAnisotropy());

        this._groundTexture = texture;
        // Preview texels must never change zoning, heights or collision results.
        const baked = this.previewUrl && this.mapImageUrl === this.previewUrl;
        if (baked && this.#backgroundDetails() && allowOverlap(this.previewUrl)) this._artwork?.preload();
        this._terrain = buildNightCityTerrain(
          THREE,
          texture,
          texture.image,
          baked ? atob(OVERVIEW.mask) : null,
        );
        this._terrain.setDioramaMode(this._diorama);
        this.scene.add(this._terrain.group);
        this._landmarks?.setMapTexture?.(texture);
        if (this.renderer.extensions.has("KHR_parallel_shader_compile"))
          this.renderer.compile(this._terrain.group, this.camera, this.scene);

        this._roads = buildViaducts(this._terrain.heightAt);
        this._landmarks.landscape(this._terrain.heightAt, this._roads.samples);
        this.scene.add(this._roads.group);
        if (this.renderer.extensions.has("KHR_parallel_shader_compile"))
          this.renderer.compile(this._roads.group, this.camera, this.scene);
        const buildingList = baked
          ? OVERVIEW.lots.map((lot) => ({ ...lot }))
          : sampleCityBuildingsFromArtwork(texture.image, this._landmarks.exclusions, this._roads.samples);
        faceStreets(buildingList, this._roads.routes);
        buildingList.push(...outposts());
        const authored = planFrontages([], this._roads, this._terrain.heightAt);
        const reserve = barriers(this._roads, this._landmarks.group, authored);
        this.parcelReport = fitSites(buildingList, reserve, this._terrain.heightAt);
        this._skyline = buildInstancedSkyline(THREE, buildingList, this.districtPalette);
        this.scene.add(this._skyline.group);
        if (this.renderer.extensions.has("KHR_parallel_shader_compile"))
          this.renderer.compile(this._skyline.group, this.camera, this.scene);
        // The global shaders need the original lamp plan even at city scale.
        authored.furnishLots(buildingList);
        this._surfaces = { plan: makeLightPlan(authored.lamps, buildingList), relief: makeRelief() };
        if (this._finishes) {
          for (const material of [this._finishes.prop, this._finishes.panel]) {
            material.uniforms.uLightPlan.value = this._surfaces.plan;
            material.uniforms.uRelief.value = this._surfaces.relief;
          }
        }
        // Use the shader compilation window to prepare signs and collision
        // routes before the first camera flight. The optional passes must
        // never prevent the overview itself from opening.
        this._streetInput = { buildingList, authored, reserve };
        if (this.#backgroundDetails()) {
          if (this._finishes) {
            try {
              for (const sign of finishSteps(loadSigns(this._finishes, authored)))
                this.renderer.initTexture(sign);
            } catch {
              this._finishes.dispose();
              this._finishes = null;
            }
          }
          // Street layout is sliced in buildDetails alongside the model packet.
        }
        this._halos = lightHalos(buildingList, authored.glows);
        this.scene.add(this._halos);
        this.#syncShadowBudget();

        applyPresentation(this);
        if (this._pendingImage) {
          this.setMapImage(this._pendingImage, this._pendingDiorama);
          this._pendingImage = null;
        }
        this.onReady({ buildingCount: this._skyline.count });
      },
      undefined,
      () => {
        if (this._disposed) return;
        if (this.previewUrl && this.mapImageUrl === this.previewUrl) {
          this.previewUrl = null;
          this.mapImageUrl = this.baseMapUrl;
          this.#loadArtworkAndBuildCity();
          return;
        }
        // Clean dark ground fallback if custom image fails to load
        const fallback = new THREE.Mesh(
          new THREE.PlaneGeometry(WORLD_WIDTH, WORLD_HEIGHT),
          new THREE.MeshStandardMaterial({ color: 0x090e18, roughness: 0.8 }),
        );
        fallback.rotation.x = -Math.PI / 2;
        this.scene.add(fallback);
        this._fallback = fallback;
        this.wake();
        this.onReady({ buildingCount: 0 });
      },
    );
  }

  #needsStreets() {
    return (
      (this.mode === "night" || this.mode === "agent") &&
      Math.min(this.cameraRig.distance, this.cameraRig.currentDistance) < 72
    );
  }

  #backgroundDetails() {
    return (
      !this._disposed &&
      !this._paused &&
      !this.economy &&
      !globalThis.navigator?.connection?.saveData &&
      this._diorama &&
      !!this.previewUrl &&
      (this.mode === "agent" || this.mode === "night")
    );
  }

  // Start the optional work only once the overview has been submitted.
  prepareStreets() {
    if (this._disposed || this._paused || this._streets || this._streetTask || this._streetFailed) return;
    this._requested = true;
    if (!this._streetInput) return;
    this._streetTask = this.#buildDetails()
      .catch((error) => {
        this._streetFailed = true;
        if (!this._disposed && !this._paused) this.onDetailError?.();
        console.warn("[cpr-night-city-map] Streets unavailable, keeping city view", error);
      })
      .finally(() => {
        this.#clearDetailNotice();
        this._streetTask = null;
        this.wake();
      });
  }

  #clearDetailNotice() {
    window.clearTimeout(this._detailNotice);
    this._detailNotice = null;
    if (this.container) delete this.container.dataset.streetLoad;
  }

  async #buildDetails() {
    const active = () => !this._disposed;
    const input = this._streetInput;
    const run = (steps) => inSlices(steps, active, this.cameraRig.moving ? 1.8 : 3, nextFrame);
    // On-demand planning can run before the Blender payload arrives.
    // Wait for both branches to settle before disposing a partial kit.
    let kit, streets;
    try {
      const [asset, prep] = await Promise.allSettled([
        this._packet ?? import("./street-renderer.js"),
        Promise.resolve().then(async () => {
          if (!active()) return null;
          kit = this._finishes ?? makeFinishes(this.renderer, this.camera, this.scene, this._surfaces);
          this._finishes = null;
          const signs = kit.atlas ? [] : await run(loadSigns(kit, input.authored));
          if (!active()) return null;
          const upload = async () => {
            for (const sign of signs) {
              if (!active()) return;
              await uploadArtwork(this.renderer, sign, active);
            }
          };
          const [plan, textures] = await Promise.allSettled([
            run(streetPlan(input, this._roads, this._terrain.heightAt)),
            upload(),
          ]);
          if (plan.status === "rejected") throw plan.reason;
          if (textures.status === "rejected") throw textures.reason;
          return plan.value;
        }),
      ]);
      if (!active()) return;
      if (asset.status === "rejected") throw asset.reason;
      if (prep.status === "rejected") throw prep.reason;
      this._assetsReady = true;
      this.wake();
      const meshes = asset.value.streetMeshes(this._roads, input.authored, prep.value, this._surfaces, kit);
      streets = await run(meshes);
      if (!streets || !active()) return;
      this._streetInput = null;
      const programs = this.renderer.compileAsync(streets.group, this.camera, this.scene);
      const batches = viewBatches([streets.group]);
      await Promise.all([programs, run(batches.prime())]);
      if (!active()) return;
      this._streetBatches = batches;
      this._streets = streets;
      this.scene.add(streets.group);
    } finally {
      if (!streets) kit?.dispose();
      else if (this._streets !== streets) streets.dispose();
    }
  }

  #streamDetails() {
    if (!this._terrain) return;
    const wants = this.#needsStreets();
    if (wants || this._requested || this.mode === "night" || (this._submitted && this.#backgroundDetails()))
      this.prepareStreets();
    if (wants && this._streetTask && !this._detailNotice) {
      this._detailNotice = window.setTimeout(() => {
        if (this.container && this.#needsStreets() && !this._streets)
          this.container.dataset.streetLoad = this.lang === "ru" ? "Загрузка улиц…" : "Loading streets…";
      }, 500);
    } else if (!wants && this._detailNotice) this.#clearDetailNotice();
    if (
      this.mapImageUrl === this.previewUrl &&
      !this._loadingUrl &&
      !this._upgradeFailed &&
      this._diorama &&
      (this.mode === "classic" ||
        ((wants || this.#backgroundDetails()) && (this._assetsReady || this._streetFailed)))
    )
      this.#replaceTexture(this.baseMapUrl);
  }

  /**
   * Live-update the 3D color palette for every Night City district (skyline,
   * hero landmarks, Badlands mountain mesh & urban base tint) in < 1ms!
   *
   * @param {Record<string, string>} palette
   */
  setDistrictPalette(palette) {
    this.districtPalette = palette;
    applyPresentation(this);
  }

  /**
   * Swap the ground underlay texture live (e.g. Photorealistic Satellite <-> Tactical Blueprint)
   * without restarting the 3D engine or losing camera position!
   *
   * @param {string} url
   */
  setMapImage(url, dioramaMode = true) {
    if (!url || this._disposed) return;
    this._pendingDiorama = dioramaMode;
    if (!this._terrain) {
      this._pendingImage = url;
      return;
    }
    // Never swap the full satellite layer back to the overview between styles.
    this.#replaceTexture(url);
  }

  #applyLayer(url, texture) {
    const diorama = this._pendingDiorama ?? this._diorama;
    if (this._diorama === diorama && this._groundTexture === texture) return;
    const prev = this._groundTexture;
    const previousUrl = this.mapImageUrl;
    // Keep the old image, road visibility and material mode in sync until upload completes.
    if (this._diorama !== diorama || previousUrl !== this.previewUrl) this.#capture();
    this._groundTexture = texture;
    this._terrain.setMapTexture(texture);
    this._skyline?.setMapTexture?.(texture);
    this._landmarks?.setMapTexture?.(texture);
    this.mapImageUrl = url;
    this._diorama = diorama;
    this._terrain.setDioramaMode(diorama);
    this._roads.group.visible = this.mode !== "classic" && diorama;
    // Keep at most one alternate, and never cache custom images or previews.
    if (prev !== texture) {
      if (this.previewUrl && previousUrl !== this.previewUrl && !this.economy) {
        this._alternate = { url: previousUrl, texture: prev };
      } else prev?.dispose();
    }
    this.wake();
  }

  async #replaceTexture(url) {
    if (url === this._loadingUrl) return;
    const revision = ++this._imageRevision;
    this._loadingUrl = null;
    if (url === this.mapImageUrl) return this.#applyLayer(url, this._groundTexture);
    if (url === this._alternate?.url) {
      const next = this._alternate.texture;
      this._alternate = null;
      return this.#applyLayer(url, next);
    }
    this._alternate?.texture.dispose();
    this._alternate = null;
    this._loadingUrl = url;
    const current = () => !this._disposed && revision === this._imageRevision;
    let texture;
    try {
      if (url === this.baseMapUrl && this.previewUrl && this._artwork) {
        texture = await this._artwork.texture(current);
        if (!current()) {
          texture?.dispose();
          return;
        }
      }
      texture ??= await new THREE.TextureLoader().loadAsync(url);
      if (!current()) {
        texture.dispose();
        return;
      }
      texture.colorSpace = THREE.SRGBColorSpace;
      texture.generateMipmaps = true;
      texture.minFilter = THREE.LinearMipmapLinearFilter;
      texture.magFilter = THREE.LinearFilter;
      texture.anisotropy = Math.min(16, this.renderer.capabilities.getMaxAnisotropy());
      await uploadArtwork(this.renderer, texture, current);
      if (!current()) {
        texture.dispose();
        return;
      }
    } catch (error) {
      texture?.dispose();
      if (!current()) return;
      this._loadingUrl = null;
      this._upgradeFailed = true;
      console.warn("[cpr-night-city-map] Texture unavailable, keeping current layer", error);
      return;
    }
    this._loadingUrl = null;
    this.#applyLayer(url, texture);
  }

  /**
   * Update rendered 3D map pins.
   *
   * @param {Array<object>} pins
   * @param {string|null} [selectedPinId]
   */
  setPins(pins, selectedPinId = null, bypassLod = false) {
    this.pinsLayer.setBypassLod(bypassLod);
    this.pinsLayer.setPins(pins, selectedPinId);
    this.pinsLayer.hasTarget = !!selectedPinId;
    this.wake();
  }

  /**
   * Toggle interactive pin-placement cursor mode.
   *
   * @param {boolean} active
   */
  setPlaceMode(active) {
    this.placeMode = Boolean(active);
    this._pendingHover = null;
    this.pickHint = null;
    this.wake();
    if (active) {
      this.pinsLayer.setHovered(null);
      this.renderer.domElement.style.cursor = "";
    }
    this.renderer.domElement.classList.toggle("is-placing", this.placeMode);
  }

  /**
   * Fly camera smoothly to a 2D pixel coordinate on Night City in dramatic 3D close-up!
   *
   * @param {number} px
   * @param {number} py
   * @param {number} [distance=38]
   */
  flyToPixel(px, py, distance = 38) {
    const world = pixelToWorld(px, py);
    this.cameraRig.flyTo(world.x, world.z, distance);
    this.cameraRig.target.y = 0;
    this.#finishFlight();
  }

  /**
   * Spawn a 3D expanding radar ping shockwave at pixel coordinates.
   *
   * @param {{ x: number, y: number, color?: string }} ping
   */
  spawnPing(ping) {
    this.pinsLayer.spawnPing(ping);
    this.wake();
  }

  #setRaycasterFromEvent(event) {
    const rect = this.renderer.domElement.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return false;
    this._ndc.set(
      ((event.clientX - rect.left) / rect.width) * 2 - 1,
      -((event.clientY - rect.top) / rect.height) * 2 + 1,
    );
    this._raycaster.setFromCamera(this._ndc, this.camera);
    return true;
  }

  #ground(event) {
    const base = this.cameraRig.raycastGround(event.clientX, event.clientY);
    const scale = this._roads?.group.scale.y || 1;
    const p = surfaceAt(
      this._raycaster,
      this._roads?.group,
      scale,
      base,
      this._diorama ? this._terrain : null,
      event.ctrlKey,
      this._streets?.flights ?? this._streetInput?.authored.flights,
    );
    if (!p) return null;
    const px = worldToPixel(p.x, p.z);
    return {
      ...px,
      elevation: Math.max(0, Math.round((p.y / scale) * 1000) / 1000),
      district: detectDistrict(px.x, px.y),
    };
  }

  #handlePointerHover(event) {
    if (this.placeMode) {
      this.pinsLayer.setHovered(null);
      // Coalesce pointer events before raycasting the road mesh. Clicks
      // still use their own coordinates synchronously.
      this._pendingHover = event;
      this.wake();
      return;
    }
    if (!this.#setRaycasterFromEvent(event)) return;
    const hitId = this.pinsLayer.pickPin(this._raycaster);
    if (hitId !== this.pinsLayer._hoveredId) this.wake();
    this.pinsLayer.setHovered(hitId);
    this.renderer.domElement.style.cursor = hitId ? "pointer" : "";
  }

  #handleCanvasClick(event) {
    if (!this.#setRaycasterFromEvent(event)) return;

    if (!this.placeMode && !event.shiftKey && !event.altKey) {
      const hitId = this.pinsLayer.pickPin(this._raycaster);
      if (hitId) {
        this.onSelectPin(hitId);
        return;
      }
    }

    const coords = this.#ground(event);
    if (coords) this.onGroundClick(coords, event);
  }

  #handleResize() {
    if (this._disposed || this._paused) return;
    const width = Math.max(320, this.container.clientWidth || window.innerWidth);
    const height = Math.max(240, this.container.clientHeight || window.innerHeight);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    const size = this.renderer.getSize(new THREE.Vector2());
    if (width !== size.x || height !== size.y) {
      this._transition.reset();
      this.renderer.setSize(width, height);
    }
    this.wake();
  }

  #pixelRatio() {
    // Reallocating the MSAA backbuffer during a flight stalls the GPU and blurs the street.
    return this.economy ? 1 : Math.min(2, Math.max(1.25, window.devicePixelRatio || 1));
  }

  #syncShadowBudget() {
    this._batches?.restore();
    if (this.economy) {
      this._sun?.dispose();
      this._sun = null;
    } else if (this._skyline && !this._sun) {
      this._skyline.update();
      this._roads.update();
      this._sun = captureCityDepth(this.renderer, [this._landmarks, this._skyline, this._roads]);
    }
  }

  setEconomy(active) {
    if (active === this.economy) return;
    this._transition.reset();
    if (active) {
      this._alternate?.texture.dispose();
      this._alternate = null;
    }
    this.economy = active;
    this.#syncShadowBudget();
    applyPresentation(this);
    this.renderer.setPixelRatio(this.#pixelRatio());
    this.#handleResize();
  }

  #capture() {
    if (!this._submitted || this._paused || this._disposed || this._reduced?.matches || document.hidden)
      return;
    this._transition.capture(this.scene, this.camera);
  }

  #finishFlight() {
    if (this._submitted && crossesStreet(this.cameraRig)) {
      this.#capture();
      this.cameraRig.syncImmediate();
    }
    this.wake();
  }

  setViewPreset(preset) {
    this.cameraRig.setViewPreset(preset);
    this.#finishFlight();
  }

  setMode(mode, pin, lock) {
    if (!MODES.includes(mode) || mode === this.mode) return;
    this.#capture();
    this.mode = mode;
    applyPresentation(this);
    if (!lock) this.frame(pin);
  }

  frameDistrict(id) {
    if (!Object.hasOwn(DISTRICT_VIEWS, id)) return;
    this.tour = id;
    const [px, py, height, distance, azimuth, polar] = DISTRICT_VIEWS[id];
    const { x, z } = pixelToWorld(px, py);
    const rig = this.cameraRig;
    const narrow = this.container.clientWidth < this.container.clientHeight;
    rig.reset();
    rig.target.set(x, height, z);
    rig.distance = narrow && !id.startsWith("foot-") ? distance * 1.31 : distance;
    rig.autoTilt = false;
    rig.polar = polar;
    rig.azimuth = azimuth;
    this.#finishFlight();
  }

  frame(pin = null) {
    this.tour = null;
    const rig = this.cameraRig,
      night = this.mode === "night";
    const scale = this._landmarks.group.scale.y;
    rig.reset();
    if (this.mode !== "classic" || pin) {
      const h = pin ? heightFor(pin) : 0;
      const club = night && pin?.id === "nc-afterlife";
      const stadium = night && pin?.id === "nc-dogtown-stadium";
      const dist = pin
        ? (club ? 16.9 : stadium ? 33 : night ? 31 : 47) + (h > 12 ? (night ? 16 : 9) : 0)
        : night
          ? 75
          : 148;
      const angle = night ? (club ? -0.37 : pin ? -0.72 : -0.54) : pin ? -0.36 : -0.19;
      const shift = this.container.clientWidth > 830 ? dist * 0.09 : 0;
      const p = pin ? pixelToWorld(pin.x, pin.y) : { x: 0, z: night ? 6 : 10 };
      rig.target.set(
        p.x - shift * Math.cos(angle),
        stadium ? 4.65 : pin ? h * scale * 0.51 : night ? 5 : 0,
        p.z + shift * Math.sin(angle),
      );
      rig.polar = night ? (club ? 0.91 : stadium ? 1.13 : pin ? 1.24 : 1.125) : pin ? 0.92 : 0.71;
      rig.autoTilt = !night;
      rig.azimuth = angle;
      rig.distance = dist;
    }
    this.#finishFlight();
  }

  wake() {
    if (this._paused || this._disposed || document.hidden || this._rafId !== null) return;
    if (this._motionTimer !== null) {
      cancelAnimationFrame(this._motionTimer);
      this._motionTimer = null;
    }
    this._rafId = window.requestAnimationFrame(() => this.#loop());
  }

  #loop() {
    if (this._disposed) return;
    this._rafId = null;
    // Do not compile and draw a partial city while waiting for the base texture.
    if (this._paused || (!this._terrain && !this._fallback)) return;

    const now = performance.now();
    const frameMs = now - this._lastTime;
    const dt = Math.min(0.05, frameMs / 1000);
    this._lastTime = now;
    this._elapsed += dt;

    this.cameraRig.update(dt);
    // Resume the damped flight even after an expensive frame.
    if (this.placeMode && this._pendingHover) {
      const event = this._pendingHover;
      this._pendingHover = null;
      if (this.#setRaycasterFromEvent(event)) this.pickHint = this.#ground(event);
    }
    // Subtle landmark animations (Arasaka holographic halo, Spaceport & Stadium beacons)
    for (const part of this._landmarks.animatedParts) {
      if (part.kind === "spin") {
        part.mesh.rotation.z = this._elapsed * part.speed;
      } else if (part.kind === "pulse") {
        const s = 0.85 + Math.sin(this._elapsed * part.speed) * 0.3;
        part.mesh.scale.setScalar(s);
      }
    }

    const power = this.mode === "night" ? (this.mood === 2 ? 0.115 : this.mood === 1 ? 0.71 : 1) : 1;
    this.#streamDetails();
    if (this._skyline && this._power !== power) {
      this._power = power;
      for (const root of [this._terrain.group, this._landmarks.group, this._skyline.group, this._roads.group])
        root.traverse((o) => {
          const m = o.material;
          if (m?.uniforms?.uPower) m.uniforms.uPower.value = power;
          if (m?.isMeshBasicMaterial) {
            m.userData.cityBase ??= m.color.clone();
            m.color.copy(m.userData.cityBase).multiplyScalar(Math.max(0.09, power));
          }
        });
    }
    if (this._halos) this._halos.visible = this.mode === "night" && !this.economy && power > 0.2;
    this._terrain?.update(this._elapsed);
    this._landmarks?.update(this._elapsed);
    this._skyline?.update(this.camera, this.economy);
    this._roads?.update(this.camera, this.economy);
    if (
      !this.economy &&
      !this._reduced?.matches &&
      this.mode === "night" &&
      this.cameraRig.currentDistance < 33
    )
      this._streetTime += Math.min(0.2, frameMs * 0.001);
    const live = this._streets?.update(this, this._streetTime);
    this.pinsLayer.update(
      this._elapsed,
      dt,
      this.camera,
      this.cameraRig.currentDistance,
      this.mode,
      this._landmarks.group.scale.y,
    );

    // Smoothly fade yellow CDPR district callout banners + vertical stems out when diving into street level
    if (this._districtLabels?.setFade) {
      const dist = this.cameraRig.currentDistance;
      const alpha = Math.max(0, Math.min(1, (dist - 62) / 30));
      this._districtLabels.setFade(
        !this.atlasActive && this.mode === "classic" && this.pinsLayer.showIcons !== false ? alpha : 0,
      );
    }

    if (this._skyline) {
      this._batches ??= viewBatches([this._skyline.group, this._roads.group]);
      this._batches.draw(this.camera);
      this._streetBatches?.draw(this.camera);
    }
    this.renderer.render(this.scene, this.camera);
    const blending = this._transition.draw(now);
    if (!this._submitted) {
      this._submitted = true;
      if (this.#backgroundDetails())
        window.setTimeout(() => {
          if (this.#backgroundDetails()) this.prepareStreets();
        }, 0);
    }
    this.onFrame?.(this);
    if (blending || this.cameraRig.moving || this.pinsLayer._pings.length) this.wake();
    else if (live && this._motionTimer === null) {
      // Let the display pace motion, with a ceiling near 60 Hz. Direct input
      // still wakes the next frame independently of the animation budget.
      const next = () => {
        if (performance.now() - this._lastTime < 14) {
          this._motionTimer = window.requestAnimationFrame(next);
          return;
        }
        this._motionTimer = null;
        if (!this._paused && !this._disposed && !document.hidden && this._rafId === null) this.#loop();
      };
      this._motionTimer = window.requestAnimationFrame(next);
    }
  }

  // A single, short-lived warm scene. No key handlers, pings, user pins or
  // ongoing animation survive closing the overlay.
  suspend() {
    if (
      !this._skyline ||
      !this._diorama ||
      this._disposed ||
      this._streetFailed ||
      (this.mapImageUrl !== this.baseMapUrl && this.mapImageUrl !== this.previewUrl) ||
      this.renderer.getContext().isContextLost()
    )
      return false;
    this._paused = true;
    this._transition.reset();
    this._alternate?.texture.dispose();
    this._alternate = null;
    this._pendingDiorama = this._diorama;
    this._imageRevision++;
    this._loadingUrl = null;
    if (this._rafId !== null) window.cancelAnimationFrame(this._rafId);
    this._rafId = null;
    window.cancelAnimationFrame(this._motionTimer);
    this._motionTimer = null;
    this.#clearDetailNotice();
    this._wakeEvents.abort();
    this._resizeObserver.disconnect();
    this.cameraRig.destroy();
    this.setPlaceMode(false);
    this.pinsLayer.setHovered(null);
    this.pinsLayer.dispose();
    this.renderer.domElement.style.cursor = "";
    this.renderer.domElement.remove();
    this.container = null;
    return true;
  }

  resume(container, mode, palette) {
    this._paused = false;
    this._upgradeFailed = false;
    this.container = container;
    delete container.dataset.loading;
    container.append(this.renderer.domElement);
    this.cameraRig.resume();
    this.#listen();
    const oldMode = this.mode;
    this.mode = mode;
    if (JSON.stringify(palette) !== JSON.stringify(this.districtPalette) || mode !== oldMode)
      this.setDistrictPalette(palette);
    this._lastTime = performance.now();
    this._submitted = false;
    this.frame();
    this.cameraRig.syncImmediate();
    this.#handleResize();
  }

  dispose() {
    if (this._disposed) return;
    this._disposed = true;
    if (this._rafId !== null) window.cancelAnimationFrame(this._rafId);
    this._wakeEvents.abort();
    this._fallback?.material.dispose();
    this._fallback?.geometry.dispose();
    this._resizeObserver?.disconnect();
    if (this._onPointerLeave) {
      this.renderer?.domElement?.removeEventListener("pointerleave", this._onPointerLeave);
    }
    this.cameraRig?.destroy();
    this._landmarks?.dispose();
    this._skyline?.dispose();
    window.cancelAnimationFrame(this._motionTimer);
    window.clearTimeout(this._detailNotice);
    this._batches = null;
    this._streetBatches = null;
    this._artwork?.dispose();
    this._streetInput = null;
    this._streets?.dispose();
    this._finishes?.dispose();
    this._surfaces?.plan.dispose();
    this._surfaces?.relief.dispose();
    this._districtLabels?.dispose();
    this.pinsLayer?.dispose();
    this._roads?.dispose();
    this._halos?.dispose();
    this._sun?.dispose();
    this._terrain?.dispose();
    this._groundTexture?.dispose();
    this._alternate?.texture.dispose();
    this._transition?.dispose();
    this.renderer?.domElement?.remove();
    const release = () => {
      this.renderer?.dispose();
      this.renderer?.forceContextLoss();
    };
    if (this._streetTask && this._assetsReady) this._streetTask.finally(release);
    else release();
  }
}
