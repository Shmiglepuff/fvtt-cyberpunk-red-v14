import fs from "node:fs";
import path from "node:path";
import { describe, expect, it, vi } from "vitest";

import {
  CSS_ROOT,
  SOCKET_NAME,
  SOCKET_NAMESPACE,
  SYSTEM_ID,
  defaultMessageMode,
  formatEb,
  normName,
  safeImg,
  serialByKey,
} from "../../src/modules/gm-console/core/util.js";
import {
  registerChatAction,
  registerLazyChatAction,
  registeredChatAction,
} from "../../src/modules/gm-console/core/chat-actions.js";
import {
  SAFE_WORLD_SETTINGS,
  doneKey,
} from "../../src/modules/gm-console/core/sockets.js";
import { BUILTIN_SFX_GROUPS } from "../../src/modules/gm-console/core/sound-synth.js";
import {
  CPR_DIFFICULTIES,
  CPR_NIGHT_CITY_WEATHER,
  CPR_RANGE_DV_BANDS,
  CPR_RANGE_DV_ROWS,
  QUICK_NPC_ROLES,
  buildImprovNpcBlueprint,
  evaluateCprCheckSuccess,
  resolveCprCheckKey,
  resolveQuickNpcRole,
  verifyCprRollTotal,
} from "../../src/modules/gm-console/cpr-adapter-data.js";
import {
  NPC_ARCHETYPES,
  NPC_FACTIONS,
  NPC_QUICK_PRESETS,
  NPC_THREAT_TIERS,
  buildSquadPlan,
  computeNpcDerived,
  generateCprNpc,
  parseNpcCommandArgs,
} from "../../src/modules/gm-console/npc-generator-data.js";

const rootDir = path.resolve(import.meta.dirname, "../..");

describe("GM Console 2.0 — Core Invariants & Security", () => {
  it("uses cyberpunk-red-core identifiers and isolated socket namespace", () => {
    expect(SYSTEM_ID).toBe("cyberpunk-red-core");
    expect(SOCKET_NAME).toBe("system.cyberpunk-red-core");
    expect(SOCKET_NAMESPACE).toBe("gmConsole");
    expect(CSS_ROOT).toBe("cpr-gmc");
  });

  it("blocks dangerous URI schemes and oversized paths in safeImg", () => {
    const fb = "icons/svg/mystery-man.svg";
    expect(safeImg("javascript:alert(1)", fb)).toBe(fb);
    expect(safeImg("  JaVaScRiPt:alert(1)  ", fb)).toBe(fb);
    expect(safeImg("data:image/svg+xml,<svg/>", fb)).toBe(fb);
    expect(safeImg("vbscript:msgbox(1)", fb)).toBe(fb);
    expect(safeImg("blob:https://example.com/123", fb)).toBe(fb);
    expect(safeImg("icons/bad\npath.png", fb)).toBe(fb);
    expect(safeImg(`icons/${"a".repeat(500)}.png`, fb)).toBe(fb);
    expect(safeImg("systems/cyberpunk-red-core/icons/test.webp", fb)).toBe(
      "systems/cyberpunk-red-core/icons/test.webp",
    );
    expect(safeImg("https://cdn.example.com/portrait.png", fb)).toBe(
      "https://cdn.example.com/portrait.png",
    );
  });

  it("preserves explicit roll modes in defaultMessageMode", () => {
    expect(defaultMessageMode("gm")).toBe("gm");
    expect(defaultMessageMode("blind")).toBe("blind");
    expect(defaultMessageMode("self")).toBe("self");
    expect(defaultMessageMode("public")).toBe("public");
    expect(defaultMessageMode("")).toBe("public");
  });

  it("serializes async operations per key in serialByKey", async () => {
    const map = new Map();
    const order = [];
    const delay = (ms) => new Promise((r) => setTimeout(r, ms));
    await Promise.all([
      serialByKey(map, "loot-msg-1", async () => {
        await delay(25);
        order.push("first");
      }),
      serialByKey(map, "loot-msg-1", async () => {
        order.push("second");
      }),
    ]);
    expect(order).toEqual(["first", "second"]);
  });

  it("replaces dots in doneKey and whitelists Assistant GM world settings", () => {
    expect(doneKey("Actor.abc123.Token.xyz")).toBe("Actor_abc123_Token_xyz");
    expect(SAFE_WORLD_SETTINGS.has("progressClocks")).toBe(true);
    expect(SAFE_WORLD_SETTINGS.has("campaignHub")).toBe(true);
    expect(SAFE_WORLD_SETTINGS.has("gmNotes")).toBe(true);
    expect(SAFE_WORLD_SETTINGS.has("eraMode")).toBe(false);
  });

  it("resolves lazy chat actions on first click", async () => {
    let loaded = false;
    registerLazyChatAction("unitTestLazyAct", async () => {
      loaded = true;
      registerChatAction("unitTestLazyAct", (_m, _b, extra) => `ok:${extra}`);
    });
    const fn = registeredChatAction("unitTestLazyAct");
    const res = await fn(null, null, "42");
    expect(loaded).toBe(true);
    expect(res).toBe("ok:42");
  });

  it("formats Eurobucks and normalizes Russian/English strings", () => {
    expect(formatEb(1500)).toContain("eb");
    expect(normName("  Ёжик  ")).toBe("ежик");
  });

  it("provides 18 built-in procedural cyberpunk SFX cues", () => {
    const count = BUILTIN_SFX_GROUPS.reduce((s, g) => s + g.items.length, 0);
    expect(count).toBe(18);
  });
});

