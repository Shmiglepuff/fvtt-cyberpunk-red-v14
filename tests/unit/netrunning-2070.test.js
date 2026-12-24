import { describe, it, expect } from "vitest";
import { computeNeuroportProfile } from "../../src/modules/system/era-2077.js";
import {
  LOCKOUT_DURATION_SECONDS,
  NETRUNNING_ARCH_PRESETS,
  NETRUNNING_GM_PRESETS,
  NETRUNNING_QUICKHACKS,
  NET_CONNECTION_STATUS,
  buildNeuroportFloors,
  canAccessNetrunningDeck,
  computeEffectiveNetActions,
  evaluateEjectAttempt,
  evaluateInterfaceCheck,
  evaluateJackIn,
  exportNetrunningSessionJSON,
  filterMalfunctionCandidates,
  filterShortCircuitCandidates,
  findTargetShards,
  getLockoutRemainingMinutes,
  isTargetLockedOut,
  resolveD10RollData,
} from "../../src/modules/apps/netrunning/netrunning-engine.js";

function makeNetrunnerActor({
  rank = 4,
  isOwner = true,
  megadrives = 0,
  selfIce = 2,
  withBlackIce = true,
} = {}) {
  const cyberware = [
    {
      id: "cw-np",
      type: "cyberware",
      name: "Neuroport (Gen 3)",
      flags: { "cyberpunk-red-core": { isNeuroport2077: true } },
      system: {
        isInstalled: true,
        isInstalledInActor: true,
        isFoundational: true,
        type: "neuralWare",
      },
    },
    {
      id: "cw-port",
      type: "cyberware",
      name: "Neuroport Cyberdeck Port",
      flags: { "cyberpunk-red-core": { isNeuroportDeckPort: true } },
      system: {
        isInstalled: true,
        isInstalledInActor: true,
        isFoundational: false,
        type: "neuralWare",
      },
    },
  ];
  for (let i = 0; i < selfIce; i += 1) {
    cyberware.push({
      id: `cw-ice-${i}`,
      type: "cyberware",
      name: "Self-ICE",
      flags: { "cyberpunk-red-core": { isSelfIce2077: true } },
      system: {
        isInstalled: true,
        isInstalledInActor: true,
        type: "neuralWare",
      },
    });
  }
  for (let i = 0; i < megadrives; i += 1) {
    cyberware.push({
      id: `cw-md-${i}`,
      type: "cyberware",
      name: "MegaDrive",
      system: {
        isInstalled: true,
        isInstalledInActor: true,
        type: "neuralWare",
      },
    });
  }

  return {
    id: "actor-netrunner",
    name: "Bluescreen",
    isOwner,
    system: {
      stats: { will: { value: 7 }, luck: { value: 6, max: 6 } },
      roleInfo: { activeNetRole: "role-net" },
    },
    itemTypes: {
      role:
        rank > 0
          ? [
              {
                id: "role-net",
                name: "Netrunner",
                system: { mainRoleAbility: "interface", rank },
              },
            ]
          : [
              {
                id: "role-solo",
                name: "Solo",
                system: { mainRoleAbility: "combatAwareness", rank: 4 },
              },
            ],
      skill: [{ name: "Concentration", system: { level: 5 } }],
      cyberdeck: [
        {
          id: "deck-1",
          name: "Militech Paraline",
          system: {
            equipped: "equipped",
            installedItems: { list: withBlackIce ? ["prog-hh"] : [] },
          },
        },
      ],
      program: withBlackIce
        ? [
            {
              id: "prog-hh",
              name: "Hellhound",
              system: {
                class: "blackice",
                isInstalled: true,
                atk: 6,
                def: 2,
                spd: 6,
                rez: { value: 7, max: 7 },
                damage: { standard: "2d6", blackIce: "2d6" },
              },
            },
          ]
        : [],
      cyberware,
      gear: [],
    },
  };
}

