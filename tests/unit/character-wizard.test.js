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
});
