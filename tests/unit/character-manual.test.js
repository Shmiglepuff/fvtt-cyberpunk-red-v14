import { describe, expect, it } from "vitest";
import { manualChanges } from "../../src/modules/actor/sheet/blocks/character/character-manual.js";
import { additionalPurchases } from "../../src/modules/apps/wizard/character-wizard-apply.js";
import {
  computeDerived,
  createDefaultWizardState,
  applyMethodRules,
} from "../../src/modules/apps/wizard/character-wizard-engine.js";
import { renderWizardShellHtml } from "../../src/modules/apps/wizard/character-wizard-views.js";
import { localizeIndex } from "../../src/modules/system/russian-packs.js";
import { packs, labels } from "../../src/modules/system/russian-pack-data.js";
import manifest from "../../src/system.json";
import en from "../../src/lang/en.json";
import ru from "../../src/lang/ru.json";

describe("character editing", () => {
  it("updates only changed base stats and embedded ranks, including zero", () => {
    const value = (path, n, item) => ({
      path,
      initial: "6",
      input: {
        type: "number",
        value: String(n),
        valueAsNumber: n,
        checkValidity: () => true,
      },
      item,
    });
    expect(
      manualChanges([
        value("system.stats.body.value", 13),
        value("system.stats.int.value", 6),
        value("system.wealth.value", 0),
        value("system.rank", 8, { id: "r" }),
      ]),
    ).toEqual({
      update: { "system.stats.body.value": 13, "system.wealth.value": 0 },
      items: [{ _id: "r", "system.rank": 8 }],
    });
  });
  it("does not grant the same items again", () => {
    expect(
      additionalPurchases(
        { gun: 1, ammo: 4, kit: 1 },
        { gun: 1, ammo: 2, kit: 3 },
      ),
    ).toEqual([
      ["gun", 0],
      ["ammo", 2],
      ["kit", 0],
    ]);
  });
  it("uses custom budgets, including zero, across steps and creation methods", () => {
    const state = Object.assign(createDefaultWizardState("Ви"), {
      statBudget: 95,
      skillBudget: 120,
      cashBudget: 7300,
      kitBudget: 0,
      fashionBudget: 0,
      sellSoul: true,
      soulBudget: 490,
    });
    const drv = computeDerived(state);
    expect(drv).toMatchObject({
      mainPool: 7300,
      fashionPool: 0,
      soulPool: 490,
    });
    expect(drv.validations.some((v) => v.msg.includes("из 120"))).toBe(true);
    for (const step of [0, 2, 3, 4, 5, 7]) {
      state.step = step;
      const html = renderWizardShellHtml(state, drv, {
        hasActor: true,
        isApplying: false,
      });
      expect(html).toContain("/ 120");
      expect(html).not.toContain("/ 86");
    }
    applyMethodRules(state, "edgerunner");
    expect(computeDerived(state).mainPool).toBe(0);
    applyMethodRules(state, "complete");
    expect(computeDerived(state).mainPool).toBe(7300);
  });
});
describe("Russian system data", () => {
  it("covers every locale key, keeping substitution fields", () => {
    const vars = (s) => (s.match(/\{[\w.]+\}/g) ?? []).sort();
    expect(
      Object.keys(en).filter(
        (k) => !ru[k] || String(vars(en[k])) !== String(vars(ru[k])),
      ),
    ).toEqual([]);
  });
  it("covers every shipped pack without changing its ID or the lookup name", () => {
    for (const { name } of manifest.packs) {
      expect(labels[name]).toMatch(/[а-яё]/i);
      const entries = Object.entries(packs[name]);
      expect(entries.length).toBeGreaterThan(0);
      for (const [id, row] of entries) {
        const entry = { _id: id, name: row.original };
        localizeIndex(entry, packs[name]);
        localizeIndex(entry, packs[name]);
        expect(entry.name).toMatch(/[а-яё]/i);
        expect(entry.flags.babele.originalName).toBe(row.original);
        expect(entry._id).toBe(id);
      }
    }
  });
});

it("allows a zero movement override and restores automatic calculation when cleared", async () => {
  const { calculateDerivedStats } =
    await import("../../src/modules/actor/blocks/actor-derived-stats.js");
  const manualDerived = { walk: 0, run: 9, seriouslyWounded: 8 };
  const derivedStats = {
    walk: {},
    run: {},
    deathSave: { penalty: 0 },
    hp: { value: 12, max: 40 },
    humanity: { value: 30, max: 60 },
  };
  const actor = {
    type: "character",
    flags: { "cyberpunk-red-core": { manualDerived } },
    system: { stats: { move: { value: 5 } }, derivedStats },
    itemTypes: {},
  };
  calculateDerivedStats(actor);
  expect(derivedStats).toMatchObject({
    walk: { value: 0 },
    run: { value: 9 },
    seriouslyWounded: 8,
    currentWoundState: "lightlyWounded",
  });
  manualDerived.walk = null;
  manualDerived.seriouslyWounded = null;
  calculateDerivedStats(actor);
  expect(derivedStats).toMatchObject({
    walk: { value: 10 },
    run: { value: 9 },
    seriouslyWounded: 20,
    currentWoundState: "seriouslyWounded",
  });
});
