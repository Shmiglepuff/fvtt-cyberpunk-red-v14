import SystemUtils from "../../../../utils/cpr-systemUtils.js";
import {
  WARDROBE_ALL_SLOTS,
  WARDROBE_BASE_MANNEQUINS,
  WARDROBE_SLOT_META,
  applyColorToWardrobeState,
  buildEntryTransformCss,
  buildHologramWardrobeData,
  buildWardrobeTintFilter,
  canActorEquipWardrobeItem,
  deleteWardrobeOutfitPreset,
  filterPresetSlotsForActor,
  getActorUnlockedWardrobeIds,
  getAllCustomWardrobeTemplates,
  getIconicSetOwnership,
  getWardrobeArchetypeCounts,
  getWardrobeColorPresets,
  getWardrobeIconicSets,
  getWardrobeItemById,
  getWardrobeItemPrice,
  getWardrobeSlotCounts,
  hexToHsv,
  hsvToHex,
  normalizeCustomWardrobeTemplate,
  queryWardrobeCatalog,
  readActorWardrobeState,
  readWorldCustomTemplates,
  resolveEntryAssetPath,
  resolveGarmentAssetPath,
  resolveWardrobeEntryById,
  saveWardrobeOutfitPreset,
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
  buildEntryTransformCss,
  buildHologramWardrobeData,
  buildWardrobeTintFilter,
  canActorEquipWardrobeItem,
  deleteWardrobeOutfitPreset,
  deriveAutoWardrobeFromActor,
  filterPresetSlotsForActor,
  getActorUnlockedWardrobeIds,
  getAllCustomWardrobeTemplates,
  getAllWardrobeItems,
  getIconicSetOwnership,
  getWardrobeArchetypeCounts,
  getWardrobeColorPresets,
  getWardrobeIconicSets,
  getWardrobeItemById,
  getWardrobeItemPrice,
  getWardrobeItemsBySlot,
  getWardrobeSlotCounts,
  hexToHsv,
  hsvToHex,
  normalizeCustomWardrobeTemplate,
  queryWardrobeCatalog,
  readActorWardrobeState,
  readWorldCustomTemplates,
  resolveEntryAssetPath,
  resolveGarmentAssetPath,
  resolveWardrobeEntryById,
  saveWardrobeOutfitPreset,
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
  "feet-heels": "Каблуки",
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
  full: { scale: 1, focusY: 0.5 },
  head: { scale: 2.55, focusY: 0.16 },
  torso: { scale: 1.95, focusY: 0.37 },
  lower: { scale: 2.0, focusY: 0.72 },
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
        layer.tintFilter ?? buildWardrobeTintFilter(layer.color, layer.bright),
      );
      const transformPart = layer.transformCss
        ? `;transform:${escapeHtml(layer.transformCss)}`
        : "";
      return `
        <div
          class="cpr-wd-layer"
          data-wardrobe-slot="${escapeHtml(layer.slot)}"
          data-wardrobe-asset="${asset}"
          style="z-index:${layer.zIndex};"
          title="${escapeHtml(layer.title)}"
        >
          <img class="cpr-wd-garment" src="${asset}" alt="" decoding="async" style="filter:${filterCss}${transformPart}" />
        </div>`;
    })
    .join("");

  return `
    <img class="cpr-inv-hero-img cpr-wd-base" src="${baseSrc}" alt="" decoding="async" />
    ${layersHtml}`;
}

/**
 * Zero-freeze in-place update of `.cpr-wd-doll`:
 * - If the exact same base + layer assets exist, patches ONLY `img.style.filter`, `transform`, and `zIndex`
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
          layer.tintFilter ??
          buildWardrobeTintFilter(layer.color, layer.bright);
        if (img.style.filter !== nextFilter) {
          img.style.filter = nextFilter;
        }
        const nextTransform = layer.transformCss || "";
        if (img.style.transform !== nextTransform) {
          img.style.transform = nextTransform;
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
    const maxX = Math.max(40, (rect.width || 240) * (s - 1) * 0.58);
    const maxY = Math.max(60, (rect.height || 360) * (s - 1) * 0.68);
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
      const edgeAlpha =
        dist > radius - 1.5 ? Math.max(0, (radius - dist) / 1.5) : 1;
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
  if (!actor) return;
  const sysId = game?.system?.id || "cyberpunk-red-core";
  const payload = {
    slots: { ...(nextState.slots ?? {}) },
    tints: { ...(nextState.tints ?? {}) },
    syncEquipped: nextState.syncEquipped !== false,
    presets: Array.isArray(nextState.presets) ? nextState.presets : [],
    unlockedIds: Array.isArray(nextState.unlockedIds)
      ? Array.from(
          new Set(nextState.unlockedIds.map((v) => String(v)).filter(Boolean)),
        )
      : [],
    customTemplates: Array.isArray(nextState.customTemplates)
      ? nextState.customTemplates
      : [],
  };
  // Atomic replacement (`==`) avoids Foundry deep-merge resurrecting cleared slots/tints.
  if (typeof actor.update === "function") {
    await actor.update({ [`flags.${sysId}.==wardrobe2077`]: payload });
    return;
  }
  if (typeof actor.setFlag === "function") {
    await actor.setFlag(sysId, "wardrobe2077", payload);
  }
}

async function saveWorldCustomTemplates(list) {
  if (!game.user?.isGM) return;
  const sysId = game.system?.id || "cyberpunk-red-core";
  if (typeof game.settings?.set === "function") {
    await game.settings.set(sysId, "customWardrobeTemplates", list);
  }
}

function getActorWealth(actor) {
  return Math.max(0, Math.round(Number(actor?.system?.wealth?.value) || 0));
}

function formatEb(amount) {
  return `${Math.round(Number(amount) || 0).toLocaleString("ru-RU")} eb`;
}

function openFoundryImagePicker(currentPath, onPicked) {
  const Picker =
    foundry?.applications?.apps?.FilePicker?.implementation ??
    globalThis.FilePicker;
  if (typeof Picker !== "function") {
    ui?.notifications?.warn?.("FilePicker недоступен в этом окружении");
    return;
  }
  const fp = new Picker({
    type: "image",
    current: currentPath || "",
    callback: (pickedPath) => {
      if (pickedPath) onPicked(pickedPath);
    },
  });
  fp.render({ force: true });
}

/**
 * Spawn a rules-valid Cyberpunk RED `clothing` item on the actor directly from
 * any of the 1,600 Cyberpunk 2077 Wiki catalog entries or custom templates.
 *
 * @param {object} sheet
 * @param {string} itemId
 * @param {string} [customTint]
 * @param {{equipped?: string, silent?: boolean, customTemplates?: Array<object>}} [opts]
 */
