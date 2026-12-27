import { heightFor } from "../data/anchors.js";
/**
 * Ultra-minimalist flat Cyberpunk 2077-style 3D Map Icons with Zoom-Based LOD:
 * - ZERO hexagons, ZERO vertical poles/sticks, ZERO visual clutter.
 * - Clean thin vector glyphs rendered in strict authentic CP2077 HUD tones
 *   (Electric Cyan #56f0ff, Cyberpunk Gold #fcee0a, Tactical Coral #ff4d6a).
 * - 3-tier Zoom LOD:
 *     Tier 1 (always visible): Key landmarks, Fixers, selected/hovered & custom user pins
 *     Tier 2 (mid zoom < 112): Ripperdocs, Megacorps, Clubs, Gangs, Transit
 *     Tier 3 (close zoom < 68): All 65+ local spots (Apartments, Vendors, Parks, etc.)
 */

import { DISTRICT_LABELS } from "../data/locations.js";
import { pixelToWorld } from "./coords.js";

/** Primary iconic Night City hubs always visible even from orbital overview. */
const TIER_1_PIN_IDS = new Set([
  "nc-arasaka-tower",
  "nc-afterlife",
  "nc-viks-clinic",
  "nc-lizzies-bar",
  "nc-clouds",
  "nc-el-coyote",
  "nc-embers",
  "nc-dogtown-stadium",
  "nc-black-sapphire",
  "nc-morro-spaceport",
  "nc-sunset-motel",
  "nc-konpeki-plaza",
  "nc-gim",
  "nc-arroyo-market",
  "nc-regina-office",
  "nc-wakako-parlor",
  "nc-padre-church",
  "nc-el-capitan",
  "nc-dino-dinovic",
  "nc-heavy-hearts",
  "nc-dakota-garage",
]);

/**
 * Distinct per-category Cyberpunk 2077 marker colors, badge silhouettes & fills
 * so every marker type (Bars, Ripperdocs, Quests, Fixers, Corps, Gangs, NCART,
 * Safehouses, Vendors, Landmarks, Notes) is recognizable in a split second.
 */
const CATEGORY_MARKER_STYLES = Object.freeze({
  fixer: {
    color: "#fcee0a",
    fill: "#fcee0a",
    glyphColor: "#0a0e14",
    shape: "chamfer",
    isSolid: true,
  },
  gig: {
    color: "#ff8a00",
    fill: "#ff8a00",
    glyphColor: "#0a0e14",
    shape: "diamond",
    isSolid: true,
  },
  ripperdoc: {
    color: "#00f0ff",
    fill: "rgba(6, 26, 36, 0.94)",
    glyphColor: "#00f0ff",
    shape: "octagon",
    isSolid: false,
  },
  club: {
    color: "#ff2a85",
    fill: "#ff2a85",
    glyphColor: "#ffffff",
    shape: "chamfer",
    isSolid: true,
  },
  corp: {
    color: "#38bdf8",
    fill: "rgba(8, 22, 42, 0.94)",
    glyphColor: "#38bdf8",
    shape: "hex",
    isSolid: false,
  },
  gang: {
    color: "#ff2438",
    fill: "#e6192e",
    glyphColor: "#ffffff",
    shape: "shield",
    isSolid: true,
  },
  safehouse: {
    color: "#10ff88",
    fill: "rgba(6, 28, 20, 0.94)",
    glyphColor: "#10ff88",
    shape: "pentagon",
    isSolid: false,
  },
  vendor: {
    color: "#c084fc",
    fill: "rgba(24, 12, 42, 0.94)",
    glyphColor: "#d8b4fe",
    shape: "octagon",
    isSolid: false,
  },
  transit: {
    color: "#4d94ff",
    fill: "#2563eb",
    glyphColor: "#ffffff",
    shape: "circle",
    isSolid: true,
  },
  landmark: {
    color: "#f8fafc",
    fill: "rgba(12, 20, 32, 0.94)",
    glyphColor: "#f8fafc",
    shape: "diamond",
    isSolid: false,
  },
  note: {
    color: "#a3e635",
    fill: "rgba(18, 28, 10, 0.94)",
    glyphColor: "#bef264",
    shape: "circle",
    isSolid: false,
  },
});