describe("GM Console 2.0 — Cyberpunk RED Rules & Anti-Cheat Verification", () => {
  it("resolves RU and EN CPR skills, stats, and special checks", () => {
    expect(resolveCprCheckKey("Внимательность")).toBe("skill:perception");
    expect(resolveCprCheckKey("perception")).toBe("skill:perception");
    expect(resolveCprCheckKey("Скрытность")).toBe("skill:stealth");
    expect(resolveCprCheckKey("REF")).toBe("stat:ref");
    expect(resolveCprCheckKey("Реакция")).toBe("stat:ref");
    expect(resolveCprCheckKey("facedown")).toBe("special:facedown");
    expect(resolveCprCheckKey("спасбросок")).toBe("special:deathsave");
    expect(resolveCprCheckKey("интерфейс")).toBe("special:interface");
    expect(resolveCprCheckKey("откат")).toBe("special:comedown");
    expect(resolveCprCheckKey("несуществующий-навык")).toBeNull();
  });

  it("enforces CPR strict total > DV success rule and Death Save / Luck Roll rules", () => {
    // Standard CPR checks: strictly GREATER than DV (tie fails!)
    expect(evaluateCprCheckSuccess("skill:perception", 15, 15)).toBe(false);
    expect(evaluateCprCheckSuccess("skill:perception", 16, 15)).toBe(true);
    expect(evaluateCprCheckSuccess("skill:perception", 14, 15)).toBe(false);
    expect(evaluateCprCheckSuccess("skill:perception", 20, null)).toBeNull();

    // Death Save: total < BODY AND initialRoll !== 10
    expect(
      evaluateCprCheckSuccess("special:deathsave", 5, null, {
        body: 6,
        initialRoll: 5,
      }),
    ).toBe(true);
    expect(
      evaluateCprCheckSuccess("special:deathsave", 6, null, {
        body: 6,
        initialRoll: 6,
      }),
    ).toBe(false);
    expect(
      evaluateCprCheckSuccess("special:deathsave", 10, null, {
        body: 12,
        initialRoll: 10,
      }),
    ).toBe(false);

    // Luck Roll: total < LUCK AND initialRoll !== 10
    expect(
      evaluateCprCheckSuccess("special:luck", 4, null, {
        luckTarget: 7,
        initialRoll: 4,
      }),
    ).toBe(true);
    expect(
      evaluateCprCheckSuccess("special:luck", 10, null, {
        luckTarget: 12,
        initialRoll: 10,
      }),
    ).toBe(false);
  });

  it("verifies authentic 1d10red rolls server-side and rejects forged rolls", () => {
    // Reject non-d10 forged roll (e.g. 1d100) and multi-die roll (2d10)
    const forged = {
      dice: [
        { number: 1, faces: 100, results: [{ result: 99, active: true }] },
      ],
      total: 99,
    };
    expect(
      verifyCprRollTotal(forged, {
        serverBase: 10,
        expectedMod: 0,
        luckSpent: 0,
        maxLuckAllowed: 6,
        checkKey: "skill:perception",
        dc: 15,
      }),
    ).toBeNull();

    const forged2d10 = {
      dice: [
        {
          number: 2,
          faces: 10,
          results: [
            { result: 9, active: true },
            { result: 8, active: true },
          ],
        },
      ],
      total: 17,
    };
    expect(
      verifyCprRollTotal(forged2d10, {
        serverBase: 10,
        expectedMod: 0,
        luckSpent: 0,
        maxLuckAllowed: 6,
        checkKey: "skill:perception",
        dc: 15,
      }),
    ).toBeNull();

    // Valid normal 1d10 roll = 7, base = 10, spoofed luck = 99 clamped to maxLuckAllowed = 2
    const genuine = {
      dice: [{ number: 1, faces: 10, results: [{ result: 7, active: true }] }],
      total: 7,
    };
    const res = verifyCprRollTotal(genuine, {
      serverBase: 10,
      expectedMod: -2,
      luckSpent: 99,
      maxLuckAllowed: 2,
      checkKey: "skill:perception",
      dc: 15,
    });
    expect(res).not.toBeNull();
    expect(res.total).toBe(17); // 7 + 10 - 2 + 2(clamped)
    expect(res.success).toBe(true);

    // Valid exploding 1d10red roll (10 + 6 = 16)
    const critSuccess = {
      dice: [
        {
          number: 1,
          faces: 10,
          results: [
            { result: 10, active: true },
            { result: 6, active: true, cprBonus: true },
          ],
        },
      ],
      total: 16,
    };
    const critRes = verifyCprRollTotal(critSuccess, {
      serverBase: 10,
      expectedMod: 0,
      luckSpent: 0,
      maxLuckAllowed: 5,
      checkKey: "skill:handgun",
      dc: 24,
    });
    expect(critRes.total).toBe(26);
    expect(critRes.success).toBe(true);

    // Valid imploding 1d10red roll (1 - 8 = -7)
    const critFail = {
      dice: [
        {
          number: 1,
          faces: 10,
          results: [
            { result: 1, active: true },
            { result: -8, active: true, cprBonus: true },
          ],
        },
      ],
      total: -7,
    };
    const failRes = verifyCprRollTotal(critFail, {
      serverBase: 12,
      expectedMod: 0,
      luckSpent: 0,
      maxLuckAllowed: 5,
      checkKey: "skill:handgun",
      dc: 13,
    });
    expect(failRes.total).toBe(5);
    expect(failRes.success).toBe(false);
  });

  it("includes complete CPR DV, Range DV Matrix, Weather, and Quick NPC tables", () => {
    expect(CPR_DIFFICULTIES.map((d) => d.value)).toEqual([
      9, 13, 15, 17, 21, 24, 29,
    ]);
    expect(CPR_RANGE_DV_BANDS).toHaveLength(8);
    expect(CPR_RANGE_DV_ROWS.length).toBeGreaterThanOrEqual(8);
    expect(CPR_NIGHT_CITY_WEATHER.length).toBeGreaterThanOrEqual(8);
    expect(QUICK_NPC_ROLES).toHaveLength(8);

    expect(resolveQuickNpcRole("фиксер")).toBe("fixer");
    expect(resolveQuickNpcRole("ncpd")).toBe("ncpd");
    const bp = buildImprovNpcBlueprint("netrunner", { location: "Кабуки" });
    expect(bp.roleKey).toBe("netrunner");
    expect(bp.location).toBe("Кабуки");
    expect(bp.hpEst).toBeGreaterThan(0);
    expect(bp.name.length).toBeGreaterThan(0);
  });

  it("has all 15 GM Console Handlebars templates and 7 CSS files present in src/", () => {
    const templates = [
      "src/templates/apps/gm-console/campaign-hub.hbs",
      "src/templates/apps/gm-console/chase-stealth.hbs",
      "src/templates/apps/gm-console/clocks-timers.hbs",
      "src/templates/apps/gm-console/downtime.hbs",
      "src/templates/apps/gm-console/encounter-builder.hbs",
      "src/templates/apps/gm-console/gm-generators.hbs",
      "src/templates/apps/gm-console/handouts-spotlight.hbs",
      "src/templates/apps/gm-console/npc-forge.hbs",
      "src/templates/apps/gm-console/soundboard.hbs",
      "src/templates/apps/gm-console/gm-screen/head.hbs",
      "src/templates/apps/gm-console/gm-screen/party.hbs",
      "src/templates/apps/gm-console/gm-screen/ref.hbs",
      "src/templates/apps/gm-console/gm-screen/gen.hbs",
      "src/templates/apps/gm-console/gm-screen/panel.hbs",
      "src/templates/chat/gm-console/gm-check.hbs",
      "src/templates/chat/gm-console/gm-table.hbs",
    ];
    for (const rel of templates) {
      expect(fs.existsSync(path.join(rootDir, rel)), rel).toBe(true);
    }

    const stylesheets = [
      "src/css/variables/gm-console.css",
      "src/css/apps/gm-console/core-cards.css",
      "src/css/apps/gm-console/gm-screen.css",
      "src/css/apps/gm-console/campaign-tools.css",
      "src/css/apps/gm-console/combat-tracker.css",
      "src/css/apps/gm-console/enrichers.css",
      "src/css/apps/gm-console/dock-tools.css",
      "src/css/apps/gm-console/index.css",
    ];
    for (const rel of stylesheets) {
      expect(fs.existsSync(path.join(rootDir, rel)), rel).toBe(true);
    }
  });

  it("resolves every TEMPLATE_BASE and templates/*.hbs reference in gm-console/*.js to a real file in src/", () => {
    const gmcDir = path.join(rootDir, "src/modules/gm-console");
    const files = [];
    const walk = (dir) => {
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) walk(full);
        else if (entry.name.endsWith(".js")) files.push(full);
      }
    };
    walk(gmcDir);

    const checked = [];
    for (const file of files) {
      const src = fs.readFileSync(file, "utf8");
      for (const m of src.matchAll(/\$\{TEMPLATE_BASE\}\/([^`"']+\.hbs)/g)) {
        const rel = `src/templates/${m[1]}`;
        checked.push(rel);
        expect(
          fs.existsSync(path.join(rootDir, rel)),
          `${path.relative(rootDir, file)} -> ${rel}`,
        ).toBe(true);
      }
      for (const m of src.matchAll(
        /systems\/\$\{SYSTEM_ID\}\/templates\/([^`"']+\.hbs)/g,
      )) {
        const rel = `src/templates/${m[1]}`;
        checked.push(rel);
        expect(
          fs.existsSync(path.join(rootDir, rel)),
          `${path.relative(rootDir, file)} -> ${rel}`,
        ).toBe(true);
      }
    }
    expect(checked.length).toBeGreaterThanOrEqual(16);
  });
});

