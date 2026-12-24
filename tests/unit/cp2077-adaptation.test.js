import fs from "node:fs";
import path from "node:path";
import YAML from "js-yaml";
import { describe, it, expect, vi } from "vitest";

import CPR from "../../src/modules/system/config.js";
import { FVTT_COMPENDIUM_LOOKUP } from "../../src/modules/apps/wizard/character-wizard-data.js";
import { buildRipperdocData } from "../../src/modules/actor/sheet/blocks/character/character-ripperdoc-data.js";
import { saveActorWardrobeState } from "../../src/modules/actor/sheet/blocks/character/character-wardrobe.js";
import { getEffectiveArmorMax } from "../../src/modules/actor/blocks/actor-armor-queries.js";
import {
  QUICKHACKS_2077_CATALOG,
  WEAPON_TECH_RULES,
  buildNeuroportStarterItem,
  computeImmunoblockerRestore,
  computeNetActionsForRank,
  computeNeuroportProfile,
  computeSelfIceDefense,
  getWorldEraMode,
  resolveWeaponTechType,
} from "../../src/modules/system/era-2077.js";

const rootDir = path.resolve(import.meta.dirname, "../..");

describe("Cyberpunk 2077 (CEMK) Ruleset Adaptation", () => {
  it("registers 2077 era modes, Power/Tech/Smart weapon classes, and browser filter", () => {
    expect(Object.keys(CPR.eraModes)).toEqual(["2045", "2077"]);
    expect(Object.keys(CPR.weaponTechTypes)).toEqual([
      "standard",
      "power",
      "tech",
      "smart",
    ]);
    expect(
      CPR.browserFilters.weapon.some((f) => f.id === "weaponTechType"),
    ).toBe(true);
    expect(getWorldEraMode()).toBe("2077");
  });

  it("exposes all 11 official CEMK Quickhacks with exact DV & Interface rank tiers", () => {
    expect(QUICKHACKS_2077_CATALOG).toHaveLength(11);
    const byId = Object.fromEntries(
      QUICKHACKS_2077_CATALOG.map((q) => [q.id, q]),
    );
    expect(byId.impairMovement).toMatchObject({ dv: 6, minRank: 1 });
    expect(byId.overheat).toMatchObject({
      dv: 8,
      minRank: 2,
      directDamage: "4",
    });
    expect(byId.shortCircuit).toMatchObject({ dv: 8, minRank: 2 });
    expect(byId.synapseBurnout).toMatchObject({
      dv: 10,
      minRank: 3,
      directDamage: "3d6",
    });
    expect(byId.systemReset).toMatchObject({ dv: 12, minRank: 4 });
    expect(byId.puppet).toMatchObject({ dv: 12, minRank: 4 });
  });

  it("computes Self-ICE Passwalls, breach DV, and Net Actions per official CEMK rules", () => {
    expect(computeSelfIceDefense(0)).toEqual({ passwalls: 0, breachDv: 6 });
    expect(computeSelfIceDefense(1)).toEqual({ passwalls: 1, breachDv: 6 });
    expect(computeSelfIceDefense(2)).toEqual({ passwalls: 2, breachDv: 8 });
    expect(computeSelfIceDefense(3)).toEqual({ passwalls: 3, breachDv: 10 });
    expect(computeSelfIceDefense(7)).toEqual({ passwalls: 3, breachDv: 10 });

    expect(computeNetActionsForRank(0)).toBe(0);
    expect(computeNetActionsForRank(2)).toBe(2);
    expect(computeNetActionsForRank(4)).toBe(3);
    expect(computeNetActionsForRank(7)).toBe(4);
    expect(computeNetActionsForRank(10)).toBe(5);
  });

  it("builds accurate Neuroport & Quickhacking profile from installed 2077 cyberware", () => {
    const netrunnerActor = {
      system: {
        stats: { will: { value: 7 } },
        roleInfo: { activeNetRole: "role-net" },
      },
      itemTypes: {
        role: [
          {
            id: "role-net",
            name: "Netrunner",
            system: { mainRoleAbility: "interface", rank: 4 },
          },
        ],
        skill: [{ name: "Concentration", system: { level: 5 } }],
        cyberdeck: [
          { name: "Militech Paraline", system: { equipped: "equipped" } },
        ],
        cyberware: [
          {
            name: "Neuroport (Gen 3)",
            flags: { "cyberpunk-red-core": { isNeuroport2077: true } },
            system: { isInstalled: true, isInstalledInActor: true },
          },
          {
            name: "Neuroport Cyberdeck Port",
            flags: { "cyberpunk-red-core": { isNeuroportDeckPort: true } },
            system: { isInstalled: true, isInstalledInActor: true },
          },
          {
            name: "Self-ICE",
            flags: { "cyberpunk-red-core": { isSelfIce2077: true } },
            system: { isInstalled: true, isInstalledInActor: true },
          },
          {
            name: "Интра-ЛЁД (Self-ICE)",
            system: { isInstalled: true, isInstalledInActor: true },
          },
        ],
      },
    };

    const profile = computeNeuroportProfile(netrunnerActor);
    expect(profile.hasNeuroport).toBe(true);
    expect(profile.hasDeckPort).toBe(true);
    expect(profile.selfIceCount).toBe(2);
    expect(profile.passwalls).toBe(2);
    expect(profile.firewallDv).toBe(8);
    expect(profile.quickhackRange).toBe(50);
    expect(profile.netArchRange).toBe(20);
    expect(profile.interfaceRank).toBe(4);
    expect(profile.netActions).toBe(3);
    expect(profile.autoBypassBaseFirewall).toBe(true);
    expect(profile.canQuickhack).toBe(true);
    expect(profile.ejectTotalBase).toBe(12);
    expect(profile.quickhacks.every((q) => q.unlocked)).toBe(true);
  });

  it("enforces weapon tech normalization, Immunoblocker clamping, and free Gen-3 Neuroport", () => {
    expect(resolveWeaponTechType({ weaponTechType: "power" })).toBe("power");
    expect(resolveWeaponTechType({ weaponTechType: "tech" })).toBe("tech");
    expect(resolveWeaponTechType({ weaponTechType: "smart" })).toBe("smart");
    expect(resolveWeaponTechType({ weaponTechType: "invalid" })).toBe(
      "standard",
    );
    expect(WEAPON_TECH_RULES.power.critBonusDelta).toBe(5);
    expect(WEAPON_TECH_RULES.power.ricochetPenalty).toBe(-4);
    expect(WEAPON_TECH_RULES.tech.chargedIgnoreArmorPercent).toBe(50);
    expect(WEAPON_TECH_RULES.smart.attackBonus).toBe(1);

    expect(
      computeImmunoblockerRestore({
        currentHumanity: 32,
        maxHumanity: 40,
        rollTotal: 11,
      }),
    ).toEqual({ newHumanity: 40, restored: 8, newEmp: 4 });

    const starterRu = buildNeuroportStarterItem("cyberpunk-red-core", "ru");
    expect(starterRu.name).toContain("Нейропорт");
    expect(starterRu.system.price.market).toBe(0);
    expect(starterRu.system.humanityLoss.static).toBe(0);
    expect(starterRu.system.installedItems.slots).toBe(5);
    expect(starterRu.flags["cyberpunk-red-core"].isNeuroport2077).toBe(true);
  });

  it("ships 55 valid Cyberpunk 2077 CEMK compendium items with valid icons & RU Babele entries", () => {
    const packsDir = path.join(rootDir, "src", "packs", "cp2077");
    const packFolders = [
      "weapons",
      "cyberware",
      "upgrades",
      "gear",
      "vehicles",
    ];
    const seenIds = new Set();
    let count = 0;

    for (const folder of packFolders) {
      const dirPath = path.join(packsDir, folder);
      expect(fs.existsSync(dirPath)).toBe(true);
      const files = fs.readdirSync(dirPath).filter((f) => f.endsWith(".yaml"));
      expect(files.length).toBeGreaterThan(0);

      const babelePath = path.join(
        rootDir,
        "src",
        "babele",
        "ru",
        `cyberpunk-red-core.cp2077_${folder}.json`,
      );
      expect(fs.existsSync(babelePath)).toBe(true);
      const babele = JSON.parse(fs.readFileSync(babelePath, "utf8"));

      for (const file of files) {
        const doc = YAML.load(
          fs.readFileSync(path.join(dirPath, file), "utf8"),
        );
        expect(doc._id).toHaveLength(16);
        expect(seenIds.has(doc._id)).toBe(false);
        seenIds.add(doc._id);
        expect(babele.entries[doc.name]).toBeDefined();

        const relIcon = String(doc.img || "").replace(
          "systems/cyberpunk-red-core/",
          "",
        );
        expect(fs.existsSync(path.join(rootDir, "src", relIcon))).toBe(true);
        count += 1;
      }
    }

    expect(count).toBe(55);
  });

  it("verifies v0.101.1 audit regression fixes (Ripperdoc uninstall, Wardrobe atomic replace, negative EMP, armor upgrade max, all Wizard compendium lookups)", async () => {
    // 1. Ripperdoc allows uninstalling installed fashionware, internal, and external cyberware
    const cwActor = {
      id: "a1",
      system: {
        stats: { emp: { value: 6, max: 6 } },
        derivedStats: { humanity: { value: 60, max: 60 } },
        externalData: {},
        installedItems: { list: ["core-int"] },
      },
      items: new Map([
        [
          "core-int",
          {
            id: "core-int",
            type: "cyberware",
            name: "Internal Cyberware",
            system: {
              core: true,
              type: "cyberwareInternal",
              installedItems: { list: ["cw-biomon"] },
            },
          },
        ],
        [
          "cw-biomon",
          {
            id: "cw-biomon",
            type: "cyberware",
            name: "Biomonitor",
            system: {
              core: false,
              type: "cyberwareInternal",
              isInstalled: true,
              isInstalledInActor: true,
              humanityLoss: { static: 0, roll: "0" },
            },
          },
        ],
      ]),
      itemTypes: {
        cyberware: [],
        itemUpgrade: [],
      },
    };
    cwActor.itemTypes.cyberware = Array.from(cwActor.items.values());
    const ripper = buildRipperdocData(cwActor);
    const internalZone = [...ripper.leftZones, ...ripper.rightZones].find(
      (z) => z.type === "cyberwareInternal",
    );
    expect(internalZone.tiles).toHaveLength(1);
    expect(internalZone.tiles[0].canUninstall).toBe(true);

    // 2. Atomic replacement clears slots/tints without rewriting a player's ownership.
    const mockWardrobeActor = { update: vi.fn(async () => {}) };
    const outfit = {
      slots: {},
      tints: {},
      syncEquipped: true,
      presets: [],
    };
    vi.stubGlobal("game", { ...game, user: { isGM: false } });
    try {
      await saveActorWardrobeState(mockWardrobeActor, {
        ...outfit,
        unlockedIds: ["unowned"],
      });
      expect(mockWardrobeActor.update).toHaveBeenCalledWith({
        "flags.cyberpunk-red-core.wardrobe2077.==slots": {},
        "flags.cyberpunk-red-core.wardrobe2077.==tints": {},
        "flags.cyberpunk-red-core.wardrobe2077.==itemTints": {},
        "flags.cyberpunk-red-core.wardrobe2077.syncEquipped": true,
        "flags.cyberpunk-red-core.wardrobe2077.presets": [],
      });
      game.user.isGM = true;
      await saveActorWardrobeState(mockWardrobeActor, outfit);
    } finally {
      vi.unstubAllGlobals();
    }
    expect(mockWardrobeActor.update).toHaveBeenCalledWith(
      expect.objectContaining({
        "flags.cyberpunk-red-core.==wardrobe2077": expect.objectContaining({
          slots: {},
          tints: {},
        }),
      }),
    );

    // 3. Immunoblocker preserves negative EMP and never reduces humanity when cur >= max
    expect(
      computeImmunoblockerRestore({
        currentHumanity: -18,
        maxHumanity: 40,
        rollTotal: 5,
      }),
    ).toEqual({ newHumanity: -13, restored: 5, newEmp: -2 });
    expect(
      computeImmunoblockerRestore({
        currentHumanity: 45,
        maxHumanity: 40,
        rollTotal: 8,
      }),
    ).toEqual({ newHumanity: 45, restored: 0, newEmp: 4 });

    // 4. Armor upgrade helper handles `{ type, value }` objects cleanly without NaN
    const upgradedArmor = {
      system: { bodyLocation: { sp: 11, ablation: 2 } },
      getTotalUpgradeValues: () => ({ type: "modifier", value: 2 }),
    };
    expect(getEffectiveArmorMax(upgradedArmor, "body")).toBe(13);

    // 5. Every entry in FVTT_COMPENDIUM_LOOKUP matches an exact YAML name on disk
    const sysJson = JSON.parse(
      fs.readFileSync(path.join(rootDir, "src", "system.json"), "utf8"),
    );
    const packNames = new Map();
    for (const p of sysJson.packs) {
      const dir = path.join(rootDir, "src", p.path);
      const names = new Set();
      if (fs.existsSync(dir)) {
        for (const f of fs.readdirSync(dir)) {
          if (!f.endsWith(".yaml")) continue;
          const doc = YAML.load(fs.readFileSync(path.join(dir, f), "utf8"));
          if (doc?.name) names.add(doc.name);
        }
      }
      packNames.set(p.name, names);
    }
    for (const [id, entry] of Object.entries(FVTT_COMPENDIUM_LOOKUP)) {
      const names = packNames.get(entry.pack);
      expect(
        names?.has(entry.name),
        `${id} -> ${entry.pack}:${entry.name}`,
      ).toBe(true);
    }
  });
});
