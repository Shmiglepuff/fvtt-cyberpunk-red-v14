import { addNeighbourhoods } from "./neighbourhoods.js";
import { DOGTOWN_MESH } from "../data/dogtown-mesh.js";
import { ANCHORS } from "../data/anchors.js";
import { combineLandmarks } from "./batch.js";
/**
 * Custom 3D landmarks registered against the Night City Satellite Map (Arasaka Tower, Corpo Plaza
 * cluster, Megabuildings H2–H11, Morro Rock Spaceport & Cable-Stayed Bay
 * Bridge, Dogtown EBM Petrochem Stadium & Black Sapphire, Konpeki Plaza, and
 * Badlands Radio Outpost).
 */

import { detectDistrict, pixelToWorld } from "./coords.js";
import { createHoloArchMaterial } from "./city-buildings.js";
import {
  DEFAULT_DISTRICT_PALETTE,
  deriveDistrictShaderColors,
  DISTRICT_PALETTE_ORDER,
  normalizeDistrictPalette,
} from "../state/district-palettes.js";

function addPart(THREE, parent, geometry, material, x = 0, y = 0, z = 0, rotY = 0) {
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.set(x, y, z);
  if (rotY) mesh.rotation.y = rotY;
  parent.add(mesh);
  return mesh;
}

/**
 * Arasaka Tower — smoked obsidian-glass stepped megatower on the north side of Corpo Plaza.
 */
function buildArasakaTower(THREE, mats, animatedParts) {
  const pos = pixelToWorld(...ANCHORS["nc-arasaka-tower"]);
  const group = new THREE.Group();
  group.position.set(pos.x, 0, pos.z);

  addBlenderMesh(THREE, group, DOGTOWN_MESH.arasaka, mats);
  // Two directionally correct signs recessed between the executive floors.
  const plate = document.createElement("canvas");
  plate.width = 768;
  plate.height = 192;
  const g = plate.getContext("2d");
  g.fillStyle = "#0c1421";
  g.fillRect(0, 0, 768, 192);
  g.fillStyle = "#ff3551";
  g.font = "900 142px Arial";
  g.textAlign = "center";
  g.fillText("ARASAKA", 384, 147, 716);
  const texture = new THREE.CanvasTexture(plate);
  texture.colorSpace = THREE.SRGBColorSpace;
  const panel = new THREE.MeshBasicMaterial({ map: texture, toneMapped: false });
  for (const sign of [-1, 1]) {
    addPart(
      THREE,
      group,
      new THREE.PlaneGeometry(2.74, 0.69),
      panel,
      0,
      18.3,
      1.763 * sign,
      sign < 0 ? Math.PI : 0,
    );
  }
  // Tiered public forecourt inside the elevated loop.
  addPart(THREE, group, new THREE.CylinderGeometry(3.68, 3.83, 0.21, 48), mats.darkMetal, 0, 0.052, 0);
  for (const r of [3.56, 3.72]) {
    const ring = addPart(
      THREE,
      group,
      new THREE.TorusGeometry(r, 0.039, 6, 96),
      mats.crimsonAccent,
      0,
      0.164,
      0,
    );
    ring.rotation.x = Math.PI / 2;
  }
  return { group, exclusion: { x: pos.x, z: pos.z, radius: 4.16 } };
}

/**
 * Brutalist Octagonal Concrete Night City Megabuilding (H2–H11) with vertical
 * structural ribs, recessed mid-skybridge belt & rooftop mechanical crown.
 */
