import { describe, it, expect, beforeEach } from "vitest";
import CPR from "../../src/modules/system/config.js";
import CPRMod from "../../src/modules/rolls/cpr-modifiers.js";
import TextUtils from "../../src/modules/utils/TextUtils.js";
import SystemUtils from "../../src/modules/utils/cpr-systemUtils.js";
import { formulaHasRedAndDmg } from "../../src/modules/rolls/red-dmg-guard.js";
import { wouldCreateInstallCycle } from "../../src/modules/item/mixins/container/container-utils.js";

describe("Audit & v14 Refactor Regression Guards", () => {
  beforeEach(() => {
    globalThis.game = {
      system: { id: "cyberpunk-red-core" },
      i18n: { localize: (key) => key },
      items: new Map(),
      actors: { tokens: {}, get: () => null },
    };
    globalThis.CONFIG = {
      Item: {
        dataModels: {
          weapon: { mixins: ["container", "installable", "loadable", "attackable"] },
          cyberware: { mixins: ["container", "installable"] },
          itemUpgrade: { mixins: ["installable"] },
        },
      },
      Actor: { dataModels: {} },
    };
  });

  it("fixes the Streetwise active effect key casing in config", () => {
    expect(CPR.activeEffectKeys.skill["bonuses.streetwise"]).toBe(
      "CPR.global.itemType.skill.streetwise",
    );
    expect(CPR.activeEffectKeys.skill["bonuses.streetWise"]).toBeUndefined();
  });

  it("ignores dice flavor text in red/dmg mutual-exclusion guard", () => {
    expect(formulaHasRedAndDmg("1d10red[dmg]")).toBe(false);
    expect(formulaHasRedAndDmg("3d6dmg[red laser]")).toBe(false);
    expect(formulaHasRedAndDmg("1d10red + 2d6dmg")).toBe(true);
  });

  it("handles Foundry v14 subtract mode and isSuppressed in CPRMod", () => {
    const effect = {
      name: "Penalty Effect",
      disabled: false,
      isSuppressed: false,
      parent: { name: "Test Gear" },
      flags: {
        "cyberpunk-red-core": {
          changes: {
            cats: { 0: "skill" },
            situational: { 0: { isSituational: false, onByDefault: false } },
          },
        },
      },
      system: {
        changes: [
          { key: "bonuses.handgun", type: "subtract", value: "3" },
        ],
      },
    };
    const mods = CPRMod.getAllModifiers([effect]);
    expect(mods).toHaveLength(1);
    expect(mods[0].changeType).toBe("subtract");
    expect(mods[0].changeMode).toBe("subtract");
    expect(mods[0].value).toBe(3);

    const suppressedEffect = { ...effect, isSuppressed: true };
    expect(CPRMod.getAllModifiers([suppressedEffect])).toHaveLength(0);
    expect(CPRMod.getAllModifiers([suppressedEffect], true)).toHaveLength(1);
  });

  it("strips HTML safely without DOM script execution in TextUtils", () => {
    const cleaned = TextUtils.stripHTML(
      '<p>Hello <b>Night City</b></p><img src="x" onerror="throw 1">',
    );
    expect(cleaned).toBe("Hello Night City");
    expect(TextUtils.stripHTML("")).toBe("");
    expect(TextUtils.stripHTML(null)).toBe("");
  });

  it("validates numbers strictly in SystemUtils.isNumeric", () => {
    expect(SystemUtils.isNumeric(42)).toBe(true);
    expect(SystemUtils.isNumeric(" -12.5 ")).toBe(true);
    expect(SystemUtils.isNumeric(NaN)).toBe(false);
    expect(SystemUtils.isNumeric(Infinity)).toBe(false);
    expect(SystemUtils.isNumeric("")).toBe(false);
    expect(SystemUtils.isNumeric("   ")).toBe(false);
    expect(SystemUtils.isNumeric(true)).toBe(false);
    expect(SystemUtils.isNumeric(null)).toBe(false);
  });

  it("sorts items in O(n log n) without mutating the source array", () => {
    const original = [
      { name: "Zeta" },
      { name: "Alpha" },
      { name: "Mid" },
    ];
    const sorted = SystemUtils.SortItemListByName(original);
    expect(sorted.map((i) => i.name)).toEqual(["Alpha", "Mid", "Zeta"]);
    expect(original.map((i) => i.name)).toEqual(["Zeta", "Alpha", "Mid"]);
  });

  it("detects self-install and multi-hop install cycles", () => {
    const itemA = {
      id: "A",
      documentName: "Item",
      type: "cyberware",
      isEmbedded: false,
      system: { installedItems: { list: ["B"] } },
    };
    const itemB = {
      id: "B",
      documentName: "Item",
      type: "cyberware",
      isEmbedded: false,
      system: { installedItems: { list: [] } },
    };
    const itemC = {
      id: "C",
      documentName: "Item",
      type: "itemUpgrade",
      isEmbedded: false,
      system: {},
    };
    globalThis.game.items.set("A", itemA);
    globalThis.game.items.set("B", itemB);
    globalThis.game.items.set("C", itemC);

    // Self-install blocked
    expect(wouldCreateInstallCycle(itemA, itemA)).toBe(true);
    // Installing ancestor A into its descendant B blocked
    expect(wouldCreateInstallCycle(itemB, itemA)).toBe(true);
    // Valid install C into B allowed
    expect(wouldCreateInstallCycle(itemB, itemC)).toBe(false);
  });
});
