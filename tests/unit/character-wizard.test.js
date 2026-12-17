import { describe, expect, it, vi } from "vitest";
import { shouldPromptCharacterWizard } from "../../src/modules/hooks/actor/open-character-wizard.js";
import CPRCharacterCreationPrompt from "../../src/modules/apps/wizard/cpr-character-creation-prompt.js";
import {
  applyMethodRules,
  buildMarkdown,
  computeDerived,
  createDefaultWizardState,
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
    expect(mockActor.updateTrackedArmor).toHaveBeenCalledTimes(1);
  });
});