function buildMegabuilding(THREE, px, py, height, mats) {
  const pos = pixelToWorld(px, py);
  const group = new THREE.Group();
  group.position.set(pos.x, 0, pos.z);

  addPart(
    THREE,
    group,
    new THREE.CylinderGeometry(2.45, 2.75, height * 0.24, 8),
    mats.concrete,
    0,
    height * 0.12,
    0,
  );
  addPart(
    THREE,
    group,
    new THREE.CylinderGeometry(2.05, 2.22, height * 0.42, 8),
    mats.steel,
    0,
    height * 0.45,
    0,
  );
  // Recessed mid-building mechanical atrium band
  addPart(
    THREE,
    group,
    new THREE.CylinderGeometry(1.88, 1.92, height * 0.08, 8),
    mats.obsidian,
    0,
    height * 0.7,
    0,
  );
  addPart(
    THREE,
    group,
    new THREE.CylinderGeometry(2.02, 2.12, height * 0.24, 8),
    mats.steel,
    0,
    height * 0.86,
    0,
  );

  // 4 external structural mega-buttress columns framing the octagonal tower
  for (let i = 0; i < 4; i += 1) {
    const a = (i * Math.PI) / 2 + Math.PI / 4;
    addPart(
      THREE,
      group,
      new THREE.BoxGeometry(0.38, height * 0.94, 0.38),
      mats.concrete,
      Math.cos(a) * 2.1,
      height * 0.47,
      Math.sin(a) * 2.1,
      a,
    );
  }

  // Housing galleries attached to each face with a recessed central shaft.
  const floorCount = 6;
  for (let i = 0; i < 8; i++) {
    const g = new THREE.Group();
    group.add(g);
    g.rotation.y = ((i + 0.5) * Math.PI) / 4;
    for (let k = 0; k < floorCount; k++) {
      const level = (0.256 + k * 0.067) * height;
      const front = 2.06 - 0.025 * k;
      addPart(
        THREE,
        g,
        new THREE.BoxGeometry(1.43, height * 0.049, 0.39),
        mats.obsidian,
        0,
        level + 0.16,
        front,
      );
      addPart(THREE, g, new THREE.BoxGeometry(1.58, 0.075, 0.46), mats.darkMetal, 0, level, front);
      if ((i + k) % 4 === 0)
        addPart(
          THREE,
          g,
          new THREE.BoxGeometry(0.61, 0.055, 0.064),
          mats.amberAccent,
          0.32,
          level + 0.012,
          front + 0.235,
        );
    }
    for (const side of [-1, 1]) {
      addPart(
        THREE,
        g,
        new THREE.BoxGeometry(0.143, height * 0.61, 0.61),
        mats.darkMetal,
        side * 0.762,
        height * 0.48,
        1.96,
      );
      addPart(
        THREE,
        g,
        new THREE.BoxGeometry(0.067, height * 0.13, 0.09),
        mats.amberAccent,
        side * 0.762,
        height * 0.816,
        2.025,
      );
    }
    addPart(
      THREE,
      g,
      new THREE.BoxGeometry(1.36, height * 0.099, 0.49),
      mats.obsidian,
      0,
      height * 0.854,
      1.92,
    );
    addPart(THREE, g, new THREE.BoxGeometry(1.61, height * 0.044, 0.58), mats.steel, 0, height * 0.92, 1.88);
  }
  // Rooftop mechanical crown, helipad & comms mast
  addPart(THREE, group, new THREE.CylinderGeometry(1.32, 1.62, 0.95, 8), mats.concrete, 0, height + 0.44, 0);
  addPart(THREE, group, new THREE.BoxGeometry(0.85, 0.42, 0.65), mats.obsidian, -0.35, height + 1.1, 0.2);
  addPart(
    THREE,
    group,
    new THREE.CylinderGeometry(0.03, 0.06, 1.8, 6),
    mats.titanium,
    0.45,
    height + 1.8,
    -0.3,
  );

  const band = new THREE.Mesh(new THREE.CylinderGeometry(2.08, 2.1, 0.14, 8, 1, true), mats.amberAccent);
  band.position.y = height * 0.88;
  group.add(band);

  return { group, exclusion: { x: pos.x, z: pos.z, radius: 3.4 } };
}

/**
 * Morro Rock Orbital Launchpad (kept clear of the photorealistic crossed runways!)
 * & Cable-Stayed Bay Bridge aligned pixel-perfectly to the satellite causeway.
 */
function buildMorroRock(THREE, mats, animatedParts) {
  const pos = pixelToWorld(...ANCHORS["nc-morro-spaceport"]);
  const group = new THREE.Group();

  const port = new THREE.Group();
  port.position.set(pos.x, 0, pos.z);

  // Sleek dark concrete orbital launchpad, windowless steel gantry & titanium launch vehicle
  addPart(THREE, port, new THREE.CylinderGeometry(1.75, 2.1, 0.36, 16), mats.concrete, 0, 0.18, 0);
  addPart(THREE, port, new THREE.BoxGeometry(0.58, 10.2, 0.58), mats.darkMetal, -1.05, 5.2, 0);
  addPart(THREE, port, new THREE.BoxGeometry(1.1, 0.18, 0.32), mats.darkMetal, -0.52, 7.2, 0);

  addPart(THREE, port, new THREE.CylinderGeometry(0.26, 0.45, 7.9, 14), mats.titanium, 0.24, 4.55, 0);
  addPart(THREE, port, new THREE.CylinderGeometry(0.33, 0.35, 0.62, 14), mats.darkMetal, 0.24, 5.85, 0);
  addPart(THREE, port, new THREE.ConeGeometry(0.26, 1.75, 14), mats.titanium, 0.24, 9.38, 0);

  const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.13, 10, 10), mats.crimsonAccent);
  beacon.position.set(-1.05, 10.42, 0);
  port.add(beacon);
  animatedParts.push({ mesh: beacon, kind: "pulse", speed: 2.0 });

  group.add(port);

  // The pylons and stays belong to the swept bridge deck in viaducts.js.
  return { group, exclusion: { x: pos.x, z: pos.z, radius: 13.5 } };
}

