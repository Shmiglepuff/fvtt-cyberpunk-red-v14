import fs from "node:fs";
import path from "node:path";
import { describe, expect, it, vi } from "vitest";
import { addItemToCart } from "../../src/modules/apps/browser/cart/cart-state.js";
import { prepareCartCopies } from "../../src/modules/apps/browser/cart/cart-validation.js";
import Rules from "../../src/modules/utils/cpr-rules.js";
import {
  WARDROBE_ALL_SLOTS,
  WARDROBE_BASE_MANNEQUINS,
  applyColorToWardrobeState,
  buildEntryTransformCss,
  buildHologramWardrobeData,
  buildWardrobeTintFilter,
  canActorEquipWardrobeItem,
  deleteWardrobeOutfitPreset,
  deriveAutoWardrobeFromActor,
  filterPresetSlotsForActor,
  getActorUnlockedWardrobeIds,
  getAllWardrobeItems,
  getIconicSetOwnership,
  getOwnedWardrobeCollection,
  readSheetWardrobeState,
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
  resolveGarmentAssetPath,
  saveWardrobeOutfitPreset,
} from "../../src/modules/actor/sheet/blocks/character/character-wardrobe-data.js";

describe("character-wardrobe-data (Cyberpunk 2077 1,600-item Hologram Wardrobe)", () => {
  it("hydrates all 1,600 Cyberpunk 2077 wiki items across all 7 slots with valid on-disk WebP overlays", () => {
    const all = getAllWardrobeItems();
    expect(all).toHaveLength(1600);

    const counts = getWardrobeSlotCounts();
    expect(Object.keys(counts)).toEqual(WARDROBE_ALL_SLOTS);
    expect(counts.head).toBe(225);
    expect(counts.face).toBe(114);
    expect(counts.outerTorso).toBe(587);
    expect(counts.innerTorso).toBe(209);
    expect(counts.legs).toBe(264);
    expect(counts.feet).toBe(169);
    expect(counts.special).toBe(32);

    // Every single one of all 61 distinct archetypes resolves to an actual WebP asset on disk for both female and male!
    const rootDir = path.resolve(process.cwd(), "src");
    const uniqueArchetypes = new Set(all.map((it) => it.archetype));
    expect(uniqueArchetypes.size).toBe(61);
    const checkedPaths = new Set();
    for (const gender of ["female", "male"]) {
      const baseRel = WARDROBE_BASE_MANNEQUINS[gender].replace(
        /^systems\/cyberpunk-red-core\//,
        "",
      );
      expect(fs.existsSync(path.join(rootDir, baseRel))).toBe(true);

      for (const item of all) {
        const p = resolveGarmentAssetPath(item.archetype, gender);
        if (checkedPaths.has(p)) continue;
        checkedPaths.add(p);
        const rel = p.replace(/^systems\/cyberpunk-red-core\//, "");
        expect(
          fs.existsSync(path.join(rootDir, rel)),
          `Missing WebP asset for ${item.archetype} (${gender}): ${rel}`,
        ).toBe(true);
      }
    }
  });

  it("supports fast search & filtering across all 1,600 items and resolves all 14 iconic sets", () => {
    const samuraiOuter = queryWardrobeCatalog({
      slot: "outerTorso",
      query: "samurai",
    });
    expect(samuraiOuter.length).toBeGreaterThanOrEqual(1);
    expect(
      samuraiOuter.some((it) => it.baseId === "SQ031_Samurai_Jacket"),
    ).toBe(true);
    expect(
      queryWardrobeCatalog({ query: "samurai" }).length,
    ).toBeGreaterThanOrEqual(3);

    const david = queryWardrobeCatalog({ query: "David's Jacket" });
    expect(david).toHaveLength(1);
    expect(david[0].archetype).toBe("outer-jacket");

    // Round-robin interleaving surfaces all 6 footwear silhouettes on the very first page
    const firstSixFeet = queryWardrobeCatalog({ slot: "feet", limit: 6 });
    expect(new Set(firstSixFeet.map((it) => it.archetype)).size).toBe(6);
    const feetArchCounts = getWardrobeArchetypeCounts("feet");
    expect(Object.keys(feetArchCounts)).toHaveLength(6);
    expect(Object.values(feetArchCounts).reduce((a, b) => a + b, 0)).toBe(169);

    const sets = getWardrobeIconicSets();
    expect(sets).toHaveLength(14);
    for (const s of sets) {
      const slotIds = Object.values(s.slots);
      expect(slotIds.length).toBeGreaterThanOrEqual(1);
      for (const id of slotIds) {
        expect(
          getWardrobeItemById(id),
          `Missing item ${id} in set ${s.id}`,
        ).toBeTruthy();
      }
    }
  });

  it("auto-syncs equipped CPR armor/clothing and respects Wardrobe overrides, custom tints, and Special full-body lock", () => {
    const davidId = queryWardrobeCatalog({ query: "David's Jacket" })[0].id;
    const traumaId = queryWardrobeCatalog({
      slot: "special",
      query: "Trauma Team",
    })[0].id;

    const actor = {
      itemTypes: {
        armor: [
          {
            id: "arm-1",
            name: "Arasaka Helmet",
            type: "armor",
            system: {
              equipped: "equipped",
              isHeadLocation: true,
              headLocation: { sp: 11 },
            },
          },
        ],
        clothing: [
          {
            id: "cl-1",
            name: "Nomad Cargo Pants",
            type: "clothing",
            system: {
              equipped: "equipped",
              type: "bottoms",
              style: "nomadLeathers",
            },
          },
          {
            id: "cl-2",
            name: "Spawned David Jacket",
            type: "clothing",
            system: {
              equipped: "equipped",
              type: "jacket",
              style: "urbanFlash",
            },
            flags: {
              "cyberpunk-red-core": {
                cp2077WardrobeId: davidId,
                cp2077WardrobeTint: "#FFEE00",
              },
            },
          },
        ],
      },
    };

    const autoSlots = deriveAutoWardrobeFromActor(actor);
    expect(autoSlots.head.archetype).toBe("head-helmet");
    expect(autoSlots.legs.archetype).toBe("legs-cargo");
    expect(autoSlots.outerTorso.id).toBe(davidId);
    expect(autoSlots.outerTorso.color).toBe("#FFEE00");

    // Layered ordering puts legs below outerTorso and head on top
    const normalData = buildHologramWardrobeData(actor, "female");
    expect(normalData.layers.map((l) => l.slot)).toEqual([
      "legs",
      "outerTorso",
      "head",
    ]);

    // Explicitly stripping legs with "__NONE__" removes only legs while keeping others
    const stripped = buildHologramWardrobeData(actor, "male", {
      slots: { legs: "__NONE__" },
      tints: { head: "#00FFAA" },
      syncEquipped: true,
    });
    expect(stripped.layers.map((l) => l.slot)).toEqual(["outerTorso", "head"]);
    expect(stripped.layers.find((l) => l.slot === "head").color).toBe(
      "#00FFAA",
    );
    expect(stripped.baseMannequinImg).toBe(WARDROBE_BASE_MANNEQUINS.male);

    // Special full-body suit locks/replaces individual layers cleanly
    const specialData = buildHologramWardrobeData(actor, "female", {
      slots: { special: traumaId },
      syncEquipped: true,
    });
    expect(specialData.hasSpecialOverride).toBe(true);
    expect(specialData.layers).toHaveLength(1);
    expect(specialData.layers[0].archetype).toBe("special-trauma");

    // Balaclava / Bandana renders UNDER Face Mask / Glasses / Visor
    const balaclavaId = queryWardrobeCatalog({
      slot: "head",
      archetype: "head-balaclava",
    })[0].id;
    const maskId = queryWardrobeCatalog({
      slot: "face",
      archetype: "face-mask",
    })[0].id;
    const masked = buildHologramWardrobeData(actor, "female", {
      slots: { head: balaclavaId, face: maskId },
      syncEquipped: false,
    });
    const headLayer = masked.layers.find((l) => l.slot === "head");
    const faceLayer = masked.layers.find((l) => l.slot === "face");
    expect(faceLayer.zIndex).toBeGreaterThan(headLayer.zIndex);
  });

  it("converts HSV/HEX cleanly, exposes 12 curated monochrome/style presets, applies whole-outfit or per-slot tints, and memoizes tint filters", () => {
    // HSV <-> HEX round-trip checks
    expect(hsvToHex(0, 1, 1)).toBe("#FF0000");
    expect(hsvToHex(120, 1, 1)).toBe("#00FF00");
    expect(hsvToHex(240, 1, 1)).toBe("#0000FF");
    expect(hsvToHex(180, 1, 1)).toBe("#00FFFF");
    expect(hsvToHex(60, 0, 0)).toBe("#000000");
    expect(hsvToHex(0, 0, 1)).toBe("#FFFFFF");

    const samples = [
      "#FF1744",
      "#00F0FF",
      "#FCEE0A",
      "#7D3FD6",
      "#5EC4B2",
      "#232833",
    ];
    for (const hex of samples) {
      const hsv = hexToHsv(hex);
      const roundTripped = hsvToHex(hsv.h, hsv.s, hsv.v);
      expect(roundTripped).toBe(hex);
    }
    expect(hexToHsv("invalid")).toEqual(hexToHsv("#808080"));

    // 12 monochrome/faction color presets covering all 7 slots with valid hex values
    const presets = getWardrobeColorPresets();
    expect(presets).toHaveLength(12);
    const hexRe = /^#[0-9A-F]{6}$/i;
    for (const preset of presets) {
      expect(preset.primary).toMatch(hexRe);
      expect(preset.secondary).toMatch(hexRe);
      expect(preset.accent).toMatch(hexRe);
      for (const slot of WARDROBE_ALL_SLOTS) {
        expect(
          preset.slots[slot],
          `Missing slot ${slot} in ${preset.id}`,
        ).toMatch(hexRe);
      }
    }

    const activeBySlot = {
      head: { id: "h1" },
      outerTorso: { id: "o1" },
      innerTorso: { id: "i1" },
      legs: { id: "l1" },
      feet: { id: "f1" },
    };

    // Single-slot hex tint leaves other slots untouched
    const single = applyColorToWardrobeState(
      { tints: { head: "#112233" } },
      activeBySlot,
      { hex: "#00F0FF", scope: "slot", targetSlot: "outerTorso" },
    );
    expect(single.tints.head).toBe("#112233");
    expect(single.tints.outerTorso).toBe("#00F0FF");

    // Whole-outfit preset paints every worn slot according to preset definition
    const arasaka = presets.find((p) => p.id === "arasaka_obsidian");
    const styled = applyColorToWardrobeState({ tints: {} }, activeBySlot, {
      presetId: "arasaka_obsidian",
      scope: "all",
    });
    for (const sk of Object.keys(activeBySlot)) {
      expect(styled.tints[sk]).toBe(arasaka.slots[sk]);
    }

    // Whole-outfit raw hex applies harmonious monochrome tonal shading across layers
    const mono = applyColorToWardrobeState({ tints: {} }, activeBySlot, {
      hex: "#E0388E",
      scope: "all",
    });
    expect(mono.tints.outerTorso).toBe("#E0388E");
    expect(hexToHsv(mono.tints.legs).v).toBeLessThan(
      hexToHsv(mono.tints.outerTorso).v,
    );
    expect(hexToHsv(mono.tints.feet).v).toBeLessThan(
      hexToHsv(mono.tints.legs).v,
    );

    // Memoized tint filter returns stable SVG data-URI filter string
    const f1 = buildWardrobeTintFilter("#00F0FF", 1.05);
    const f2 = buildWardrobeTintFilter("#00f0ff", 1.05);
    const f3 = buildWardrobeTintFilter("#FF0055", 1.05);
    expect(f1).toContain("data:image/svg+xml");
    expect(f1).toBe(f2);
    expect(f1).not.toBe(f3);
  });

  it("keeps the color of each jacket across outfit changes, preset snapshots and resets", () => {
    const [a, b] = getAllWardrobeItems().filter((i) => i.slot === "outerTorso");
    const slot = a.slot;
    const active = { [slot]: a };
    const start = {
      slots: { [slot]: a.id },
      tints: {},
      unlockedIds: [a.id, b.id],
    };
    const paint = (state, turn) =>
      applyColorToWardrobeState(state, active, turn);
    const one = paint(start, { item: a, hex: "#123a45" });
    const two = paint(one, { item: b, hex: "#FE619C" });
    expect(two.slots).toEqual(start.slots);
    expect(two.tints).toEqual({ [slot]: "#123A45" });
    expect(two.itemTints).toEqual({ [a.id]: "#123A45", [b.id]: "#FE619C" });
    const wear = (state, id) =>
      buildHologramWardrobeData(null, "female", {
        ...state,
        tints: {},
        slots: { [slot]: id },
      }).activeBySlot[slot];
    expect(wear(two, a.id).color).toBe("#123A45");
    expect(wear(two, b.id).color).toBe("#FE619C");
    const saved = saveWardrobeOutfitPreset({ ...two, tints: {} }, active, 0);
    expect(saved.preset.tints[slot]).toBe("#123A45");
    const reset = paint(two, { item: b, reset: true });
    expect(wear(reset, b.id).color).toBe(b.color);
    expect(wear(reset, a.id).color).toBe("#123A45");
    expect(paint(reset, { item: a, reset: true }).tints).toEqual({});
    expect(paint(reset, { item: b, hex: "invalid" })).toBe(reset);
    expect(start.tints).toEqual({});
  });

  it("never moves a linked item's color to a different equipped piece or paints empty slots", () => {
    const coat = { id: "coat", source: "equipped", slot: "outerTorso" };
    const colored = applyColorToWardrobeState(
      { tints: {} },
      { outerTorso: coat },
      { item: coat, hex: "#C0FFEE" },
    );
    expect(colored.itemTints.coat).toBe("#C0FFEE");
    expect(colored.tints).toEqual({});
    expect(
      applyColorToWardrobeState({ tints: {} }, {}, { hex: "#123456" }).tints,
    ).toEqual({});
  });

  it("blocks clothing in new and saved carts without dropping unrelated gear", async () => {
    const clothing = { uuid: "Item.coat", type: "clothing" };
    const gear = { uuid: "Item.bag", type: "gear" };
    const browser = { _results: [clothing, gear], cart: [], render: vi.fn() };
    const add = (entry) =>
      addItemToCart(browser, { closest: () => ({ dataset: entry }) });
    add(clothing);
    expect(browser.cart).toHaveLength(0);
    add(gear);
    expect(browser.cart[0].uuid).toBe(gear.uuid);
    browser.cart.push({ uuid: clothing.uuid, quantity: 1 });
    add(clothing);
    expect(browser.cart[1].quantity).toBe(1);
    const warn = vi.spyOn(Rules, "lawyer").mockImplementation(() => {});
    vi.stubGlobal("game", { ...game, user: { isGM: false } });
    vi.stubGlobal("foundry", {
      ...foundry,
      utils: {
        ...foundry.utils,
        fromUuid: async (uuid) => {
          const entry = browser._results.find((r) => r.uuid === uuid);
          return { ...entry, toObject: () => entry };
        },
      },
    });
    try {
      const result = await prepareCartCopies({ items: [] }, browser.cart);
      expect(result.allCopies).toEqual([gear]);
      expect(result.lineMeta).toHaveLength(1);
      expect(warn).toHaveBeenCalledWith(
        false,
        "CPR.characterSheet.wardrobe.mapOnly",
      );
    } finally {
      warn.mockRestore();
      vi.unstubAllGlobals();
    }
  });

  it("shows only owned items, silhouettes and complete sets in a player's wardrobe", () => {
    const set = getWardrobeIconicSets().find(
      (s) => s.id === "set_david_martinez",
    );
    const state = { unlockedIds: [], customTemplates: [] };
    const actor = { flags: { "cyberpunk-red-core": { wardrobe2077: state } } };
    const empty = getOwnedWardrobeCollection(actor);
    expect(empty.sets).toEqual([]);
    expect(Object.values(empty.counts).every((n) => n === 0)).toBe(true);
    const jacket = getWardrobeItemById(set.slots.outerTorso);
    state.unlockedIds.push(jacket.id);
    state.slots = { outerTorso: jacket.id, feet: set.slots.feet };
    expect(readSheetWardrobeState(actor).slots).toEqual({
      outerTorso: jacket.id,
    });
    expect(readSheetWardrobeState(actor, true).slots).toEqual(state.slots);
    const partial = getOwnedWardrobeCollection(actor);
    expect(partial.counts.outerTorso).toBe(1);
    expect(partial.archetypes.outerTorso).toEqual({ [jacket.archetype]: 1 });
    expect(partial.sets).not.toContain(set);
    state.unlockedIds = Object.values(set.slots);
    expect(getOwnedWardrobeCollection(actor).sets).toContain(set);
    expect(getAllWardrobeItems()).toHaveLength(1600);
  });

  it("enforces player ownership vs GM unrestricted access and supports custom wardrobe templates (silhouette & custom PNG)", () => {
    const davidSet = getWardrobeIconicSets().find(
      (s) => s.id === "set_david_martinez",
    );
    const davidJacketId = davidSet.slots.outerTorso;
    const davidPantsId = davidSet.slots.legs;

    const customPng = normalizeCustomWardrobeTemplate({
      id: "custom_netwatch_coat",
      title: "NetWatch Custom Coat",
      slot: "outerTorso",
      customImage: "modules/my-art/netwatch-coat.webp",
      tintable: false,
      price: 750,
      offsetX: 2,
      offsetY: -5,
      scale: 110,
      scope: "actor",
    });
    expect(customPng.isCustom).toBe(true);
    expect(customPng.tintable).toBe(false);
    expect(getWardrobeItemPrice(customPng)).toBe(750);
    expect(buildEntryTransformCss(customPng)).toBe(
      "translate(2%, -5%) scale(1.100)",
    );

    const playerActor = {
      itemTypes: {
        armor: [],
        clothing: [
          {
            id: "inv-1",
            name: "Bought David Pants",
            type: "clothing",
            system: { equipped: "carried", type: "bottoms" },
            flags: { "cyberpunk-red-core": { cp2077WardrobeId: davidPantsId } },
          },
        ],
      },
      flags: {
        "cyberpunk-red-core": {
          wardrobe2077: {
            slots: { outerTorso: customPng.id },
            unlockedIds: [davidJacketId],
            customTemplates: [customPng],
            syncEquipped: false,
          },
        },
      },
    };

    const owned = getOwnedWardrobeCollection(playerActor);
    expect(owned.counts.outerTorso).toBe(2);
    expect(owned.counts.legs).toBe(1);
    expect(owned.customTemplates.map((entry) => entry.id)).toEqual([
      customPng.id,
    ]);
    const unlocked = getActorUnlockedWardrobeIds(playerActor);
    expect(unlocked.has(davidJacketId)).toBe(true);
    expect(unlocked.has(davidPantsId)).toBe(true);
    expect(unlocked.has(customPng.id)).toBe(true);

    const lockedBootsId = davidSet.slots.feet;
    expect(canActorEquipWardrobeItem(davidJacketId, unlocked, false)).toBe(
      true,
    );
    expect(canActorEquipWardrobeItem(lockedBootsId, unlocked, false)).toBe(
      false,
    );
    expect(canActorEquipWardrobeItem(lockedBootsId, unlocked, true)).toBe(true);

    // Iconic Set ownership & preset filtering
    const setOwnPlayer = getIconicSetOwnership(davidSet, unlocked, false);
    const setOwnGm = getIconicSetOwnership(davidSet, unlocked, true);
    expect(setOwnPlayer.unlocked).toBe(false);
    expect(setOwnPlayer.owned).toBe(2);
    expect(setOwnPlayer.missingPrice).toBeGreaterThan(0);
    expect(setOwnGm.unlocked).toBe(true);

    const filteredPreset = filterPresetSlotsForActor(
      { outerTorso: davidJacketId, feet: lockedBootsId, head: "__NONE__" },
      unlocked,
      false,
    );
    expect(filteredPreset).toEqual({
      outerTorso: davidJacketId,
      head: "__NONE__",
    });

    // Only-owned query returns strictly unlocked items + custom templates
    const ownedQuery = queryWardrobeCatalog({
      slot: "all",
      customTemplates: [customPng],
      onlyOwned: true,
      unlockedIds: unlocked,
    });
    expect(ownedQuery.map((x) => x.id).sort()).toEqual(
      [customPng.id, davidJacketId, davidPantsId].sort(),
    );

    // Custom full-color PNG renders with exact asset, transformCss, and tintFilter: "none"
    const wdData = buildHologramWardrobeData(playerActor, "female");
    expect(wdData.layers).toHaveLength(1);
    expect(wdData.layers[0].asset).toBe("modules/my-art/netwatch-coat.webp");
    expect(wdData.layers[0].tintFilter).toBe("none");
    expect(wdData.layers[0].transformCss).toBe(
      "translate(2%, -5%) scale(1.100)",
    );
  });

  it("saves named outfit presets including active auto-synced slots and tints, and clears preset slots cleanly", () => {
    const davidId = queryWardrobeCatalog({ query: "David's Jacket" })[0].id;
    const baseState = {
      slots: { outerTorso: davidId },
      tints: { outerTorso: "#EBD418" },
      syncEquipped: true,
      presets: [],
    };
    const activeBySlot = {
      outerTorso: { id: davidId },
      legs: { id: "l_pants_11_old_03" },
    };

    // Refuses empty outfit
    expect(
      saveWardrobeOutfitPreset(
        { slots: {}, tints: {}, presets: [] },
        {},
        0,
        "Пустой",
      ),
    ).toBeNull();

    // Snapshots both explicit and auto-synced worn slots with custom name into slot 3
    const saved = saveWardrobeOutfitPreset(
      baseState,
      activeBySlot,
      3,
      "Эджраннер Ви",
    );
    expect(saved).toBeTruthy();
    expect(saved.slotIdx).toBe(3);
    expect(saved.preset.name).toBe("Эджраннер Ви");
    expect(saved.preset.slots).toEqual({
      outerTorso: davidId,
      legs: "l_pants_11_old_03",
    });
    expect(saved.preset.tints).toEqual({ outerTorso: "#EBD418" });
    expect(saved.state.presets).toHaveLength(6);
    expect(saved.state.presets[3].name).toBe("Эджраннер Ви");

    // Clearing slot 3 resets only that slot
    const cleared = deleteWardrobeOutfitPreset(saved.state, 3);
    expect(cleared.presets[3]).toBeNull();
    expect(cleared.presets).toHaveLength(6);
  });
});