describe("Netrunning 2070s (CYBERDECK OS) Engine", () => {
  it("strictly restricts access to owning Netrunner and GM only", () => {
    const netrunnerOwner = makeNetrunnerActor({ rank: 4, isOwner: true });
    const netrunnerOther = makeNetrunnerActor({ rank: 4, isOwner: false });
    const soloOwner = makeNetrunnerActor({ rank: 0, isOwner: true });

    const playerUser = { id: "u1", isGM: false };
    const gmUser = { id: "u-gm", isGM: true };

    expect(canAccessNetrunningDeck(netrunnerOwner, playerUser)).toBe(true);
    expect(canAccessNetrunningDeck(netrunnerOther, playerUser)).toBe(false);
    expect(canAccessNetrunningDeck(soloOwner, playerUser)).toBe(false);
    expect(canAccessNetrunningDeck(netrunnerOther, gmUser)).toBe(true);
    expect(canAccessNetrunningDeck(soloOwner, gmUser)).toBe(true);
    expect(canAccessNetrunningDeck(null, gmUser)).toBe(false);
  });

  it("computes auto-bypass at Interface Rank 3+, MegaDrive count, Black ICE, and Direct Link NET actions", () => {
    const rank2 = computeNeuroportProfile(makeNetrunnerActor({ rank: 2 }));
    const rank3 = computeNeuroportProfile(makeNetrunnerActor({ rank: 3 }));
    const withMd = computeNeuroportProfile(
      makeNetrunnerActor({ rank: 4, megadrives: 2, withBlackIce: true }),
    );

    expect(rank2.autoBypassBaseFirewall).toBe(false);
    expect(rank3.autoBypassBaseFirewall).toBe(true);
    expect(withMd.megadriveCount).toBe(2);
    expect(withMd.hasBlackIce).toBe(true);
    expect(withMd.equippedBlackIce[0].name).toBe("Hellhound");

    expect(
      computeEffectiveNetActions({
        interfaceRank: 4,
        directConnection: false,
        megadriveCount: 2,
      }),
    ).toBe(3);
    expect(
      computeEffectiveNetActions({
        interfaceRank: 4,
        directConnection: true,
        megadriveCount: 0,
      }),
    ).toBe(4);
    expect(
      computeEffectiveNetActions({
        interfaceRank: 4,
        directConnection: true,
        megadriveCount: 2,
      }),
    ).toBe(5);
  });

  it("builds official CEMK Neuroport Architecture floor stacks across presets", () => {
    expect(Object.keys(NETRUNNING_ARCH_PRESETS)).toHaveLength(6);
    expect(NETRUNNING_GM_PRESETS).toHaveLength(5);
    expect(NETRUNNING_QUICKHACKS).toHaveLength(11);

    const basic = buildNeuroportFloors({
      intraIceCount: 0,
      hasBlackIce: false,
      preset: "basic",
    });
    expect(basic.map((f) => f.type)).toEqual(["control"]);

    const ice2Deck = buildNeuroportFloors({
      intraIceCount: 2,
      hasBlackIce: true,
      preset: "ice2_deck",
    });
    expect(ice2Deck.map((f) => f.type)).toEqual([
      "passwall",
      "black_ice",
      "passwall",
      "control",
    ]);
    expect(ice2Deck[0].dv).toBe(8);
    expect(ice2Deck[2].dv).toBe(8);
    expect(ice2Deck[3].dv).toBe(10);

    const ice1Deck = buildNeuroportFloors({
      intraIceCount: 1,
      hasBlackIce: true,
      preset: "ice1_deck",
    });
    expect(ice1Deck.map((f) => f.type)).toEqual([
      "black_ice",
      "passwall",
      "control",
    ]);
    expect(ice1Deck[1].dv).toBe(6);
  });

  it("resolves single-explode/single-fumble 1d10, Jack-In, Breach, Eject, and 60-min lockout", () => {
    expect(resolveD10RollData(10, 7)).toEqual({
      first: 10,
      second: 7,
      total: 17,
      type: "crit",
    });
    expect(resolveD10RollData(1, 8)).toEqual({
      first: 1,
      second: 8,
      total: -7,
      type: "fumble",
    });

    // Rank 2 blocked by base firewall DV 6 (must strictly beat 6)
    const blocked = evaluateJackIn({
      interfaceRank: 2,
      firewallRollTotal: 4,
      atkRollTotal: 9,
      defWill: 5,
      defRollTotal: 2,
    });
    expect(blocked.connected).toBe(false);
    expect(blocked.firewallBlocked).toBe(true);

    // Rank 4 auto-bypasses firewall, fails stealth -> still connects as DETECTED
    const detected = evaluateJackIn({
      interfaceRank: 4,
      atkRollTotal: 3,
      defWill: 6,
      defRollTotal: 5,
    });
    expect(detected.connected).toBe(true);
    expect(detected.autoBypassFirewall).toBe(true);
    expect(detected.status).toBe(NET_CONNECTION_STATUS.DETECTED);

    // Hostile Netrunner always detects intrusion even when stealth roll wins
    const vsNetrunner = evaluateJackIn({
      interfaceRank: 6,
      atkRollTotal: 9,
      defWill: 4,
      defRollTotal: 1,
      targetIsNetrunner: true,
    });
    expect(vsNetrunner.status).toBe(NET_CONNECTION_STATUS.DETECTED);

    // Strict beat DV (`>`): equal to DV fails
    expect(
      evaluateInterfaceCheck({ interfaceRank: 4, rollTotal: 4, dv: 8 }).success,
    ).toBe(false);
    expect(
      evaluateInterfaceCheck({ interfaceRank: 4, rollTotal: 5, dv: 8 }).success,
    ).toBe(true);

    // Eject: target must strictly beat Netrunner
    expect(
      evaluateEjectAttempt({
        targetWill: 6,
        targetConc: 4,
        targetRollTotal: 5,
        runnerInterface: 4,
        runnerRollTotal: 6,
      }).ejected,
    ).toBe(true);

    const lockedUntil = 1000 + LOCKOUT_DURATION_SECONDS;
    expect(isTargetLockedOut(lockedUntil, 1000)).toBe(true);
    expect(getLockoutRemainingMinutes(lockedUntil, 1000)).toBe(60);
    expect(isTargetLockedOut(lockedUntil, lockedUntil)).toBe(false);
  });

  it("filters Short Circuit, Cyberware Malfunction (with child cascade), and Shard Ejection candidates", () => {
    const targetActor = {
      itemTypes: {
        cyberware: [
          {
            id: "np",
            type: "cyberware",
            name: "Neuroport (Gen 3)",
            flags: { "cyberpunk-red-core": { isNeuroport2077: true } },
            system: {
              isInstalled: true,
              isInstalledInActor: true,
              isFoundational: true,
              type: "neuralWare",
            },
          },
          {
            id: "arm",
            type: "cyberware",
            name: "Cyberarm",
            system: {
              isInstalled: true,
              isInstalledInActor: true,
              isFoundational: true,
              type: "cyberArm",
              installedItems: { list: ["mantis"] },
            },
          },
          {
            id: "mantis",
            type: "cyberware",
            name: "Mantis Blade",
            system: {
              isInstalled: true,
              isInstalledInActor: true,
              isFoundational: false,
              type: "cyberArm",
            },
          },
          {
            id: "sandi",
            type: "cyberware",
            name: "Sandevistan",
            system: {
              isInstalled: true,
              isInstalledInActor: true,
              isFoundational: false,
              type: "neuralWare",
            },
          },
          {
            id: "chip1",
            type: "cyberware",
            name: "Skill Chip (Handgun)",
            system: {
              isInstalled: true,
              isInstalledInActor: true,
              isFoundational: false,
              type: "chipware",
            },
          },
        ],
        gear: [{ id: "shard1", name: "Arasaka Memory Shard" }],
      },
    };

    const sc = filterShortCircuitCandidates(targetActor);
    expect(sc.map((c) => c.id)).toEqual(["mantis", "sandi", "chip1"]);

    const mf = filterMalfunctionCandidates(targetActor);
    const armEntry = mf.find((c) => c.id === "arm");
    expect(armEntry).toBeDefined();
    expect(armEntry.limbKind).toBe("arm");
    expect(armEntry.childIds).toEqual(["mantis"]);
    expect(mf.some((c) => c.id === "np")).toBe(false);

    const shards = findTargetShards(targetActor);
    expect(shards.map((s) => s.id)).toEqual(["chip1", "shard1"]);

    const exported = JSON.parse(
      exportNetrunningSessionJSON(
        {
          actorId: "a1",
          callsign: "BLUESCREEN",
          interfaceRank: 4,
          netActions: 3,
          maxNetActions: 3,
          luckCurrent: 6,
          luckMax: 6,
        },
        null,
      ),
    );
    expect(exported.era).toBe("2077-cemk");
    expect(exported.netrunner.callsign).toBe("BLUESCREEN");
  });

  it("never double-applies Luck across Rank 1-2 Firewall and Stealth checks and respects check modifiers", () => {
    // Legacy luckSpent at Rank 2 applies to Firewall check only, never doubled onto Stealth
    const rank2SingleLuck = evaluateJackIn({
      interfaceRank: 2,
      firewallRollTotal: 4,
      atkRollTotal: 5,
      defWill: 6,
      defRollTotal: 2,
      luckSpent: 3,
    });
    expect(rank2SingleLuck.connected).toBe(true);
    expect(rank2SingleLuck.firewallLuckUsed).toBe(3);
    expect(rank2SingleLuck.stealthLuckUsed).toBe(0);
    // atkTotal = 2 + 5 + 0 = 7 vs defTotal = 6 + 2 = 8 -> DETECTED (proves +3 was NOT doubled)
    expect(rank2SingleLuck.atkTotal).toBe(7);
    expect(rank2SingleLuck.status).toBe(NET_CONNECTION_STATUS.DETECTED);

    // Explicit separate luck allocations apply independently to each check
    const rank2SplitLuck = evaluateJackIn({
      interfaceRank: 2,
      firewallRollTotal: 4,
      atkRollTotal: 5,
      defWill: 6,
      defRollTotal: 2,
      firewallLuckSpent: 2,
      stealthLuckSpent: 2,
    });
    expect(rank2SplitLuck.connected).toBe(true);
    expect(rank2SplitLuck.firewallLuckUsed).toBe(2);
    expect(rank2SplitLuck.stealthLuckUsed).toBe(2);
    expect(rank2SplitLuck.atkTotal).toBe(9);
    expect(rank2SplitLuck.status).toBe(NET_CONNECTION_STATUS.STEALTH);

    // Rank 3+ auto-bypasses firewall and applies luckSpent solely to Stealth
    const rank4Luck = evaluateJackIn({
      interfaceRank: 4,
      atkRollTotal: 3,
      defWill: 6,
      defRollTotal: 2,
      luckSpent: 2,
    });
    expect(rank4Luck.firewallLuckUsed).toBe(0);
    expect(rank4Luck.stealthLuckUsed).toBe(2);
    expect(rank4Luck.atkTotal).toBe(9);
    expect(rank4Luck.status).toBe(NET_CONNECTION_STATUS.STEALTH);

    // Direct connection alerts an awake target, but stays STEALTH on an unconscious target
    const awakeDirect = evaluateJackIn({
      interfaceRank: 5,
      atkRollTotal: 9,
      defWill: 4,
      defRollTotal: 1,
      directConnection: true,
      targetUnconscious: false,
    });
    expect(awakeDirect.status).toBe(NET_CONNECTION_STATUS.DETECTED);

    const sleepingDirect = evaluateJackIn({
      interfaceRank: 5,
      atkRollTotal: 9,
      defWill: 4,
      defRollTotal: 1,
      directConnection: true,
      targetUnconscious: true,
    });
    expect(sleepingDirect.status).toBe(NET_CONNECTION_STATUS.STEALTH);

    // Wound / check penalties reduce both Interface checks and Eject defense
    expect(
      evaluateInterfaceCheck({
        interfaceRank: 4,
        rollTotal: 6,
        checkMod: -2,
        dv: 8,
      }).success,
    ).toBe(false);
    expect(
      evaluateEjectAttempt({
        targetWill: 5,
        targetConc: 3,
        targetRollTotal: 4,
        runnerInterface: 5,
        runnerRollTotal: 7,
        runnerMod: -2,
      }).ejected,
    ).toBe(true);
  });
});