/**
 * Dogtown EBM Petrochem Stadium hollow concrete arena aligned pixel-perfectly
 * over the satellite stadium (`1420, 1326`) + Black Sapphire spire.
 */
function addBlenderMesh(T, parent, parts, mats) {
  for (const [key, [coordinates, indices]] of Object.entries(parts)) {
    const indexed = new T.BufferGeometry();
    indexed.setAttribute(
      "position",
      new T.Float32BufferAttribute(
        coordinates.map((n) => n * 0.001),
        3,
      ),
    );
    indexed.setIndex(indices);
    const geo = indexed.toNonIndexed();
    indexed.dispose();
    geo.computeVertexNormals();
    addPart(T, parent, geo, mats[key]);
  }
}
function buildDogtownStadiumAndSapphire(THREE, mats, animatedParts) {
  const pos = pixelToWorld(...ANCHORS["nc-dogtown-stadium"]);
  const group = new THREE.Group();
  group.position.set(pos.x, 0, pos.z);

  addBlenderMesh(THREE, group, DOGTOWN_MESH.stadium, mats);
  addBlenderMesh(THREE, group, DOGTOWN_MESH.canopy, mats);
  // Outer concourse and pedestrian bays on the same ellipse as the bowl.
  const apron = addPart(
    THREE,
    group,
    new THREE.CylinderGeometry(7.23, 7.36, 0.1, 96),
    mats.darkMetal,
    0,
    0.002,
    0,
  );
  apron.scale.z = 0.81;
  for (let i = 0; i < 48; i++) {
    const a = (2 * Math.PI * i) / 48,
      b = ((i + 0.94) * 2 * Math.PI) / 48;
    const edge = new THREE.RingGeometry(6.39, 7.09, 3, 1, a, b - a);
    edge.rotateX(-Math.PI / 2);
    edge.scale(1, 1, 0.81);
    addPart(THREE, group, edge, mats.steel, 0, 0.064, 0);
    if (i % 6 === 0) {
      const curb = new THREE.RingGeometry(7.08, 7.18, 3, 1, a, b - a);
      curb.rotateX(-Math.PI / 2);
      curb.scale(1, 1, 0.81);
      addPart(THREE, group, curb, mats.amberAccent, 0, 0.07, 0);
    }
  }
  const sapphire = new THREE.Group();
  const sp = pixelToWorld(...ANCHORS["nc-black-sapphire"]);
  sapphire.position.set(sp.x - pos.x, 0, sp.z - pos.z);
  addBlenderMesh(THREE, sapphire, DOGTOWN_MESH.sapphire, mats);

  group.add(sapphire);

  return { group, exclusion: { x: pos.x, z: pos.z, radius: 8.6 } };
}

/**
 * Konpeki Plaza twin obsidian towers & Northside oil refinery tanks.
 */
function buildKonpekiAndWaterfront(THREE, mats) {
  const pos = pixelToWorld(...ANCHORS["nc-konpeki-plaza"]);
  const group = new THREE.Group();
  group.position.set(pos.x, 0, pos.z);

  for (const [ox, oz, h] of [
    [-1.3, 0, 10.4],
    [1.3, 0.7, 8.6],
  ]) {
    addPart(THREE, group, new THREE.BoxGeometry(1.8, h, 1.25), mats.obsidian, ox, h / 2, oz, 0.35);
    addPart(THREE, group, new THREE.BoxGeometry(1.85, 0.13, 1.3), mats.amberAccent, ox, h - 0.12, oz, 0.35);
  }

  for (let i = 0; i < 6; i += 1) {
    const tx = 4.2 + (i % 3) * 2.05;
    const tz = -2.1 + Math.floor(i / 3) * 2.05;
    addPart(THREE, group, new THREE.CylinderGeometry(0.7, 0.7, 1.3, 16), mats.concrete, tx, 0.65, tz);
  }

  return { group, exclusion: { x: pos.x, z: pos.z, radius: 5.5 } };
}

