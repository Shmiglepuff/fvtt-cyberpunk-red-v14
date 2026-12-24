import { describe, expect, it, vi } from "vitest";
import { shouldPromptCharacterWizard } from "../../src/modules/hooks/actor/open-character-wizard.js";
import CPRCharacterCreationPrompt from "../../src/modules/apps/wizard/cpr-character-creation-prompt.js";
import CPRCharacterWizard from "../../src/modules/apps/wizard/cpr-character-wizard.js";
import {
  applyMethodRules,
  buildMarkdown,
  computeDerived,
  createDefaultWizardState,
  getKitCounts,
  pruneIncompatibleCartItems,
  switchRole,
} from "../../src/modules/apps/wizard/character-wizard-engine.js";
import { renderWizardShellHtml } from "../../src/modules/apps/wizard/character-wizard-views.js";
import { applyWizardToActor } from "../../src/modules/apps/wizard/character-wizard-apply.js";
import {
  WIZARD_FASHION_WARDROBE_MAP,
  applySavedClothingPresetToWizardState,
  buildActorWardrobeUpdateFromWizard,
  deleteWizardClothingPreset,
  readSavedWizardClothingPresets,
  resolveWizardFashionToWardrobe,
  saveWizardClothingPreset,
} from "../../src/modules/apps/wizard/character-wizard-presets.js";
import { getWardrobeItemById } from "../../src/modules/actor/sheet/blocks/character/character-wardrobe-data.js";

function makeFlaggedActor(type, flags = {}) {
  return {
    id: "a1",
    name: "Ви",
    type,
    getFlag: (scope, key) => flags?.[scope]?.[key],
  };
}

describe("CPRCharacterWizard creation prompt rules", () => {
  it("prompts for a brand-new blank character stamped with pendingCharWizard", () => {
    const actor = makeFlaggedActor("character", {
      "cyberpunk-red-core": { pendingCharWizard: true },
    });
    expect(shouldPromptCharacterWizard(actor, {})).toBe(true);
  });

  it("skips non-character actors, missing pending flag, completed actors, and imports", () => {
    for (const type of ["mook", "blackIce", "container", "demon"]) {
      const a = makeFlaggedActor(type, {
        "cyberpunk-red-core": { pendingCharWizard: true },
      });
      expect(shouldPromptCharacterWizard(a, {})).toBe(false);
    }
    const noFlag = makeFlaggedActor("character", {});
    expect(shouldPromptCharacterWizard(noFlag, {})).toBe(false);

    const done = makeFlaggedActor("character", {
      "cyberpunk-red-core": { pendingCharWizard: true, charWizardDone: true },
    });
    expect(shouldPromptCharacterWizard(done, {})).toBe(false);

    const fresh = makeFlaggedActor("character", {
      "cyberpunk-red-core": { pendingCharWizard: true },
    });
    expect(shouldPromptCharacterWizard(fresh, { fromCompendium: true })).toBe(
      false,
    );
    expect(shouldPromptCharacterWizard(fresh, { pack: "core" })).toBe(false);
    expect(shouldPromptCharacterWizard(fresh, { keepId: true })).toBe(false);
    expect(shouldPromptCharacterWizard(fresh, { cprSkipWizard: true })).toBe(
      false,
    );
  });

  it("renders both Manual and Wizard choices in CPRCharacterCreationPrompt", async () => {
    const prompt = new CPRCharacterCreationPrompt({
      actor: makeFlaggedActor("character", {}),
    });
    const html = await prompt._renderHTML();
    expect(html).toContain('data-choice="wizard"');
    expect(html).toContain('data-choice="manual"');
    expect(html).toContain("Ви");
  });

  it("never collides with read-only Foundry v14 ApplicationV2 getters such as state", async () => {
    const AppV2 = foundry.applications.api.ApplicationV2;
    const readonlyGetters = [
      "state",
      "id",
      "element",
      "form",
      "minimized",
      "rendered",
      "hasFrame",
      "children",
      "parent",
      "window",
      "classList",
    ];
    const saved = new Map();
    for (const key of readonlyGetters) {
      saved.set(key, Object.getOwnPropertyDescriptor(AppV2.prototype, key));
      Object.defineProperty(AppV2.prototype, key, {
        configurable: true,
        get() {
          return key === "state" ? 0 : null;
        },
      });
    }

    try {
      const actor = makeFlaggedActor("character", {});
      const prompt = new CPRCharacterCreationPrompt({
        actor,
        id: "cpr-character-creation-prompt-a1",
      });
      const wizard = new CPRCharacterWizard({
        actor,
        id: "cpr-character-wizard-a1",
      });

      expect(wizard.state).toBe(0);
      expect(wizard.wizardState.name).toBe("Ви");
      expect(prompt.actor).toBe(actor);

      const html = await wizard._renderHTML();
      expect(html).toContain("CP77 // МАСТЕР ПЕРСОНАЖА");

      // Simulate clicking reset-all and next-step to ensure no write hits ApplicationV2#state.
      wizard.render = vi.fn(async () => wizard);
      await wizard._handleClick({
        preventDefault() {},
        target: {
          closest: () => ({
            disabled: false,
            dataset: { action: "next-step" },
          }),
        },
      });
      expect(wizard.wizardState.step).toBe(1);
      await wizard._handleClick({
        preventDefault() {},
        target: {
          closest: () => ({
            disabled: false,
            dataset: { action: "reset-all" },
          }),
        },
      });
      expect(wizard.wizardState.step).toBe(0);
      expect(wizard.state).toBe(0);
    } finally {
      for (const [key, desc] of saved.entries()) {
        if (desc) Object.defineProperty(AppV2.prototype, key, desc);
        else delete AppV2.prototype[key];
      }
    }
  });
});