/**
 * Resolve full visual marker style (color, fill, glyphColor, shape, isSolid).
 *
 * @param {string} categoryId
 * @param {boolean} [isGmOnly]
 * @returns {{ color: string, fill: string, glyphColor: string, shape: string, isSolid: boolean }}
 */
export function getCp2077CategoryStyle(categoryId, isGmOnly = false) {
  const base = CATEGORY_MARKER_STYLES[categoryId] ?? CATEGORY_MARKER_STYLES.note;
  if (isGmOnly) {
    return {
      color: "#e879f9",
      fill: "rgba(38, 10, 48, 0.95)",
      glyphColor: "#f5d0fe",
      shape: base.shape,
      isSolid: false,
    };
  }
  return base;
}

/**
 * Resolve distinct Cyberpunk HUD accent hex color for a pin category.
 *
 * @param {string} categoryId
 * @param {boolean} isGmOnly
 * @returns {string}
 */
export function resolveCp2077IconColor(categoryId, isGmOnly = false) {
  return getCp2077CategoryStyle(categoryId, isGmOnly).color;
}

/**
 * Determine a pin's zoom visibility tier (`1` = always, `2` = mid zoom, `3` = close zoom).
 * Custom user-created pins (non-`nc-*` ids) are always Tier 1 so GM/player pins never vanish.
 *
 * @param {object} pin
 * @returns {1|2|3}
 */
export function getPinLodTier(pin) {
  if (!pin?.id || !String(pin.id).startsWith("nc-")) return 1;
  if (TIER_1_PIN_IDS.has(pin.id)) return 1;
  if (["fixer", "gig", "ripperdoc", "corp", "club", "gang"].includes(pin.category)) {
    return 2;
  }
  return 3;
}

/**
 * Draw razor-thin, flat minimalist Cyberpunk 2077 vector icon silhouettes
 * centered at (0, 0) within `[-34..+34]` (NO hexagon frame, NO border box!).
 */
