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
import { applyRedModifier } from "../../src/modules/rolls/die/die-red-modifier.js";
import { FormatSourceDisplay } from "../../src/modules/utils/system/i18n-text-utils.js";
import { canStackOnto } from "../../src/modules/actor/blocks/actor-stacking.js";
import Effects from "../../src/modules/item/mixins/cpr-effects.js";
import {
  appendDieModifierToFormula,
  extractDieDenomination,
  stripRedModifiersFromDice,
} from "../../src/modules/rolls/roll-formula-utils.js";
import { normalizeRollDialogFormData } from "../../src/modules/dialog/roll-dialog-form.js";
import { collectRoleMods } from "../../src/modules/item/types/role/role-modifiers.js";
import {
  getEffectiveArmorMax,
  getTrackedArmorMetrics,
} from "../../src/modules/actor/blocks/actor-armor-queries.js";
import { reconcilePurchasedLines } from "../../src/modules/apps/browser/cart/cart-validation.js";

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

  it("updates Foundry v14 TableResult.documentUuid in batched 039-split-packs", async () => {
    const script = new SplitPacks();
    const updateEmbeddedDocuments = vi.fn();
    const table = {
      results: [
        {
          id: "res1",
          documentUuid:
            "Compendium.cyberpunk-red-core.old_pack.Item.wIMBD44ZU3iJ6jNI",
          img: "systems/cyberpunk-red-core/icons/compendium/black-chrome/arasaka-fire.svg",
        },
      ],
      updateEmbeddedDocuments,
    };

    await script._updateTableResult(table);
    expect(updateEmbeddedDocuments).toHaveBeenCalledExactlyOnceWith(
      "TableResult",
      [
        {
          _id: "res1",
          documentUuid:
            "Compendium.cyberpunk-red-core.black-chrome_ammo.Item.wIMBD44ZU3iJ6jNI",
          img: "systems/cyberpunk-red-core/icons/black-chrome/ammo/arasaka_fire.svg",
        },
      ],
      { noHook: true },
    );
  });

  it("relinks DLC icon paths (including post-040 SVG targets) in 046-relink-dlc-content", () => {
    const html =
      '<img src="systems/cyberpunk-red-core/icons/compendium/black-chrome/arasaka-fire.svg">' +
      '<img src="systems/cyberpunk-red-core/icons/compendium/ammo/pistolheavy_armorpiercing.png">' +
      " @UUID[Compendium.cyberpunk-red-core.core_weapons-branded.Item.abc]";
    const out = relinkDlcString(html);
    expect(out).toContain(
      "systems/cyberpunk-red-core/icons/black-chrome/ammo/arasaka_fire.svg",
    );
    expect(out).toContain(
      "systems/cyberpunk-red-core/icons/compendium/ammo/pistolheavy_armorpiercing.svg",
    );
    expect(out).toContain("cyberpunk-red-core.dlc_weapons");
  });

  it("discards orphaned cprBonus dice in CPRDie#reroll when the parent die is rerolled", async () => {
    const prevDice = globalThis.foundry.dice;
    class FakeDie {
      static MODIFIERS = {};

      constructor(termData = {}) {
        this.faces = termData.faces ?? 10;
        this.modifiers = termData.modifiers ?? [];
        this.results = termData.results ?? [];
      }

      async reroll() {
        // Simulate rerolling the active natural-1 parent die (index 0)
        this.results[0].active = false;
        this.results[0].rerolled = true;
        this.results.push({ result: 6, active: true });
      }
    }
    globalThis.foundry.dice = { terms: { Die: FakeDie } };
    try {
      const { default: CPRDie } = await import(
        "../../src/modules/rolls/cpr-die-extended.js"
      );
      const die = new CPRDie({
        faces: 10,
        modifiers: ["red"],
        results: [
          { result: 1, active: true, cprProcessed: true },
          {
            result: 8,
            count: -8,
            active: true,
            cprBonus: true,
            cprFailure: true,
            cprParentIndex: 0,
          },
        ],
      });
      await die.reroll("r1");
      expect(die.results[0].active).toBe(false);
      // Child penalty die linked to rerolled parent must stay inactive & discarded
      expect(die.results[1].active).toBe(false);
      expect(die.results[1].discarded).toBe(true);
      expect(die.results[2].active).toBe(true);
    } finally {
      globalThis.foundry.dice = prevDice;
    }
  });

  it("preserves singleShotFormula across setAutofire/unsetAutofire and clamps autofireMultiplier", async () => {
    const prevDice = globalThis.foundry.dice;
    class FakeRoll {
      constructor(formula, data = {}, options = {}) {
        this._formula = formula;
        this.data = data;
        this.options = options;
        this.terms = FakeRoll.parse(formula);
        this._evaluated = false;
      }

      get formula() {
        return this._formula;
      }

      static replaceFormulaData(formula) {
        return formula;
      }

      static parse(formula) {
        return [{ formula }];
      }

      static getFormula(terms) {
        return terms.map((t) => t.formula).join("");
      }
    }
    globalThis.foundry.dice = { Roll: FakeRoll };
    globalThis.game.settings = { get: () => false };
    globalThis.game.user = { targets: [] };
    globalThis.canvas = { tokens: { controlled: [] } };
    try {
      const { CPRDamageRoll } = await import(
        "../../src/modules/rolls/types/cpr-damage-roll.js"
      );
      const roll = CPRDamageRoll.create("Assault Rifle", "5d6", "assaultRifle");
      expect(roll.singleShotFormula).toBe("5d6");
      expect(roll.baseDamageFormula).toBe("5d6");

      roll.setAutofire();
      expect(roll.isAutofire).toBe(true);
      expect(roll.baseDamageFormula).toBe("2d6");
      expect(roll.singleShotFormula).toBe("5d6");

      roll.configureAutofire(99, 4);
      roll.initialRoll = 7;
      expect(roll._computeBase()).toBe(28); // 7 * clamped(99 -> 4)
      expect(roll.autofireMultiplier).toBe(4);

      roll.unsetAutofire();
      expect(roll.isAutofire).toBe(false);
      expect(roll.baseDamageFormula).toBe("5d6");
      expect(roll.formula).toBe("5d6dmg");
    } finally {
      globalThis.foundry.dice = prevDice;
    }
  });

  it("defines lifepath.languages in template.json and localizes non-English skills in DerivedStatsSchema#isHardened", async () => {
    const fs = await import("node:fs");
    const templateJson = JSON.parse(
      fs.readFileSync(
        new URL("../../src/template.json", import.meta.url),
        "utf8",
      ),
    );
    expect(templateJson.Actor.htmlFields).toContain("lifepath.languages");

    const prevAbstract = globalThis.foundry.abstract;
    globalThis.foundry.abstract = {
      TypeDataModel: class {},
      DataModel: class {
        // eslint-disable-next-line class-methods-use-this
        validate() {}
      },
    };
    globalThis.game.i18n = {
      localize: (key) =>
        key === "CPR.global.itemType.skill.handgun" ? "Пистолеты" : key,
      format: (key, data = {}) =>
        `${key}:${JSON.stringify(data)}`,
    };
    try {
      const { default: DerivedStatsSchema } = await import(
        "../../src/modules/datamodels/actor/components/derivedStats-schema.js"
      );
      const schema = Object.create(DerivedStatsSchema.prototype);
      const handgunSkill = {
        type: "skill",
        name: "Handgun",
        system: { skillType: "generic", category: "rangedweaponSkills" },
      };
      const actor = {
        items: [handgunSkill],
        itemTypes: { skill: [handgunSkill], weapon: [], role: [] },
        system: {
          stats: {
            ref: { value: 6 },
            will: { value: 5 },
            body: { value: 5 },
            dex: { value: 5 },
            move: { value: 5 },
          },
          skills: {
            evasion: { level: 2, stat: 5, mods: 0 },
            handgun: { level: 9, stat: 6, mods: 0 },
          },
          weapons: { available: [] },
        },
      };
      schema.parent = { parent: actor };
      const hardened = schema.isHardened;
      expect(hardened.value).toBe(true);
      expect(hardened.reasons.some((r) => r.includes("Пистолеты"))).toBe(true);
    } finally {
      globalThis.foundry.abstract = prevAbstract;
    }
  });

  it("suppresses natural-1 implosion in applyRedModifier when cprIgnoreCritFail is set (Solo Fumble Recovery)", async () => {
    const makeDie = (ignoreCritFail) => {
      const rollSpy = vi.fn(async () => {
        const extra = { result: 7, active: true };
        die.results.push(extra);
        return extra;
      });
      const die = {
        faces: 10,
        options: { cprIgnoreCritFail: ignoreCritFail },
        results: [{ result: 1, active: true }],
        roll: rollSpy,
      };
      return die;
    };

    const normalDie = makeDie(false);
    await applyRedModifier(normalDie, "red");
    expect(normalDie.roll).toHaveBeenCalledTimes(1);
    expect(normalDie.results).toHaveLength(2);
    expect(normalDie.results[1].cprFailure).toBe(true);
    expect(normalDie.results[1].count).toBe(-7);

    const fumbleRecoveryDie = makeDie(true);
    await applyRedModifier(fumbleRecoveryDie, "red");
    expect(fumbleRecoveryDie.roll).not.toHaveBeenCalled();
    expect(fumbleRecoveryDie.results).toHaveLength(1);
  });

  it("escapes HTML in FormatSourceDisplay tooltips and entity-decoded tags in TextUtils.stripHTML", () => {
    globalThis.game.i18n.format = (_key, { book, page }) =>
      `${book} pg. ${page}`;
    const display = FormatSourceDisplay([
      { book: "Core", page: 10 },
      { book: '<img src=x onerror="alert(1)">', page: 42 },
    ]);
    expect(display.sourceTooltip).not.toContain("<img");
    expect(display.sourceTooltip).toContain("&lt;img");

    const stripped = TextUtils.stripHTML(
      "&lt;script&gt;alert(1)&lt;/script&gt;Safe",
    );
    expect(stripped).not.toContain("<script>");
    expect(stripped).toContain("&lt;script&gt;");
  });

  it("blocks stacking plain item data carrying installedItems.list or cprInstallTree", () => {
    const plainBase = { name: "Ammo", system: { installedItems: { list: [] } } };
    const withInstalledList = {
      name: "Ammo",
      system: { installedItems: { list: ["upg1"] } },
    };
    const withInstallTree = {
      name: "Ammo",
      system: {},
      flags: { "cyberpunk-red-core": { cprInstallTree: [{ name: "Scope" }] } },
    };

    expect(canStackOnto(["stackable"], plainBase, plainBase)).toBe(true);
    expect(
      canStackOnto(["stackable", "upgradable"], plainBase, withInstalledList),
    ).toBe(false);
    expect(canStackOnto(["stackable"], plainBase, withInstallTree)).toBe(false);
    expect(canStackOnto(["stackable"], withInstalledList, plainBase)).toBe(
      false,
    );
  });

  it("evaluates non-clothing itemUpgrade suppression against its host and allows installed usage", () => {
    const host = {
      id: "w1",
      type: "weapon",
      system: { equipped: "owned", installedItems: { list: ["u1"] } },
    };
    const item = {
      id: "u1",
      type: "itemUpgrade",
      system: { type: "weapon", usage: "equipped", installedIn: ["w1"] },
      actor: { items: [host], getOwnedItem: (id) => (id === "w1" ? host : null) },
    };
    Effects.call(item);

    expect(item.getAllowedUsage()).toContain("installed");
    expect(item.areEffectsSuppressed()).toBe(true);
    host.system.equipped = "carried";
    expect(item.areEffectsSuppressed()).toBe(true);
    host.system.equipped = "equipped";
    expect(item.areEffectsSuppressed()).toBe(false);

    item.system.usage = "carried";
    host.system.equipped = "carried";
    expect(item.areEffectsSuppressed()).toBe(false);
    host.system.equipped = "owned";
    expect(item.areEffectsSuppressed()).toBe(true);

    item.system.usage = "installed";
    expect(item.areEffectsSuppressed()).toBe(false);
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

  it("handles flavor tags and red-stripping cleanly in roll-formula-utils", () => {
    expect(extractDieDenomination("2d6[1d10 laser] + 3")).toBe("d6");
    expect(appendDieModifierToFormula("1d10[red] + 2", "red")).toBe(
      "1d10red[red] + 2",
    );
    expect(appendDieModifierToFormula("3d6dmg + 1", "dmg")).toBe("3d6dmg + 1");

    const dice = [{ modifiers: ["red10", "kh1"], _cprHasRed: true }];
    expect(stripRedModifiersFromDice(dice)).toBe(true);
    expect(dice[0].modifiers).toEqual(["kh1"]);
    expect(dice[0]._cprHasRed).toBe(false);
  });

  it("normalizes luck, autofire multiplier, and aimed location in normalizeRollDialogFormData", () => {
    const rollData = {
      isAimed: false,
      isAutofire: false,
      autofireMultiplier: 0,
      autofireMultiplierMax: 4,
      setAutofire: vi.fn(() => {
        rollData.isAutofire = true;
      }),
      unsetAutofire: vi.fn(() => {
        rollData.isAutofire = false;
      }),
    };
    const fd = normalizeRollDialogFormData(rollData, {
      isAimed: true,
      isAutofire: true,
      autofireMultiplier: 9.7,
      luck: 2.9,
      additionalMods: "2 -1, 3",
    });
    expect(rollData.setAutofire).toHaveBeenCalledTimes(1);
    expect(fd.location).toBe("head");
    expect(fd.autofireMultiplier).toBe(4);
    expect(fd.luck).toBe(2);
    expect(fd.additionalMods).toEqual([2, -1, 3]);
  });

  it("collects main and sub-ability role modifiers cleanly in collectRoleMods", () => {
    const roleItem = {
      id: "role1",
      name: "Solo",
      system: {
        mainRoleAbility: "Combat Awareness",
        rank: 6,
        bonusRatio: 2,
        isSituational: false,
        onByDefault: true,
        bonuses: ["Perception"],
        universalBonuses: ["initiative"],
        abilities: [
          {
            name: "Precision Attack",
            rank: 4,
            bonusRatio: 2,
            isSituational: true,
            onByDefault: false,
            bonuses: [],
            universalBonuses: ["attack"],
          },
        ],
      },
    };
    const skillMods = collectRoleMods(roleItem, "Perception", false);
    expect(skillMods).toHaveLength(1);
    expect(skillMods[0]).toMatchObject({
      key: "bonuses.perception",
      category: "skill",
      value: 3,
    });

    const attackMods = collectRoleMods(roleItem, "attack", true);
    expect(attackMods).toHaveLength(1);
    expect(attackMods[0]).toMatchObject({
      key: "bonuses.universalAttack",
      category: "combat",
      value: 2,
      isSituational: true,
    });
  });

  it("clamps lethal/non-lethal HP and aggregates role/AE DR in actor-damage-helpers", async () => {
    const prevDice = globalThis.foundry.dice;
    globalThis.foundry.dice = { Roll: class {} };
    try {
      const { calculateDamageReduction, resolveClampedHp } = await import(
        "../../src/modules/actor/blocks/actor-damage-helpers.js"
      );
      expect(resolveClampedHp(10, 25, true)).toEqual({
        newHp: 0,
        hpReduction: 10,
      });
      expect(resolveClampedHp(10, 25, false)).toEqual({
        newHp: 1,
        hpReduction: 9,
      });
      expect(resolveClampedHp(1, 10, false)).toEqual({
        newHp: 1,
        hpReduction: 0,
      });

      const actor = {
        bonuses: { universalDamageReduction: 2 },
        itemTypes: {
          role: [
            {
              system: {
                rank: 6,
                bonusRatio: 2,
                universalBonuses: ["damageReduction"],
                abilities: [
                  {
                    rank: 4,
                    bonusRatio: 2,
                    universalBonuses: ["damageReduction"],
                  },
                ],
              },
            },
          ],
        },
      };
      expect(
        calculateDamageReduction(actor, {
          damageReductionRole: true,
          damageReductionAE: true,
        }),
      ).toBe(7);
    } finally {
      globalThis.foundry.dice = prevDice;
    }
  });

  it("factors armor SP and shield HP upgrades in actor-armor-queries", () => {
    const armor = {
      system: {
        bodyLocation: { sp: 11, ablation: 3 },
        shieldHitPoints: { value: 12, max: 10 },
      },
      getTotalUpgradeValues: (key) => {
        if (key === "bodySp") return { type: "modifier", value: 2 };
        if (key === "shieldHp") return { type: "override", value: 15 };
        return null;
      },
    };
    expect(getEffectiveArmorMax(armor, "body")).toBe(13);
    expect(getTrackedArmorMetrics(armor, "body")).toEqual({
      value: 10,
      max: 13,
    });
    expect(getEffectiveArmorMax(armor, "shield")).toBe(15);
    expect(getTrackedArmorMetrics(armor, "shield")).toEqual({
      value: 12,
      max: 15,
    });
  });

  it("reconciles partial cart creation accurately in cart-validation", () => {
    const lineMeta = [
      {
        line: { price: 100, quantity: 2 },
        doc: { uuid: "u1", type: "gear", name: "Agent", img: "a.svg" },
        startIndex: 0,
      },
      {
        line: { price: 500, quantity: 1 },
        doc: { uuid: "u2", type: "weapon", name: "Pistol", img: "p.svg" },
        startIndex: 2,
      },
    ];
    const newlyCreated = [
      { uuid: "actor.Item.1", type: "gear", name: "Agent" },
      { uuid: "actor.Item.2", type: "weapon", name: "Pistol" },
    ];
    const purchased = reconcilePurchasedLines(lineMeta, newlyCreated, 3);
    expect(purchased).toEqual([
      {
        uuid: "actor.Item.1",
        name: "Agent",
        img: "a.svg",
        price: 100,
        quantity: 1,
      },
      {
        uuid: "actor.Item.2",
        name: "Pistol",
        img: "p.svg",
        price: 500,
        quantity: 1,
      },
    ]);
  });
});