/**
 * Sculpted terraced Corpo Plaza skyline cluster surrounding Arasaka Tower.
 */
function buildCorpoSkylineCluster(THREE, mats) {
  const group = new THREE.Group();
  const exclusions = [];
  const specs = [
    { px: 1140, py: 717, w: 2.7, d: 2.2, h: 15.2, accent: "cyan", kind: "blade" },
    { px: 1235, py: 763, w: 2.2, d: 2.0, h: 12.8, accent: "amber", kind: "wedge" },
    { px: 1432, py: 751, w: 2.6, d: 2.3, h: 12.2, accent: "cyan", kind: "twin" },
    { px: 1407, py: 665, w: 2.3, d: 2.1, h: 14.0, accent: "amber", kind: "cantilever" },
    { px: 1290, py: 635, w: 2.1, d: 2.0, h: 11.4, accent: "crimson", kind: "wedge" },
    { px: 1380, py: 855, w: 2.3, d: 2.1, h: 12.4, accent: "amber", kind: "blade" },
  ];

  for (const s of specs) {
    const pos = pixelToWorld(s.px, s.py);
    const tower = new THREE.Group();
    tower.position.set(pos.x, 0, pos.z);

    const trimMat =
      s.accent === "cyan" ? mats.cyanAccent : s.accent === "crimson" ? mats.crimsonAccent : mats.amberAccent;

    addPart(THREE, tower, new THREE.BoxGeometry(s.w * 1.12, 2.2, s.d * 1.12), mats.concrete, 0, 1.1, 0);

    if (s.kind === "twin") {
      // Sculpted twin megacorp slabs linked by high skybridges
      addPart(
        THREE,
        tower,
        new THREE.BoxGeometry(s.w * 0.44, s.h - 2.2, s.d),
        mats.obsidian,
        -s.w * 0.28,
        2.2 + (s.h - 2.2) / 2,
        0,
      );
      addPart(
        THREE,
        tower,
        new THREE.BoxGeometry(s.w * 0.44, s.h - 3.6, s.d),
        mats.steel,
        s.w * 0.28,
        2.2 + (s.h - 3.6) / 2,
        0,
      );
      addPart(
        THREE,
        tower,
        new THREE.BoxGeometry(s.w * 0.4, 0.75, s.d * 0.52),
        mats.concrete,
        0,
        s.h * 0.65,
        0,
      );
      addPart(
        THREE,
        tower,
        new THREE.BoxGeometry(s.w * 0.46, 0.11, s.d + 0.04),
        trimMat,
        -s.w * 0.28,
        s.h - 0.1,
        0,
      );
      addPart(
        THREE,
        tower,
        new THREE.CylinderGeometry(0.03, 0.08, 2.6, 6),
        mats.titanium,
        -s.w * 0.28,
        s.h + 1.3,
        0,
      );
    } else if (s.kind === "wedge") {
      // Chamfered diagonal wedge crown + side elevator fin
      addPart(
        THREE,
        tower,
        new THREE.BoxGeometry(s.w, s.h - 4.0, s.d),
        mats.obsidian,
        0,
        2.2 + (s.h - 4.0) / 2,
        0,
      );
      addPart(
        THREE,
        tower,
        new THREE.CylinderGeometry(s.w * 0.24, s.w * 0.68, 2.6, 4),
        mats.steel,
        0,
        s.h - 0.5,
        0,
        Math.PI / 4,
      );
      addPart(
        THREE,
        tower,
        new THREE.BoxGeometry(0.45, s.h - 1.2, s.d * 0.55),
        mats.concrete,
        s.w * 0.52,
        (s.h - 1.2) / 2,
        0,
      );
      addPart(THREE, tower, new THREE.BoxGeometry(s.w + 0.05, 0.11, s.d + 0.05), trimMat, 0, s.h - 1.85, 0);
      addPart(
        THREE,
        tower,
        new THREE.CylinderGeometry(0.03, 0.07, 2.8, 6),
        mats.titanium,
        s.w * 0.52,
        s.h + 0.2,
        0,
      );
    } else if (s.kind === "cantilever") {
      // Dramatic cantilevered executive overhang with rooftop helipad
      addPart(
        THREE,
        tower,
        new THREE.BoxGeometry(s.w * 0.72, s.h - 5.4, s.d * 0.76),
        mats.obsidian,
        -0.22,
        2.2 + (s.h - 5.4) / 2,
        0,
      );
      addPart(
        THREE,
        tower,
        new THREE.BoxGeometry(s.w * 1.08, 3.2, s.d * 1.02),
        mats.steel,
        0.12,
        s.h - 1.6,
        0,
      );
      addPart(THREE, tower, new THREE.BoxGeometry(s.w * 1.1, 0.11, s.d * 1.04), trimMat, 0.12, s.h - 0.08, 0);
      addPart(
        THREE,
        tower,
        new THREE.CylinderGeometry(0.65, 0.68, 0.16, 14),
        mats.concrete,
        0.35,
        s.h + 0.08,
        0,
      );
      addPart(THREE, tower, new THREE.BoxGeometry(0.65, 0.75, 1.0), mats.obsidian, -0.45, s.h + 0.38, 0);
    } else {
      // Corporate blade monolith with corner ribs, recessed penthouse & twin spires
      addPart(
        THREE,
        tower,
        new THREE.BoxGeometry(s.w, s.h - 2.2, s.d),
        mats.obsidian,
        0,
        2.2 + (s.h - 2.2) / 2,
        0,
      );
      for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
          addPart(
            THREE,
            tower,
            new THREE.BoxGeometry(0.24, s.h - 0.4, 0.24),
            mats.concrete,
            sx * s.w * 0.48,
            (s.h - 0.4) / 2,
            sz * s.d * 0.48,
          );
        }
      }
      addPart(THREE, tower, new THREE.BoxGeometry(s.w * 0.62, 1.5, s.d * 0.62), mats.steel, 0, s.h + 0.75, 0);
      addPart(THREE, tower, new THREE.BoxGeometry(s.w + 0.06, 0.11, s.d + 0.06), trimMat, 0, s.h - 0.1, 0);
      addPart(
        THREE,
        tower,
        new THREE.CylinderGeometry(0.03, 0.07, 2.9, 6),
        mats.titanium,
        0.25,
        s.h + 2.8,
        -0.2,
      );
      addPart(
        THREE,
        tower,
        new THREE.CylinderGeometry(0.02, 0.05, 1.8, 6),
        mats.titanium,
        -0.25,
        s.h + 2.3,
        0.2,
      );
    }

    group.add(tower);
    exclusions.push({ x: pos.x, z: pos.z, radius: 2.8 });
  }

  return { group, exclusions };
}