export async function addWardrobeItemToInventory(
  sheet,
  itemId,
  customTint = "",
  opts = {},
) {
  if (!sheet?.isEditable || !sheet.actor) return null;
  const customList =
    opts.customTemplates ?? getAllCustomWardrobeTemplates(sheet.actor);
  const entry = resolveWardrobeEntryById(itemId, customList);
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
    descParts.push(
      `<p><em>CP2077 Intrinsic:</em> ${escapeHtml(entry.intrinsic)}</p>`,
    );
  }
  if (entry.baseId) {
    descParts.push(`<p><code>${escapeHtml(entry.baseId)}</code></p>`);
  }

  const created = await sheet.actor.createEmbeddedDocuments("Item", [
    {
      name: entry.title,
      type: "clothing",
      img: entry.customImage || imgMap[cprType] || imgMap.jacket,
      system: {
        type: cprType,
        style: entry.style || "genericChic",
        equipped: opts.equipped ?? "equipped",
        amount: 1,
        price: { market: getWardrobeItemPrice(entry) },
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

  if (!opts.silent) {
    ui?.notifications?.info?.(
      `${SystemUtils.Localize("CPR.characterSheet.wardrobe.addedToBag")}: ${entry.title}`,
    );
  }
  return created?.[0] ?? null;
}

/**
 * Purchase one or more unowned wardrobe entries using the actor's Eurobucks wallet,
 * record permanent ownership in `unlockedIds`, and spawn corresponding CPR clothing items.
 *
 * @param {object} sheet
 * @param {object} state
 * @param {Array<object>} entries
 * @param {{autoEquip?: boolean, reasonLabel?: string, customTemplates?: Array<object>}} [opts]
 * @returns {Promise<object|null>}
 */
async function purchaseWardrobeEntries(sheet, state, entries, opts = {}) {
  const actor = sheet?.actor;
  if (!actor || !sheet.isEditable) return null;
  const unlocked = getActorUnlockedWardrobeIds(actor, state);
  const toBuy = entries.filter((e) => e && !unlocked.has(e.id));
  if (toBuy.length === 0) return state;

  const totalCost = toBuy.reduce((sum, e) => sum + getWardrobeItemPrice(e), 0);
  const wealth = getActorWealth(actor);
  if (wealth < totalCost) {
    ui?.notifications?.warn?.(
      `${SystemUtils.Localize("CPR.characterSheet.wardrobe.insufficientEb")} (${formatEb(totalCost)} / ${formatEb(wealth)})`,
    );
    return null;
  }

  const reason =
    opts.reasonLabel ||
    `${SystemUtils.Localize("CPR.characterSheet.wardrobe.title")}: ${toBuy.map((e) => e.title).join(", ")}`;

  if (totalCost > 0) {
    if (typeof actor.deltaLedgerProperty === "function") {
      await actor.deltaLedgerProperty("wealth", -totalCost, reason);
    } else if (typeof actor.update === "function") {
      await actor.update({ "system.wealth.value": wealth - totalCost });
    } else if (actor.system?.wealth) {
      actor.system.wealth.value = wealth - totalCost;
    }
  }

  const nextUnlocked = new Set(state.unlockedIds ?? []);
  const nextSlots = { ...(state.slots ?? {}) };
  const nextTints = { ...(state.tints ?? {}) };
  for (const entry of toBuy) {
    nextUnlocked.add(entry.id);
    if (typeof actor.createEmbeddedDocuments === "function") {
      await addWardrobeItemToInventory(sheet, entry.id, "", {
        equipped: "carried",
        silent: true,
        customTemplates: opts.customTemplates,
      });
    }
    if (opts.autoEquip !== false) {
      nextSlots[entry.slot] = entry.id;
      delete nextTints[entry.slot];
      if (
        entry.slot !== "special" &&
        nextSlots.special &&
        nextSlots.special !== "__NONE__"
      ) {
        delete nextSlots.special;
      }
    }
  }

  ui?.notifications?.info?.(
    `${SystemUtils.Localize("CPR.characterSheet.wardrobe.purchasedToast")}: ${toBuy.length === 1 ? toBuy[0].title : `${toBuy.length} шт.`} (−${formatEb(totalCost)})`,
  );

  return {
    ...state,
    slots: nextSlots,
    tints: nextTints,
    unlockedIds: Array.from(nextUnlocked),
  };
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
export async function openWardrobe2077Modal(
  sheet,
  { initialSlot = "sets" } = {},
) {
  if (!sheet?.actor) return;
  const actor = sheet.actor;
  const isEditable = Boolean(sheet.isEditable);
  const isGM = Boolean(game.user?.isGM);
  const canCreateItems =
    isEditable &&
    (isGM ||
      Boolean(game.settings?.get?.(game.system.id, "playersCreateInventory")));

  let gender = resolveBodyVariant(actor, sheet.bodyVariantOverride);
  let state = readActorWardrobeState(actor);
  let activeTab = initialSlot || (isGM ? "sets" : "all");
  let activeArchetype = "";
  let searchQuery = "";
  let visibleLimit = 48;
  // Players start in their Owned Wardrobe ("owned"); GMs start with unrestricted full access ("all").
  let accessFilter = isGM ? "all" : "owned";

  // Custom Template Studio editor state
  let editingTemplate = null;

  // Named Outfit Preset composer state
  const findFirstFreePresetSlot = (presetsArr) => {
    for (let i = 0; i < 6; i += 1) {
      const p = presetsArr?.[i];
      if (!p || Object.keys(p.slots ?? {}).length === 0) return i;
    }
    return 0;
  };
  let presetDraftName = "";
  let selectedPresetSlot = findFirstFreePresetSlot(state.presets);

  // RGB Color Studio live state
  let colorScope = "all"; // "slot" | "all"
  let colorTargetSlot = "outerTorso";
  let currentHsv = { h: 52, s: 0.9, v: 0.92 };
  let colorRafId = 0;

  const counts = getWardrobeSlotCounts();
  const baseTotalCount = Object.values(counts).reduce((a, b) => a + b, 0);
  const iconicSets = getWardrobeIconicSets();
  const colorPresets = getWardrobeColorPresets();

  const getCustomList = () => getAllCustomWardrobeTemplates(actor, state);
  const getUnlockedSet = () => getActorUnlockedWardrobeIds(actor, state);

  const makeBlankTemplate = (slot = "outerTorso") => {
    const safeSlot = WARDROBE_ALL_SLOTS.includes(slot) ? slot : "outerTorso";
    return {
      id: "",
      title: "",
      slot: safeSlot,
      mode: "silhouette", // "silhouette" | "image"
      archetype: SLOT_ARCHETYPES[safeSlot]?.[0] || "outer-jacket",
      customImage: "",
      customImageMale: "",
      tintable: true,
      color: "#00F0FF",
      bright: 1,
      price: 250,
      style: "highFashion",
      intrinsic: "",
      offsetX: 0,
      offsetY: 0,
      scale: 100,
      scope: isGM ? "world" : "actor",
    };
  };

  const initialCustomCount = getCustomList().length;
  const totalCount = baseTotalCount + initialCustomCount;

  const modeTabs = [
    {
      key: "sets",
      icon: "fa-bolt",
      label: SystemUtils.Localize("CPR.characterSheet.wardrobe.tabSets"),
      count: iconicSets.length,
    },
    {
      key: "color",
      icon: "fa-palette",
      label: SystemUtils.Localize("CPR.characterSheet.wardrobe.tabColor"),
      count: colorPresets.length,
      isColor: true,
    },
    {
      key: "templates",
      icon: "fa-wand-magic-sparkles",
      label: SystemUtils.Localize("CPR.characterSheet.wardrobe.tabTemplates"),
      count: initialCustomCount,
      isTemplates: true,
    },
    {
      key: "all",
      icon: "fa-border-all",
      label: SystemUtils.Localize("CPR.characterSheet.wardrobe.tabAll"),
      count: totalCount,
    },
  ];

  const slotTabs = WARDROBE_ALL_SLOTS.map((s) => ({
    key: s,
    icon: WARDROBE_SLOT_META[s].icon,
    label: slotLabel(s),
    count: counts[s] ?? 0,
  }));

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
          ${
            isEditable
              ? `<div class="cpr-wd-preset-composer" data-wd-preset-composer>
                   <label class="cpr-wd-sr-only" for="cpr-wd-preset-name-input">${escapeHtml(SystemUtils.Localize("CPR.characterSheet.wardrobe.presetNameLabel"))}</label>
                   <input id="cpr-wd-preset-name-input" type="text" maxlength="48" class="cpr-wd-preset-name-input" data-wd-preset-name placeholder="${escapeHtml(SystemUtils.Localize("CPR.characterSheet.wardrobe.presetNamePlaceholder"))}" />
                   <select class="cpr-wd-preset-slot-select" data-wd-preset-slot aria-label="${escapeHtml(SystemUtils.Localize("CPR.characterSheet.wardrobe.presetSlotLabel"))}">
                     ${[0, 1, 2, 3, 4, 5].map((i) => `<option value="${i}"${selectedPresetSlot === i ? " selected" : ""}>#${i + 1}</option>`).join("")}
                   </select>
                   <button type="button" class="cpr-wd-preset-save-main" data-wd-save-named-preset title="${escapeHtml(SystemUtils.Localize("CPR.characterSheet.wardrobe.saveThisPresetTooltip"))}">
                     <i class="fa-solid fa-floppy-disk" aria-hidden="true"></i>
                     <span>${escapeHtml(SystemUtils.Localize("CPR.characterSheet.wardrobe.saveThisPresetBtn"))}</span>
                   </button>
                 </div>`
              : ""
          }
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
        <div class="cpr-wd-top-bar">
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
          <div class="cpr-wd-mode-bar">
            ${modeTabs
              .map(
                (t) => `
              <button type="button" class="cpr-wd-mode-btn${t.isColor ? " is-color-tab" : ""}${t.isTemplates ? " is-templates-tab" : ""}${t.key === activeTab ? " is-active" : ""}" data-wd-tab="${escapeHtml(t.key)}">
                <i class="fa-solid ${t.icon}" aria-hidden="true"></i>
                <span>${escapeHtml(t.label)}</span>
                <small data-wd-mode-count="${escapeHtml(t.key)}">${t.count}</small>
              </button>`,
              )
              .join("")}
          </div>
        </div>

        <div class="cpr-wd-access-bar" data-wd-access-bar></div>

        <nav class="cpr-wd-slot-tabs" data-wd-tabs>
          ${slotTabs
            .map(
              (t) => `
            <button type="button" class="cpr-wd-tab${t.key === activeTab ? " is-active" : ""}" data-wd-tab="${escapeHtml(t.key)}">
              <i class="fa-solid ${t.icon}" aria-hidden="true"></i>
              <span class="cpr-wd-tab-label">${escapeHtml(t.label)}</span>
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
    rootEl
      .querySelectorAll(".cpr-wd-item-card[data-wd-item-id]")
      .forEach((card) => {
        const id = card.dataset.wdItemId;
        const slot = card.dataset.wdItemSlot;
        const isWorn = wdData.activeBySlot[slot]?.id === id;
        card.classList.toggle("is-worn", isWorn);
        const trigger = card.querySelector("[data-wd-wear]");
        if (trigger) {
          trigger.setAttribute("aria-pressed", isWorn ? "true" : "false");
        }
        const badge = card.querySelector("[data-wd-worn-badge]");
        if (badge) {
          badge.hidden = !isWorn;
        }
      });
  }

  const persistAndRefresh = async (
    rootEl,
    { rebuildSlots = true, commitFlag = true, syncCards = false } = {},
  ) => {
    const wdData = buildHologramWardrobeData(actor, gender, state);
    const dollEl = rootEl.querySelector("[data-wd-preview-doll]");
    patchWardrobeDollInPlace(dollEl, wdData);
    if (rebuildSlots) {
      renderActiveSlotsAndPresets(rootEl, wdData);
    } else {
      patchSlotSwatchesInPlace(rootEl, wdData);
    }
    if (syncCards) {
      syncCatalogWornStateInPlace(rootEl, wdData);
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
        const isColorTarget =
          activeTab === "color" &&
          colorScope === "slot" &&
          colorTargetSlot === slotKey;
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

    // Highlight slot tabs that currently have an item equipped
    rootEl
      .querySelectorAll(".cpr-wd-slot-tabs [data-wd-tab]")
      .forEach((tab) => {
        const sk = tab.dataset.wdTab;
        tab.classList.toggle("has-equipped", Boolean(wdData.activeBySlot[sk]));
      });

    const presetsEl = rootEl.querySelector("[data-wd-presets]");
    if (presetsEl) {
      presetsEl.innerHTML = Array.from({ length: 6 }, (_, idx) => {
        const saved = state.presets[idx];
        const filled = Boolean(
          saved && Object.keys(saved.slots ?? {}).length > 0,
        );
        const label = filled
          ? saved.name ||
            `${SystemUtils.Localize("CPR.characterSheet.wardrobe.presetLabel")} ${idx + 1}`
          : SystemUtils.Localize("CPR.characterSheet.wardrobe.emptyPreset");
        return `
          <div class="cpr-wd-preset-cell${filled ? " is-filled" : ""}">
            <button type="button" class="cpr-wd-preset-load" data-wd-load-preset="${idx}" title="${escapeHtml(label)}">
              <span class="cpr-wd-preset-num">${idx + 1}</span>
              ${filled ? `<span class="cpr-wd-preset-tag">${escapeHtml(saved.name || `#${idx + 1}`)}</span>` : ""}
            </button>
            ${
              isEditable
                ? `<div class="cpr-wd-preset-cell-btns">
                     <button type="button" class="cpr-wd-preset-save" data-wd-save-preset="${idx}" title="${escapeHtml(SystemUtils.Localize("CPR.characterSheet.wardrobe.savePreset"))}"><i class="fa-solid fa-floppy-disk"></i></button>
                     ${
                       filled
                         ? `<button type="button" class="cpr-wd-preset-del" data-wd-delete-preset="${idx}" title="${escapeHtml(SystemUtils.Localize("CPR.characterSheet.wardrobe.deletePreset"))}"><i class="fa-solid fa-xmark"></i></button>`
                         : ""
                     }
                   </div>`
                : ""
            }
          </div>`;
      }).join("");
    }

    const saveMainBtn = rootEl.querySelector("[data-wd-save-named-preset]");
    if (saveMainBtn) {
      saveMainBtn.disabled = !isEditable || wdData.equippedLayerCount === 0;
    }
    const slotSel = rootEl.querySelector("[data-wd-preset-slot]");
    if (slotSel && Number(slotSel.value) !== selectedPresetSlot) {
      slotSel.value = String(selectedPresetSlot);
    }
  }

  function renderAccessBar(rootEl) {
    const bar = rootEl.querySelector("[data-wd-access-bar]");
    if (!bar) return;
    const unlocked = getUnlockedSet();
    const customList = getCustomList();
    const ownedCount = unlocked.size;
    const allTotal = baseTotalCount + customList.length;

    const tplBadge = rootEl.querySelector('[data-wd-mode-count="templates"]');
    if (tplBadge) tplBadge.textContent = String(customList.length);
    const allBadge = rootEl.querySelector('[data-wd-mode-count="all"]');
    if (allBadge) allBadge.textContent = String(allTotal);

    if (isGM) {
      bar.innerHTML = `
        <div class="cpr-wd-access-pills">
          <span class="cpr-wd-role-badge is-gm">
            <i class="fa-solid fa-crown"></i> ${escapeHtml(SystemUtils.Localize("CPR.characterSheet.wardrobe.gmModeBadge"))}
          </span>
          <button type="button" class="cpr-wd-access-btn${accessFilter === "all" ? " is-active" : ""}" data-wd-access="all">
            <i class="fa-solid fa-unlock"></i> ${escapeHtml(SystemUtils.Localize("CPR.characterSheet.wardrobe.gmFilterAll"))} <small>${allTotal}</small>
          </button>
          <button type="button" class="cpr-wd-access-btn${accessFilter === "owned" ? " is-active" : ""}" data-wd-access="owned">
            <i class="fa-solid fa-bag-shopping"></i> ${escapeHtml(SystemUtils.Localize("CPR.characterSheet.wardrobe.gmFilterOwned"))} <small>${ownedCount}</small>
          </button>
        </div>
        <button type="button" class="cpr-wd-new-tpl-btn" data-wd-new-template ${isEditable ? "" : "disabled"}>
          <i class="fa-solid fa-plus"></i> ${escapeHtml(SystemUtils.Localize("CPR.characterSheet.wardrobe.newTemplateBtn"))}
        </button>`;
      return;
    }

    bar.innerHTML = `
      <div class="cpr-wd-access-pills">
        <button type="button" class="cpr-wd-access-btn${accessFilter === "owned" ? " is-active" : ""}" data-wd-access="owned">
          <i class="fa-solid fa-bag-shopping"></i> ${escapeHtml(SystemUtils.Localize("CPR.characterSheet.wardrobe.playerOwnedFilter"))} <small>${ownedCount}</small>
        </button>
        <button type="button" class="cpr-wd-access-btn${accessFilter === "shop" ? " is-active" : ""}" data-wd-access="shop">
          <i class="fa-solid fa-cart-shopping"></i> ${escapeHtml(SystemUtils.Localize("CPR.characterSheet.wardrobe.playerShopFilter"))} <small>${allTotal}</small>
        </button>
      </div>
      <div class="cpr-wd-access-right">
        <span class="cpr-wd-wallet-pill">
          <i class="fa-solid fa-coins"></i> ${escapeHtml(formatEb(getActorWealth(actor)))}
        </span>
        <button type="button" class="cpr-wd-new-tpl-btn" data-wd-new-template ${isEditable ? "" : "disabled"}>
          <i class="fa-solid fa-plus"></i> ${escapeHtml(SystemUtils.Localize("CPR.characterSheet.wardrobe.newTemplateBtn"))}
        </button>
      </div>`;
  }

  function renderArchBar(rootEl) {
    const bar = rootEl.querySelector("[data-wd-arch-bar]");
    if (!bar) return;
    const archList = SLOT_ARCHETYPES[activeTab];
    if (
      !archList ||
      activeTab === "sets" ||
      activeTab === "all" ||
      activeTab === "color" ||
      activeTab === "templates"
    ) {
      bar.innerHTML = "";
      bar.hidden = true;
      return;
    }
    const archCounts = getWardrobeArchetypeCounts(activeTab);
    const slotTotal = counts[activeTab] ?? 0;
    bar.hidden = false;
    bar.innerHTML = [
      `<button type="button" class="cpr-wd-arch-card is-all${!activeArchetype ? " is-active" : ""}" data-wd-arch="">
         <i class="fa-solid fa-layer-group"></i>
         <span class="cpr-wd-arch-card-label">${escapeHtml(SystemUtils.Localize("CPR.characterSheet.wardrobe.tabAll"))}</span>
         <small>${slotTotal}</small>
       </button>`,
      ...archList.map((arch) => {
        const asset = resolveGarmentAssetPath(arch, gender);
        const cnt = archCounts[arch] ?? 0;
        return `
          <button type="button" class="cpr-wd-arch-card${activeArchetype === arch ? " is-active" : ""}" data-wd-arch="${arch}">
            <span class="cpr-wd-arch-thumb" data-wd-thumb-slot="${escapeHtml(activeTab)}">
              <span class="cpr-wd-thumb-zoom">
                <img class="cpr-wd-garment" src="${escapeHtml(asset)}" alt="" decoding="async" />
              </span>
            </span>
            <span class="cpr-wd-arch-card-meta">
              <span class="cpr-wd-arch-card-label">${escapeHtml(ARCHETYPE_LABELS_RU[arch] ?? arch)}</span>
              <small>${cnt}</small>
            </span>
          </button>`;
      }),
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
        currentHsv.v = Math.max(
          0.15,
          Math.min(1, Number(valSlider.value) / 100),
        );
        drawRgbWheelCanvas(canvas, currentHsv.v);
        scheduleLiveTint();
      });
      valSlider?.addEventListener("change", () =>
        saveActorWardrobeState(actor, state),
      );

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
        await persistAndRefresh(rootEl, {
          rebuildSlots: false,
          commitFlag: true,
        });
      });
    }
  }

  function renderTemplateStudio(rootEl, wdData) {
    const grid = rootEl.querySelector("[data-wd-grid]");
    const countEl = rootEl.querySelector("[data-wd-result-count]");
    if (!grid) return;

    const customList = getCustomList();
    if (countEl) countEl.textContent = String(customList.length);
    grid.classList.remove("is-sets-grid", "is-color-studio");
    grid.classList.add("is-template-studio");

    const draft = editingTemplate;
    let editorHtml = "";
    if (draft) {
      const slotArchs =
        SLOT_ARCHETYPES[draft.slot] ?? SLOT_ARCHETYPES.outerTorso;
      const previewEntry = {
        ...draft,
        customImage: draft.mode === "image" ? draft.customImage : "",
        customImageMale: draft.mode === "image" ? draft.customImageMale : "",
      };
      const previewAsset = resolveEntryAssetPath(previewEntry, gender);
      const previewFilter =
        draft.tintable !== false
          ? buildWardrobeTintFilter(draft.color, draft.bright)
          : "none";
      const previewTransform = buildEntryTransformCss(previewEntry);

      editorHtml = `
        <div class="cpr-wd-tpl-editor" data-wd-tpl-editor>
          <div class="cpr-wd-tpl-preview-box">
            <div class="cpr-wd-tpl-preview-doll">
              <img class="cpr-inv-hero-img cpr-wd-base" src="${escapeHtml(WARDROBE_BASE_MANNEQUINS[gender])}" alt="" />
              <div class="cpr-wd-layer" style="z-index:5;">
                <img class="cpr-wd-garment" data-tpl-preview-img src="${escapeHtml(previewAsset)}" alt="" style="filter:${escapeHtml(previewFilter)}${previewTransform ? `;transform:${escapeHtml(previewTransform)}` : ""}" />
              </div>
            </div>
            <span class="cpr-wd-tpl-preview-hint">${escapeHtml(SystemUtils.Localize("CPR.characterSheet.wardrobe.tplLivePreview"))}</span>
          </div>

          <div class="cpr-wd-tpl-form">
            <div class="cpr-wd-tpl-form-head">
              <strong>
                <i class="fa-solid fa-wand-magic-sparkles"></i>
                ${escapeHtml(draft.id ? SystemUtils.Localize("CPR.characterSheet.wardrobe.tplEditTitle") : SystemUtils.Localize("CPR.characterSheet.wardrobe.tplCreateTitle"))}
              </strong>
              <button type="button" class="cpr-wd-tpl-close" data-tpl-cancel>
                <i class="fa-solid fa-xmark"></i>
              </button>
            </div>

            <div class="cpr-wd-tpl-row-2">
              <label class="cpr-wd-tpl-field">
                <span>${escapeHtml(SystemUtils.Localize("CPR.characterSheet.wardrobe.tplNameLabel"))}</span>
                <input type="text" data-tpl-field="title" value="${escapeHtml(draft.title)}" placeholder="Плащ NetWatch / Кибер-шлем..." maxlength="80" />
              </label>
              <label class="cpr-wd-tpl-field is-narrow">
                <span>${escapeHtml(SystemUtils.Localize("CPR.characterSheet.wardrobe.tplPriceLabel"))}</span>
                <input type="number" data-tpl-field="price" value="${draft.price}" min="0" max="100000" step="10" />
              </label>
            </div>

            <div class="cpr-wd-tpl-field">
              <span>${escapeHtml(SystemUtils.Localize("CPR.characterSheet.wardrobe.tplSlotLabel"))}</span>
              <div class="cpr-wd-tpl-slot-pills">
                ${WARDROBE_ALL_SLOTS.map(
                  (sk) => `
                  <button type="button" class="cpr-wd-target-pill${draft.slot === sk ? " is-active" : ""}" data-tpl-slot="${sk}">
                    <i class="fa-solid ${WARDROBE_SLOT_META[sk].icon}"></i>
                    <span>${escapeHtml(slotLabel(sk))}</span>
                  </button>`,
                ).join("")}
              </div>
            </div>

            <div class="cpr-wd-tpl-mode-row">
              <button type="button" class="cpr-wd-scope-btn${draft.mode === "silhouette" ? " is-active" : ""}" data-tpl-mode="silhouette">
                <i class="fa-solid fa-shapes"></i> ${escapeHtml(SystemUtils.Localize("CPR.characterSheet.wardrobe.tplModeSilhouette"))}
              </button>
              <button type="button" class="cpr-wd-scope-btn${draft.mode === "image" ? " is-active" : ""}" data-tpl-mode="image">
                <i class="fa-solid fa-image"></i> ${escapeHtml(SystemUtils.Localize("CPR.characterSheet.wardrobe.tplModeCustomImage"))}
              </button>
            </div>

            ${
              draft.mode === "silhouette"
                ? `
                <div class="cpr-wd-tpl-row-2">
                  <label class="cpr-wd-tpl-field">
                    <span>${escapeHtml(SystemUtils.Localize("CPR.characterSheet.wardrobe.tplArchetypeLabel"))}</span>
                    <select data-tpl-field="archetype">
                      ${slotArchs
                        .map(
                          (arch) =>
                            `<option value="${escapeHtml(arch)}"${draft.archetype === arch ? " selected" : ""}>${escapeHtml(ARCHETYPE_LABELS_RU[arch] ?? arch)}</option>`,
                        )
                        .join("")}
                    </select>
                  </label>
                  <label class="cpr-wd-tpl-field is-narrow">
                    <span>${escapeHtml(SystemUtils.Localize("CPR.characterSheet.wardrobe.tplColorLabel"))}</span>
                    <input type="color" data-tpl-field="color" value="${escapeHtml(draft.color)}" />
                  </label>
                </div>`
                : `
                <div class="cpr-wd-tpl-field">
                  <span>${escapeHtml(SystemUtils.Localize("CPR.characterSheet.wardrobe.tplImagePathLabel"))}</span>
                  <div class="cpr-wd-tpl-file-row">
                    <input type="text" data-tpl-field="customImage" value="${escapeHtml(draft.customImage)}" placeholder="modules/.../my-coat.webp (PNG/WebP)" />
                    <button type="button" class="cpr-wd-tpl-browse-btn" data-tpl-browse="customImage">
                      <i class="fa-solid fa-folder-open"></i> ${escapeHtml(SystemUtils.Localize("CPR.characterSheet.wardrobe.tplBrowseBtn"))}
                    </button>
                  </div>
                </div>
                <div class="cpr-wd-tpl-field">
                  <span>${escapeHtml(SystemUtils.Localize("CPR.characterSheet.wardrobe.tplImageMaleLabel"))}</span>
                  <div class="cpr-wd-tpl-file-row">
                    <input type="text" data-tpl-field="customImageMale" value="${escapeHtml(draft.customImageMale)}" placeholder="(опционально для мужской модели)" />
                    <button type="button" class="cpr-wd-tpl-browse-btn" data-tpl-browse="customImageMale">
                      <i class="fa-solid fa-folder-open"></i>
                    </button>
                  </div>
                </div>
                <div class="cpr-wd-tpl-sliders">
                  <label><span>X: <b data-tpl-lbl="offsetX">${draft.offsetX}%</b></span><input type="range" data-tpl-field="offsetX" min="-40" max="40" value="${draft.offsetX}" /></label>
                  <label><span>Y: <b data-tpl-lbl="offsetY">${draft.offsetY}%</b></span><input type="range" data-tpl-field="offsetY" min="-40" max="40" value="${draft.offsetY}" /></label>
                  <label><span>Scale: <b data-tpl-lbl="scale">${draft.scale}%</b></span><input type="range" data-tpl-field="scale" min="45" max="175" value="${draft.scale}" /></label>
                </div>
                <label class="cpr-wd-tpl-check">
                  <input type="checkbox" data-tpl-field="tintable" ${draft.tintable ? "checked" : ""} />
                  <span>${escapeHtml(SystemUtils.Localize("CPR.characterSheet.wardrobe.tplTintableLabel"))}</span>
                </label>`
            }

            <div class="cpr-wd-tpl-row-2">
              <label class="cpr-wd-tpl-field">
                <span>${escapeHtml(SystemUtils.Localize("CPR.characterSheet.wardrobe.tplNoteLabel"))}</span>
                <input type="text" data-tpl-field="intrinsic" value="${escapeHtml(draft.intrinsic)}" placeholder="+25 Броня / Корпо-стиль..." maxlength="48" />
              </label>
              ${
                isGM
                  ? `<label class="cpr-wd-tpl-field is-narrow">
                       <span>${escapeHtml(SystemUtils.Localize("CPR.characterSheet.wardrobe.tplScopeLabel"))}</span>
                       <select data-tpl-field="scope">
                         <option value="world"${draft.scope === "world" ? " selected" : ""}>${escapeHtml(SystemUtils.Localize("CPR.characterSheet.wardrobe.tplScopeWorld"))}</option>
                         <option value="actor"${draft.scope === "actor" ? " selected" : ""}>${escapeHtml(SystemUtils.Localize("CPR.characterSheet.wardrobe.tplScopeActor"))}</option>
                       </select>
                     </label>`
                  : ""
              }
            </div>

            <div class="cpr-wd-tpl-actions">
              <button type="button" class="cpr-wd-equip-btn is-set-btn" data-tpl-save>
                <i class="fa-solid fa-floppy-disk"></i> ${escapeHtml(SystemUtils.Localize("CPR.characterSheet.wardrobe.tplSaveBtn"))}
              </button>
              <button type="button" class="cpr-wd-reset-tint-btn" data-tpl-cancel>
                ${escapeHtml(SystemUtils.Localize("CPR.characterSheet.wardrobe.tplCancelBtn"))}
              </button>
            </div>
          </div>
        </div>`;
    }

    const wornText = escapeHtml(
      SystemUtils.Localize("CPR.characterSheet.wardrobe.wornBadge"),
    );
    const unlocked = getUnlockedSet();

    const listHtml =
      customList.length === 0 && !draft
        ? `<div class="cpr-wd-empty">
             <i class="fa-solid fa-wand-magic-sparkles"></i>
             <p>${escapeHtml(SystemUtils.Localize("CPR.characterSheet.wardrobe.tplEmptyHint"))}</p>
             <button type="button" class="cpr-wd-equip-btn is-set-btn" data-wd-new-template>
               <i class="fa-solid fa-plus"></i> ${escapeHtml(SystemUtils.Localize("CPR.characterSheet.wardrobe.newTemplateBtn"))}
             </button>
           </div>`
        : `<div class="cpr-wd-tpl-grid">
            ${customList
              .map((item) => {
                const isWorn = wdData.activeBySlot[item.slot]?.id === item.id;
                const isOwned = unlocked.has(item.id);
                const canEquip = isGM || isOwned;
                const canEditTpl =
                  isEditable && (isGM || item.scope === "actor");
                const asset = resolveEntryAssetPath(item, gender);
                const filterCss = escapeHtml(
                  item.tintable !== false
                    ? buildWardrobeTintFilter(item.color, item.bright)
                    : "none",
                );
                const transformCss = buildEntryTransformCss(item);
                const scopeTag =
                  item.scope === "world"
                    ? SystemUtils.Localize(
                        "CPR.characterSheet.wardrobe.tplScopeWorldShort",
                      )
                    : SystemUtils.Localize(
                        "CPR.characterSheet.wardrobe.tplScopeActorShort",
                      );
                return `
                  <article class="cpr-wd-item-card${isWorn ? " is-worn" : ""}${!canEquip ? " is-locked" : ""}" data-wd-item-id="${escapeHtml(item.id)}" data-wd-item-slot="${escapeHtml(item.slot)}">
                    <div class="cpr-wd-item-thumb" data-wd-thumb-slot="${escapeHtml(item.customImage ? "special" : item.slot)}">
                      <div class="cpr-wd-thumb-zoom">
                        <img class="cpr-wd-garment" src="${escapeHtml(asset)}" alt="" loading="lazy" decoding="async" style="filter:${filterCss}${transformCss ? `;transform:${escapeHtml(transformCss)}` : ""}" />
                      </div>
                      <span class="cpr-wd-card-type-pill">
                        <span class="cpr-wd-swatch-dot" style="background-color:${escapeHtml(item.color)}"></span>
                        <span>${escapeHtml(slotLabel(item.slot))} · ${escapeHtml(scopeTag)}</span>
                      </span>
                      <span class="cpr-wd-worn-badge" data-wd-worn-badge${isWorn ? "" : " hidden"}>
                        <i class="fa-solid fa-check"></i> ${wornText}
                      </span>
                      <div class="cpr-wd-card-top-actions">
                        ${
                          canEditTpl
                            ? `<button type="button" class="cpr-wd-mini-btn" data-tpl-edit="${escapeHtml(item.id)}" title="${escapeHtml(SystemUtils.Localize("CPR.characterSheet.wardrobe.tplEditTitle"))}"><i class="fa-solid fa-pen"></i></button>
                               <button type="button" class="cpr-wd-mini-btn is-danger" data-tpl-delete="${escapeHtml(item.id)}" data-tpl-scope="${escapeHtml(item.scope)}" title="${escapeHtml(SystemUtils.Localize("CPR.characterSheet.wardrobe.tplDeleteBtn"))}"><i class="fa-solid fa-trash"></i></button>`
                            : ""
                        }
                      </div>
                    </div>
                    <div class="cpr-wd-item-info">
                      ${
                        canEquip
                          ? `<button type="button" class="cpr-wd-card-trigger" data-wd-wear="${escapeHtml(item.id)}" aria-pressed="${isWorn ? "true" : "false"}" ${isEditable ? "" : "disabled"}>
                               <span class="cpr-wd-item-name" title="${escapeHtml(item.title)}">${escapeHtml(item.title)}</span>
                             </button>`
                          : `<span class="cpr-wd-item-name" title="${escapeHtml(item.title)}">${escapeHtml(item.title)}</span>
                             <button type="button" class="cpr-wd-buy-btn" data-wd-buy-item="${escapeHtml(item.id)}" ${isEditable ? "" : "disabled"}>
                               <i class="fa-solid fa-cart-shopping"></i> ${escapeHtml(SystemUtils.Localize("CPR.characterSheet.wardrobe.buyBtn"))} · ${escapeHtml(formatEb(getWardrobeItemPrice(item)))}
                             </button>`
                      }
                    </div>
                  </article>`;
              })
              .join("")}
          </div>`;

    grid.innerHTML = `
      <div class="cpr-wd-tpl-studio-wrap">
        <div class="cpr-wd-tpl-bar">
          <div>
            <strong><i class="fa-solid fa-wand-magic-sparkles"></i> ${escapeHtml(SystemUtils.Localize("CPR.characterSheet.wardrobe.tplStudioTitle"))}</strong>
            <small>${escapeHtml(SystemUtils.Localize("CPR.characterSheet.wardrobe.tplStudioHint"))}</small>
          </div>
          ${
            !draft && isEditable
              ? `<button type="button" class="cpr-wd-new-tpl-btn" data-wd-new-template>
                   <i class="fa-solid fa-plus"></i> ${escapeHtml(SystemUtils.Localize("CPR.characterSheet.wardrobe.newTemplateBtn"))}
                 </button>`
              : ""
          }
        </div>
        ${editorHtml}
        ${listHtml}
      </div>`;

    // Live-bind template editor inputs so preview updates smoothly at 60 FPS!
    const editorEl = grid.querySelector("[data-wd-tpl-editor]");
    if (editorEl && editingTemplate) {
      const updateLivePreview = () => {
        const imgEl = editorEl.querySelector("[data-tpl-preview-img]");
        if (!imgEl || !editingTemplate) return;
        const entry = {
          ...editingTemplate,
          customImage:
            editingTemplate.mode === "image" ? editingTemplate.customImage : "",
          customImageMale:
            editingTemplate.mode === "image"
              ? editingTemplate.customImageMale
              : "",
        };
        imgEl.src = resolveEntryAssetPath(entry, gender);
        imgEl.style.filter =
          editingTemplate.tintable !== false
            ? buildWardrobeTintFilter(
                editingTemplate.color,
                editingTemplate.bright,
              )
            : "none";
        imgEl.style.transform = buildEntryTransformCss(entry);
      };

      editorEl.querySelectorAll("[data-tpl-field]").forEach((el) => {
        const key = el.dataset.tplField;
        const onChange = () => {
          if (!editingTemplate) return;
          if (el.type === "checkbox") {
            editingTemplate[key] = Boolean(el.checked);
          } else if (el.type === "number" || el.type === "range") {
            editingTemplate[key] = Number(el.value) || 0;
            const lbl = editorEl.querySelector(`[data-tpl-lbl="${key}"]`);
            if (lbl) lbl.textContent = `${editingTemplate[key]}%`;
          } else {
            editingTemplate[key] = el.value;
          }
          updateLivePreview();
        };
        el.addEventListener("input", onChange);
        el.addEventListener("change", onChange);
      });
    }
  }

  function renderCatalogGrid(rootEl, wdData) {
    const grid = rootEl.querySelector("[data-wd-grid]");
    const countEl = rootEl.querySelector("[data-wd-result-count]");
    if (!grid) return;

    if (activeTab === "color" && !searchQuery.trim()) {
      grid.classList.remove("is-template-studio");
      renderColorStudio(rootEl, wdData);
      return;
    }

    if (activeTab === "templates" && !searchQuery.trim()) {
      renderTemplateStudio(rootEl, wdData);
      return;
    }

    grid.classList.remove("is-color-studio", "is-template-studio");
    const unlocked = getUnlockedSet();

    // Iconic sets view (when on "sets" tab and no search typed)
    if (activeTab === "sets" && !searchQuery.trim()) {
      if (countEl) countEl.textContent = String(iconicSets.length);
      grid.classList.add("is-sets-grid");
      grid.innerHTML = iconicSets
        .map((set) => {
          const ownInfo = getIconicSetOwnership(set, unlocked, isGM);
          const previewItems = Object.values(set.slots)
            .map((id) => getWardrobeItemById(id))
            .filter(Boolean);
          const thumbsHtml = previewItems
            .slice(0, 4)
            .map((it) => {
              const asset = resolveGarmentAssetPath(it.archetype, gender);
              const filt = escapeHtml(
                buildWardrobeTintFilter(it.color, it.bright),
              );
              const pieceOwned = isGM || unlocked.has(it.id);
              return `
                <div class="cpr-wd-set-thumb${pieceOwned ? "" : " is-dim"}" data-wd-thumb-slot="${escapeHtml(it.slot)}" title="${escapeHtml(it.title)}">
                  <div class="cpr-wd-thumb-zoom">
                    <img class="cpr-wd-garment" src="${escapeHtml(asset)}" alt="" loading="lazy" decoding="async" style="filter:${filt}" />
                  </div>
                </div>`;
            })
            .join("");
          const slotPills = previewItems
            .map((it) => {
              const pieceOwned = unlocked.has(it.id);
              return `<span class="cpr-wd-set-piece${pieceOwned ? " is-owned" : ""}"><i class="cpr-wd-swatch-dot" style="background-color:${escapeHtml(it.color)}"></i>${escapeHtml(it.title)}${pieceOwned ? ' <i class="fa-solid fa-check cpr-wd-piece-check"></i>' : ""}</span>`;
            })
            .join("");

          let actionsHtml;
          if (isGM) {
            actionsHtml = `
              <div class="cpr-wd-set-actions">
                <button type="button" class="cpr-wd-equip-btn is-set-btn" data-wd-apply-set="${escapeHtml(set.id)}" ${isEditable ? "" : "disabled"}>
                  <i class="fa-solid fa-bolt"></i> ${escapeHtml(SystemUtils.Localize("CPR.characterSheet.wardrobe.wearSet"))}
                </button>
                <button type="button" class="cpr-wd-grant-btn${ownInfo.missingIds.length === 0 ? " is-granted" : ""}" data-wd-gm-grant-set="${escapeHtml(set.id)}" title="${escapeHtml(SystemUtils.Localize("CPR.characterSheet.wardrobe.gmGrantSet"))}" ${isEditable ? "" : "disabled"}>
                  <i class="fa-solid fa-key"></i>
                </button>
              </div>`;
          } else if (ownInfo.unlocked) {
            actionsHtml = `
              <button type="button" class="cpr-wd-equip-btn is-set-btn" data-wd-apply-set="${escapeHtml(set.id)}" ${isEditable ? "" : "disabled"}>
                <i class="fa-solid fa-bolt"></i> ${escapeHtml(SystemUtils.Localize("CPR.characterSheet.wardrobe.wearSet"))}
              </button>`;
          } else {
            actionsHtml = `
              <button type="button" class="cpr-wd-buy-btn is-set-buy" data-wd-buy-set="${escapeHtml(set.id)}" ${isEditable ? "" : "disabled"}>
                <i class="fa-solid fa-cart-shopping"></i> ${escapeHtml(SystemUtils.Localize("CPR.characterSheet.wardrobe.buyMissingSet"))} (${escapeHtml(formatEb(ownInfo.missingPrice))})
              </button>`;
          }

          return `
            <article class="cpr-wd-set-card${ownInfo.unlocked ? "" : " is-locked-set"}" style="--cpr-wd-set-accent:${escapeHtml(set.accent)}">
              <header class="cpr-wd-set-head">
                <span class="cpr-wd-set-badge">${escapeHtml(set.badge)}</span>
                <strong class="cpr-wd-set-name">${escapeHtml(set.name)}</strong>
                <span class="cpr-wd-set-progress">${ownInfo.owned}/${ownInfo.total}</span>
              </header>
              <div class="cpr-wd-set-showcase">${thumbsHtml}</div>
              <div class="cpr-wd-set-pieces">${slotPills}</div>
              ${actionsHtml}
            </article>`;
        })
        .join("");
      return;
    }

    grid.classList.remove("is-sets-grid");
    const effectiveSlot =
      activeTab === "sets" || activeTab === "color" || activeTab === "templates"
        ? "all"
        : activeTab;
    const onlyOwned = accessFilter === "owned";
    const allMatches = queryWardrobeCatalog({
      slot: effectiveSlot,
      query: searchQuery,
      archetype: activeArchetype,
      limit: 1650,
      customTemplates: getCustomList(),
      onlyOwned,
      unlockedIds: unlocked,
    });
    if (countEl) countEl.textContent = String(allMatches.length);

    if (allMatches.length === 0) {
      if (onlyOwned && !searchQuery.trim()) {
        grid.innerHTML = `
          <div class="cpr-wd-empty">
            <i class="fa-solid fa-bag-shopping"></i>
            <p>${escapeHtml(SystemUtils.Localize("CPR.characterSheet.wardrobe.emptyOwnedHint"))}</p>
            <button type="button" class="cpr-wd-equip-btn is-set-btn" data-wd-access="${isGM ? "all" : "shop"}">
              <i class="fa-solid fa-cart-shopping"></i> ${escapeHtml(SystemUtils.Localize(isGM ? "CPR.characterSheet.wardrobe.gmFilterAll" : "CPR.characterSheet.wardrobe.openShopBtn"))}
            </button>
          </div>`;
      } else {
        grid.innerHTML = `<div class="cpr-wd-empty"><i class="fa-solid fa-magnifying-glass"></i> ${escapeHtml(SystemUtils.Localize("CPR.characterSheet.wardrobe.noResults"))}</div>`;
      }
      return;
    }

    const wornText = escapeHtml(
      SystemUtils.Localize("CPR.characterSheet.wardrobe.wornBadge"),
    );
    const buyText = escapeHtml(
      SystemUtils.Localize("CPR.characterSheet.wardrobe.buyBtn"),
    );
    const ownedText = escapeHtml(
      SystemUtils.Localize("CPR.characterSheet.wardrobe.ownedBadge"),
    );
    const slice = allMatches.slice(0, visibleLimit);
    const cardsHtml = slice
      .map((item) => {
        const isWorn = wdData.activeBySlot[item.slot]?.id === item.id;
        const isOwned = unlocked.has(item.id);
        const canEquip = canActorEquipWardrobeItem(item, unlocked, isGM);
        const price = getWardrobeItemPrice(item);
        const asset = resolveEntryAssetPath(item, gender);
        const filterCss = escapeHtml(
          item.tintable !== false
            ? buildWardrobeTintFilter(item.color, item.bright)
            : "none",
        );
        const transformCss = buildEntryTransformCss(item);
        const thumbSlot = item.customImage ? "special" : item.slot;
        const archTag = item.isCustom
          ? SystemUtils.Localize("CPR.characterSheet.wardrobe.customTag")
          : (ARCHETYPE_LABELS_RU[item.archetype] ?? item.archetype);

        return `
          <article class="cpr-wd-item-card${isWorn ? " is-worn" : ""}${!canEquip ? " is-locked" : ""}" data-wd-item-id="${escapeHtml(item.id)}" data-wd-item-slot="${escapeHtml(item.slot)}">
            <div class="cpr-wd-item-thumb" data-wd-thumb-slot="${escapeHtml(thumbSlot)}">
              <div class="cpr-wd-thumb-zoom">
                <img class="cpr-wd-garment" src="${escapeHtml(asset)}" alt="" loading="lazy" decoding="async" style="filter:${filterCss}${transformCss ? `;transform:${escapeHtml(transformCss)}` : ""}" />
              </div>
              <span class="cpr-wd-card-type-pill">
                <span class="cpr-wd-swatch-dot" style="background-color:${escapeHtml(item.color)}"></span>
                <span>${escapeHtml(archTag)}</span>
              </span>
              <span class="cpr-wd-worn-badge" data-wd-worn-badge${isWorn ? "" : " hidden"}>
                <i class="fa-solid fa-check"></i> ${wornText}
              </span>
              ${
                !canEquip
                  ? `<span class="cpr-wd-lock-badge"><i class="fa-solid fa-lock"></i> ${escapeHtml(formatEb(price))}</span>`
                  : isOwned && !isWorn
                    ? `<span class="cpr-wd-owned-badge"><i class="fa-solid fa-bag-shopping"></i> ${ownedText}</span>`
                    : ""
              }
              <div class="cpr-wd-card-top-actions">
                ${
                  isGM && isEditable
                    ? `<button type="button" class="cpr-wd-mini-btn${isOwned ? " is-granted" : ""}" data-wd-gm-toggle-unlock="${escapeHtml(item.id)}" title="${escapeHtml(SystemUtils.Localize(isOwned ? "CPR.characterSheet.wardrobe.gmRevokeItem" : "CPR.characterSheet.wardrobe.gmGrantItem"))}"><i class="fa-solid ${isOwned ? "fa-key" : "fa-lock-open"}"></i></button>`
                    : ""
                }
                ${
                  canCreateItems && canEquip
                    ? `<button type="button" class="cpr-wd-mini-btn" data-wd-add-item="${escapeHtml(item.id)}" title="${escapeHtml(SystemUtils.Localize("CPR.characterSheet.wardrobe.addToBag"))}"><i class="fa-solid fa-plus"></i></button>`
                    : ""
                }
              </div>
            </div>
            <div class="cpr-wd-item-info">
              ${
                canEquip
                  ? `<button type="button" class="cpr-wd-card-trigger" data-wd-wear="${escapeHtml(item.id)}" aria-pressed="${isWorn ? "true" : "false"}" ${isEditable ? "" : "disabled"}>
                       <span class="cpr-wd-item-name" title="${escapeHtml(item.title)}">${escapeHtml(item.title)}</span>
                     </button>
                     ${item.intrinsic ? `<span class="cpr-wd-meta-stat"><i class="fa-solid fa-shield-halved"></i> ${escapeHtml(item.intrinsic)}</span>` : ""}`
                  : `<span class="cpr-wd-item-name" title="${escapeHtml(item.title)}">${escapeHtml(item.title)}</span>
                     <button type="button" class="cpr-wd-buy-btn" data-wd-buy-item="${escapeHtml(item.id)}" ${isEditable ? "" : "disabled"}>
                       <i class="fa-solid fa-cart-shopping"></i> ${buyText} · ${escapeHtml(formatEb(price))}
                     </button>`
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
    position: { width: 1140, height: 760 },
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
      renderAccessBar(rootEl);
      renderArchBar(rootEl);
      renderCatalogGrid(rootEl, initialData);

      // Attach smooth GPU zoom + drag pan to the Wardrobe Hologram Stage
      const zoomReadout = rootEl.querySelector(".cpr-wd-zoom-readout");
      const zoomCtrl =
        stageEl && dollEl
          ? attachHologramZoomPan(stageEl, dollEl, {
              onZoomChange: (s) => {
                if (zoomReadout)
                  zoomReadout.textContent = `${Math.round(s * 100)}%`;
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
      rootEl
        .querySelector("[data-wd-sync]")
        ?.addEventListener("change", async (ev) => {
          state = { ...state, syncEquipped: Boolean(ev.currentTarget.checked) };
          const wdData = await persistAndRefresh(rootEl);
          syncCatalogWornStateInPlace(rootEl, wdData);
        });

      const commitNamedPreset = async (targetIdx) => {
        if (!isEditable) return;
        const curWd = buildHologramWardrobeData(actor, gender, state);
        const result = saveWardrobeOutfitPreset(
          state,
          curWd.activeBySlot,
          targetIdx,
          presetDraftName,
          SystemUtils.Localize("CPR.characterSheet.wardrobe.presetLabel"),
        );
        if (!result) {
          ui?.notifications?.warn?.(
            SystemUtils.Localize("CPR.characterSheet.wardrobe.presetEmptyWarn"),
          );
          return;
        }
        state = result.state;
        presetDraftName = "";
        const nameInputEl = rootEl.querySelector("[data-wd-preset-name]");
        if (nameInputEl) nameInputEl.value = "";
        selectedPresetSlot = findFirstFreePresetSlot(state.presets);
        await persistAndRefresh(rootEl);
        ui?.notifications?.info?.(
          `${SystemUtils.Localize("CPR.characterSheet.wardrobe.presetSavedToast")}: «${result.preset.name}» (#${result.slotIdx + 1})`,
        );
      };

      const presetNameInput = rootEl.querySelector("[data-wd-preset-name]");
      presetNameInput?.addEventListener("input", (ev) => {
        presetDraftName = ev.currentTarget.value || "";
      });
      presetNameInput?.addEventListener("keydown", async (ev) => {
        if (ev.key === "Enter") {
          ev.preventDefault();
          // IME-safe Enter submit guard (including Safari keyCode 229 fallback)
          if (ev.isComposing || ev.keyCode === 229) return;
          await commitNamedPreset(selectedPresetSlot);
        }
      });
      rootEl
        .querySelector("[data-wd-preset-slot]")
        ?.addEventListener("change", (ev) => {
          selectedPresetSlot = Math.max(
            0,
            Math.min(5, Number(ev.currentTarget.value) || 0),
          );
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
          const dollH = dollEl?.offsetHeight || stageEl?.clientHeight || 260;
          const targetY =
            p.scale <= 1.01 ? 0 : (0.5 - p.focusY) * dollH * p.scale;
          zoomCtrl.setView(p.scale, 0, targetY);
          rootEl
            .querySelectorAll("[data-wd-zoom-preset].cpr-wd-zone-btn")
            .forEach((b) => {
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
            sheet.setLocalBodyVariant?.(next);
            rootEl.querySelectorAll("[data-wd-gender]").forEach((b) => {
              b.classList.toggle("is-active", b.dataset.wdGender === next);
            });
            const wdData = buildHologramWardrobeData(actor, gender, state);
            patchWardrobeDollInPlace(dollEl, wdData);
            renderArchBar(rootEl);
            if (activeTab !== "color") {
              renderCatalogGrid(rootEl, wdData);
            }
            syncSheetHologramDom(sheet, wdData);
            if (isEditable) await setRipperdocBodyVariant(sheet, next);
          }
          return;
        }

        // Slot / Color / Sets / Templates tab switch
        const tabBtn = target.closest("[data-wd-tab]");
        if (tabBtn) {
          switchToTab(tabBtn.dataset.wdTab);
          return;
        }

        // Player/GM access filter ("owned" vs "shop" vs "all")
        const accessBtn = target.closest("[data-wd-access]");
        if (accessBtn) {
          accessFilter = accessBtn.dataset.wdAccess || (isGM ? "all" : "owned");
          visibleLimit = 48;
          if (activeTab === "color" || activeTab === "templates") {
            activeTab = "all";
            rootEl.querySelectorAll("[data-wd-tab]").forEach((b) => {
              b.classList.toggle("is-active", b.dataset.wdTab === activeTab);
            });
          }
          renderAccessBar(rootEl);
          renderArchBar(rootEl);
          renderCatalogGrid(
            rootEl,
            buildHologramWardrobeData(actor, gender, state),
          );
          return;
        }

        // Open Custom Template Creator Studio
        if (target.closest("[data-wd-new-template]") && isEditable) {
          const preferredSlot = WARDROBE_ALL_SLOTS.includes(activeTab)
            ? activeTab
            : "outerTorso";
          editingTemplate = makeBlankTemplate(preferredSlot);
          searchQuery = "";
          if (searchInput) searchInput.value = "";
          switchToTab("templates");
          return;
        }

        // Custom Template Editor: pick slot
        const tplSlotBtn = target.closest("[data-tpl-slot]");
        if (tplSlotBtn && editingTemplate) {
          const nextSlot = tplSlotBtn.dataset.tplSlot;
          if (WARDROBE_ALL_SLOTS.includes(nextSlot)) {
            editingTemplate.slot = nextSlot;
            editingTemplate.archetype =
              SLOT_ARCHETYPES[nextSlot]?.[0] || "outer-jacket";
            renderTemplateStudio(
              rootEl,
              buildHologramWardrobeData(actor, gender, state),
            );
          }
          return;
        }

        // Custom Template Editor: switch silhouette vs custom uploaded PNG/WebP
        const tplModeBtn = target.closest("[data-tpl-mode]");
        if (tplModeBtn && editingTemplate) {
          editingTemplate.mode =
            tplModeBtn.dataset.tplMode === "image" ? "image" : "silhouette";
          editingTemplate.tintable = editingTemplate.mode !== "image";
          renderTemplateStudio(
            rootEl,
            buildHologramWardrobeData(actor, gender, state),
          );
          return;
        }

        // Custom Template Editor: open Foundry FilePicker
        const tplBrowseBtn = target.closest("[data-tpl-browse]");
        if (tplBrowseBtn && editingTemplate) {
          const field = tplBrowseBtn.dataset.tplBrowse;
          openFoundryImagePicker(editingTemplate[field], (pickedPath) => {
            if (!editingTemplate) return;
            editingTemplate[field] = pickedPath;
            renderTemplateStudio(
              rootEl,
              buildHologramWardrobeData(actor, gender, state),
            );
          });
          return;
        }

        // Custom Template Editor: cancel
        if (target.closest("[data-tpl-cancel]")) {
          editingTemplate = null;
          renderTemplateStudio(
            rootEl,
            buildHologramWardrobeData(actor, gender, state),
          );
          return;
        }

        // Custom Template Editor: save & equip
        if (
          target.closest("[data-tpl-save]") &&
          editingTemplate &&
          isEditable
        ) {
          const title = String(editingTemplate.title ?? "").trim();
          if (!title) {
            ui?.notifications?.warn?.(
              SystemUtils.Localize(
                "CPR.characterSheet.wardrobe.tplNameRequired",
              ),
            );
            return;
          }
          if (
            editingTemplate.mode === "image" &&
            !String(editingTemplate.customImage ?? "").trim()
          ) {
            ui?.notifications?.warn?.(
              SystemUtils.Localize(
                "CPR.characterSheet.wardrobe.tplImageRequired",
              ),
            );
            return;
          }
          const finalScope =
            isGM && editingTemplate.scope === "world" ? "world" : "actor";
          const id =
            editingTemplate.id ||
            `custom_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
          const normalized = normalizeCustomWardrobeTemplate(
            {
              ...editingTemplate,
              id,
              title,
              customImage:
                editingTemplate.mode === "image"
                  ? String(editingTemplate.customImage ?? "").trim()
                  : "",
              customImageMale:
                editingTemplate.mode === "image"
                  ? String(editingTemplate.customImageMale ?? "").trim()
                  : "",
              scope: finalScope,
            },
            finalScope,
          );
          if (!normalized) return;

          if (finalScope === "world" && isGM) {
            const worldList = readWorldCustomTemplates().filter(
              (t) => t.id !== normalized.id,
            );
            worldList.unshift(normalized);
            await saveWorldCustomTemplates(worldList);
          } else {
            const actorList = (state.customTemplates ?? []).filter(
              (t) => t.id !== normalized.id,
            );
            actorList.unshift(normalized);
            const nextUnlocked = new Set(state.unlockedIds ?? []);
            nextUnlocked.add(normalized.id);
            state = {
              ...state,
              customTemplates: actorList,
              unlockedIds: Array.from(nextUnlocked),
            };
          }

          // Immediately wear the newly saved custom template!
          const nextSlots = {
            ...state.slots,
            [normalized.slot]: normalized.id,
          };
          const nextTints = { ...state.tints };
          delete nextTints[normalized.slot];
          if (
            normalized.slot !== "special" &&
            nextSlots.special &&
            nextSlots.special !== "__NONE__"
          ) {
            delete nextSlots.special;
          }
          state = { ...state, slots: nextSlots, tints: nextTints };
          editingTemplate = null;
          const wdData = await persistAndRefresh(rootEl);
          renderAccessBar(rootEl);
          renderTemplateStudio(rootEl, wdData);
          ui?.notifications?.info?.(
            `${SystemUtils.Localize("CPR.characterSheet.wardrobe.tplSavedToast")}: ${normalized.title}`,
          );
          return;
        }

        // Custom Template: edit existing
        const editTplBtn = target.closest("[data-tpl-edit]");
        if (editTplBtn && isEditable) {
          ev.stopPropagation();
          const tplId = editTplBtn.dataset.tplEdit;
          const found = getCustomList().find((t) => t.id === tplId);
          if (found && (isGM || found.scope === "actor")) {
            editingTemplate = {
              ...found,
              mode: found.customImage ? "image" : "silhouette",
            };
            renderTemplateStudio(
              rootEl,
              buildHologramWardrobeData(actor, gender, state),
            );
          }
          return;
        }

        // Custom Template: delete
        const delTplBtn = target.closest("[data-tpl-delete]");
        if (delTplBtn && isEditable) {
          ev.stopPropagation();
          const tplId = delTplBtn.dataset.tplDelete;
          const scope = delTplBtn.dataset.tplScope;
          if (scope === "world" && isGM) {
            const worldList = readWorldCustomTemplates().filter(
              (t) => t.id !== tplId,
            );
            await saveWorldCustomTemplates(worldList);
          } else if (scope === "actor") {
            state = {
              ...state,
              customTemplates: (state.customTemplates ?? []).filter(
                (t) => t.id !== tplId,
              ),
              unlockedIds: (state.unlockedIds ?? []).filter(
                (id) => id !== tplId,
              ),
            };
          }
          const nextSlots = { ...state.slots };
          for (const sk of WARDROBE_ALL_SLOTS) {
            if (nextSlots[sk] === tplId) delete nextSlots[sk];
          }
          state = { ...state, slots: nextSlots };
          if (editingTemplate?.id === tplId) editingTemplate = null;
          const wdData = await persistAndRefresh(rootEl);
          renderAccessBar(rootEl);
          renderTemplateStudio(rootEl, wdData);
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
          colorScope =
            scopeBtn.dataset.wdColorScope === "slot" ? "slot" : "all";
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
          drawRgbWheelCanvas(
            rootEl.querySelector("[data-wd-rgb-wheel]"),
            currentHsv.v,
          );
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
          drawRgbWheelCanvas(
            rootEl.querySelector("[data-wd-rgb-wheel]"),
            currentHsv.v,
          );
          updateColorWheelUi(rootEl);
          return;
        }

        // Archetype filter pill
        const archBtn = target.closest("[data-wd-arch]");
        if (archBtn) {
          activeArchetype = archBtn.dataset.wdArch || "";
          visibleLimit = 48;
          renderArchBar(rootEl);
          renderCatalogGrid(
            rootEl,
            buildHologramWardrobeData(actor, gender, state),
          );
          return;
        }

        // Load more items
        if (target.closest("[data-wd-load-more]")) {
          visibleLimit += 72;
          renderCatalogGrid(
            rootEl,
            buildHologramWardrobeData(actor, gender, state),
          );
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
          await persistAndRefresh(rootEl, { syncCards: true });
          return;
        }

        // Jump to slot tab by clicking active slot pill
        const jumpPill = target.closest("[data-wd-jump-slot]");
        if (jumpPill && !target.closest("input, button")) {
          switchToTab(jumpPill.dataset.wdJumpSlot);
          return;
        }

        // Wear/toggle individual catalog or custom item (Players restricted to owned items; GM unrestricted!)
        const wearBtn = target.closest("[data-wd-wear]");
        if (wearBtn && isEditable) {
          const itemId = wearBtn.dataset.wdWear;
          const entry = resolveWardrobeEntryById(itemId, getCustomList());
          if (!entry) return;
          if (!canActorEquipWardrobeItem(entry, getUnlockedSet(), isGM)) {
            ui?.notifications?.warn?.(
              SystemUtils.Localize(
                "CPR.characterSheet.wardrobe.lockedItemWarn",
              ),
            );
            return;
          }
          const nextSlots = { ...state.slots };
          const nextTints = { ...state.tints };
          const curData = buildHologramWardrobeData(actor, gender, state);
          if (curData.activeBySlot[entry.slot]?.id === entry.id) {
            nextSlots[entry.slot] = "__NONE__";
          } else {
            nextSlots[entry.slot] = entry.id;
            delete nextTints[entry.slot];
            if (entry.slot !== "special" && curData.hasSpecialOverride) {
              nextSlots.special = "__NONE__";
            }
          }
          state = { ...state, slots: nextSlots, tints: nextTints };
          await persistAndRefresh(rootEl, { syncCards: true });
          return;
        }

        // Player purchase single item with Eurobucks -> unlocks permanently, spawns in inventory, equips!
        const buyItemBtn = target.closest("[data-wd-buy-item]");
        if (buyItemBtn && isEditable) {
          ev.stopPropagation();
          const itemId = buyItemBtn.dataset.wdBuyItem;
          const customList = getCustomList();
          const entry = resolveWardrobeEntryById(itemId, customList);
          if (!entry) return;
          const boughtState = await purchaseWardrobeEntries(
            sheet,
            state,
            [entry],
            {
              autoEquip: true,
              customTemplates: customList,
            },
          );
          if (!boughtState) return;
          state = boughtState;
          const wdData = await persistAndRefresh(rootEl);
          renderAccessBar(rootEl);
          renderCatalogGrid(rootEl, wdData);
          return;
        }

        // GM 1-click grant / revoke player ownership for an item
        const gmUnlockBtn = target.closest("[data-wd-gm-toggle-unlock]");
        if (gmUnlockBtn && isGM && isEditable) {
          ev.stopPropagation();
          const itemId = gmUnlockBtn.dataset.wdGmToggleUnlock;
          const nextSet = new Set(state.unlockedIds ?? []);
          if (nextSet.has(itemId)) {
            nextSet.delete(itemId);
          } else {
            nextSet.add(itemId);
          }
          state = { ...state, unlockedIds: Array.from(nextSet) };
          const wdData = await persistAndRefresh(rootEl, {
            rebuildSlots: false,
          });
          renderAccessBar(rootEl);
          renderCatalogGrid(rootEl, wdData);
          return;
        }

        // Add catalog item as a real Foundry CPR clothing item (+ unlock in Wardrobe!)
        const addBtn = target.closest("[data-wd-add-item]");
        if (addBtn && canCreateItems) {
          ev.stopPropagation();
          const itemId = addBtn.dataset.wdAddItem;
          const customList = getCustomList();
          const entry = resolveWardrobeEntryById(itemId, customList);
          const customTint = entry ? state.tints[entry.slot] || "" : "";
          const created = await addWardrobeItemToInventory(
            sheet,
            itemId,
            customTint,
            {
              customTemplates: customList,
            },
          );
          if (created && entry) {
            const nextSet = new Set(state.unlockedIds ?? []);
            nextSet.add(entry.id);
            state = { ...state, unlockedIds: Array.from(nextSet) };
            await saveActorWardrobeState(actor, state);
            renderAccessBar(rootEl);
          }
          return;
        }

        // GM 1-click grant full Iconic Set to player
        const gmGrantSetBtn = target.closest("[data-wd-gm-grant-set]");
        if (gmGrantSetBtn && isGM && isEditable) {
          ev.stopPropagation();
          const setDef = iconicSets.find(
            (s) => s.id === gmGrantSetBtn.dataset.wdGmGrantSet,
          );
          if (!setDef) return;
          const nextSet = new Set(state.unlockedIds ?? []);
          for (const id of Object.values(setDef.slots)) {
            if (id) nextSet.add(id);
          }
          state = { ...state, unlockedIds: Array.from(nextSet) };
          const wdData = await persistAndRefresh(rootEl, {
            rebuildSlots: false,
          });
          renderAccessBar(rootEl);
          renderCatalogGrid(rootEl, wdData);
          ui?.notifications?.info?.(
            `${SystemUtils.Localize("CPR.characterSheet.wardrobe.gmGrantedSetToast")}: ${setDef.name}`,
          );
          return;
        }

        // Player buy missing pieces of an Iconic Set with Eurobucks -> unlocks & equips full set!
        const buySetBtn = target.closest("[data-wd-buy-set]");
        if (buySetBtn && isEditable) {
          const setDef = iconicSets.find(
            (s) => s.id === buySetBtn.dataset.wdBuySet,
          );
          if (!setDef) return;
          const entries = Object.values(setDef.slots)
            .map((id) => getWardrobeItemById(id))
            .filter(Boolean);
          const boughtState = await purchaseWardrobeEntries(
            sheet,
            state,
            entries,
            {
              autoEquip: false,
              reasonLabel: `${SystemUtils.Localize("CPR.characterSheet.wardrobe.title")}: ${setDef.name}`,
            },
          );
          if (!boughtState) return;
          const nextSlots = Object.fromEntries(
            WARDROBE_ALL_SLOTS.map((s) => [s, "__NONE__"]),
          );
          for (const [k, v] of Object.entries(setDef.slots)) {
            if (v) nextSlots[k] = v;
          }
          state = { ...boughtState, slots: nextSlots, tints: {} };
          const wdData = await persistAndRefresh(rootEl);
          renderAccessBar(rootEl);
          renderCatalogGrid(rootEl, wdData);
          return;
        }

        // Apply Iconic Set (Players must own all pieces; GM unrestricted)
        const setBtn = target.closest("[data-wd-apply-set]");
        if (setBtn && isEditable) {
          const setId = setBtn.dataset.wdApplySet;
          const setDef = iconicSets.find((s) => s.id === setId);
          if (!setDef) return;
          const ownInfo = getIconicSetOwnership(setDef, getUnlockedSet(), isGM);
          if (!ownInfo.unlocked) {
            ui?.notifications?.warn?.(
              SystemUtils.Localize(
                "CPR.characterSheet.wardrobe.lockedItemWarn",
              ),
            );
            return;
          }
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
            slots: Object.fromEntries(
              WARDROBE_ALL_SLOTS.map((s) => [s, "__NONE__"]),
            ),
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

        // Save current outfit into selected named preset slot
        if (target.closest("[data-wd-save-named-preset]") && isEditable) {
          await commitNamedPreset(selectedPresetSlot);
          return;
        }

        // Save current outfit into preset slot 0..5 (snapshots active resolved slots too)
        const savePresetBtn = target.closest("[data-wd-save-preset]");
        if (savePresetBtn && isEditable) {
          const idx = Number(savePresetBtn.dataset.wdSavePreset);
          await commitNamedPreset(idx);
          return;
        }

        // Delete saved outfit preset 0..5
        const delPresetBtn = target.closest("[data-wd-delete-preset]");
        if (delPresetBtn && isEditable) {
          const idx = Number(delPresetBtn.dataset.wdDeletePreset);
          state = deleteWardrobeOutfitPreset(state, idx);
          selectedPresetSlot = idx;
          await persistAndRefresh(rootEl);
          ui?.notifications?.info?.(
            `${SystemUtils.Localize("CPR.characterSheet.wardrobe.presetDeletedToast")} (#${idx + 1})`,
          );
          return;
        }

        // Load saved outfit preset 0..5 (filtered by ownership for Players!)
        const loadPresetBtn = target.closest("[data-wd-load-preset]");
        if (loadPresetBtn && isEditable) {
          const idx = Number(loadPresetBtn.dataset.wdLoadPreset);
          const preset = state.presets[idx];
          if (!preset) return;
          const allowedSlots = filterPresetSlotsForActor(
            preset.slots ?? {},
            getUnlockedSet(),
            isGM,
          );
          state = {
            ...state,
            slots: allowedSlots,
            tints: { ...(preset.tints ?? {}) },
          };
          const wdData = await persistAndRefresh(rootEl);
          syncCatalogWornStateInPlace(rootEl, wdData);
        }
      });
    },
  });
}
