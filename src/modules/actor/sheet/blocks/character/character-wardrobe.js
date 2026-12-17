import SystemUtils from "../../../../utils/cpr-systemUtils.js";
import {
  WARDROBE_ALL_SLOTS,
  WARDROBE_SLOT_META,
  applyColorToWardrobeState,
  buildHologramWardrobeData,
  buildWardrobeTintFilter,
  getWardrobeColorPresets,
  getWardrobeIconicSets,
  getWardrobeItemById,
  getWardrobeSlotCounts,
  hexToHsv,
  hsvToHex,
  queryWardrobeCatalog,
  readActorWardrobeState,
  resolveGarmentAssetPath,
} from "./character-wardrobe-data.js";
import {
  resolveBodyVariant,
  setRipperdocBodyVariant,
} from "./character-ripperdoc.js";

export {
  WARDROBE_ALL_SLOTS,
  WARDROBE_ASSET_BASE,
  WARDROBE_BASE_MANNEQUINS,
  WARDROBE_COLOR_PRESETS,
  WARDROBE_SLOT_META,
  WARDROBE_SLOT_ORDER,
  applyColorToWardrobeState,
  buildHologramWardrobeData,
  buildWardrobeTintFilter,
  deriveAutoWardrobeFromActor,
  getAllWardrobeItems,
  getWardrobeColorPresets,
  getWardrobeIconicSets,
  getWardrobeItemById,
  getWardrobeItemsBySlot,
  getWardrobeSlotCounts,
  hexToHsv,
  hsvToHex,
  queryWardrobeCatalog,
  readActorWardrobeState,
  resolveGarmentAssetPath,
} from "./character-wardrobe-data.js";

const { DialogV2 } = foundry.applications.api;

const ARCHETYPE_LABELS_RU = {
  "head-helmet": "Шлем",
  "head-motohelmet": "Мотошлем",
  "head-cap": "Кепка",
  "head-beanie": "Бини",
  "head-hat": "Шляпа",
  "head-ushanka": "Ушанка",
  "head-bucket": "Панама",
  "head-fedora": "Федора",
  "head-scarf": "Бандана",
  "head-hijab": "Хиджаб / Шарф",
  "head-balaclava": "Балаклава",
  "face-tech": "VR-визор",
  "face-bdwreath": "Венец BD",
  "face-ocuset": "Окусет",
  "face-mask": "Менпо",
  "face-gasmask": "Противогаз",
  "face-ballisticmask": "Баллист. маска",
  "face-glasses": "Авиаторы",
  "face-squareglasses": "Квадр. очки",
  "face-visor": "HUD-визор",
  "outer-jacket": "Бомбер",
  "outer-pozer": "Позер-куртка",
  "outer-hoodie": "Худи",
  "outer-bolero": "Болеро",
  "outer-vest": "Бронежилет",
  "outer-harness": "Портупея",
  "outer-bikervest": "Байкер-жилет",
  "outer-coat": "Плащ / Пальто",
  "outer-blazer": "Блейзер",
  "outer-kimono": "Кимоно / Хаори",
  "outer-jumpsuit": "Комбинезон",
  "outer-dress": "Мини-платье",
  "outer-longdress": "Миди-платье",
  "inner-tshirt": "Футболка",
  "inner-shirt": "Рубашка",
  "inner-vestshirt": "Рубашка+жилет",
  "inner-netrunner": "Нетраннер",
  "inner-unitard": "Юнитард",
  "inner-tank": "Майка",
  "inner-croptop": "Кроп-топ / Бюстье",
  "legs-cargo": "Карго",
  "legs-joggers": "Джоггеры",
  "legs-jeans": "Панк-джинсы",
  "legs-formal": "Слаксы",
  "legs-shorts": "Шорты",
  "legs-skirt": "Мини-юбка",
  "legs-kneeskirt": "Юбка-карандаш",
  "feet-boots": "Берцы",
  "feet-cowboy": "Казаки",
  "feet-platform": "Платформа",
  "feet-sneakers": "Кроссовки",
  "feet-formal": "Туфли",
  "feet-heels": "Каблуки / Челси",
  "special-netrunner": "Нетраннер",
  "special-trauma": "Травма Тим",
  "special-hazmat": "Скафандр / Химз.",
  "special-corpo": "Корпо / НСША",
  "special-diving": "Гидрокостюм",
  "special-police": "Форма NCPD",
  "special-prison": "Тюремная роба",
  "special-hospital": "Госпиталь / Бинты",
};

const SLOT_ARCHETYPES = {
  head: [
    "head-helmet",
    "head-motohelmet",
    "head-cap",
    "head-beanie",
    "head-hat",
    "head-ushanka",
    "head-bucket",
    "head-fedora",
    "head-scarf",
    "head-hijab",
    "head-balaclava",
  ],
  face: [
    "face-tech",
    "face-bdwreath",
    "face-ocuset",
    "face-mask",
    "face-gasmask",
    "face-ballisticmask",
    "face-glasses",
    "face-squareglasses",
    "face-visor",
  ],
  outerTorso: [
    "outer-jacket",
    "outer-pozer",
    "outer-hoodie",
    "outer-bolero",
    "outer-vest",
    "outer-harness",
    "outer-bikervest",
    "outer-coat",
    "outer-blazer",
    "outer-kimono",
    "outer-jumpsuit",
    "outer-dress",
    "outer-longdress",
  ],
  innerTorso: [
    "inner-tshirt",
    "inner-shirt",
    "inner-vestshirt",
    "inner-netrunner",
    "inner-unitard",
    "inner-tank",
    "inner-croptop",
  ],
  legs: [
    "legs-cargo",
    "legs-joggers",
    "legs-jeans",
    "legs-formal",
    "legs-shorts",
    "legs-skirt",
    "legs-kneeskirt",
  ],
  feet: [
    "feet-boots",
    "feet-cowboy",
    "feet-platform",
    "feet-sneakers",
    "feet-formal",
    "feet-heels",
  ],
  special: [
    "special-netrunner",
    "special-trauma",
    "special-hazmat",
    "special-corpo",
    "special-diving",
    "special-police",
    "special-prison",
    "special-hospital",
  ],
};

const ZOOM_PRESETS = {
  full: { scale: 1, x: 0, y: 0 },
  head: { scale: 2.8, x: 0, y: 112 },
  torso: { scale: 1.95, x: 0, y: 28 },
  lower: { scale: 2.05, x: 0, y: -62 },
};