/**
 * Glowing mint-turquoise Biotechnica Flats / Badlands geometric solar mosaic
 * (iconic glowing cyan panel grid matching the CDPR Night City promo map!).
 */
function buildBadlandsOutpost(THREE, mats) {
  const pos = pixelToWorld(2165, 1185);
  const group = new THREE.Group();
  group.position.set(pos.x, 0, pos.z);

  const glowingPanel = mats.solarPrimary;
  const softPanel = mats.solarSecondary;

  for (let row = 0; row < 7; row += 1) {
    for (let col = 0; col < 8; col += 1) {
      if ((row + col) % 7 === 0) continue; // Natural staggered mosaic edge like CDPR map!
      const p = new THREE.Mesh(
        new THREE.BoxGeometry(1.65, 0.12, 1.25),
        (row + col) % 2 === 0 ? glowingPanel : softPanel,
      );
      p.position.set(col * 2.15 - 7.5, 0.1, row * 1.65 - 5.0);
      p.rotation.y = -0.32;
      group.add(p);
    }
  }

  return { group, exclusion: { x: pos.x, z: pos.z, radius: 6.5 } };
}

/**
 * Assemble all 3D Hero Landmarks with per-district live-recolorable materials!
 */
export function buildNightCityLandmarks(THREE, initialPalette = null) {
  const root = new THREE.Group();
  root.name = "NightCityHeroLandmarks";
  const exclusions = [];
  const animatedParts = [];

  const commonMats = {
    titanium: createHoloArchMaterial(THREE, {
      baseColor: 0x90e8dc,
      roofColor: 0xd4fff8,
      rimColor: 0xffffff,
      facadeStyle: 3,
    }),
    crimsonAccent: new THREE.MeshBasicMaterial({ color: 0xff2844 }),
    amberAccent: new THREE.MeshBasicMaterial({ color: 0xfcee0a }),
    cyanAccent: new THREE.MeshBasicMaterial({ color: 0x66ffea }),
    solarPrimary: new THREE.MeshBasicMaterial({
      color: 0x3efae0,
      transparent: true,
      opacity: 0.84,
    }),
    solarSecondary: new THREE.MeshBasicMaterial({
      color: 0x1cc8b8,
      transparent: true,
      opacity: 0.74,
    }),
  };

  // Dedicated per-district architectural material bundles so EVERY hero landmark
  // live-updates instantly when the user tweaks any district's palette color!
  commonMats.amberAccent.userData.road = true;
  commonMats.solarPrimary.userData.solar = commonMats.solarSecondary.userData.solar = true;
  const districtHandles = new Map();
  const makeDistrictMats = (districtId) => {
    const obsidian = createHoloArchMaterial(THREE, { facadeStyle: 0 });
    const steel = createHoloArchMaterial(THREE, { facadeStyle: 4 });
    const concrete = createHoloArchMaterial(THREE, { facadeStyle: 5 });
    const darkMetal = createHoloArchMaterial(THREE, { facadeStyle: 3 });
    districtHandles.set(districtId, { obsidian, steel, concrete, darkMetal });
    return {
      obsidian: obsidian.material,
      steel: steel.material,
      concrete: concrete.material,
      darkMetal: darkMetal.material,
      titanium: commonMats.titanium.material,
      crimsonAccent: commonMats.crimsonAccent,
      amberAccent: commonMats.amberAccent,
      cyanAccent: commonMats.cyanAccent,
      solarPrimary: commonMats.solarPrimary,
      solarSecondary: commonMats.solarSecondary,
    };
  };

  const dm = {};
  for (const { id } of DISTRICT_PALETTE_ORDER) {
    dm[id] = makeDistrictMats(id);
  }

  for (const built of [
    buildArasakaTower(THREE, dm["city-center"], animatedParts),
    buildMorroRock(THREE, dm["morro-rock"], animatedParts),
    buildDogtownStadiumAndSapphire(THREE, dm.dogtown, animatedParts),
    buildKonpekiAndWaterfront(THREE, dm.watson),
    buildBadlandsOutpost(THREE, dm.badlands),
  ]) {
    root.add(built.group);
    exclusions.push(built.exclusion);
  }

  const corpo = buildCorpoSkylineCluster(THREE, dm["city-center"]);
  root.add(corpo.group);
  exclusions.push(...corpo.exclusions);

  const megabuildingSpecs = [
    ...[
      ["nc-megabuilding-h8", 10.2],
      ["nc-v-megabuilding-h10", 9.6],
    ].map(([id, h]) => ({ px: ANCHORS[id][0], py: ANCHORS[id][1], h })),
  ];

  for (const mb of megabuildingSpecs) {
    const distId = detectDistrict(mb.px, mb.py);
    const built = buildMegabuilding(THREE, mb.px, mb.py, mb.h, dm[distId] ?? dm["city-center"]);
    root.add(built.group);
    exclusions.push(built.exclusion);
  }

  const applyDistrictPalette = (paletteInput) => {
    const palette = normalizeDistrictPalette(paletteInput ?? DEFAULT_DISTRICT_PALETTE);
    for (const [id, bundle] of districtHandles.entries()) {
      const { baseHex, roofHex, rimHex } = deriveDistrictShaderColors(palette[id]);
      const darkerBase = new THREE.Color(baseHex).multiplyScalar(0.84);
      const midBase = new THREE.Color(baseHex);
      const brightRoof = new THREE.Color(roofHex);
      const rim = new THREE.Color(rimHex);

      bundle.obsidian.uniforms.uBaseColor.value.copy(darkerBase);
      bundle.obsidian.uniforms.uRoofColor.value.copy(brightRoof);
      bundle.obsidian.uniforms.uRimColor.value.copy(rim);

      bundle.steel.uniforms.uBaseColor.value.copy(midBase).multiplyScalar(1.06);
      bundle.steel.uniforms.uRoofColor.value.copy(brightRoof);
      bundle.steel.uniforms.uRimColor.value.copy(rim);

      bundle.concrete.uniforms.uBaseColor.value.copy(midBase).multiplyScalar(0.92);
      bundle.concrete.uniforms.uRoofColor.value.copy(brightRoof).multiplyScalar(0.9);
      bundle.concrete.uniforms.uRimColor.value.copy(rim);

      bundle.darkMetal.uniforms.uBaseColor.value.copy(darkerBase).multiplyScalar(0.88);
      bundle.darkMetal.uniforms.uRoofColor.value.copy(brightRoof).multiplyScalar(0.84);
      bundle.darkMetal.uniforms.uRimColor.value.copy(rim);
    }

    // Keep Biotechnica solar mosaic harmonious with Santo Domingo / City Center / Badlands mood
    const solarBase = new THREE.Color(palette["santo-domingo"] || "#3efae0");
    commonMats.solarPrimary.color.copy(solarBase).lerp(new THREE.Color(0xffffff), 0.16);
    commonMats.solarSecondary.color.copy(solarBase).multiplyScalar(0.76);
  };

  addDistrictDetails(THREE, root, dm, exclusions);
  const landscape = addNeighbourhoods(THREE, root, dm, exclusions, addBlenderMesh);
  applyDistrictPalette(initialPalette);
  combineLandmarks({ group: root, animatedParts });

  return {
    group: root,
    landscape,
    exclusions,
    animatedParts,
    applyDistrictPalette,
    setMapTexture() {},
    update() {},
    dispose() {
      const materials = new Set();
      root.traverse((m) => {
        if (m.isMesh || m.isLine) {
          m.geometry.dispose();
          materials.add(m.material);
        }
      });
      for (const mat of materials)
        if (mat.map || mat.isLineBasicMaterial || mat.userData.detail) {
          mat.map?.dispose();
          mat.dispose();
        }
      commonMats.titanium.material.dispose();
      commonMats.crimsonAccent.dispose();
      commonMats.amberAccent.dispose();
      commonMats.cyanAccent.dispose();
      commonMats.solarPrimary.dispose();
      commonMats.solarSecondary.dispose();
      for (const b of districtHandles.values()) {
        b.obsidian.material.dispose();
        b.steel.material.dispose();
        b.concrete.material.dispose();
        b.darkMetal.material.dispose();
      }
    },
  };
}

