import { describe, it, expect } from "vitest";

import CPR from "../../src/modules/system/config.js";
import {
  buildBreachHexBuffer,
  buildCharacterHudData,
  classifyHpState,
  classifyHumanityState,
  computeArmorSummary,
  computeBreachPortCode,
  computeCyberwareSummary,
  computeInventorySummary,
  computePercent,
} from "../../src/modules/actor/sheet/blocks/character/character-hud-data.js";

describe("Character HUD telemetry & theme invariants", () => {
  it("registers the original themes and all ten additional HUD palettes", () => {
    expect(CPR.themes.nightcity).toBe("CPR.settings.theme.name.nightcity");
    expect(Object.keys(CPR.themes)).toEqual([
      "auto",
      "nightcity",
      "silverhand",
      "blackwall",
      "afterlife",
      "aldecaldos",
      "valentinos",
      "trauma",
      "arasaka",
      "militech",
      "kiroshi",
      "street",
      "dark",
      "light",
    ]);
  });

  it("clamps percentages cleanly across edge cases", () => {
    expect(computePercent(25, 50)).toBe(50);
    expect(computePercent(60, 50)).toBe(100);
    expect(computePercent(-5, 50)).toBe(0);
    expect(computePercent(10, 0)).toBe(0);
    expect(computePercent(Number.NaN, 50)).toBe(0);
  });

  it("classifies HP wound severities accurately", () => {
    expect(classifyHpState("notWounded", 100)).toBe("healthy");
    expect(classifyHpState("lightlyWounded", 75)).toBe("light");
    expect(classifyHpState("seriouslyWounded", 40)).toBe("serious");
    expect(classifyHpState("mortallyWounded", 0)).toBe("mortal");
    expect(classifyHpState("unknown", 35)).toBe("serious");
  });

  it("flags cyberpsychosis risk when EMP <= 2 or humanity <= 30%", () => {
    expect(classifyHumanityState(55, 60, 5)).toBe("stable");
    expect(classifyHumanityState(34, 60, 3)).toBe("warning");
    expect(classifyHumanityState(18, 60, 1)).toBe("critical");
    expect(classifyHumanityState(28, 80, 2)).toBe("critical");
  });

  it("summarizes tracked armor slots and detects ablation/breakage", () => {
    const summary = computeArmorSummary({
      system: {
        externalData: {
          currentArmorHead: { id: "a1", value: 11, max: 11 },
          currentArmorBody: { id: "a2", value: 7, max: 11 },
          currentArmorShield: { id: "a3", value: 0, max: 10 },
        },
      },
    });
    expect(summary.head).toMatchObject({
      value: 11,
      max: 11,
      hasArmor: true,
      ablated: false,
      broken: false,
      percent: 100,
    });
    expect(summary.body).toMatchObject({
      value: 7,
      max: 11,
      ablated: true,
      broken: false,
      percent: 64,
    });
    expect(summary.shield).toMatchObject({
      value: 0,
      max: 10,
      ablated: true,
      broken: true,
      percent: 0,
    });
  });

  it("computes installed cyberware count and max humanity penalty", () => {
    const summary = computeCyberwareSummary({
      itemTypes: {
        cyberware: [
          {
            system: {
              core: true,
              isInstalledInActor: true,
              type: "neuralWare",
              humanityLoss: { static: 0 },
            },
          },
          {
            system: {
              core: false,
              isInstalledInActor: true,
              type: "cyberOptics",
              humanityLoss: { static: 7 },
            },
          },
          {
            system: {
              core: false,
              isInstalledInActor: true,
              type: "borgware",
              humanityLoss: { static: 14 },
            },
          },
          {
            system: {
              core: false,
              isInstalledInActor: false,
              type: "cyberArm",
              humanityLoss: { static: 7 },
            },
          },
        ],
      },
    });
    expect(summary).toEqual({
      installedCount: 2,
      borgwareCount: 1,
      maxHumanityPenalty: 6,
    });
  });

  it("computes inventory counts and total market value", () => {
    const summary = computeInventorySummary({
      itemTypes: {
        weapon: [
          { system: { equipped: "equipped", price: { market: 500 }, amount: 1 } },
        ],
        ammo: [
          { system: { equipped: "carried", price: { market: 10 }, amount: 30 } },
        ],
        gear: [
          { system: { equipped: "owned", price: { market: 100 }, amount: 2 } },
        ],
      },
    });
    expect(summary).toEqual({
      equippedCount: 1,
      carriedCount: 1,
      ownedCount: 1,
      totalItems: 3,
      totalValue: 1000,
    });
  });

  it("builds full HUD context including wound penalty and pain suppression", () => {
    const actor = {
      bonuses: { hasPainSuppression: 0 },
      system: {
        derivedStats: {
          hp: { value: 15, max: 40 },
          humanity: { value: 42, max: 60 },
          walk: { value: 12 },
          run: { value: 24 },
          currentWoundState: "seriouslyWounded",
        },
        stats: {
          luck: { value: 3, max: 6 },
          emp: { value: 4, max: 6 },
        },
        externalData: {
          currentArmorHead: { id: "h", value: 11, max: 11 },
          currentArmorBody: { id: "b", value: 9, max: 11 },
          currentArmorShield: { id: null, value: 0, max: 0 },
        },
      },
      itemTypes: { cyberware: [], weapon: [] },
    };

    const hud = buildCharacterHudData(actor, {
      skillFilterMode: "trained",
      activeTheme: "nightcity",
    });
    expect(hud.hp).toEqual({
      value: 15,
      max: 40,
      percent: 38,
      state: "serious",
    });
    expect(hud.wound).toMatchObject({
      state: "seriouslyWounded",
      penalty: -2,
      hasPenalty: true,
      hasPainSuppression: false,
    });
    expect(hud.luck).toMatchObject({
      value: 3,
      max: 6,
      percent: 50,
      canBurn: true,
      canRestore: true,
    });
    expect(hud.movement).toEqual({ walk: 12, run: 24 });
    expect(hud.skillFilterMode).toBe("trained");
    expect(hud.activeTheme).toBe("nightcity");

    // With pain suppression active, seriously wounded penalty drops to 0.
    actor.bonuses.hasPainSuppression = 1;
    const suppressedHud = buildCharacterHudData(actor);
    expect(suppressedHud.wound).toMatchObject({
      penalty: 0,
      hasPenalty: false,
      hasPainSuppression: true,
    });
  });

  it("derives deterministic 4-hex breached port addresses and 5 hex daemon nodes", () => {
    const codeA = computeBreachPortCode({ id: "actor-v-001", name: "V" });
    const codeB = computeBreachPortCode({ id: "actor-v-001", name: "V" });
    const codeC = computeBreachPortCode({ id: "actor-johnny", name: "Johnny" });
    expect(codeA).toMatch(/^0x[0-9A-F]{4}$/);
    expect(codeA).toBe(codeB);
    expect(codeA).not.toBe(codeC);

    const buffer = buildBreachHexBuffer({
      hpState: "serious",
      armor: {
        head: { hasArmor: true, ablated: false, broken: false },
        body: { hasArmor: true, ablated: true, broken: false },
      },
      humanityState: "critical",
      hasCyberdeck: true,
      critCount: 1,
      isHardened: false,
    });
    expect(buffer).toEqual([
      { hex: "1C", state: "warn", key: "bio" },
      { hex: "BD", state: "warn", key: "armor" },
      { hex: "E9", state: "danger", key: "humanity" },
      { hex: "55", state: "cyan", key: "net" },
      { hex: "7A", state: "danger", key: "ice" },
    ]);
  });
});