function drawFlatCp2077Glyph(ctx, categoryId, color) {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = 4.6;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";

  switch (categoryId) {
    case "ripperdoc": {
      // Bold surgical cyber-medical cross with subtle corner accents
      ctx.beginPath();
      ctx.moveTo(0, -23);
      ctx.lineTo(0, 23);
      ctx.moveTo(-23, 0);
      ctx.lineTo(23, 0);
      ctx.lineWidth = 9;
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, 0, 24, -Math.PI * 0.36, -Math.PI * 0.14);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, 0, 24, Math.PI * 0.64, Math.PI * 0.86);
      ctx.lineWidth = 3.2;
      ctx.stroke();
      break;
    }
    case "fixer": {
      // Iconic Cyberpunk fixer 4-point star + outer target ring
      ctx.beginPath();
      for (let i = 0; i < 8; i += 1) {
        const a = (i * Math.PI) / 4 - Math.PI / 2;
        const r = i % 2 === 0 ? 25 : 8.5;
        const x = Math.cos(a) * r;
        const y = Math.sin(a) * r;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.closePath();
      ctx.fill();
      ctx.beginPath();
      ctx.arc(0, 0, 25, 0, Math.PI * 2);
      ctx.lineWidth = 3;
      ctx.stroke();
      break;
    }
    case "gig": {
      // Iconic CP2077 Quest / Gig bold exclamation reticle
      ctx.beginPath();
      ctx.moveTo(-4.5, -21);
      ctx.lineTo(4.5, -21);
      ctx.lineTo(3, 5);
      ctx.lineTo(-3, 5);
      ctx.closePath();
      ctx.fill();
      ctx.beginPath();
      ctx.arc(0, 16, 4.6, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case "club": {
      // Neon martini glass + angled stirrer
      ctx.beginPath();
      ctx.moveTo(-21, -18);
      ctx.lineTo(21, -18);
      ctx.lineTo(0, 4);
      ctx.closePath();
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, 4);
      ctx.lineTo(0, 22);
      ctx.moveTo(-12, 22);
      ctx.lineTo(12, 22);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(6, -12);
      ctx.lineTo(17, -26);
      ctx.lineWidth = 3.6;
      ctx.stroke();
      break;
    }
    case "corp": {
      // Sleek twin-wing corporate skyscraper monolith
      ctx.beginPath();
      ctx.moveTo(-11, 24);
      ctx.lineTo(-11, -14);
      ctx.lineTo(0, -26);
      ctx.lineTo(11, -14);
      ctx.lineTo(11, 24);
      ctx.closePath();
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(-20, 24);
      ctx.lineTo(-20, -2);
      ctx.lineTo(-11, -7);
      ctx.moveTo(20, 24);
      ctx.lineTo(20, -2);
      ctx.lineTo(11, -7);
      ctx.moveTo(0, -23);
      ctx.lineTo(0, 24);
      ctx.lineWidth = 3.4;
      ctx.stroke();
      break;
    }
    case "gang": {
      // Sharp cyber-skull with glowing eyes & teeth
      ctx.beginPath();
      ctx.arc(0, -5, 17, Math.PI * 0.82, Math.PI * 0.18, false);
      ctx.lineTo(11, 12);
      ctx.lineTo(11, 22);
      ctx.lineTo(-11, 22);
      ctx.lineTo(-11, 12);
      ctx.closePath();
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(-6.5, -4, 3.8, 0, Math.PI * 2);
      ctx.arc(6.5, -4, 3.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(-4, 15);
      ctx.lineTo(-4, 22);
      ctx.moveTo(4, 15);
      ctx.lineTo(4, 22);
      ctx.lineWidth = 3;
      ctx.stroke();
      break;
    }
    case "safehouse": {
      // Crisp safehouse roof + illuminated doorway
      ctx.beginPath();
      ctx.moveTo(-22, -2);
      ctx.lineTo(0, -22);
      ctx.lineTo(22, -2);
      ctx.moveTo(-15, -7);
      ctx.lineTo(-15, 21);
      ctx.lineTo(15, 21);
      ctx.lineTo(15, -7);
      ctx.stroke();
      ctx.fillRect(-5, 6, 10, 15);
      break;
    }
    case "vendor": {
      // Isometric 3D supply crate with filled top cap
      ctx.beginPath();
      ctx.moveTo(0, -23);
      ctx.lineTo(20, -11);
      ctx.lineTo(0, 0);
      ctx.lineTo(-20, -11);
      ctx.closePath();
      ctx.globalAlpha = 0.28;
      ctx.fill();
      ctx.globalAlpha = 1;
      ctx.beginPath();
      ctx.moveTo(0, -23);
      ctx.lineTo(20, -11);
      ctx.lineTo(20, 12);
      ctx.lineTo(0, 23);
      ctx.lineTo(-20, 12);
      ctx.lineTo(-20, -11);
      ctx.closePath();
      ctx.stroke();
      ctx.lineWidth = 3.4;
      ctx.beginPath();
      ctx.moveTo(-20, -11);
      ctx.lineTo(0, 0);
      ctx.lineTo(20, -11);
      ctx.moveTo(0, 0);
      ctx.lineTo(0, 23);
      ctx.stroke();
      break;
    }
    case "transit": {
      // Iconic NCART fast-travel double chevron + rail bar
      ctx.beginPath();
      ctx.moveTo(-16, 0);
      ctx.lineTo(0, -16);
      ctx.lineTo(16, 0);
      ctx.moveTo(-16, 13);
      ctx.lineTo(0, -3);
      ctx.lineTo(16, 13);
      ctx.moveTo(-14, 22);
      ctx.lineTo(14, 22);
      ctx.lineWidth = 5;
      ctx.stroke();
      break;
    }
    case "landmark": {
      // Crisp 4-point compass monument star + core
      ctx.beginPath();
      ctx.moveTo(0, -24);
      ctx.lineTo(9, -7);
      ctx.lineTo(22, 0);
      ctx.lineTo(9, 7);
      ctx.lineTo(0, 24);
      ctx.lineTo(-9, 7);
      ctx.lineTo(-22, 0);
      ctx.lineTo(-9, -7);
      ctx.closePath();
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, 0, 4.2, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    default: {
      // Clean tactical waypoint ring + center beacon
      ctx.beginPath();
      ctx.arc(0, 0, 16, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, 0, 5.5, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
  }

  ctx.restore();
}

function drawBadgeShape(ctx, shape, cx, cy, r) {
  ctx.beginPath();
  if (shape === "circle") {
    ctx.arc(cx, cy, r * 1.02, 0, Math.PI * 2);
  } else if (shape === "diamond") {
    const d = r * 1.24;
    ctx.moveTo(cx, cy - d);
    ctx.lineTo(cx + d, cy);
    ctx.lineTo(cx, cy + d);
    ctx.lineTo(cx - d, cy);
  } else if (shape === "hex") {
    const rx = r * 1.0;
    const ry = r * 1.14;
    ctx.moveTo(cx, cy - ry);
    ctx.lineTo(cx + rx, cy - ry * 0.5);
    ctx.lineTo(cx + rx, cy + ry * 0.5);
    ctx.lineTo(cx, cy + ry);
    ctx.lineTo(cx - rx, cy + ry * 0.5);
    ctx.lineTo(cx - rx, cy - ry * 0.5);
  } else if (shape === "octagon") {
    const c = r * 0.42;
    const s = r * 1.04;
    ctx.moveTo(cx - s + c, cy - s);
    ctx.lineTo(cx + s - c, cy - s);
    ctx.lineTo(cx + s, cy - s + c);
    ctx.lineTo(cx + s, cy + s - c);
    ctx.lineTo(cx + s - c, cy + s);
    ctx.lineTo(cx - s + c, cy + s);
    ctx.lineTo(cx - s, cy + s - c);
    ctx.lineTo(cx - s, cy - s + c);
  } else if (shape === "pentagon") {
    const s = r * 1.04;
    ctx.moveTo(cx, cy - s * 1.14);
    ctx.lineTo(cx + s, cy - s * 0.34);
    ctx.lineTo(cx + s * 0.9, cy + s);
    ctx.lineTo(cx - s * 0.9, cy + s);
    ctx.lineTo(cx - s, cy - s * 0.34);
  } else if (shape === "shield") {
    const s = r * 1.04;
    ctx.moveTo(cx - s, cy - s * 0.95);
    ctx.lineTo(cx + s, cy - s * 0.95);
    ctx.lineTo(cx + s, cy + s * 0.25);
    ctx.lineTo(cx, cy + s * 1.16);
    ctx.lineTo(cx - s, cy + s * 0.25);
  } else {
    // Classic Cyberpunk chamfered cut-corner badge
    const cut = r * 0.34;
    ctx.moveTo(cx - r, cy - r);
    ctx.lineTo(cx + r, cy - r);
    ctx.lineTo(cx + r, cy + r - cut);
    ctx.lineTo(cx + r - cut, cy + r);
    ctx.lineTo(cx - r, cy + r);
  }
  ctx.closePath();
}

/**
 * Create a cached 128x128 distinct Cyberpunk 2077 marker badge with per-category
 * silhouette (diamond, hex, octagon, shield, pentagon, circle, chamfered tag)
 * and vivid neon category color.
 */
function createFlatIconTexture(THREE, categoryId, isGmOnly, isSelected) {
  const size = 128;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");

  const cx = size / 2;
  const cy = size / 2;
  const style = getCp2077CategoryStyle(categoryId, isGmOnly);
  const r = 38;

  // Soft neon/dark contact glow behind badge
  ctx.save();
  ctx.shadowColor = isSelected ? style.color : "rgba(3, 8, 16, 0.9)";
  ctx.shadowBlur = isSelected ? 22 : 14;
  drawBadgeShape(ctx, style.shape, cx, cy, r);
  ctx.fillStyle = isSelected ? style.color : style.fill;
  ctx.fill();
  ctx.restore();

  // Crisp edge frame
  ctx.save();
  drawBadgeShape(ctx, style.shape, cx, cy, r);
  ctx.lineWidth = isSelected ? 5.2 : style.isSolid ? 2.8 : 3.6;
  ctx.strokeStyle = isSelected ? "#ffffff" : style.isSolid ? "rgba(255, 255, 255, 0.52)" : style.color;
  ctx.stroke();
  ctx.restore();

  // Crisp minimalist vector glyph inside badge
  const glyphColor = isSelected ? (style.isSolid ? style.glyphColor : "#0a0e14") : style.glyphColor;

  ctx.save();
  ctx.translate(cx, cy);
  const glyphScale = style.shape === "diamond" ? 0.68 : 0.76;
  ctx.scale(glyphScale, glyphScale);
  drawFlatCp2077Glyph(ctx, categoryId, glyphColor);
  ctx.restore();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Create a high-DPI, large-font Cyberpunk 2077 hover callout pill
 * shown strictly when the cursor hovers over a marker icon.
 */
function createMinimalLabelTexture(THREE, title, colorHex, isSelected) {
  const canvas = document.createElement("canvas");
  canvas.width = 1024;
  canvas.height = 136;
  const ctx = canvas.getContext("2d");

  const text = String(title || "Marker")
    .slice(0, 38)
    .toUpperCase();
  ctx.font = '800 50px "Tektur", "Segoe UI", sans-serif';
  const metrics = ctx.measureText(text);
  const pillW = Math.min(984, Math.max(260, metrics.width + 92));
  const pillH = 92;
  const x0 = (1024 - pillW) / 2;
  const y0 = (136 - pillH) / 2;
  const cut = 20;

  ctx.save();
  ctx.shadowColor = "rgba(4, 10, 18, 0.9)";
  ctx.shadowBlur = 18;
  ctx.beginPath();
  ctx.moveTo(x0, y0);
  ctx.lineTo(x0 + pillW, y0);
  ctx.lineTo(x0 + pillW, y0 + pillH - cut);
  ctx.lineTo(x0 + pillW - cut, y0 + pillH);
  ctx.lineTo(x0, y0 + pillH);
  ctx.closePath();

  ctx.fillStyle = isSelected ? "#ff2844" : "rgba(7, 16, 26, 0.95)";
  ctx.fill();
  ctx.restore();

  ctx.beginPath();
  ctx.moveTo(x0, y0);
  ctx.lineTo(x0 + pillW, y0);
  ctx.lineTo(x0 + pillW, y0 + pillH - cut);
  ctx.lineTo(x0 + pillW - cut, y0 + pillH);
  ctx.lineTo(x0, y0 + pillH);
  ctx.closePath();
  ctx.lineWidth = 4;
  ctx.strokeStyle = isSelected ? "#fcee0a" : colorHex || "#ff2844";
  ctx.stroke();

  // Sharp left vertical accent stripe matching marker color
  ctx.fillStyle = isSelected ? "#fcee0a" : colorHex || "#ff2844";
  ctx.fillRect(x0, y0, 10, pillH);

  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillStyle = "#ffffff";
  ctx.fillText(text, 512 + 4, 70, pillW - 44);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Official CDPR Cyberpunk 2077 Electric-Yellow Cut-Corner District Callout
 * Banners with crisp vertical hairline leader stems (`CITY CENTER`, `WATSON`,
 * `WESTBROOK`, `HEYWOOD`, `SANTO DOMINGO`, `PACIFICA`, `MORRO ROCK`, `BADLANDS`).
 */
export function buildDistrictHoloLabels(THREE, lang = "en") {
  const group = new THREE.Group();
  group.name = "DistrictHoloLabels";
  const disposables = [];
  const fadeMaterials = [];

  for (const d of DISTRICT_LABELS) {
    const canvas = document.createElement("canvas");
    canvas.width = 512;
    canvas.height = 104;
    const ctx = canvas.getContext("2d");
    const text = (d[lang] ?? d.en).toUpperCase();

    ctx.font = '800 34px "Tektur", "Rubik", "Segoe UI", sans-serif';
    const textW = ctx.measureText(text).width;
    const boxW = Math.min(488, Math.max(210, textW + 54));
    const boxH = 68;
    const x0 = (512 - boxW) / 2;
    const y0 = (104 - boxH) / 2;
    const cut = 15;

    // Iconic solid Cyberpunk Yellow chamfered cut-corner callout plate!
    ctx.save();
    ctx.shadowColor = "rgba(4, 10, 18, 0.72)";
    ctx.shadowBlur = 12;
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.lineTo(x0 + boxW, y0);
    ctx.lineTo(x0 + boxW, y0 + boxH - cut);
    ctx.lineTo(x0 + boxW - cut, y0 + boxH);
    ctx.lineTo(x0, y0 + boxH);
    ctx.closePath();
    ctx.fillStyle = "#fcee0a";
    ctx.fill();
    ctx.restore();

    // Bold jet-black condensed district title
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = "#0a0e14";
    ctx.fillText(text, 256, 54, boxW - 28);

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    const mat = new THREE.SpriteMaterial({
      map: tex,
      transparent: true,
      opacity: 0.96,
      depthTest: false,
    });

    const pos = pixelToWorld(d.x + d.width / 2, d.y);
    const labelY = d.id === "city-center" ? 26.5 : d.id === "badlands" || d.id === "morro-rock" ? 15.5 : 20.5;

    const sprite = new THREE.Sprite(mat);
    sprite.position.set(pos.x, labelY, pos.z);
    sprite.scale.set(22.0, 4.45, 1);
    sprite.renderOrder = 30;
    group.add(sprite);

    // Crisp 1px vertical yellow callout leader line dropping straight into the district
    const lineGeom = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(pos.x, 2.2, pos.z),
      new THREE.Vector3(pos.x, labelY - 1.9, pos.z),
    ]);
    const lineMat = new THREE.LineBasicMaterial({
      color: 0xfcee0a,
      transparent: true,
      opacity: 0.85,
    });
    const line = new THREE.Line(lineGeom, lineMat);
    line.renderOrder = 15;
    group.add(line);

    // Tiny glowing yellow anchor point at the base of the leader stem
    const dotGeom = new THREE.SphereGeometry(0.32, 8, 8);
    const dotMat = new THREE.MeshBasicMaterial({
      color: 0xfcee0a,
      transparent: true,
      opacity: 0.95,
    });
    const dot = new THREE.Mesh(dotGeom, dotMat);
    dot.position.set(pos.x, 2.2, pos.z);
    group.add(dot);

    fadeMaterials.push({ mat, base: 0.96 }, { mat: lineMat, base: 0.85 }, { mat: dotMat, base: 0.95 });
    disposables.push(tex, mat, lineGeom, lineMat, dotGeom, dotMat);
  }

  return {
    group,
    setFade(alpha) {
      group.visible = alpha > 0.02;
      if (alpha > 0.02) {
        for (const f of fadeMaterials) f.mat.opacity = f.base * alpha;
      }
    },
    dispose() {
      for (const item of disposables) item.dispose?.();
    },
  };
}

/**
 * Manages ultra-minimalist flat Cyberpunk 2077 icons with 3-tier Zoom LOD and 3D pings.
 */
export class Pins3DLayer {
  constructor(THREE) {
    this.THREE = THREE;
    this.group = new THREE.Group();
    this.group.name = "NightCity3DPins";

    this.pingGroup = new THREE.Group();
    this.pingGroup.name = "NightCity3DPings";

    this._pinEntries = [];
    this._hitMeshes = [];
    this._pings = [];
    this._disposables = [];
    this._iconCache = new Map();
    this._labelCache = new Map();
    this._hoveredId = null;
    this._bypassLod = false;
  }

  #getIconTexture(categoryId, isGmOnly, isSelected) {
    const key = `${categoryId}|${isGmOnly ? 1 : 0}|${isSelected ? 1 : 0}`;
    if (this._iconCache.has(key)) return this._iconCache.get(key);
    const tex = createFlatIconTexture(this.THREE, categoryId, isGmOnly, isSelected);
    this._iconCache.set(key, tex);
    return tex;
  }

  #ensureLabelSprite(entry) {
    if (entry.labelSprite) return entry.labelSprite;
    const { THREE } = this;
    const key = `${entry.name}|${entry.colorHex}|${entry.isSelected ? 1 : 0}`;
    let tex = this._labelCache.get(key);
    if (!tex) {
      tex = createMinimalLabelTexture(THREE, entry.name, entry.colorHex, entry.isSelected);
      this._labelCache.set(key, tex);
    }
    const labelMat = new THREE.SpriteMaterial({
      map: tex,
      transparent: true,
      opacity: 0.98,
      depthTest: false,
    });
    const labelSprite = new THREE.Sprite(labelMat);
    labelSprite.visible = false;
    labelSprite.renderOrder = 65;
    entry.root.add(labelSprite);
    entry.labelKey = key;
    this._disposables.push(labelMat);
    entry.labelSprite = labelSprite;
    return labelSprite;
  }

  /**
   * When the user explicitly filters by a category or search term, show ALL
   * matching pins regardless of zoom tier!
   *
   * @param {boolean} bypass
   */
  setBypassLod(bypass) {
    this._bypassLod = Boolean(bypass);
  }

  /**
   * Reuse existing sprites when selection or filters change.
   */
  setPins(pins, selectedPinId = null) {
    const previous = new Map(this._pinEntries.map((entry) => [entry.id, entry]));
    const retained = new Set();
    this._pinEntries = [];
    this._hitMeshes = [];
    this._disposables = [];
    const { THREE } = this;
    for (const pin of pins) {
      const isGmOnly = Boolean(pin.gmOnly);
      const colorHex = resolveCp2077IconColor(pin.category, isGmOnly);
      const isSelected = pin.id === selectedPinId;
      const tier = getPinLodTier(pin);
      const cached = previous.get(pin.id);
      if (
        cached &&
        cached.name === pin.name &&
        cached.pin.category === pin.category &&
        cached.colorHex === colorHex &&
        cached.isSelected === isSelected &&
        cached.pin.x === pin.x &&
        cached.pin.y === pin.y &&
        cached.pin.elevation === pin.elevation
      ) {
        retained.add(cached);
        this._pinEntries.push(cached);
        this._hitMeshes.push(cached.iconSprite);
        continue;
      }
      const world = pixelToWorld(pin.x, pin.y);

      // Float cleanly just above district rooftop level — zero tall poles!
      const isCore = Math.hypot(world.x + 1.1, world.z - 2.3) < 20;
      const floatY = isCore ? 9.5 : 3.8;

      const root = new THREE.Group();
      root.position.set(world.x, floatY, world.z);

      const iconTex = this.#getIconTexture(pin.category, isGmOnly, isSelected);
      const iconMat = new THREE.SpriteMaterial({
        map: iconTex,
        transparent: true,
        opacity: 1,
        depthTest: false,
      });
      const iconSprite = new THREE.Sprite(iconMat);
      iconSprite.renderOrder = isSelected ? 40 : tier === 1 ? 20 : 12;
      iconSprite.userData.pinId = pin.id;
      root.add(iconSprite);

      this.group.add(root);
      this._hitMeshes.push(iconSprite);

      this._pinEntries.push({
        pin,
        floatY,
        height: heightFor(pin),
        id: pin.id,
        name: pin.name,
        colorHex,
        root,
        iconSprite,
        iconMat,
        labelSprite: null,
        tier,
        isSelected,
      });
    }
    for (const entry of previous.values()) {
      if (retained.has(entry)) continue;
      entry.iconMat.dispose();
      entry.labelSprite?.material.dispose();
      entry.root.removeFromParent();
      if (this._hoveredId === entry.id) this._hoveredId = null;
    }
    const used = new Set(this._pinEntries.map((p) => p.labelKey));
    for (const [key, texture] of this._labelCache) {
      if (!used.has(key)) {
        texture.dispose();
        this._labelCache.delete(key);
      }
    }
    this._disposables = this._pinEntries.flatMap((e) => [e.iconMat, e.labelSprite?.material].filter(Boolean));
  }

  /**
   * Raycast strictly against currently visible icons/labels (respecting Zoom LOD!).
   */
  pickPin(raycaster) {
    const visibleTargets = this._hitMeshes.filter(
      (obj) => obj.visible && obj.parent?.visible && (obj.material?.opacity ?? 1) > 0.15,
    );
    if (!this.group.visible || visibleTargets.length === 0) return null;
    const hits = raycaster.intersectObjects(visibleTargets, false);
    if (hits.length === 0) return null;
    return hits[0].object?.userData?.pinId ?? null;
  }

  setHovered(pinId) {
    this._hoveredId = pinId;
  }

  /**
   * Spawn an expanding 3D holographic radar shockwave ping.
   */
  spawnPing(ping) {
    const { THREE } = this;
    const world = pixelToWorld(ping.x, ping.y);
    const colorInt = new THREE.Color(ping.color || "#56f0ff").getHex();

    const mat = new THREE.MeshBasicMaterial({
      color: colorInt,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.92,
    });
    const geom = new THREE.RingGeometry(0.8, 1.4, 40);
    const mesh = new THREE.Mesh(geom, mat);
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(world.x, 0.35, world.z);

    this.pingGroup.add(mesh);
    this._pings.push({ mesh, geom, mat, age: 0, maxAge: 2.2 });
  }

  /**
   * Smooth 3-tier Zoom LOD:
   * - Far overview (`camDist > 112`): ONLY Tier 1 key landmarks & user pins!
   * - Mid zoom (`camDist 68..112`): Tier 2 fades smoothly in!
   * - Close street zoom (`camDist < 68`): ALL 65+ Tier 3 pins appear smoothly!
   */
  update(_elapsed, dt, camera, camDistance = null, mode = "classic", scaleY = 1) {
    const zoomDist = camDistance ?? camera.position.length();

    for (const entry of this._pinEntries) {
      const hovered = entry.id === this._hoveredId;
      const forceShow = entry.isSelected || hovered || this._bypassLod;

      // Smooth LOD alpha based on camera zoom distance
      let lodAlpha = 1;
      if (!forceShow) {
        if (entry.tier === 2) {
          lodAlpha = Math.max(0, Math.min(1, (116 - zoomDist) / 22));
        } else if (entry.tier === 3) {
          lodAlpha = Math.max(0, Math.min(1, (72 - zoomDist) / 18));
        }
      }

      const modern = mode !== "classic";
      const stock = entry.pin.authorId === "system" && entry.id.startsWith("nc-");
      entry.root.position.y = modern ? entry.height * scaleY : entry.floatY;
      if (modern && stock && !this._bypassLod) {
        if (mode === "night" || zoomDist > 120) lodAlpha = 0;
        else if (zoomDist > 106) lodAlpha *= Math.max(0, (120 - zoomDist) / 14);
      }
      const visible = lodAlpha > 0.04 && !(modern && entry.isSelected) && this.showIcons !== false;
      entry.root.visible = visible;
      if (!visible) continue;

      entry.iconMat.opacity = lodAlpha;

      const dist = camera.position.distanceTo(entry.root.position);
      // Constant screen-space sizing: crisp & delicate at every zoom (zero foreground blow-up!)
      const baseScale = Math.max(0.45, Math.min(4.0, dist * 0.028));
      const mult = entry.isSelected ? 1.36 : hovered ? 1.22 : entry.tier === 1 ? 1.06 : 0.88;
      const iconScale = baseScale * mult;

      entry.iconSprite.scale.set(iconScale, iconScale, 1);
      entry.iconSprite.renderOrder = entry.isSelected ? 42 : hovered ? 38 : entry.tier === 1 ? 20 : 12;

      // Show large crisp label STRICTLY when hovering directly over the marker icon
      if (hovered) {
        const labelSprite = this.#ensureLabelSprite(entry);
        labelSprite.visible = true;
        const labelW = Math.max(6.2, Math.min(46.0, dist * 0.31));
        const labelH = labelW * (136 / 1024);
        labelSprite.scale.set(labelW, labelH, 1);
        labelSprite.position.y = iconScale * 0.62 + labelH * 0.52;
      } else if (entry.labelSprite) {
        entry.labelSprite.visible = false;
      }
    }

    for (let i = this._pings.length - 1; i >= 0; i -= 1) {
      const p = this._pings[i];
      p.age += dt;
      const t = p.age / p.maxAge;
      if (t >= 1) {
        this.pingGroup.remove(p.mesh);
        p.geom.dispose();
        p.mat.dispose();
        this._pings.splice(i, 1);
        continue;
      }
      p.mesh.scale.setScalar(1 + t * 14);
      p.mat.opacity = (1 - t) * 0.9;
    }
  }

  #clearPins() {
    this.group.clear();
    this._pinEntries = [];
    this._hitMeshes = [];
    for (const d of this._disposables) d.dispose?.();
    this._disposables = [];
  }

  dispose() {
    this.#clearPins();
    for (const tex of this._iconCache.values()) tex.dispose?.();
    this._iconCache.clear();
    for (const tex of this._labelCache.values()) tex.dispose?.();
    this._labelCache.clear();
    for (const p of this._pings) {
      this.pingGroup.remove(p.mesh);
      p.geom.dispose();
      p.mat.dispose();
    }
    this._pings = [];
  }
}