// Small, district-specific silhouettes. Only the two signs use a texture.
function addDistrictDetails(T, root, dm, exclusions) {
  const box = (g, m, x, y, z, w, h, d) => addPart(T, g, new T.BoxGeometry(w, h, d), m, x, y, z);
  const at = (x, y, r = 0) => {
    const p = pixelToWorld(x, y),
      g = new T.Group();
    g.position.set(p.x, 0, p.z);
    root.add(g);
    if (r) exclusions.push({ ...p, radius: r });
    return g;
  };
  const accent = (color) => {
    const mat = new T.MeshBasicMaterial({ color });
    mat.userData.detail = true;
    return mat;
  };
  const pink = accent(0xef4192),
    salt = accent(0xff9a42);
  // Recessed club entrance and illuminated porch on the Watson approach.
  const club = at(...ANCHORS["nc-afterlife"].slice(0, 2), 3.12);
  const mint = accent(0x10ffaf),
    cd = dm.watson;
  box(club, cd.darkMetal, 0, 0.015, 0.32, 4.59, 0.067, 4.2);
  box(club, cd.concrete, 0, 1.15, -0.43, 4.36, 2.15, 2.11);
  box(club, cd.darkMetal, 0, 2.27, -0.32, 4.47, 0.16, 2.45);
  box(club, cd.steel, 0, 1.53, 0.96, 4.54, 0.2, 1.19);
  box(club, mint, 0, 1.425, 1.554, 4.42, 0.046, 0.048);
  for (const side of [-1, 1]) {
    box(club, cd.steel, side * 1.72, 0.84, 0.97, 0.79, 1.46, 1.05);
    box(club, cd.darkMetal, side * 1.74, 2.51, -0.47, 0.8, 0.44, 1.2);
    for (let i = 0; i < 4; i++)
      box(club, cd.concrete, side * 1.74, 2.776, -0.88 + i * 0.26, 0.71, 0.12, 0.17);
    box(club, cd.darkMetal, side * 0.53, 0.76, 0.645, 1.03, 1.3, 0.085);
    for (let i = 0; i < 7; i++)
      box(club, cd.concrete, side * 0.54, 0.47 + i * 0.122, 0.705, 0.96, 0.073, 0.037);
    box(club, cd.steel, side * 2.15, 1.54, -0.54, 0.21, 2.24, 2.83);
    box(club, cd.darkMetal, side * 2.14, 2.63, -0.52, 0.25, 0.12, 2.84);
    box(club, mint, side * 1.095, 0.77, 0.71, 0.042, 1.3, 0.074);
    box(club, mint, side * 1.36, 0.16, 1.97, 0.071, 0.051, 0.77);
    box(club, cd.darkMetal, side * 1.7, 0.83, 1.51, 0.49, 1.15, 0.095);
  }
  for (let i = 0; i < 5; i++) {
    box(club, cd.steel, 0, 0.272 - i * 0.039, 1.48 + i * 0.234, 2.55, 0.091, 0.245);
  }
  for (let i = 0; i < 6; i++) box(club, cd.darkMetal, 0, 2.39, -1.22 + i * 0.185, 2.42, 0.09, 0.1);
  const sign = document.createElement("canvas");
  sign.width = 768;
  sign.height = 182;
  const ctx = sign.getContext("2d");
  ctx.fillStyle = "#04191b";
  ctx.fillRect(0, 0, 768, 182);
  ctx.strokeStyle = "#2affba";
  ctx.lineWidth = 7;
  ctx.font = "italic 900 138px Arial";
  ctx.textAlign = "center";
  ctx.strokeText("AFTERLIFE", 384, 140, 717);
  const map = new T.CanvasTexture(sign);
  map.colorSpace = T.SRGBColorSpace;
  addPart(
    T,
    club,
    new T.PlaneGeometry(3.55, 0.84),
    new T.MeshBasicMaterial({ map, toneMapped: false }),
    0,
    2.035,
    1.45,
  );
  box(club, cd.darkMetal, 0, 2.027, 1.345, 3.7, 0.92, 0.19);
  // H8 and H10 share the same octagonal housing geometry.
  for (const [id, title, height] of [
    ["nc-v-megabuilding-h10", "H10", 9.6],
    ["nc-megabuilding-h8", "H8", 10.2],
  ]) {
    const g = at(...ANCHORS[id].slice(0, 2));
    const surface = document.createElement("canvas");
    surface.width = 256;
    surface.height = 128;
    const ctx = surface.getContext("2d");
    ctx.fillStyle = "#101d2d";
    ctx.fillRect(0, 0, 256, 128);
    ctx.font = "bold 103px Arial";
    ctx.textAlign = "center";
    ctx.fillStyle = "#ffda76";
    ctx.fillText(title, 128, 100);
    const tex = new T.CanvasTexture(surface);
    tex.colorSpace = T.SRGBColorSpace;
    const mat = new T.MeshBasicMaterial({ map: tex, side: T.DoubleSide });
    addPart(T, g, new T.PlaneGeometry(2.6, 1.3), mat, 0, height * 0.52, 2.49);
  }
  // Vertical signs and paired elevated lanes in Japantown.
  const street = at(1576, 684, 3.5);
  for (const side of [-1, 1]) {
    for (let i = -2; i <= 2; i++) {
      const h = 3.1 + ((i + side + 4) % 3) * 0.65;
      box(street, dm.westbrook.obsidian, side * 1.72, h / 2, i * 1.25, 1.5, h, 1.16);
      box(
        street,
        i % 2 ? pink : dm.westbrook.cyanAccent,
        side * 0.92,
        h * 0.65,
        i * 1.25,
        0.064,
        h * 0.44,
        0.108,
      );
    }

    box(street, pink, side * 0.86, 1.17, 0, 0.06, 0.05, 7);
  }
  box(street, dm.westbrook.steel, 0, 1.05, 0, 1.93, 0.185, 7.05);
  // Broken ring of defences, with a gap at the gate.
  const gate = at(1343, 1146);
  for (const x of [-7.2, 0]) {
    for (const side of [-1, 1]) {
      const pillar = x + 1.52 * side;
      box(gate, dm.dogtown.darkMetal, pillar, 1.53, 0, 0.98, 3.06, 1.28);
      box(gate, salt, pillar, 2.64, 0.66, 0.54, 0.15, 0.07);
      exclusions.push({ x: gate.position.x + pillar, z: gate.position.z, radius: 0.9 });
    }
    box(gate, dm.dogtown.steel, x, 2.64, 0, 2.24, 0.54, 1.1);
    box(gate, salt, x, 2.48, 0.57, 1.9, 0.068, 0.07);
  }
  for (const [x, w] of [
    [-11.42, 4.52],
    [-3.6, 3.28],
    [3.38, 2.8],
    [6.06, 2.63],
    [8.65, 2.61],
  ]) {
    box(gate, dm.dogtown.concrete, x, 0.94, 0, w, 1.88, 0.8);
    box(gate, salt, x, 1.67, 0.42, w * 0.7, 0.1, 0.07);
    exclusions.push({ x: gate.position.x + x, z: gate.position.z, radius: w * 0.55 });
  }
}