describe("CPRCharacterWizard rules engine & views", () => {
  it("computes exact 2077 CEMK stats, HP, Humanity, Self-ICE DV, and 3 wallets", () => {
    const state = createDefaultWizardState("Дэвид");
    state.stats = {
      INT: 5,
      REF: 8,
      DEX: 8,
      TECH: 3,
      COOL: 6,
      WILL: 6,
      LUCK: 6,
      MOVE: 6,
      BODY: 6,
      EMP: 8,
    };
    state.sellSoul = true;
    state.cartChrome = { ci_graft: 1, cb_sigma: 1, c77_selfice: 3, cf_chem: 1 };
    state.cartArmor = { arm_laj_b: 1, arm_laj_h: 1 };
    state.cartWeapons = { w77_unity: 1 };

    const drv = computeDerived(state);
    expect(drv.effBody).toBe(12);
    expect(drv.hp).toBe(55);
    expect(drv.seriousWound).toBe(28);
    expect(drv.curHum).toBe(43);
    expect(drv.maxHum).toBe(68);
    expect(drv.effEmp).toBe(4);
    expect(drv.slots.selfIceDv).toBe(10);
    expect(drv.bodySp).toBe(11);
    expect(drv.headSp).toBe(11);
    expect(drv.soulLeft).toBe(0);
    expect(drv.fashionLeft).toBe(700);
    expect(drv.mainLeft).toBe(2550 - 2000 - 200 - 500);

    const md = buildMarkdown(state, drv);
    expect(md).toContain("Дэвид");
    expect(md).toContain("55");
    expect(md).toContain("43 / 68");
  });

  it("keeps all role and method choices and a single main navigation action", () => {
    const state = createDefaultWizardState("Скай");
    switchRole(state, "netrunner");
    const render = (hasActor) =>
      renderWizardShellHtml(state, computeDerived(state), {
        hasActor,
        isApplying: false,
      });
    const setup = render(true);
    expect(setup.match(/name="cw_role"/g)).toHaveLength(10);
    expect(setup.match(/name="cw_method"/g)).toHaveLength(3);
    expect(setup).toContain('value="netrunner" checked');
    expect(setup).toContain("role-atlas.png");
    expect(setup.match(/data-action="goto-step"/g)).toHaveLength(8);
    expect(setup.match(/data-action="next-step"/g)).toHaveLength(1);
    expect(setup).not.toContain('data-action="apply-actor"');
    state.step = 7;
    const final = render(true);
    expect(final.match(/data-action="apply-actor"/g)).toHaveLength(1);
    expect(final).toContain("Проверьте перед переносом");
    expect(render(false)).not.toContain('data-action="apply-actor"');
  });

  it("switches the edition from the year selector while keeping the role", async () => {
    const wizard = new CPRCharacterWizard();
    wizard.render = vi.fn(async () => wizard);
    switchRole(wizard.wizardState, "tech");
    for (const value of ["2045", "2077"]) {
      await wizard._handleChange({ target: { name: "cw_era", value } });
      expect(wizard.wizardState.era2077).toBe(value === "2077");
      expect(wizard.wizardState.role).toBe("tech");
      expect(await wizard._renderHTML()).toContain(`value="${value}" checked`);
    }
  });

  it("renders all 8 steps across methods with Night City artworks", () => {
    const state = createDefaultWizardState("Ви");
    switchRole(state, "netrunner");
    applyMethodRules(state, "streetrat");
    for (let s = 0; s < 8; s += 1) {
      state.step = s;
      const html = renderWizardShellHtml(state, computeDerived(state), {
        hasActor: true,
        isApplying: false,
      });
      expect(html).toContain("nc-map.jpg");
      if (s === 4) expect(html).toContain("merc-holo.jpg");
      if (s === 5) expect(html).toContain("ripper-scan.jpg");
      if (s === 7) expect(html).toContain("ПРИМЕНИТЬ К ПЕРСОНАЖУ");
    }
  });
});

