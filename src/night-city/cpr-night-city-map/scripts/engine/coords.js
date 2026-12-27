/**
 * Pure coordinate transforms & district classification bridging the 2688x1512
 * Night City map artwork space and the centered Three.js 3D world (268.8 x 151.2).
 */

const DOGTOWN = [
  [1270, 1165],
  [1318, 1155],
  [1450, 1110],
  [1544, 1160],
  [1560, 1322],
  [1485, 1420],
  [1320, 1410],
  [1270, 1360],
];
function insidePolygon(x, y, points) {
  let inside = false;
  for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
    const [a, b] = points[i],
      [c, d] = points[j];
    if (b > y !== d > y && x < ((c - a) * (y - b)) / (d - b) + a) inside = !inside;
  }
  return inside;
}
export const MAP_PIXEL_WIDTH = 2688;
export const MAP_PIXEL_HEIGHT = 1512;
export const WORLD_SCALE = 0.1;
export const WORLD_WIDTH = MAP_PIXEL_WIDTH * WORLD_SCALE; // 268.8
export const WORLD_HEIGHT = MAP_PIXEL_HEIGHT * WORLD_SCALE; // 151.2

/**
 * Clamp pixel coordinates cleanly inside the Night City map bounds.
 *
 * @param {number} px
 * @param {number} py
 * @returns {{ x: number, y: number }}
 */
export function clampPixel(px, py) {
  const nx = Number.isFinite(Number(px)) ? Number(px) : MAP_PIXEL_WIDTH / 2;
  const ny = Number.isFinite(Number(py)) ? Number(py) : MAP_PIXEL_HEIGHT / 2;
  return {
    x: Math.round(Math.min(MAP_PIXEL_WIDTH, Math.max(0, nx))),
    y: Math.round(Math.min(MAP_PIXEL_HEIGHT, Math.max(0, ny))),
  };
}

/**
 * Convert 2D map pixel coordinates `(0..2688, 0..1512)` to centered 3D world `(x, z)`.
 *
 * @param {number} px
 * @param {number} py
 * @returns {{ x: number, z: number }}
 */
export function pixelToWorld(px, py) {
  return {
    x: (px - MAP_PIXEL_WIDTH / 2) * WORLD_SCALE,
    z: (py - MAP_PIXEL_HEIGHT / 2) * WORLD_SCALE,
  };
}

/**
 * Convert centered 3D world `(x, z)` back into clamped 2D map pixel coordinates.
 *
 * @param {number} wx
 * @param {number} wz
 * @returns {{ x: number, y: number }}
 */
export function worldToPixel(wx, wz) {
  return clampPixel(wx / WORLD_SCALE + MAP_PIXEL_WIDTH / 2, wz / WORLD_SCALE + MAP_PIXEL_HEIGHT / 2);
}

/**
 * Classify a 2D pixel coordinate into its Night City district for skyline height
 * profiles, neon palettes, and automatic pin tagging.
 *
 * @param {number} px
 * @param {number} py
 * @returns {string}
 */
export function detectDistrict(px, py) {
  // Morro Rock Island (west-central)
  if (px >= 420 && px <= 920 && py >= 430 && py <= 860) return "morro-rock";
  // Ocean bay on the far west
  if (px < 940 && py < 1120) return "bay";
  // City Center (Corpo Plaza & Downtown core)
  if (px >= 1060 && px <= 1495 && py >= 565 && py <= 890) return "city-center";
  // Watson (North peninsula: Northside, Little China, Kabuki, Waterfront)
  if (px >= 880 && px <= 1650 && py < 565) return "watson";
  // Approximate the checkpoint and stadium perimeter, keeping the flats outside.
  if (py >= 1110 && py <= 1420 && insidePolygon(px, py, DOGTOWN)) return "dogtown";
  // Pacifica (southwestern coast)
  if (px >= 760 && px < 1270 && py >= 1090) return "pacifica";
  // Heywood (south-central urban core)
  if (px >= 1020 && px <= 1560 && py > 890 && py < 1110) return "heywood";
  // Westbrook (Japantown, Charter Hill, North Oak hills)
  if (px > 1495 && px <= 2020 && py >= 340 && py <= 895) return "westbrook";
  // Santo Domingo (Arroyo & Rancho Coronado southeast)
  if (px > 1540 && px < 2060 && py > 895 && py <= 1410) return "santo-domingo";
  // Outer desert Badlands
  return px < 980 ? "bay" : "badlands";
}

/**
 * Return district architectural parameters (height range, density, neon accent)
 * used by the procedural 3D skyline generator.
 *
 * @param {string} districtId
 * @returns {{ minH: number, maxH: number, density: number, styleWeights: number[], accent: number }}
 */
export function getDistrictSkylineProfile(districtId) {
  switch (districtId) {
    case "city-center":
      return {
        minH: 4.5,
        maxH: 17.5,
        density: 1.0,
        styleWeights: [0.68, 0.22, 0.1],
        accent: 0x00f0ff,
      };
    case "westbrook":
      return {
        minH: 2.2,
        maxH: 10.5,
        density: 0.9,
        styleWeights: [0.22, 0.65, 0.13],
        accent: 0xff2a85,
      };
    case "watson":
      return {
        minH: 2.0,
        maxH: 9.2,
        density: 0.92,
        styleWeights: [0.2, 0.5, 0.3],
        accent: 0xfcee0a,
      };
    case "heywood":
      return {
        minH: 1.8,
        maxH: 8.2,
        density: 0.88,
        styleWeights: [0.22, 0.36, 0.42],
        accent: 0xff8c1a,
      };
    case "santo-domingo":
      return {
        minH: 1.1,
        maxH: 4.8,
        density: 0.78,
        styleWeights: [0.1, 0.2, 0.7],
        accent: 0xc084fc,
      };
    case "dogtown":
      return {
        minH: 1.4,
        maxH: 6.2,
        density: 0.68,
        styleWeights: [0.15, 0.25, 0.6],
        accent: 0xff003c,
      };
    case "pacifica":
      return {
        minH: 1.2,
        maxH: 5.5,
        density: 0.65,
        styleWeights: [0.18, 0.32, 0.5],
        accent: 0x00ff9d,
      };
    case "morro-rock":
      return {
        minH: 1.0,
        maxH: 3.4,
        density: 0.45,
        styleWeights: [0.7, 0.1, 0.2],
        accent: 0x38bdf8,
      };
    default:
      return {
        minH: 0.7,
        maxH: 2.1,
        density: 0.35,
        styleWeights: [0.1, 0.1, 0.8],
        accent: 0xf59e0b,
      };
  }
}