describe("GM Console 2.0 — Corebook NPC & Squad Generator", () => {
  it("computes exact Cyberpunk RED Corebook derived HP, Seriously Wounded, Humanity, and Bullet Dodge", () => {
    // BODY 6, WILL 6 -> ceil(12/2) = 6 -> HP = 10 + 5*6 = 40, SW = 20
    const d1 = computeNpcDerived(
      { body: 6, will: 6, move: 5, ref: 8, emp: 6 },
      14,
    );
    expect(d1.hp).toBe(40);
    expect(d1.seriouslyWounded).toBe(20);
    expect(d1.walk).toBe(10);
    expect(d1.run).toBe(20);
    expect(d1.humanityMax).toBe(60);
    expect(d1.humanity).toBe(46);
    expect(d1.empCurrent).toBe(4);
    expect(d1.canDodgeBullets).toBe(true);

    // BODY 5, WILL 4 -> ceil(9/2) = 5 -> HP = 35, SW = 18, REF 6 cannot dodge bullets
    const d2 = computeNpcDerived(
      { body: 5, will: 4, move: 4, ref: 6, emp: 5 },
      0,
    );
    expect(d2.hp).toBe(35);
    expect(d2.seriouslyWounded).toBe(18);
    expect(d2.canDodgeBullets).toBe(false);
  });

  it("generates deterministic Corebook-legal NPCs with bullet dodge for Bosses & BODY 12 for Cyberpsycho", () => {
    expect(NPC_ARCHETYPES).toHaveLength(13);
    expect(NPC_FACTIONS).toHaveLength(17);
    expect(NPC_THREAT_TIERS).toHaveLength(5);
    expect(NPC_QUICK_PRESETS).toHaveLength(12);

    const psycho = generateCprNpc({
      archetypeId: "cyberpsycho",
      factionId: "maelstrom",
      tierId: "boss",
      era: "2077",
      seed: "test-psycho",
    });
    expect(psycho.stats.body).toBe(12);
    expect(psycho.stats.ref).toBeGreaterThanOrEqual(8);
    expect(psycho.derived.canDodgeBullets).toBe(true);
    expect(psycho.sheetType).toBe("character");
    expect(psycho.topSkills.length).toBeGreaterThan(0);

    const mook = generateCprNpc({
      archetypeId: "ganger",
      factionId: "scavs",
      tierId: "mook",
      era: "2045",
      seed: "test-mook",
    });
    expect(mook.stats.luck).toBe(0);
    expect(mook.sheetType).toBe("mook");
    expect(mook.weapons[0]).toContain("(Poor)");
  });

  it("parses fuzzy /нпс arguments and composes auto-balanced squads", () => {
    const parsed = parseNpcCommandArgs("нетраннер вудуисты лейтенант");
    expect(parsed.archetypeId).toBe("netrunner");
    expect(parsed.factionId).toBe("voodoo");
    expect(parsed.tierId).toBe("lieutenant");

    const squad = buildSquadPlan({
      factionId: "arasaka",
      partySize: 4,
      difficulty: "hard",
      era: "2077",
      seed: "squad-test",
    });
    expect(squad.faction.id).toBe("arasaka");
    expect(squad.members.length).toBe(3);
    expect(squad.totalCount).toBe(5);
    expect(squad.totalWeight).toBeGreaterThan(0);
  });

  it("spawns non-empty CPR v14 actors with flat system.* keys, skills, weapons, armor, and zero isHardened writes", async () => {
    const prevUser = globalThis.game.user;
    const prevActor = globalThis.Actor;
    const prevPacks = globalThis.game.packs;
    const prevFolders = globalThis.game.folders;

    const updateCalls = [];
    const embeddedUpdates = [];
    const embeddedCreates = [];
    const trackedArmorCalls = [];
    const createCalls = [];

    const mockSkills = [
      {
        id: "sk1",
        name: "Длинноствольное оружие",
        flags: { babele: { originalName: "Shoulder Arms" } },
      },
      {
        id: "sk2",
        name: "Уклонение",
        flags: { babele: { originalName: "Evasion" } },
      },
      {
        id: "sk3",
        name: "Внимательность",
        flags: { babele: { originalName: "Perception" } },
      },
      { id: "sk4", name: "Handgun", flags: {} },
    ];

    const mockActor = {
      id: "act-1",
      name: "Test NPC",
      itemTypes: {
        skill: mockSkills,
        armor: [],
        cyberware: [],
        cyberdeck: [],
      },
      update: vi.fn(async (patch) => {
        updateCalls.push(patch);
      }),
      updateEmbeddedDocuments: vi.fn(async (_type, docs) => {
        embeddedUpdates.push(...docs);
        return docs;
      }),
      createEmbeddedDocuments: vi.fn(async (_type, docs) => {
        const created = docs.map((d, i) => ({
          id: `item-${embeddedCreates.length + i}`,
          ...d,
        }));
        embeddedCreates.push(...created);
        for (const it of created) {
          if (it.type === "armor") mockActor.itemTypes.armor.push(it);
        }
        return created;
      }),
      updateTrackedArmor: vi.fn(async (loc, id) => {
        trackedArmorCalls.push({ loc, id });
      }),
      installItems: vi.fn(async () => true),
      sheet: { render: vi.fn() },
    };

    globalThis.game.user = { isGM: true };
    globalThis.game.packs = new Map();
    globalThis.game.folders = { find: () => null, documentClass: {} };
    globalThis.Actor = {
      create: vi.fn(async (data, opts) => {
        createCalls.push({ data, opts });
        return mockActor;
      }),
    };

    try {
      const { spawnGeneratedNpcActor } =
        await import("../../src/modules/gm-console/apps/npc-forge.js");
      const bp = generateCprNpc({
        archetypeId: "trooper",
        factionId: "arasaka",
        tierId: "boss",
        era: "2077",
        seed: "spawn-regression",
      });

      const actor = await spawnGeneratedNpcActor(bp, { autoFolder: false });
      expect(actor).toBe(mockActor);

      // 1. Actor.create MUST omit `system` (so CPR bootstraps 66 core skills) and pass cprSkipWizard
      expect(createCalls).toHaveLength(1);
      expect(createCalls[0].data.system).toBeUndefined();
      expect(createCalls[0].opts?.cprSkipWizard).toBe(true);

      // 2. actor.update MUST use top-level flat "system.*" keys (no nested `system: { "stats...": ... }`) and NEVER write read-only `isHardened`
      expect(updateCalls.length).toBeGreaterThanOrEqual(2);
      const mainPatch = updateCalls[0];
      expect(mainPatch.system).toBeUndefined();
      expect(mainPatch["system.stats.ref.value"]).toBeGreaterThanOrEqual(8);
      expect(mainPatch["system.derivedStats.hp.max"]).toBe(bp.derived.hp);
      expect(mainPatch["system.derivedStats.hp.value"]).toBe(bp.derived.hp);
      expect(mainPatch["system.information.notes"]).toContain("Тактика ГМ");
      expect(mainPatch["flags.cyberpunk-red-core.charWizardDone"]).toBe(true);
      for (const patch of updateCalls) {
        const serialized = JSON.stringify(patch);
        expect(serialized).not.toContain("isHardened");
      }

      // 3. Skills, Role, Weapons (loaded), and Body+Head Armor must be populated & tracked
      expect(embeddedUpdates.length).toBeGreaterThanOrEqual(3);
      expect(embeddedCreates.some((i) => i.type === "role")).toBe(true);
      expect(
        embeddedCreates.some(
          (i) => i.type === "weapon" && i.system?.equipped === "equipped",
        ),
      ).toBe(true);
      expect(
        embeddedCreates.some(
          (i) => i.type === "armor" && i.system?.isBodyLocation,
        ),
      ).toBe(true);
      expect(
        embeddedCreates.some(
          (i) => i.type === "armor" && i.system?.isHeadLocation,
        ),
      ).toBe(true);
      expect(trackedArmorCalls.map((c) => c.loc).sort()).toEqual([
        "body",
        "head",
      ]);
    } finally {
      globalThis.game.user = prevUser;
      globalThis.game.packs = prevPacks;
      globalThis.game.folders = prevFolders;
      globalThis.Actor = prevActor;
    }
  });
});