describe("applyWizardToActor", () => {
  it("writes stats, skills, role, gear, and installs cyberware on a CPRActor", async () => {
    const state = createDefaultWizardState("Ви");
    state.cartWeapons = { w77_unity: 1 };
    state.cartArmor = { arm_laj_b: 1, arm_laj_h: 1 };
    state.cartChrome = { c77_selfice: 2 };

    const embeddedSkills = [
      { id: "sk1", type: "skill", name: "Handgun", system: { level: 0 } },
      { id: "sk2", type: "skill", name: "Perception", system: { level: 0 } },
    ];
    const embeddedCyberware = [];
    const embeddedArmor = [];
    const createdBatches = [];
    const updatedSkillBatches = [];
    const actorUpdates = [];
    const installedOnActor = [];
    const installedOnHost = [];

    const mockActor = {
      id: "actor-1",
      name: "Новый Бегущий",
      type: "character",
      system: { stats: { body: { value: 6 } } },
      itemTypes: {
        role: [],
        skill: embeddedSkills,
        cyberware: embeddedCyberware,
        armor: embeddedArmor,
      },
      update: vi.fn(async (upd) => {
        actorUpdates.push(upd);
      }),
      updateEmbeddedDocuments: vi.fn(async (_type, updates) => {
        updatedSkillBatches.push(updates);
      }),
      deleteEmbeddedDocuments: vi.fn(async () => {}),
      installItems: vi.fn(async (items) => {
        installedOnActor.push(...items);
        for (const cw of items) {
          cw.system.isInstalled = true;
        }
      }),
      updateTrackedArmor: vi.fn(async () => {}),
      createEmbeddedDocuments: vi.fn(async (_type, docs) => {
        createdBatches.push(docs);
        return docs.map((d, i) => {
          const created = {
            id: `item-${createdBatches.length}-${i}`,
            name: d.name,
            type: d.type,
            system: { ...d.system },
            availableInstallSlots: () => d.system?.installedItems?.slots || 0,
            installItems: async (children) => {
              installedOnHost.push(...children);
            },
          };
          if (d.type === "cyberware") embeddedCyberware.push(created);
          if (d.type === "armor") embeddedArmor.push(created);
          return created;
        });
      }),
    };

    const summary = await applyWizardToActor(mockActor, state);
    expect(summary.name).toBe("Ви");
    expect(actorUpdates[0]["flags.cyberpunk-red-core.charWizardDone"]).toBe(
      true,
    );
    expect(updatedSkillBatches.length).toBeGreaterThan(0);
    expect(installedOnActor.some((cw) => cw.name.includes("Нейропорт"))).toBe(
      true,
    );
    expect(installedOnHost.some((cw) => cw.name.includes("Интра-ЛЁД"))).toBe(
      true,
    );
    expect(mockActor.updateTrackedArmor).toHaveBeenCalledWith(
      "head",
      expect.any(String),
    );
    expect(mockActor.updateTrackedArmor).toHaveBeenCalledWith(
      "body",
      expect.any(String),
    );
  });

  it("handles 2045 starter kits, Edgerunner skill budgets, and era-toggle cart pruning cleanly", () => {
    const state = createDefaultWizardState("Морган");
    state.era2077 = false;
    state.useNeuroport2077 = false;
    state.method = "streetrat";
    state.role = "solo";
    expect(getKitCounts(state).chrome.cn_link).toBe(1);

    state.role = "netrunner";
    const netKit = getKitCounts(state);
    expect(netKit.chrome.c77_deckport).toBeUndefined();
    expect(netKit.chrome.cn_link).toBe(1);
    expect(netKit.chrome.cn_plugs).toBe(1);

    // Switching from Complete -> Edgerunner & changing roles must maintain exact 86 skill pts.
    const edg = createDefaultWizardState("Рокер");
    applyMethodRules(edg, "edgerunner");
    expect(computeDerived(edg).skillPts).toBe(86);
    switchRole(edg, "tech");
    expect(computeDerived(edg).skillPts).toBe(86);
    switchRole(edg, "rockerboy");
    expect(computeDerived(edg).skillPts).toBe(86);

    // Era toggle prunes incompatible 2077 items and avoids phantom cn_link cost.
    const pr = createDefaultWizardState("Тест");
    pr.cartWeapons = { w77_unity: 1, w_ar: 1 };
    pr.cartChrome = { c77_selfice: 1 };
    pr.era2077 = false;
    pruneIncompatibleCartItems(pr);
    expect(pr.cartWeapons.w77_unity).toBeUndefined();
    expect(pr.cartWeapons.w_ar).toBe(1);
    expect(pr.cartChrome.c77_selfice).toBeUndefined();
  });

  it("maps every wizard fashion item to real Wardrobe 2077 catalog IDs, saves/loads reusable presets, and writes exact Wardrobe 2077 presets on apply", async () => {
    // 1. Every mapped Wardrobe ID must resolve in the 1,600-item catalog
    for (const [fashionId, entry] of Object.entries(
      WIZARD_FASHION_WARDROBE_MAP,
    )) {
      for (const [slotKey, wardId] of Object.entries(entry.slots)) {
        expect(
          getWardrobeItemById(wardId),
          `Invalid Wardrobe ID ${wardId} for ${fashionId}.${slotKey}`,
        ).toBeTruthy();
      }
    }

    // 2. Clean in-memory localStorage mock for deterministic preset persistence
    const store = new Map();
    const prevStorage = globalThis.localStorage;
    globalThis.localStorage = {
      getItem: (k) => (store.has(k) ? store.get(k) : null),
      setItem: (k, v) => store.set(k, String(v)),
      removeItem: (k) => store.delete(k),
    };

    try {
      const state = createDefaultWizardState("Ви");
      state.step = 4;
      state.ui.gearTab = "fashion";
      state.cartFashion = { f_nomad_set: 1, f_mirror: 1, f_hat: 1 };
      state.fashionPreset.name = "Ночной Номад";
      state.fashionPreset.wardrobeSlotIdx = 2;
      state.fashionPreset.bodyGender = "male";
      state.fashionPreset.paletteId = "edgerunners_yellow";

      // View renders preset studio & hologram layers after choosing clothing
      const htmlBeforeSave = renderWizardShellHtml(
        state,
        computeDerived(state),
        {
          hasActor: true,
          isApplying: false,
          savedClothingPresets: [],
        },
      );
      expect(htmlBeforeSave).toContain("Сохранить именно этот пресет одежды");
      expect(htmlBeforeSave).toContain("Ночной Номад");
      expect(htmlBeforeSave).toContain('data-action="save-fashion-preset"');

      // Save preset to library (and updating same-name preset deduplicates cleanly)
      const { preset, presets } = await saveWizardClothingPreset(state);
      expect(preset).toBeTruthy();
      expect(preset.name).toBe("Ночной Номад");
      expect(preset.wardrobeSlotIdx).toBe(2);
      expect(preset.bodyGender).toBe("male");
      expect(preset.paletteId).toBe("edgerunners_yellow");
      expect(presets).toHaveLength(1);
      expect(state.fashionPreset.savedPresetId).toBe(preset.id);

      const secondSave = await saveWizardClothingPreset(state, "ночной номад");
      expect(secondSave.presets).toHaveLength(1);
      expect(readSavedWizardClothingPresets()).toHaveLength(1);

      // Load saved preset into a brand-new character wizard state
      const freshState = createDefaultWizardState("Джек");
      expect(applySavedClothingPresetToWizardState(freshState, preset)).toBe(
        true,
      );
      expect(freshState.cartFashion).toEqual({
        f_nomad_set: 1,
        f_mirror: 1,
        f_hat: 1,
      });
      expect(freshState.fashionPreset.wardrobeSlotIdx).toBe(2);
      expect(freshState.fashionPreset.bodyGender).toBe("male");
      expect(freshState.fashionPreset.paletteId).toBe("edgerunners_yellow");

      // Resolved Wardrobe outfit has head (nomad hat), face (glasses), outer/inner/legs/feet + tints
      const resolved = resolveWizardFashionToWardrobe(freshState);
      expect(resolved.slots.head).toBe("h_hat_02_basic_01");
      expect(resolved.slots.face).toBe("f_corporate_01_set_glasses");
      expect(resolved.slots.outerTorso).toBe("o_jacket_01_basic_02");
      expect(resolved.tints.outerTorso).toBe("#EBD418");
      expect(resolved.preview.layers.length).toBeGreaterThanOrEqual(5);

      // Apply to actor writes atomic ==wardrobe2077 flag with named preset & unlocked IDs
      const actorUpdates = [];
      const createdClothing = [];
      const mockActor = {
        id: "actor-wardrobe-1",
        name: "Новый",
        type: "character",
        system: { stats: { body: { value: 6 } } },
        flags: {
          "cyberpunk-red-core": {
            wardrobe2077: {
              presets: [
                {
                  name: "Старый образ",
                  slots: { head: "h_cap_01_old_03" },
                  tints: {},
                },
              ],
              unlockedIds: ["h_cap_01_old_03"],
            },
          },
        },
        itemTypes: { role: [], skill: [], cyberware: [], armor: [] },
        update: vi.fn(async (upd) => actorUpdates.push(upd)),
        updateEmbeddedDocuments: vi.fn(async () => {}),
        deleteEmbeddedDocuments: vi.fn(async () => {}),
        installItems: vi.fn(async () => {}),
        updateTrackedArmor: vi.fn(async () => {}),
        createEmbeddedDocuments: vi.fn(async (_t, docs) => {
          for (const d of docs) {
            if (d.type === "clothing") createdClothing.push(d);
          }
          return docs.map((d, i) => ({
            id: `it-${i}`,
            name: d.name,
            type: d.type,
            system: { ...d.system },
            availableInstallSlots: () => 0,
          }));
        }),
      };

      const summary = await applyWizardToActor(mockActor, freshState);
      expect(summary.fashionPresetName).toBe("Ночной Номад");
      expect(summary.fashionPresetSlot).toBe(2);

      const lastUpdate = actorUpdates[actorUpdates.length - 1];
      const wb = lastUpdate["flags.cyberpunk-red-core.==wardrobe2077"];
      expect(wb).toBeTruthy();
      expect(lastUpdate["flags.cyberpunk-red-core.ripperdocBodyVariant"]).toBe(
        "male",
      );
      expect(wb.presets[0].name).toBe("Старый образ");
      expect(wb.presets[2].name).toBe("Ночной Номад");
      expect(wb.presets[2].slots.outerTorso).toBe("o_jacket_01_basic_02");
      expect(wb.presets[2].tints.outerTorso).toBe("#EBD418");
      expect(wb.unlockedIds).toContain("o_jacket_01_basic_02");
      expect(wb.unlockedIds).toContain("h_cap_01_old_03");
      expect(
        createdClothing.some((c) => c.system.style === "nomadLeathers"),
      ).toBe(true);

      // Disabling saveToWardrobe skips Wardrobe flag generation cleanly
      freshState.fashionPreset.saveToWardrobe = false;
      expect(
        buildActorWardrobeUpdateFromWizard(mockActor, freshState),
      ).toBeNull();

      // IME-safe Enter handling on preset input
      const wizard = new CPRCharacterWizard({
        actor: makeFlaggedActor("character", {}),
      });
      wizard.wizardState.cartFashion = { f_gen_set: 1 };
      wizard.wizardState.fashionPreset.name = "IME Тест";
      wizard.render = vi.fn(async () => wizard);
      const saveSpy = vi.spyOn(wizard, "_saveCurrentFashionPreset");
      await wizard._handleKeydown({
        target: { id: "cw-fashion-preset-name" },
        key: "Enter",
        isComposing: true,
        keyCode: 229,
        preventDefault() {},
      });
      expect(saveSpy).not.toHaveBeenCalled();
      await wizard._handleKeydown({
        target: { id: "cw-fashion-preset-name" },
        key: "Enter",
        isComposing: false,
        keyCode: 13,
        preventDefault() {},
      });
      expect(saveSpy).toHaveBeenCalledTimes(1);

      // Delete saved preset removes it from storage
      await deleteWizardClothingPreset(preset.id, state);
      expect(
        readSavedWizardClothingPresets().some((p) => p.id === preset.id),
      ).toBe(false);
    } finally {
      globalThis.localStorage = prevStorage;
    }
  });
});
