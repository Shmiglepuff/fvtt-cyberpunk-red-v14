import { describe, it, expect, beforeEach, vi } from "vitest";
import CPR from "../../src/modules/system/config.js";
import CPRMod from "../../src/modules/rolls/cpr-modifiers.js";
import TextUtils from "../../src/modules/utils/TextUtils.js";
import SystemUtils from "../../src/modules/utils/cpr-systemUtils.js";
import { formulaHasRedAndDmg } from "../../src/modules/rolls/red-dmg-guard.js";
import {
  ContainerUtils,
  wouldCreateInstallCycle,
} from "../../src/modules/item/mixins/container/container-utils.js";
import getEMPableItems from "../../src/modules/api/actor/empable-items.js";
import UpdateMedtechRole from "../../src/modules/system/migrate/scripts/038-update-medtech-role.js";
import SplitPacks from "../../src/modules/system/migrate/scripts/039-split-packs.js";
import { relinkDlcString } from "../../src/modules/system/migrate/scripts/046-relink-dlc-content.js";
import { classifyMigration } from "../../src/modules/system/migrate/data-model-version.js";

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
          weapon: {
            mixins: ["container", "installable", "loadable", "attackable"],
          },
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

  it("handles Foundry v14 subtract mode, isSuppressed, and unique per-change IDs in CPRMod", () => {
    const effect = {
      id: "eff1",
      name: "Penalty Effect",
      disabled: false,
      isSuppressed: false,
      parent: { name: "Test Gear" },
      flags: {
        "cyberpunk-red-core": {
          changes: {
            cats: { 0: "skill", 1: "skill" },
            situational: {
              0: { isSituational: false, onByDefault: false },
              1: { isSituational: true, onByDefault: false },
            },
          },
        },
      },
      system: {
        changes: [
          { key: "bonuses.handgun", type: "subtract", value: "3" },
          { key: "bonuses.handgun", type: "add", value: "1" },
        ],
      },
    };
    const mods = CPRMod.getAllModifiers([effect]);
    expect(mods).toHaveLength(2);
    expect(mods[0].changeType).toBe("subtract");
    expect(mods[0].changeMode).toBe("subtract");
    expect(mods[0].value).toBe(3);
    expect(mods[0].id).not.toBe(mods[1].id);

    const suppressedEffect = { ...effect, isSuppressed: true };
    expect(CPRMod.getAllModifiers([suppressedEffect])).toHaveLength(0);
    expect(CPRMod.getAllModifiers([suppressedEffect], true)).toHaveLength(2);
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
    const original = [{ name: "Zeta" }, { name: "Alpha" }, { name: "Mid" }];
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

    expect(wouldCreateInstallCycle(itemA, itemA)).toBe(true);
    expect(wouldCreateInstallCycle(itemB, itemA)).toBe(true);
    expect(wouldCreateInstallCycle(itemB, itemC)).toBe(false);
  });

  it("sets cprInstallTree flag safely even when containerObj.flags is undefined", () => {
    const prevSet = globalThis.foundry.utils.setProperty;
    globalThis.foundry.utils.setProperty = (obj, keyPath, value) => {
      const parts = keyPath.split(".");
      let cur = obj;
      for (let i = 0; i < parts.length - 1; i += 1) {
        if (!cur[parts[i]] || typeof cur[parts[i]] !== "object") {
          cur[parts[i]] = {};
        }
        cur = cur[parts[i]];
      }
      cur[parts[parts.length - 1]] = value;
      return true;
    };
    try {
      const obj = { name: "Rifle", system: {} };
      ContainerUtils.setInstallTreeFlag(obj, [{ name: "Scope" }]);
      expect(ContainerUtils.getInstallTreeFlag(obj)).toEqual([
        { name: "Scope" },
      ]);
    } finally {
      globalThis.foundry.utils.setProperty = prevSet;
    }
  });

  it("detects EMPable installed electronic upgrades and honors ancestor hardening", () => {
    const arm = {
      id: "arm",
      _id: "arm",
      name: "Cyberarm",
      system: {
        isElectronic: true,
        isInstalledInActor: true,
        providesHardening: false,
        installedItems: { list: ["upg1", "shielding"] },
      },
    };
    const upg = {
      id: "upg1",
      _id: "upg1",
      name: "Smartlink Chip",
      system: {
        isElectronic: true,
        providesHardening: false,
        installedItems: { list: [] },
      },
    };
    const shielding = {
      id: "shielding",
      _id: "shielding",
      name: "Hardened Shielding",
      system: {
        isElectronic: false,
        providesHardening: true,
        installedItems: { list: [] },
      },
    };
    const vulnerableDeck = {
      id: "deck",
      _id: "deck",
      name: "Unshielded Deck",
      system: {
        isElectronic: true,
        equipped: "equipped",
        providesHardening: false,
        installedItems: { list: ["mod1"] },
      },
    };
    const installedMod = {
      id: "mod1",
      _id: "mod1",
      name: "Deck Booster",
      system: {
        isElectronic: true,
        providesHardening: false,
        installedItems: { list: [] },
      },
    };

    const items = [arm, upg, shielding, vulnerableDeck, installedMod];
    items.get = (id) => items.find((i) => i.id === id);
    const actor = {
      system: { installedItems: { list: ["arm"] } },
      items,
    };

    const empable = getEMPableItems(actor);
    // arm + upg1 are protected by sibling/child Hardened Shielding; deck + installedMod are vulnerable
    expect(empable).toEqual(["Unshielded Deck", "Deck Booster"]);
  });

  it("migrates Medtech role idempotently with integer Surgery rank and preserves custom abilities", async () => {
    const script = new UpdateMedtechRole();
    const doc = {
      name: "Медтех",
      type: "role",
      flags: { babele: { originalName: "Medtech" } },
      system: {
        abilities: [
          { name: "Medical Tech", rank: 2 },
          { name: "Surgery", rank: 3 },
          { name: "Custom Homebrew Ability", rank: 4 },
        ],
      },
    };

    await script.updateItem(doc);
    const surgery = doc.system.abilities.find((a) => a.name === "Surgery");
    const surgerySkill = doc.system.abilities.find(
      (a) => a.name === "Surgery Skill",
    );
    const custom = doc.system.abilities.find(
      (a) => a.name === "Custom Homebrew Ability",
    );
    expect(surgery.rank).toBe(1); // Math.floor(3 / 2), never 1.5
    expect(surgerySkill.multiplier).toBe(0.25);
    expect(custom).toBeDefined();

    // Running a second time must be a complete no-op.
    const snapshot = structuredClone(doc.system.abilities);
    await script.updateItem(doc);
    expect(doc.system.abilities).toEqual(snapshot);
  });

  it("updates Foundry v14 TableResult.documentUuid in 039-split-packs", async () => {
    const script = new SplitPacks();
    const update = vi.fn();
    const table = {
      results: [
        {
          documentUuid:
            "Compendium.cyberpunk-red-core.old_pack.Item.wIMBD44ZU3iJ6jNI",
          img: "systems/cyberpunk-red-core/icons/compendium/black-chrome/arasaka-fire.svg",
          update,
        },
      ],
    };

    await script._updateTableResult(table);
    expect(update).toHaveBeenCalledExactlyOnceWith({
      documentUuid:
        "Compendium.cyberpunk-red-core.black-chrome_ammo.Item.wIMBD44ZU3iJ6jNI",
      img: "systems/cyberpunk-red-core/icons/black-chrome/ammo/arasaka-fire.svg",
    });
  });

  it("relinks DLC icon paths in single-pass regex in 046-relink-dlc-content", () => {
    const html =
      '<img src="systems/cyberpunk-red-core/icons/compendium/black-chrome/arasaka-fire.svg">' +
      " @UUID[Compendium.cyberpunk-red-core.core_weapons-branded.Item.abc]";
    const out = relinkDlcString(html);
    expect(out).toContain(
      "systems/cyberpunk-red-core/icons/black-chrome/ammo/arasaka-fire.svg",
    );
    expect(out).toContain("cyberpunk-red-core.dlc_weapons");
  });

  it("detects lost-stamp worlds with scenes or world packs as needing migration", () => {
    expect(
      classifyMigration({
        version: null,
        actorCount: 0,
        itemCount: 0,
        sceneCount: 1,
        worldPackCount: 0,
        latestVersion: 50,
        minimumVersion: 34,
        assumedFloorVersion: 38,
      }),
    ).toEqual({ action: "assume-floor", fromVersion: 38 });

    expect(
      classifyMigration({
        version: null,
        actorCount: 0,
        itemCount: 0,
        sceneCount: 0,
        worldPackCount: 2,
        latestVersion: 50,
        minimumVersion: 34,
        assumedFloorVersion: 38,
      }),
    ).toEqual({ action: "assume-floor", fromVersion: 38 });
  });
});
