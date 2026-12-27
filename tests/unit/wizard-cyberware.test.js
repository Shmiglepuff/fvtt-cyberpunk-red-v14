import { describe, it, expect } from "vitest";
import { indexCyberware } from "../../scripts/index-wizard-cyberware.mjs";
import { cyberwareIndex } from "../../src/modules/apps/wizard/cyberware-index.js";
import {
  CATALOG,
  STEPS,
} from "../../src/modules/apps/wizard/character-wizard-data.js";
import {
  createDefaultWizardState,
  computeDerived,
  pruneIncompatibleCartItems,
} from "../../src/modules/apps/wizard/character-wizard-engine.js";
import { renderWizardShellHtml } from "../../src/modules/apps/wizard/character-wizard-views.js";
import {
  matchesChrome,
  resolveChromeDocument,
} from "../../src/modules/apps/wizard/wizard-cyberware.js";

const items = CATALOG.cyberware;
const make = (era2077 = true) => ({
  ...createDefaultWizardState("Ви"),
  era2077,
  useNeuroport2077: era2077,
  step: STEPS.findIndex((s) => s.id === "chrome"),
});
const get = (name) => items.find((it) => it.en === name);
const errors = (d) =>
  d.validations
    .filter((x) => x.level === "error")
    .map((x) => x.msg)
    .join(" ");
const view = (s) =>
  renderWizardShellHtml(s, computeDerived(s), {
    isApplying: false,
    hasActor: false,
  });
describe("Character wizard compendium implants", () => {
  it("tracks all non-placeholder compendium cyberware, including arm and leg variants", () => {
    expect(indexCyberware()).toEqual(cyberwareIndex);
    expect(items).toHaveLength(232);
    expect(new Set(items.map((x) => x.id)).size).toBe(items.length);
    for (const [pack, docId, en, , type, cost, hl] of cyberwareIndex) {
      expect(items.find((it) => it.docId === docId)).toMatchObject({
        pack,
        docId,
        en,
        type,
        cost,
        hl,
      });
    }
    expect(get("Reinforced Cyberarm Upgrade").req).toBe("cyberarm");
    expect(get("Reinforced Cyberleg Upgrade").req).toBe("cyberleg");
    expect(items.filter((x) => x.pack === "cp2077_cyberware")).toHaveLength(14);
    expect(items.every((it) => /[А-ЯЁа-яё]/.test(it.name))).toBe(true);
  });
  it("shows all eligible items in a tab and keeps the free neuroport separate", () => {
    for (const era of [false, true]) {
      const s = make(era),
        ids = new Set();
      for (const tab of [
        "fashion",
        "neural",
        "sense",
        "body",
        "limbs",
        ...(era ? ["2077"] : []),
      ]) {
        s.ui.chromeTab = tab;
        const html = view(s);
        for (const match of html.matchAll(
          /data-action="cart-inc" data-cart="cartChrome" data-id="([^"]+)"/g,
        ))
          ids.add(match[1]);
        expect(html.includes("cw-neuroport-2077")).toBe(era);
      }
      expect(ids.size).toBe(era ? 227 : 218);
      expect(ids.has("c77_neuroport")).toBe(false);
      expect(ids.has("c77_apogee")).toBe(era);
    }
  });
  it("searches across sources, filters selections and cleans era-specific purchases", () => {
    const s = make();
    for (const term of ["фалькон", "фэлкон", "Falcon", "militech сандевистан"])
      expect(matchesChrome(get("Militech Falcon Sandevistan"), term)).toBe(
        true,
      );
    expect(matchesChrome(get("Discount Cyberaudio Suite"), "черный хром")).toBe(
      true,
    );
    s.cartChrome = { c77_falcon: 1, co_eye: 1 };
    s.ui.chromeTab = "selected";
    expect(view(s)).toContain("c77_falcon");
    expect(view(s)).not.toContain("c77_synaptic");
    s.era2077 = false;
    pruneIncompatibleCartItems(s);
    expect(s.cartChrome).toEqual({ co_eye: 1 });
  });
  it("uses the chosen model capacity, actual cost, HL and initiative conflicts", () => {
    const s = make();
    s.cartChrome = {
      c77_kiroshi: 1,
      c77_falcon: 1,
      c77_smartlink: 1,
      co_target: 1,
    };
    const d = computeDerived(s);
    expect(d.slots).toMatchObject({
      eyeCount: 1,
      eyeSlotsUsed: 1,
      eyeSlotsMax: 3,
      neuralUsed: 1,
      armSlotsUsed: 0,
    });
    expect(d.mainLeft).toBe(s.cashBudget - 2100);
    expect(d.totalHL).toBe(27);
    s.cartChrome.c77_apogee = 1;
    expect(errors(computeDerived(s))).toContain("нейроускоритель");
    s.cartChrome = { [get("Discount Cyberaudio Suite").id]: 1, ca_amp: 2 };
    expect(computeDerived(s).slots.audioSlotsMax).toBe(1);
    expect(errors(computeDerived(s))).toContain("Кибераудио");
    s.cartChrome = { [get("Romanova Cyberlegs").id]: 1 };
    expect(computeDerived(s).slots.legCount).toBe(2);
    expect(computeDerived(s).totalHL).toBe(14);
  });
  it("uses immutable document ids across translations and refuses a missing or wrong model", async () => {
    const item = get("Kiroshi Optics Mk.3");
    const before = game.packs;
    const doc = {
      name: "Переименованная оптика",
      type: "cyberware",
      id: item.docId,
    };
    try {
      game.packs = new Map([
        [
          "test." + item.pack,
          { getDocument: async (id) => (id === doc.id ? doc : null) },
        ],
      ]);
      expect(await resolveChromeDocument(item, "test")).toBe(doc);
      await expect(
        resolveChromeDocument({ ...item, docId: "gone" }, "test"),
      ).rejects.toThrow("Кироси");
    } finally {
      game.packs = before;
    }
  });
});