function escapeHtml(text) {
  return String(text ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function slotLabel(slotKey) {
  const def = WARDROBE_SLOT_META[slotKey];
  return def ? SystemUtils.Localize(def.labelKey) : slotKey;
}

/**
 * Render HTML markup for the stacked transparent hologram + tinted clothing layers.
 * Uses GPU-accelerated inline SVG `<feComponentTransfer>` filters memoized in cache.
 *
 * @param {object} wardrobeData
 * @returns {string}
 */
export function renderWardrobeLayersHtml(wardrobeData) {
  const baseSrc = escapeHtml(wardrobeData.baseMannequinImg);
  const layersHtml = (wardrobeData.layers ?? [])
    .map((layer) => {
      const asset = escapeHtml(layer.asset);
      const filterCss = escapeHtml(
        layer.tintFilter || buildWardrobeTintFilter(layer.color, layer.bright),
      );
      return `
        <div
          class="cpr-wd-layer"
          data-wardrobe-slot="${escapeHtml(layer.slot)}"
          data-wardrobe-asset="${asset}"
          style="z-index:${layer.zIndex};"
          title="${escapeHtml(layer.title)}"
        >
          <img class="cpr-wd-garment" src="${asset}" alt="" decoding="async" style="filter:${filterCss}" />
        </div>`;
    })
    .join("");

  return `
    <img class="cpr-inv-hero-img cpr-wd-base" src="${baseSrc}" alt="" decoding="async" />
    ${layersHtml}`;
}

/**
 * Zero-freeze in-place update of `.cpr-wd-doll`:
 * - If the exact same base + layer assets exist, patches ONLY `img.style.filter` and `zIndex`
 *   with ZERO DOM destruction and ZERO image re-decode flicker (60+ FPS while dragging RGB wheel!).
 * - Falls back to rebuilding `innerHTML` only when the equipped set of assets actually changes.
 *
 * @param {HTMLElement|null} dollEl
 * @param {object} wardrobeData
 */
export function patchWardrobeDollInPlace(dollEl, wardrobeData) {
  if (!dollEl || !wardrobeData) return;
  const baseImg = dollEl.querySelector(".cpr-wd-base");
  const existingLayers = Array.from(dollEl.querySelectorAll(".cpr-wd-layer"));
  const nextLayers = wardrobeData.layers ?? [];

  const sameStructure =
    baseImg &&
    baseImg.getAttribute("src") === wardrobeData.baseMannequinImg &&
    existingLayers.length === nextLayers.length &&
    existingLayers.every(
      (el, idx) =>
        el.dataset.wardrobeSlot === nextLayers[idx].slot &&
        el.dataset.wardrobeAsset === nextLayers[idx].asset,
    );

  if (sameStructure) {
    existingLayers.forEach((el, idx) => {
      const layer = nextLayers[idx];
      el.style.zIndex = String(layer.zIndex);
      const img = el.querySelector(".cpr-wd-garment");
      if (img) {
        const nextFilter =
          layer.tintFilter || buildWardrobeTintFilter(layer.color, layer.bright);
        if (img.style.filter !== nextFilter) {
          img.style.filter = nextFilter;
        }
      }
    });
    return;
  }

  dollEl.innerHTML = renderWardrobeLayersHtml(wardrobeData);
}

/**
 * Attach smooth GPU-accelerated zoom (`1.0x .. 3.2x`) & pointer drag-to-pan
 * to any hologram stage container (used on BOTH Character Sheet & Wardrobe Studio).
 *
 * @param {HTMLElement} viewportEl
 * @param {HTMLElement} targetEl
 * @param {{onZoomChange?: (scale: number) => void, onCleanClick?: () => void}} [opts]
 * @returns {{setView: (scale: number, x?: number, y?: number) => void, stepZoom: (delta: number) => void, reset: () => void, getScale: () => number}}
 */
export function attachHologramZoomPan(viewportEl, targetEl, opts = {}) {
  let scale = 1;
  let tx = 0;
  let ty = 0;
  let dragging = false;
  let moved = false;
  let startX = 0;
  let startY = 0;
  let originX = 0;
  let originY = 0;
  let rafId = 0;

  const clampPan = (s, x, y) => {
    if (s <= 1.01) return { x: 0, y: 0 };
    const rect = viewportEl.getBoundingClientRect();
    const maxX = Math.max(40, ((rect.width || 240) * (s - 1)) * 0.55);
    const maxY = Math.max(60, ((rect.height || 360) * (s - 1)) * 0.62);
    return {
      x: Math.max(-maxX, Math.min(maxX, x)),
      y: Math.max(-maxY, Math.min(maxY, y)),
    };
  };

  const applyTransform = () => {
    rafId = 0;
    const clamped = clampPan(scale, tx, ty);
    tx = clamped.x;
    ty = clamped.y;
    targetEl.style.transform =
      scale <= 1.001
        ? ""
        : `translate3d(${tx.toFixed(1)}px, ${ty.toFixed(1)}px, 0) scale(${scale.toFixed(3)})`;
    viewportEl.classList.toggle("is-zoomed", scale > 1.01);
    viewportEl.classList.toggle("is-panning", dragging && scale > 1.01);
    opts.onZoomChange?.(scale);
  };

  const scheduleApply = () => {
    if (!rafId) rafId = requestAnimationFrame(applyTransform);
  };

  const setView = (nextScale, nextX = tx, nextY = ty) => {
    scale = Math.max(1, Math.min(3.2, Number(nextScale) || 1));
    if (scale <= 1.01) {
      scale = 1;
      tx = 0;
      ty = 0;
    } else {
      tx = nextX;
      ty = nextY;
    }
    scheduleApply();
  };

  const stepZoom = (delta) => {
    setView(scale + delta, tx, ty);
  };

  const reset = () => setView(1, 0, 0);

  viewportEl.addEventListener(
    "wheel",
    (ev) => {
      if (targetEl.classList.contains("is-hidden")) return;
      ev.preventDefault();
      const step = ev.deltaY < 0 ? 0.25 : -0.25;
      setView(scale + step, tx, ty);
    },
    { passive: false },
  );

  viewportEl.addEventListener("pointerdown", (ev) => {
    if (ev.button !== 0 || ev.target.closest("button, input, a")) return;
    if (targetEl.classList.contains("is-hidden")) return;
    dragging = true;
    moved = false;
    startX = ev.clientX;
    startY = ev.clientY;
    originX = tx;
    originY = ty;
    if (scale > 1.01 && typeof viewportEl.setPointerCapture === "function") {
      try {
        viewportEl.setPointerCapture(ev.pointerId);
      } catch {
        // Ignore synthetic pointer events
      }
      viewportEl.classList.add("is-panning");
    }
  });

  viewportEl.addEventListener("pointermove", (ev) => {
    if (!dragging) return;
    const dx = ev.clientX - startX;
    const dy = ev.clientY - startY;
    if (Math.hypot(dx, dy) > 4) moved = true;
    if (scale > 1.01) {
      tx = originX + dx;
      ty = originY + dy;
      scheduleApply();
    }
  });

  const endDrag = (ev) => {
    if (!dragging) return;
    const wasCleanClick = !moved;
    dragging = false;
    viewportEl.classList.remove("is-panning");
    if (typeof viewportEl.releasePointerCapture === "function") {
      try {
        viewportEl.releasePointerCapture(ev.pointerId);
      } catch {
        // Ignore if not captured
      }
    }
    if (wasCleanClick && !ev.target.closest("button, input, a")) {
      opts.onCleanClick?.();
    }
  };

  viewportEl.addEventListener("pointerup", endDrag);
  viewportEl.addEventListener("pointercancel", endDrag);
  viewportEl.addEventListener("dblclick", (ev) => {
    if (ev.target.closest("button, input, a")) return;
    if (scale > 1.01) reset();
    else setView(2.1, 0, 28);
  });

  return { setView, stepZoom, reset, getScale: () => scale };
}

/**
 * Draw an anti-aliased circular HSV/RGB color spectrum wheel on a `<canvas>`.
 *
 * @param {HTMLCanvasElement} canvas
 * @param {number} [valueLevel] - Brightness/Value in [0.15..1.0]
 */
export function drawRgbWheelCanvas(canvas, valueLevel = 1) {
  if (!canvas) return;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const size = canvas.width;
  const radius = size / 2;
  const img = ctx.createImageData(size, size);
  const data = img.data;
  const v = Math.max(0.15, Math.min(1, Number(valueLevel) || 1));

  for (let y = 0; y < size; y += 1) {
    const dy = y - radius + 0.5;
    for (let x = 0; x < size; x += 1) {
      const dx = x - radius + 0.5;
      const dist = Math.hypot(dx, dy);
      const idx = (y * size + x) * 4;
      if (dist > radius) {
        data[idx + 3] = 0;
        continue;
      }
      const sat = Math.min(1, dist / radius);
      const angle = (Math.atan2(dy, dx) * 180) / Math.PI + 360;
      const hue = angle % 360;
      const c = v * sat;
      const xCol = c * (1 - Math.abs(((hue / 60) % 2) - 1));
      const m = v - c;
      let r = 0;
      let g = 0;
      let b = 0;
      if (hue < 60) {
        r = c;
        g = xCol;
      } else if (hue < 120) {
        r = xCol;
        g = c;
      } else if (hue < 180) {
        g = c;
        b = xCol;
      } else if (hue < 240) {
        g = xCol;
        b = c;
      } else if (hue < 300) {
        r = xCol;
        b = c;
      } else {
        r = c;
        b = xCol;
      }
      data[idx] = Math.round((r + m) * 255);
      data[idx + 1] = Math.round((g + m) * 255);
      data[idx + 2] = Math.round((b + m) * 255);
      // 1.5px soft edge anti-aliasing
      const edgeAlpha = dist > radius - 1.5 ? Math.max(0, (radius - dist) / 1.5) : 1;
      data[idx + 3] = Math.round(edgeAlpha * 255);
    }
  }
  ctx.putImageData(img, 0, 0);
}

/**
 * Persist updated Wardrobe 2077 state on the actor flag.
 *
 * @param {object} actor
 * @param {object} nextState
 */
export async function saveActorWardrobeState(actor, nextState) {
  if (!actor || typeof actor.setFlag !== "function") return;
  await actor.setFlag(game.system.id, "wardrobe2077", {
    slots: { ...(nextState.slots ?? {}) },
    tints: { ...(nextState.tints ?? {}) },
    syncEquipped: nextState.syncEquipped !== false,
    presets: Array.isArray(nextState.presets) ? nextState.presets : [],
  });
}

/**
 * Spawn a rules-valid Cyberpunk RED `clothing` item on the actor directly from
 * any of the 1,600 Cyberpunk 2077 Wiki catalog entries, equipped and linked to
 * its visual hologram archetype + tint.
 *
 * @param {object} sheet
 * @param {string} itemId
 * @param {string} [customTint]
 */
export async function addWardrobeItemToInventory(sheet, itemId, customTint = "") {
  if (!sheet?.isEditable || !sheet.actor) return null;
  const entry = getWardrobeItemById(itemId);
  if (!entry) return null;

  const meta = WARDROBE_SLOT_META[entry.slot] ?? WARDROBE_SLOT_META.outerTorso;
  const cprType = meta.cprClothingType || "jacket";
  const imgMap = {
    hats: "systems/cyberpunk-red-core/icons/compendium/clothing/generic_hat.svg",
    mirrorshades:
      "systems/cyberpunk-red-core/icons/compendium/clothing/generic_mirrorshades.svg",
    jacket:
      "systems/cyberpunk-red-core/icons/compendium/clothing/generic_jacket.svg",
    top: "systems/cyberpunk-red-core/icons/compendium/clothing/generic_top.svg",
    bottoms:
      "systems/cyberpunk-red-core/icons/compendium/clothing/generic_bottoms.svg",
    footwear:
      "systems/cyberpunk-red-core/icons/compendium/clothing/generic_footwear.svg",
  };
  const descParts = [
    `<p><strong>Cyberpunk 2077 Wardrobe</strong> · ${escapeHtml(slotLabel(entry.slot))} (${escapeHtml(ARCHETYPE_LABELS_RU[entry.archetype] ?? entry.archetype)})</p>`,
  ];
  if (entry.intrinsic) {
    descParts.push(`<p><em>CP2077 Intrinsic:</em> ${escapeHtml(entry.intrinsic)}</p>`);
  }
  if (entry.baseId) {
    descParts.push(`<p><code>${escapeHtml(entry.baseId)}</code></p>`);
  }

  const created = await sheet.actor.createEmbeddedDocuments("Item", [
    {
      name: entry.title,
      type: "clothing",
      img: imgMap[cprType] ?? imgMap.jacket,
      system: {
        type: cprType,
        style: entry.style || "genericChic",
        equipped: "equipped",
        amount: 1,
        description: { value: descParts.join("") },
      },
      flags: {
        [game.system.id]: {
          cp2077WardrobeId: entry.id,
          cp2077WardrobeTint: customTint || entry.color,
        },
      },
    },
  ]);

  ui?.notifications?.info?.(
    `${SystemUtils.Localize("CPR.characterSheet.wardrobe.addedToBag")}: ${entry.title}`,
  );
  return created?.[0] ?? null;
}

/**
 * Update the Character Sheet's live hologram DOM in-place without flicker or full re-render.
 *
 * @param {object} sheet
 * @param {object} wardrobeData
 */
function syncSheetHologramDom(sheet, wardrobeData) {
  const root = sheet?.element;
  if (!root) return;
  const stage = root.querySelector(".cpr-wd-doll");
  patchWardrobeDollInPlace(stage, wardrobeData);
  const badge = root.querySelector(".cpr-inv-wardrobe-count");
  if (badge) {
    badge.textContent = String(wardrobeData.equippedLayerCount);
  }
}

/**
 * Open the full interactive Cyberpunk 2077 Wardrobe Studio modal with:
 * - Interactive RGB Color Wheel + Brightness slider + 12 Monochrome/Style Presets
 * - Smooth GPU Zoom & Drag Pan (`1.0x..3.2x`) + Body-Zone focus shortcuts
 * - Zero-freeze in-place filter patching & non-destructive catalog state toggling
 * - All 1,600 CP2077 Wiki clothing items across 61 bespoke silhouettes + 14 Iconic Sets
 *
 * @param {object} sheet
 * @param {{initialSlot?: string}} [options]
 */
export async function openWardrobe2077Modal(sheet, { initialSlot = "sets" } = {}) {
  if (!sheet?.actor) return;
  const actor = sheet.actor;
  const isEditable = Boolean(sheet.isEditable);
  const canCreateItems =
    isEditable &&
    (game.user?.isGM ||
      Boolean(game.settings?.get?.(game.system.id, "playersCreateInventory")));

  let gender = resolveBodyVariant(actor, sheet._ripperdocBodyVariant);
  let state = readActorWardrobeState(actor);
  let activeTab = initialSlot || "sets";
  let activeArchetype = "";
  let searchQuery = "";
  let visibleLimit = 48;

  // RGB Color Studio live state
  let colorScope = "all"; // "slot" | "all"
  let colorTargetSlot = "outerTorso";
  let currentHsv = { h: 52, s: 0.9, v: 0.92 };
  let colorRafId = 0;

  const counts = getWardrobeSlotCounts();
  const totalCount = Object.values(counts).reduce((a, b) => a + b, 0);
  const iconicSets = getWardrobeIconicSets();
  const colorPresets = getWardrobeColorPresets();

  const tabDefs = [
    { key: "color", label: SystemUtils.Localize("CPR.characterSheet.wardrobe.tabColor"), count: colorPresets.length, isColor: true },
    { key: "sets", label: SystemUtils.Localize("CPR.characterSheet.wardrobe.tabSets"), count: iconicSets.length },
    { key: "all", label: SystemUtils.Localize("CPR.characterSheet.wardrobe.tabAll"), count: totalCount },
    ...WARDROBE_ALL_SLOTS.map((s) => ({
      key: s,
      label: slotLabel(s),
      count: counts[s] ?? 0,
    })),
  ];

  const content = `
    <div class="cpr-wd-studio" data-wd-studio>
      <aside class="cpr-wd-preview-col">
        <div class="cpr-wd-preview-head">
          <span class="cpr-wd-preview-title">
            <i class="fa-solid fa-shirt"></i>
            ${escapeHtml(SystemUtils.Localize("CPR.characterSheet.wardrobe.title"))}
          </span>
          <div class="cpr-wd-gender-bar">
            <button type="button" class="cpr-wd-gender-btn${gender === "female" ? " is-active" : ""}" data-wd-gender="female">${escapeHtml(SystemUtils.Localize("CPR.characterSheet.ripperdoc.bodyFemale"))}</button>
            <button type="button" class="cpr-wd-gender-btn${gender === "male" ? " is-active" : ""}" data-wd-gender="male">${escapeHtml(SystemUtils.Localize("CPR.characterSheet.ripperdoc.bodyMale"))}</button>
          </div>
        </div>

        <div class="cpr-wd-stage" data-wd-stage>
          <div class="cpr-wd-zoom-hud">
            <button type="button" class="cpr-wd-zoom-btn" data-wd-zoom="-0.35" title="${escapeHtml(SystemUtils.Localize("CPR.characterSheet.wardrobe.zoomOut"))}"><i class="fa-solid fa-minus"></i></button>
            <button type="button" class="cpr-wd-zoom-readout" data-wd-zoom-preset="full" title="${escapeHtml(SystemUtils.Localize("CPR.characterSheet.wardrobe.zoomReset"))}">100%</button>
            <button type="button" class="cpr-wd-zoom-btn" data-wd-zoom="0.35" title="${escapeHtml(SystemUtils.Localize("CPR.characterSheet.wardrobe.zoomIn"))}"><i class="fa-solid fa-plus"></i></button>
          </div>
          <div class="cpr-wd-zone-hud">
            <button type="button" class="cpr-wd-zone-btn is-active" data-wd-zoom-preset="full">${escapeHtml(SystemUtils.Localize("CPR.characterSheet.wardrobe.zoomFull"))}</button>
            <button type="button" class="cpr-wd-zone-btn" data-wd-zoom-preset="head">${escapeHtml(SystemUtils.Localize("CPR.characterSheet.wardrobe.slotHead"))}</button>
            <button type="button" class="cpr-wd-zone-btn" data-wd-zoom-preset="torso">${escapeHtml(SystemUtils.Localize("CPR.characterSheet.wardrobe.slotInnerTorso"))}</button>
            <button type="button" class="cpr-wd-zone-btn" data-wd-zoom-preset="lower">${escapeHtml(SystemUtils.Localize("CPR.characterSheet.wardrobe.slotLegs"))}</button>
          </div>
          <div class="cpr-wd-doll" data-wd-preview-doll></div>
          <div class="cpr-wd-stage-pedestal" aria-hidden="true"></div>
        </div>

        <div class="cpr-wd-active-slots" data-wd-active-slots></div>

        <div class="cpr-wd-presets">
          <div class="cpr-wd-presets-head">
            <span>${escapeHtml(SystemUtils.Localize("CPR.characterSheet.wardrobe.presetsTitle"))}</span>
            <label class="cpr-wd-sync-toggle">
              <input type="checkbox" data-wd-sync ${state.syncEquipped ? "checked" : ""} ${isEditable ? "" : "disabled"} />
              <span>${escapeHtml(SystemUtils.Localize("CPR.characterSheet.wardrobe.syncEquipped"))}</span>
            </label>
          </div>
          <div class="cpr-wd-preset-row" data-wd-presets></div>
          <div class="cpr-wd-stage-actions">
            <button type="button" class="cpr-wd-action-btn" data-wd-strip ${isEditable ? "" : "disabled"}>
              <i class="fa-solid fa-eraser"></i> ${escapeHtml(SystemUtils.Localize("CPR.characterSheet.wardrobe.stripAll"))}
            </button>
            <button type="button" class="cpr-wd-action-btn is-cyan" data-wd-reset-auto ${isEditable ? "" : "disabled"}>
              <i class="fa-solid fa-rotate"></i> ${escapeHtml(SystemUtils.Localize("CPR.characterSheet.wardrobe.resetToGear"))}
            </button>
          </div>
        </div>
      </aside>

      <section class="cpr-wd-catalog-col">
        <div class="cpr-wd-search-bar">
          <i class="fa-solid fa-magnifying-glass"></i>
          <input
            type="search"
            class="cpr-wd-search-input"
            data-wd-search
            placeholder="${escapeHtml(SystemUtils.Localize("CPR.characterSheet.wardrobe.searchPlaceholder"))}"
          />
          <span class="cpr-wd-result-count" data-wd-result-count>${totalCount}</span>
        </div>

        <nav class="cpr-wd-slot-tabs" data-wd-tabs>
          ${tabDefs
            .map(
              (t) => `
            <button type="button" class="cpr-wd-tab${t.isColor ? " is-color-tab" : ""}${t.key === activeTab ? " is-active" : ""}" data-wd-tab="${escapeHtml(t.key)}">
              ${t.isColor ? '<i class="fa-solid fa-palette" aria-hidden="true"></i>' : ""}
              <span>${escapeHtml(t.label)}</span>
              <small>${t.count}</small>
            </button>`,
            )
            .join("")}
        </nav>

        <div class="cpr-wd-arch-bar" data-wd-arch-bar></div>
        <div class="cpr-wd-grid" data-wd-grid></div>
      </section>
    </div>`;

  // Sync only active slot swatch colors in-place (zero DOM thrashing while dragging RGB wheel!)
  function patchSlotSwatchesInPlace(rootEl, wdData) {
    for (const sk of WARDROBE_ALL_SLOTS) {
      const active = wdData.activeBySlot[sk];
      const dot = rootEl.querySelector(`[data-wd-slot-swatch="${sk}"]`);
      if (dot && active) {
        dot.style.backgroundColor = active.color;
      }
    }
  }

  // Zero-freeze in-place worn toggle on catalog cards (preserves scroll position!)
  function syncCatalogWornStateInPlace(rootEl, wdData) {
    rootEl.querySelectorAll(".cpr-wd-item-card[data-wd-item-id]").forEach((card) => {
      const id = card.dataset.wdItemId;
      const slot = card.dataset.wdItemSlot;
      const isWorn = wdData.activeBySlot[slot]?.id === id;
      card.classList.toggle("is-worn", isWorn);
      const btn = card.querySelector("[data-wd-wear]");
      if (btn) {
        btn.classList.toggle("is-active", isWorn);
        const ic = btn.querySelector("i");
        if (ic) {
          ic.classList.toggle("fa-check", isWorn);
          ic.classList.toggle("fa-shirt", !isWorn);
        }
      }
    });
  }

  const persistAndRefresh = async (rootEl, { rebuildSlots = true, commitFlag = true } = {}) => {
    const wdData = buildHologramWardrobeData(actor, gender, state);
    const dollEl = rootEl.querySelector("[data-wd-preview-doll]");
    patchWardrobeDollInPlace(dollEl, wdData);
    if (rebuildSlots) {
      renderActiveSlotsAndPresets(rootEl, wdData);
    } else {
      patchSlotSwatchesInPlace(rootEl, wdData);
    }
    syncSheetHologramDom(sheet, wdData);
    if (commitFlag && isEditable) {
      await saveActorWardrobeState(actor, state);
    }
    return wdData;
  };

  function renderActiveSlotsAndPresets(rootEl, wdData) {
    const slotsEl = rootEl.querySelector("[data-wd-active-slots]");
    if (slotsEl) {
      slotsEl.innerHTML = WARDROBE_ALL_SLOTS.map((slotKey) => {
        const active = wdData.activeBySlot[slotKey];
        const meta = WARDROBE_SLOT_META[slotKey];
        const locked = wdData.hasSpecialOverride && slotKey !== "special";
        const isColorTarget = activeTab === "color" && colorScope === "slot" && colorTargetSlot === slotKey;
        return `
          <div class="cpr-wd-slot-pill${active ? " is-worn" : ""}${locked ? " is-locked" : ""}${isColorTarget ? " is-color-target" : ""}" data-wd-jump-slot="${slotKey}">
            <i class="fa-solid ${meta.icon}"></i>
            <span class="cpr-wd-slot-pill-label">${escapeHtml(slotLabel(slotKey))}</span>
            <span class="cpr-wd-slot-pill-val" title="${escapeHtml(active?.title ?? "")}">${escapeHtml(active ? active.title : "—")}</span>
            ${
              active && isEditable
                ? `<button type="button" class="cpr-wd-slot-color-btn" data-wd-pick-color-slot="${slotKey}" title="${escapeHtml(SystemUtils.Localize("CPR.characterSheet.wardrobe.customTint"))}"><span class="cpr-wd-slot-swatch" data-wd-slot-swatch="${slotKey}" style="background-color:${escapeHtml(active.color)}"></span></button>
                   <button type="button" class="cpr-wd-slot-clear" data-wd-clear-slot="${slotKey}" title="${escapeHtml(SystemUtils.Localize("CPR.characterSheet.wardrobe.removeSlot"))}"><i class="fa-solid fa-xmark"></i></button>`
                : ""
            }
          </div>`;
      }).join("");
    }

    const presetsEl = rootEl.querySelector("[data-wd-presets]");
    if (presetsEl) {
      presetsEl.innerHTML = Array.from({ length: 6 }, (_, idx) => {
        const saved = state.presets[idx];
        const filled = Boolean(saved && Object.keys(saved.slots ?? {}).length > 0);
        return `
          <div class="cpr-wd-preset-cell${filled ? " is-filled" : ""}">
            <button type="button" class="cpr-wd-preset-load" data-wd-load-preset="${idx}" title="${escapeHtml(filled ? saved.name || `Образ ${idx + 1}` : SystemUtils.Localize("CPR.characterSheet.wardrobe.emptyPreset"))}">
              ${idx + 1}
            </button>
            ${
              isEditable
                ? `<button type="button" class="cpr-wd-preset-save" data-wd-save-preset="${idx}" title="${escapeHtml(SystemUtils.Localize("CPR.characterSheet.wardrobe.savePreset"))}"><i class="fa-solid fa-floppy-disk"></i></button>`
                : ""
            }
          </div>`;
      }).join("");
    }
  }

  function renderArchBar(rootEl) {
    const bar = rootEl.querySelector("[data-wd-arch-bar]");
    if (!bar) return;
    const archList = SLOT_ARCHETYPES[activeTab];
    if (!archList || activeTab === "sets" || activeTab === "all" || activeTab === "color") {
      bar.innerHTML = "";
      bar.hidden = true;
      return;
    }
    bar.hidden = false;
    bar.innerHTML = [
      `<button type="button" class="cpr-wd-arch-pill${!activeArchetype ? " is-active" : ""}" data-wd-arch="">${escapeHtml(SystemUtils.Localize("CPR.characterSheet.wardrobe.tabAll"))}</button>`,
      ...archList.map(
        (arch) => `
          <button type="button" class="cpr-wd-arch-pill${activeArchetype === arch ? " is-active" : ""}" data-wd-arch="${arch}">
            ${escapeHtml(ARCHETYPE_LABELS_RU[arch] ?? arch)}
          </button>`,
      ),
    ].join("");
  }

  function updateColorWheelUi(rootEl) {
    const hex = hsvToHex(currentHsv.h, currentHsv.s, currentHsv.v);
    const puck = rootEl.querySelector("[data-wd-wheel-puck]");
    const canvas = rootEl.querySelector("[data-wd-rgb-wheel]");
    if (puck && canvas) {
      const r = 50;
      const rad = (currentHsv.h * Math.PI) / 180;
      const px = r + Math.cos(rad) * currentHsv.s * (r - 2);
      const py = r + Math.sin(rad) * currentHsv.s * (r - 2);
      puck.style.left = `${px}%`;
      puck.style.top = `${py}%`;
      puck.style.backgroundColor = hex;
    }
    const swatch = rootEl.querySelector("[data-wd-color-live-swatch]");
    if (swatch) swatch.style.backgroundColor = hex;
    const hexInput = rootEl.querySelector("[data-wd-hex-input]");
    if (hexInput && document.activeElement !== hexInput) hexInput.value = hex;
    const valSlider = rootEl.querySelector("[data-wd-val-slider]");
    if (valSlider) valSlider.value = String(Math.round(currentHsv.v * 100));
    const valNum = rootEl.querySelector("[data-wd-val-num]");
    if (valNum) valNum.textContent = `${Math.round(currentHsv.v * 100)}%`;
  }

  function renderColorStudio(rootEl, wdData) {
    const grid = rootEl.querySelector("[data-wd-grid]");
    const countEl = rootEl.querySelector("[data-wd-result-count]");
    if (!grid) return;
    if (countEl) countEl.textContent = String(colorPresets.length);
    grid.classList.remove("is-sets-grid");
    grid.classList.add("is-color-studio");

    const activeColorHex =
      (colorScope === "slot"
        ? wdData.activeBySlot[colorTargetSlot]?.color
        : Object.values(wdData.activeBySlot)[0]?.color) || "#EBD418";
    currentHsv = hexToHsv(activeColorHex);

    const slotButtonsHtml = WARDROBE_ALL_SLOTS.map((sk) => {
      const worn = Boolean(wdData.activeBySlot[sk]);
      return `
        <button type="button" class="cpr-wd-target-pill${colorScope === "slot" && colorTargetSlot === sk ? " is-active" : ""}${worn ? " has-item" : ""}" data-wd-color-target="${sk}">
          <i class="fa-solid ${WARDROBE_SLOT_META[sk].icon}"></i>
          <span>${escapeHtml(slotLabel(sk))}</span>
        </button>`;
    }).join("");

    const presetsHtml = colorPresets
      .map(
        (p) => `
        <button type="button" class="cpr-wd-palette-card" data-wd-color-preset="${escapeHtml(p.id)}" ${isEditable ? "" : "disabled"}>
          <div class="cpr-wd-palette-swatches">
            <span style="background-color:${escapeHtml(p.primary)}"></span>
            <span style="background-color:${escapeHtml(p.secondary)}"></span>
            <span style="background-color:${escapeHtml(p.accent)}"></span>
          </div>
          <span class="cpr-wd-palette-name">${escapeHtml(p.name)}</span>
        </button>`,
      )
      .join("");

    grid.innerHTML = `
      <div class="cpr-wd-color-panel">
        <div class="cpr-wd-wheel-card">
          <div class="cpr-wd-wheel-wrap" data-wd-wheel-wrap>
            <canvas class="cpr-wd-wheel-canvas" data-wd-rgb-wheel width="184" height="184"></canvas>
            <span class="cpr-wd-wheel-puck" data-wd-wheel-puck></span>
          </div>
          <div class="cpr-wd-wheel-controls">
            <div class="cpr-wd-scope-row">
              <button type="button" class="cpr-wd-scope-btn${colorScope === "all" ? " is-active" : ""}" data-wd-color-scope="all">
                <i class="fa-solid fa-layer-group"></i> ${escapeHtml(SystemUtils.Localize("CPR.characterSheet.wardrobe.scopeWholeOutfit"))}
              </button>
              <button type="button" class="cpr-wd-scope-btn${colorScope === "slot" ? " is-active" : ""}" data-wd-color-scope="slot">
                <i class="fa-solid fa-crosshairs"></i> ${escapeHtml(SystemUtils.Localize("CPR.characterSheet.wardrobe.scopeSingleSlot"))}
              </button>
            </div>

            <div class="cpr-wd-target-bar">${slotButtonsHtml}</div>

            <label class="cpr-wd-val-row">
              <span>${escapeHtml(SystemUtils.Localize("CPR.characterSheet.wardrobe.brightnessLabel"))}</span>
              <input type="range" class="cpr-wd-val-slider" data-wd-val-slider min="15" max="100" value="${Math.round(currentHsv.v * 100)}" ${isEditable ? "" : "disabled"} />
              <strong data-wd-val-num>${Math.round(currentHsv.v * 100)}%</strong>
            </label>

            <div class="cpr-wd-hex-row">
              <span class="cpr-wd-live-swatch" data-wd-color-live-swatch style="background-color:${escapeHtml(activeColorHex)}"></span>
              <input type="text" class="cpr-wd-hex-input" data-wd-hex-input value="${escapeHtml(activeColorHex)}" maxlength="7" ${isEditable ? "" : "disabled"} />
              <button type="button" class="cpr-wd-reset-tint-btn" data-wd-reset-tint ${isEditable ? "" : "disabled"}>
                <i class="fa-solid fa-rotate-left"></i> ${escapeHtml(SystemUtils.Localize("CPR.characterSheet.wardrobe.resetTint"))}
              </button>
            </div>
          </div>
        </div>

        <div class="cpr-wd-palette-section">
          <div class="cpr-wd-palette-head">
            <span><i class="fa-solid fa-swatchbook"></i> ${escapeHtml(SystemUtils.Localize("CPR.characterSheet.wardrobe.stylePalettesTitle"))}</span>
            <small>${escapeHtml(SystemUtils.Localize("CPR.characterSheet.wardrobe.stylePalettesHint"))}</small>
          </div>
          <div class="cpr-wd-palette-grid">${presetsHtml}</div>
        </div>
      </div>`;

    const canvas = grid.querySelector("[data-wd-rgb-wheel]");
    drawRgbWheelCanvas(canvas, currentHsv.v);
    updateColorWheelUi(rootEl);

    // Smooth 60 FPS pointer-capture drag on the RGB Color Wheel (ZERO freezes!)
    const wrapEl = grid.querySelector("[data-wd-wheel-wrap]");
    if (wrapEl && isEditable) {
      let wheelDragging = false;

      const scheduleLiveTint = () => {
        if (colorRafId) return;
        colorRafId = requestAnimationFrame(() => {
          colorRafId = 0;
          const hex = hsvToHex(currentHsv.h, currentHsv.s, currentHsv.v);
          const curWd = buildHologramWardrobeData(actor, gender, state);
          state = applyColorToWardrobeState(state, curWd.activeBySlot, {
            hex,
            scope: colorScope,
            targetSlot: colorTargetSlot,
          });
          updateColorWheelUi(rootEl);
          persistAndRefresh(rootEl, { rebuildSlots: false, commitFlag: false });
        });
      };

      const sampleWheelPoint = (ev) => {
        const rect = wrapEl.getBoundingClientRect();
        const cx = rect.left + rect.width / 2;
        const cy = rect.top + rect.height / 2;
        const dx = ev.clientX - cx;
        const dy = ev.clientY - cy;
        const r = rect.width / 2;
        currentHsv.h = ((Math.atan2(dy, dx) * 180) / Math.PI + 360) % 360;
        currentHsv.s = Math.min(1, Math.hypot(dx, dy) / r);
        scheduleLiveTint();
      };

      wrapEl.addEventListener("pointerdown", (ev) => {
        wheelDragging = true;
        try {
          wrapEl.setPointerCapture(ev.pointerId);
        } catch {
          // Ignore synthetic pointer events
        }
        sampleWheelPoint(ev);
      });
      wrapEl.addEventListener("pointermove", (ev) => {
        if (!wheelDragging) return;
        sampleWheelPoint(ev);
      });
      const finishWheel = async (ev) => {
        if (!wheelDragging) return;
        wheelDragging = false;
        try {
          wrapEl.releasePointerCapture(ev.pointerId);
        } catch {
          // Ignore
        }
        await saveActorWardrobeState(actor, state);
      };
      wrapEl.addEventListener("pointerup", finishWheel);
      wrapEl.addEventListener("pointercancel", finishWheel);

      // Brightness / Value slider
      const valSlider = grid.querySelector("[data-wd-val-slider]");
      valSlider?.addEventListener("input", () => {
        currentHsv.v = Math.max(0.15, Math.min(1, Number(valSlider.value) / 100));
        drawRgbWheelCanvas(canvas, currentHsv.v);
        scheduleLiveTint();
      });
      valSlider?.addEventListener("change", () => saveActorWardrobeState(actor, state));

      // Direct HEX input
      const hexInput = grid.querySelector("[data-wd-hex-input]");
      hexInput?.addEventListener("change", async () => {
        const val = hexInput.value.trim();
        const normalized = val.startsWith("#") ? val : `#${val}`;
        if (!/^#[0-9a-f]{6}$/i.test(normalized)) {
          updateColorWheelUi(rootEl);
          return;
        }
        currentHsv = hexToHsv(normalized);
        drawRgbWheelCanvas(canvas, currentHsv.v);
        const curWd = buildHologramWardrobeData(actor, gender, state);
        state = applyColorToWardrobeState(state, curWd.activeBySlot, {
          hex: normalized.toUpperCase(),
          scope: colorScope,
          targetSlot: colorTargetSlot,
        });
        updateColorWheelUi(rootEl);
        await persistAndRefresh(rootEl, { rebuildSlots: false, commitFlag: true });
      });
    }
  }

  function renderCatalogGrid(rootEl, wdData) {
    const grid = rootEl.querySelector("[data-wd-grid]");
    const countEl = rootEl.querySelector("[data-wd-result-count]");
    if (!grid) return;

    if (activeTab === "color" && !searchQuery.trim()) {
      renderColorStudio(rootEl, wdData);
      return;
    }

    grid.classList.remove("is-color-studio");

    // Iconic sets view (when on "sets" tab and no search typed)
    if (activeTab === "sets" && !searchQuery.trim()) {
      if (countEl) countEl.textContent = String(iconicSets.length);
      grid.classList.add("is-sets-grid");
      grid.innerHTML = iconicSets
        .map((set) => {
          const previewItems = Object.values(set.slots)
            .map((id) => getWardrobeItemById(id))
            .filter(Boolean);
          const slotPills = previewItems
            .map(
              (it) =>
                `<span class="cpr-wd-set-piece"><i class="cpr-wd-swatch-dot" style="background-color:${escapeHtml(it.color)}"></i>${escapeHtml(it.title)}</span>`,
            )
            .join("");
          return `
            <article class="cpr-wd-set-card" style="--cpr-wd-set-accent:${escapeHtml(set.accent)}">
              <header class="cpr-wd-set-head">
                <span class="cpr-wd-set-badge">${escapeHtml(set.badge)}</span>
                <strong class="cpr-wd-set-name">${escapeHtml(set.name)}</strong>
              </header>
              <div class="cpr-wd-set-pieces">${slotPills}</div>
              <button type="button" class="cpr-wd-equip-btn is-set-btn" data-wd-apply-set="${escapeHtml(set.id)}" ${isEditable ? "" : "disabled"}>
                <i class="fa-solid fa-bolt"></i> ${escapeHtml(SystemUtils.Localize("CPR.characterSheet.wardrobe.wearSet"))}
              </button>
            </article>`;
        })
        .join("");
      return;
    }

    grid.classList.remove("is-sets-grid");
    const effectiveSlot =
      activeTab === "sets" || activeTab === "color" ? "all" : activeTab;
    const allMatches = queryWardrobeCatalog({
      slot: effectiveSlot,
      query: searchQuery,
      archetype: activeArchetype,
      limit: 1600,
    });
    if (countEl) countEl.textContent = String(allMatches.length);

    if (allMatches.length === 0) {
      grid.innerHTML = `<div class="cpr-wd-empty"><i class="fa-solid fa-magnifying-glass"></i> ${escapeHtml(SystemUtils.Localize("CPR.characterSheet.wardrobe.noResults"))}</div>`;
      return;
    }

    const slice = allMatches.slice(0, visibleLimit);
    const cardsHtml = slice
      .map((item) => {
        const isWorn = wdData.activeBySlot[item.slot]?.id === item.id;
        const asset = resolveGarmentAssetPath(item.archetype, gender);
        const filterCss = escapeHtml(buildWardrobeTintFilter(item.color, item.bright));
        return `
          <article class="cpr-wd-item-card${isWorn ? " is-worn" : ""}" data-wd-item-id="${escapeHtml(item.id)}" data-wd-item-slot="${escapeHtml(item.slot)}">
            <div class="cpr-wd-item-thumb" data-wd-thumb-slot="${escapeHtml(item.slot)}">
              <div class="cpr-wd-thumb-zoom">
                <img class="cpr-wd-garment" src="${escapeHtml(asset)}" alt="" loading="lazy" decoding="async" style="filter:${filterCss}" />
              </div>
            </div>
            <div class="cpr-wd-item-info">
              <div class="cpr-wd-item-name" title="${escapeHtml(item.title)}">${escapeHtml(item.title)}</div>
              <div class="cpr-wd-item-meta">
                <span class="cpr-wd-swatch-dot" style="background-color:${escapeHtml(item.color)}"></span>
                <span class="cpr-wd-meta-tag">${escapeHtml(ARCHETYPE_LABELS_RU[item.archetype] ?? item.archetype)}</span>
                ${item.intrinsic ? `<span class="cpr-wd-meta-stat">${escapeHtml(item.intrinsic)}</span>` : ""}
              </div>
            </div>
            <div class="cpr-wd-item-actions">
              <button type="button" class="cpr-wd-equip-btn${isWorn ? " is-active" : ""}" data-wd-wear="${escapeHtml(item.id)}" ${isEditable ? "" : "disabled"}>
                <i class="fa-solid ${isWorn ? "fa-check" : "fa-shirt"}"></i>
              </button>
              ${
                canCreateItems
                  ? `<button type="button" class="cpr-wd-add-btn" data-wd-add-item="${escapeHtml(item.id)}" title="${escapeHtml(SystemUtils.Localize("CPR.characterSheet.wardrobe.addToBag"))}"><i class="fa-solid fa-suitcase-medical"></i></button>`
                  : ""
              }
            </div>
          </article>`;
      })
      .join("");

    const moreHtml =
      allMatches.length > slice.length
        ? `<button type="button" class="cpr-wd-load-more" data-wd-load-more>
             ${escapeHtml(SystemUtils.Localize("CPR.characterSheet.wardrobe.showMore"))} (${slice.length} / ${allMatches.length})
           </button>`
        : "";

    grid.innerHTML = cardsHtml + moreHtml;
  }

  await DialogV2.wait({
    window: {
      title: `${SystemUtils.Localize("CPR.characterSheet.wardrobe.title")} // ${actor.name}`,
      icon: "fa-solid fa-shirt",
      resizable: true,
    },
    classes: ["cpr", "cpr-dialog", "cpr-wardrobe-dialog"],
    position: { width: 960, height: 685 },
    content,
    buttons: [
      {
        action: "close",
        icon: "fa-solid fa-check",
        label: SystemUtils.Localize("CPR.dialog.common.close"),
        default: true,
      },
    ],
    rejectClose: false,
    render: (_event, dialog) => {
      const rootEl = dialog?.element ?? dialog;
      if (!rootEl) return;

      const initialData = buildHologramWardrobeData(actor, gender, state);
      const dollEl = rootEl.querySelector("[data-wd-preview-doll]");
      const stageEl = rootEl.querySelector("[data-wd-stage]");
      patchWardrobeDollInPlace(dollEl, initialData);
      renderActiveSlotsAndPresets(rootEl, initialData);
      renderArchBar(rootEl);
      renderCatalogGrid(rootEl, initialData);

      // Attach smooth GPU zoom + drag pan to the Wardrobe Hologram Stage
      const zoomReadout = rootEl.querySelector(".cpr-wd-zoom-readout");
      const zoomCtrl =
        stageEl && dollEl
          ? attachHologramZoomPan(stageEl, dollEl, {
              onZoomChange: (s) => {
                if (zoomReadout) zoomReadout.textContent = `${Math.round(s * 100)}%`;
              },
            })
          : null;

      // Debounced search input (zero keystroke freeze!)
      const searchInput = rootEl.querySelector("[data-wd-search]");
      let debounceTimer = null;
      searchInput?.addEventListener("input", (ev) => {
        searchQuery = ev.currentTarget.value || "";
        visibleLimit = 48;
        clearTimeout(debounceTimer);
        debounceTimer = setTimeout(() => {
          const wdData = buildHologramWardrobeData(actor, gender, state);
          renderCatalogGrid(rootEl, wdData);
        }, 90);
      });

      // Sync equipped checkbox
      rootEl.querySelector("[data-wd-sync]")?.addEventListener("change", async (ev) => {
        state = { ...state, syncEquipped: Boolean(ev.currentTarget.checked) };
        const wdData = await persistAndRefresh(rootEl);
        syncCatalogWornStateInPlace(rootEl, wdData);
      });

      const switchToTab = (nextTab) => {
        activeTab = nextTab;
        activeArchetype = "";
        visibleLimit = 48;
        rootEl.querySelectorAll("[data-wd-tab]").forEach((b) => {
          b.classList.toggle("is-active", b.dataset.wdTab === activeTab);
        });
        const wdData = buildHologramWardrobeData(actor, gender, state);
        renderActiveSlotsAndPresets(rootEl, wdData);
        renderArchBar(rootEl);
        renderCatalogGrid(rootEl, wdData);
      };

      // Delegated click handling across the entire Wardrobe studio
      rootEl.addEventListener("click", async (ev) => {
        const target = ev.target instanceof Element ? ev.target : null;
        if (!target) return;

        // Zoom +/- buttons
        const zoomBtn = target.closest("[data-wd-zoom]");
        if (zoomBtn && zoomCtrl) {
          zoomCtrl.stepZoom(Number(zoomBtn.dataset.wdZoom) || 0);
          return;
        }

        // Quick body-zone zoom presets (Full / Head / Torso / Lower)
        const zoneBtn = target.closest("[data-wd-zoom-preset]");
        if (zoneBtn && zoomCtrl) {
          const key = zoneBtn.dataset.wdZoomPreset;
          const p = ZOOM_PRESETS[key] ?? ZOOM_PRESETS.full;
          zoomCtrl.setView(p.scale, p.x, p.y);
          rootEl.querySelectorAll("[data-wd-zoom-preset].cpr-wd-zone-btn").forEach((b) => {
            b.classList.toggle("is-active", b.dataset.wdZoomPreset === key);
          });
          return;
        }

        // Gender switch (synced bidirectionally with Ripperdoc + Inventory!)
        const genderBtn = target.closest("[data-wd-gender]");
        if (genderBtn) {
          const next = genderBtn.dataset.wdGender;
          if (next === "female" || next === "male") {
            gender = next;
            sheet._ripperdocBodyVariant = next;
            rootEl.querySelectorAll("[data-wd-gender]").forEach((b) => {
              b.classList.toggle("is-active", b.dataset.wdGender === next);
            });
            const wdData = buildHologramWardrobeData(actor, gender, state);
            patchWardrobeDollInPlace(dollEl, wdData);
            if (activeTab !== "color" && activeTab !== "sets") {
              renderCatalogGrid(rootEl, wdData);
            }
            syncSheetHologramDom(sheet, wdData);
            if (isEditable) await setRipperdocBodyVariant(sheet, next);
          }
          return;
        }

        // Slot / Color / Sets tab switch
        const tabBtn = target.closest("[data-wd-tab]");
        if (tabBtn) {
          switchToTab(tabBtn.dataset.wdTab);
          return;
        }

        // Open RGB Color Studio focused on a specific worn slot from the left slot swatch
        const pickColorBtn = target.closest("[data-wd-pick-color-slot]");
        if (pickColorBtn) {
          ev.stopPropagation();
          colorScope = "slot";
          colorTargetSlot = pickColorBtn.dataset.wdPickColorSlot;
          searchQuery = "";
          if (searchInput) searchInput.value = "";
          switchToTab("color");
          return;
        }

        // Color scope toggle ("Весь образ" vs "Выбранный слот")
        const scopeBtn = target.closest("[data-wd-color-scope]");
        if (scopeBtn) {
          colorScope = scopeBtn.dataset.wdColorScope === "slot" ? "slot" : "all";
          const wdData = buildHologramWardrobeData(actor, gender, state);
          renderActiveSlotsAndPresets(rootEl, wdData);
          renderColorStudio(rootEl, wdData);
          return;
        }

        // Pick specific slot target inside Color Studio
        const targetSlotBtn = target.closest("[data-wd-color-target]");
        if (targetSlotBtn) {
          colorScope = "slot";
          colorTargetSlot = targetSlotBtn.dataset.wdColorTarget;
          const wdData = buildHologramWardrobeData(actor, gender, state);
          renderActiveSlotsAndPresets(rootEl, wdData);
          renderColorStudio(rootEl, wdData);
          return;
        }

        // Apply 1-click Cyberpunk Monochrome / Style Color Preset
        const paletteBtn = target.closest("[data-wd-color-preset]");
        if (paletteBtn && isEditable) {
          const presetId = paletteBtn.dataset.wdColorPreset;
          const curWd = buildHologramWardrobeData(actor, gender, state);
          state = applyColorToWardrobeState(state, curWd.activeBySlot, {
            presetId,
            scope: colorScope,
            targetSlot: colorTargetSlot,
          });
          const nextWd = await persistAndRefresh(rootEl, {
            rebuildSlots: false,
            commitFlag: true,
          });
          const activeHex =
            (colorScope === "slot"
              ? nextWd.activeBySlot[colorTargetSlot]?.color
              : Object.values(nextWd.activeBySlot)[0]?.color) || "#EBD418";
          currentHsv = hexToHsv(activeHex);
          drawRgbWheelCanvas(rootEl.querySelector("[data-wd-rgb-wheel]"), currentHsv.v);
          updateColorWheelUi(rootEl);
          return;
        }

        // Reset custom tint(s) back to original item colors
        if (target.closest("[data-wd-reset-tint]") && isEditable) {
          const nextTints = { ...state.tints };
          if (colorScope === "slot") {
            delete nextTints[colorTargetSlot];
          } else {
            for (const sk of WARDROBE_ALL_SLOTS) delete nextTints[sk];
          }
          state = { ...state, tints: nextTints };
          const nextWd = await persistAndRefresh(rootEl, {
            rebuildSlots: false,
            commitFlag: true,
          });
          const activeHex =
            (colorScope === "slot"
              ? nextWd.activeBySlot[colorTargetSlot]?.color
              : Object.values(nextWd.activeBySlot)[0]?.color) || "#EBD418";
          currentHsv = hexToHsv(activeHex);
          drawRgbWheelCanvas(rootEl.querySelector("[data-wd-rgb-wheel]"), currentHsv.v);
          updateColorWheelUi(rootEl);
          return;
        }

        // Archetype filter pill
        const archBtn = target.closest("[data-wd-arch]");
        if (archBtn) {
          activeArchetype = archBtn.dataset.wdArch || "";
          visibleLimit = 48;
          renderArchBar(rootEl);
          renderCatalogGrid(rootEl, buildHologramWardrobeData(actor, gender, state));
          return;
        }

        // Load more items
        if (target.closest("[data-wd-load-more]")) {
          visibleLimit += 72;
          renderCatalogGrid(rootEl, buildHologramWardrobeData(actor, gender, state));
          return;
        }

        // Clear single slot
        const clearSlotBtn = target.closest("[data-wd-clear-slot]");
        if (clearSlotBtn && isEditable) {
          ev.stopPropagation();
          const sk = clearSlotBtn.dataset.wdClearSlot;
          const nextSlots = { ...state.slots, [sk]: "__NONE__" };
          const nextTints = { ...state.tints };
          delete nextTints[sk];
          state = { ...state, slots: nextSlots, tints: nextTints };
          const wdData = await persistAndRefresh(rootEl);
          syncCatalogWornStateInPlace(rootEl, wdData);
          return;
        }

        // Jump to slot tab by clicking active slot pill
        const jumpPill = target.closest("[data-wd-jump-slot]");
        if (jumpPill && !target.closest("input, button")) {
          switchToTab(jumpPill.dataset.wdJumpSlot);
          return;
        }

        // Wear/toggle individual catalog item (ZERO scroll jump!)
        const wearBtn = target.closest("[data-wd-wear]");
        if (wearBtn && isEditable) {
          const itemId = wearBtn.dataset.wdWear;
          const entry = getWardrobeItemById(itemId);
          if (!entry) return;
          const nextSlots = { ...state.slots };
          const nextTints = { ...state.tints };
          const curData = buildHologramWardrobeData(actor, gender, state);
          if (curData.activeBySlot[entry.slot]?.id === entry.id) {
            nextSlots[entry.slot] = "__NONE__";
          } else {
            nextSlots[entry.slot] = entry.id;
            delete nextTints[entry.slot];
            if (entry.slot !== "special" && nextSlots.special && nextSlots.special !== "__NONE__") {
              delete nextSlots.special;
            }
          }
          state = { ...state, slots: nextSlots, tints: nextTints };
          const wdData = await persistAndRefresh(rootEl);
          syncCatalogWornStateInPlace(rootEl, wdData);
          return;
        }

        // Add catalog item as a real Foundry CPR clothing item
        const addBtn = target.closest("[data-wd-add-item]");
        if (addBtn && canCreateItems) {
          const itemId = addBtn.dataset.wdAddItem;
          const entry = getWardrobeItemById(itemId);
          const customTint = entry ? state.tints[entry.slot] || "" : "";
          await addWardrobeItemToInventory(sheet, itemId, customTint);
          return;
        }

        // Apply Iconic Set
        const setBtn = target.closest("[data-wd-apply-set]");
        if (setBtn && isEditable) {
          const setId = setBtn.dataset.wdApplySet;
          const setDef = iconicSets.find((s) => s.id === setId);
          if (!setDef) return;
          const nextSlots = Object.fromEntries(
            WARDROBE_ALL_SLOTS.map((s) => [s, "__NONE__"]),
          );
          for (const [k, v] of Object.entries(setDef.slots)) {
            if (v) nextSlots[k] = v;
          }
          state = { ...state, slots: nextSlots, tints: {} };
          await persistAndRefresh(rootEl);
          return;
        }

        // Strip all (bare cyan-glass hologram)
        if (target.closest("[data-wd-strip]") && isEditable) {
          state = {
            ...state,
            slots: Object.fromEntries(WARDROBE_ALL_SLOTS.map((s) => [s, "__NONE__"])),
            tints: {},
          };
          const wdData = await persistAndRefresh(rootEl);
          syncCatalogWornStateInPlace(rootEl, wdData);
          return;
        }

        // Reset to equipped Foundry gear auto-sync
        if (target.closest("[data-wd-reset-auto]") && isEditable) {
          state = { ...state, slots: {}, tints: {}, syncEquipped: true };
          const chk = rootEl.querySelector("[data-wd-sync]");
          if (chk) chk.checked = true;
          const wdData = await persistAndRefresh(rootEl);
          syncCatalogWornStateInPlace(rootEl, wdData);
          return;
        }

        // Save current outfit into preset slot 0..5
        const savePresetBtn = target.closest("[data-wd-save-preset]");
        if (savePresetBtn && isEditable) {
          const idx = Number(savePresetBtn.dataset.wdSavePreset);
          const presets = Array.from({ length: 6 }, (_, i) => state.presets[i] ?? null);
          presets[idx] = {
            name: `${SystemUtils.Localize("CPR.characterSheet.wardrobe.presetLabel")} ${idx + 1}`,
            slots: { ...state.slots },
            tints: { ...state.tints },
          };
          state = { ...state, presets };
          await persistAndRefresh(rootEl);
          return;
        }

        // Load saved outfit preset 0..5
        const loadPresetBtn = target.closest("[data-wd-load-preset]");
        if (loadPresetBtn && isEditable) {
          const idx = Number(loadPresetBtn.dataset.wdLoadPreset);
          const preset = state.presets[idx];
          if (!preset) return;
          state = {
            ...state,
            slots: { ...(preset.slots ?? {}) },
            tints: { ...(preset.tints ?? {}) },
          };
          const wdData = await persistAndRefresh(rootEl);
          syncCatalogWornStateInPlace(rootEl, wdData);
        }
      });
    },
  });
}
