import { describe, expect, it } from "vitest";
import {
  RIPPERDOC_BODY_VARIANTS,
  RIPPERDOC_ZONES,
  buildCyanLadder,
  buildHumanityLadder,
  buildRipperdocData,
  resolveBodyVariant,
  valueToLadderTopPct,
} from "../../src/modules/actor/sheet/blocks/character/character-ripperdoc-data.js";

function makeActorFixture() {
  const items = [
    {
      id: "nl-1",
      name: "Neural Link",
      type: "cyberware",
      img: "icons/neural.svg",
      system: {
        type: "neuralWare",
        core: false,
        isFoundational: true,
        isInstalled: true,
        isInstalledInActor: true,
        humanityLoss: { static: 7, roll: "2d6" },
        installedItems: { allowed: true, slots: 5, usedSlots: 2, list: ["opt-1"] },
      },
    },
    {
      id: "opt-1",
      name: "Kerenzikov",
      type: "cyberware",
      img: "icons/kerenzikov.svg",
      system: {
        type: "neuralWare",
        core: false,
        isFoundational: false,
        isInstalled: true,
        isInstalledInActor: true,
        installedIn: ["nl-1"],
        humanityLoss: { static: 14, roll: "4d6" },
        installedItems: { allowed: false, slots: 0, usedSlots: 0, list: [] },
      },
    },
    {
      id: "uninst-1",
      name: "Sandevistan",
      type: "cyberware",
      img: "icons/sandevistan.svg",
      system: {
        type: "neuralWare",
        core: false,
        isFoundational: false,
        isInstalled: false,
        isInstalledInActor: false,
        humanityLoss: { static: 7, roll: "2d6" },
      },
    },
    {
      id: "core-int",
      name: "Internal Cyberware",
      type: "cyberware",
      img: "icons/core.svg",
      system: {
        type: "cyberwareInternal",
        core: true,
        isFoundational: true,
        isInstalled: true,
        isInstalledInActor: true,
        humanityLoss: { static: 0, roll: "0" },
        installedItems: { allowed: true, slots: 7, usedSlots: 1, list: ["int-1"] },
      },
    },
    {
      id: "int-1",
      name: "Nasal Filters",
      type: "cyberware",
      img: "icons/filters.svg",
      system: {
        type: "cyberwareInternal",
        core: false,
        isFoundational: false,
        isInstalled: true,
        isInstalledInActor: true,
        installedIn: ["core-int"],
        humanityLoss: { static: 2, roll: "1d6/2" },
        installedItems: { allowed: false, slots: 0, usedSlots: 0, list: [] },
      },
    },
    {
      id: "borg-1",
      name: "Linear Frame Sigma",
      type: "cyberware",
      img: "icons/frame.svg",
      system: {
        type: "borgware",
        core: false,
        isFoundational: true,
        isInstalled: true,
        isInstalledInActor: true,
        humanityLoss: { static: 14, roll: "4d6" },
        installedItems: { allowed: false, slots: 0, usedSlots: 0, list: [] },
      },
    },
  ];

  const byId = new Map(items.map((item) => [item.id, item]));

  return {
    id: "actor-v",
    getOwnedItem: (id) => byId.get(id) ?? null,
    itemTypes: {
      cyberware: items,
      itemUpgrade: [],
    },
    system: {
      installedItems: {
        list: ["nl-1", "core-int", "borg-1"],
      },
      stats: {
        emp: { value: 4, max: 6 },
      },
      derivedStats: {
        humanity: { value: 38, max: 50 },
      },
      externalData: {
        currentArmorHead: { value: 11, max: 11 },
        currentArmorBody: { value: 11, max: 11 },
      },
    },
  };
}

describe("character-ripperdoc-data", () => {
  it("maps all 9 official CPR cyberware zones across left and right columns", () => {
    const allZones = [...RIPPERDOC_ZONES.left, ...RIPPERDOC_ZONES.right];
    expect(RIPPERDOC_ZONES.left).toHaveLength(5);
    expect(RIPPERDOC_ZONES.right).toHaveLength(4);
    expect(allZones).toHaveLength(9);

    const types = new Set(allZones.map((z) => z.type));
    expect(types.size).toBe(9);
    const hotspots = new Set(allZones.map((z) => z.hotspot));
    expect(hotspots.size).toBe(9);
  });

  it("builds a 22-segment humanity ladder distinguishing locked, lost, active, and danger states", () => {
    const ladder = buildHumanityLadder({
      current: 38,
      max: 50,
      baseMax: 60,
      chromePenalty: 10,
    });
    expect(ladder).toHaveLength(22);
    expect(ladder[0].state).toBe("locked");
    expect(ladder.some((s) => s.state === "lost")).toBe(true);
    expect(ladder.some((s) => s.state === "active")).toBe(true);
    expect(ladder.at(-1).state).toBe("active");

    const criticalLadder = buildHumanityLadder({
      current: 12,
      max: 50,
      baseMax: 60,
      chromePenalty: 10,
    });
    expect(criticalLadder.some((s) => s.state === "active")).toBe(false);
    expect(criticalLadder.filter((s) => s.state === "danger").length).toBeGreaterThan(0);
  });

  it("builds a 22-segment cyan armor/chrome ladder clamped between 0 and max", () => {
    const full = buildCyanLadder({ value: 30, max: 22 });
    expect(full).toHaveLength(22);
    expect(full.every((s) => s.filled)).toBe(true);

    const half = buildCyanLadder({ value: 11, max: 22 });
    expect(half.filter((s) => s.filled)).toHaveLength(11);

    const empty = buildCyanLadder({ value: 0, max: 22 });
    expect(empty.every((s) => !s.filled)).toBe(true);
  });

  it("collects foundational + nested option tiles, skips core containers, and computes penalties & therapy state", () => {
    const data = buildRipperdocData(makeActorFixture());

    const neuralZone = data.leftZones.find((z) => z.type === "neuralWare");
    expect(neuralZone.tiles).toHaveLength(2);
    expect(neuralZone.tiles[0]).toMatchObject({
      id: "nl-1",
      tier: "foundational",
      usedSlots: 2,
      maxSlots: 5,
      hasSlots: true,
    });
    expect(neuralZone.tiles[1]).toMatchObject({
      id: "opt-1",
      tier: "option",
      parentId: "nl-1",
      isOption: true,
    });
    expect(neuralZone.ownedUninstalledCount).toBe(1);
    expect(neuralZone.hasOwnedUninstalled).toBe(true);
    expect(neuralZone.emptySlots.filter((s) => s.isOptionSlot)).toHaveLength(2);

    const internalZone = data.leftZones.find((z) => z.type === "cyberwareInternal");
    // Core container is hidden; its child Nasal Filters is surfaced as a tile.
    expect(internalZone.tiles).toHaveLength(1);
    expect(internalZone.tiles[0].id).toBe("int-1");

    const borgZone = data.leftZones.find((z) => z.type === "borgware");
    expect(borgZone.tiles).toHaveLength(1);
    expect(borgZone.tiles[0].tier).toBe("borgware");

    // 3 HL-bearing regular implants (2 each) + 1 borgware (4) = 10 max HL penalty.
    expect(data.summary.chromePenalty).toBe(10);
    expect(data.summary.installedCount).toBe(4);
    expect(data.humanity.recoverable).toBe(12);
    expect(data.humanity.canTherapy).toBe(true);
    expect(data.humanity.isCritical).toBe(false);
    expect(data.armor.total).toBe(22);
    expect(data.armor.ladder.every((s) => s.filled)).toBe(true);
  });

  it("flags cyberpsychosis risk and disables therapy when humanity is already at max", () => {
    const actor = makeActorFixture();
    actor.system.stats.emp.value = 1;
    actor.system.derivedStats.humanity = { value: 16, max: 16 };
    actor.system.externalData.currentArmorHead = { value: 0, max: 0 };
    actor.system.externalData.currentArmorBody = { value: 0, max: 0 };

    const data = buildRipperdocData(actor);
    expect(data.humanity.isCritical).toBe(true);
    expect(data.humanity.canTherapy).toBe(false);
    // Unarmored fallback uses installed cyberware rating on the cyan ladder.
    expect(data.armor.total).toBe(0);
    expect(data.armor.ladder.some((s) => s.filled)).toBe(true);
  });

  it("resolves body silhouette variants, hotspot progression levels, and floating ladder marker positions", () => {
    expect(valueToLadderTopPct(60, 60)).toBe(6);
    expect(valueToLadderTopPct(0, 60)).toBe(90);
    expect(valueToLadderTopPct(30, 60)).toBe(50);

    const actor = makeActorFixture();
    // Only female / male body silhouettes exist; defaults to "female" even with borgware installed.
    expect(Object.keys(RIPPERDOC_BODY_VARIANTS)).toEqual(["female", "male"]);
    expect(resolveBodyVariant(actor, "")).toBe("female");
    expect(resolveBodyVariant(actor, "borg")).toBe("female");
    expect(resolveBodyVariant(actor, "male")).toBe("male");
    actor.getFlag = () => "male";
    expect(resolveBodyVariant(actor, "")).toBe("male");
    actor.getFlag = () => "borg";
    expect(resolveBodyVariant(actor, "")).toBe("female");

    const data = buildRipperdocData(actor, { manifestCollapsed: true });
    expect(data.manifestCollapsed).toBe(true);
    expect(data.body.variant).toBe("female");
    expect(data.body.img).toBe(RIPPERDOC_BODY_VARIANTS.female);
    expect(data.body.isFemale).toBe(true);
    expect(data.body.isMale).toBe(false);

    // Floating badges stay vertically separated even when current is near max.
    expect(
      Math.abs(data.humanity.currentMarkerPct - data.humanity.maxMarkerPct),
    ).toBeGreaterThanOrEqual(15);

    // Hotspot levels reflect chrome state (borgware => overload, neural => active, empty => empty).
    const borgNode = data.hotspots.find((h) => h.id === "frame");
    const neuralNode = data.hotspots.find((h) => h.id === "head");
    const legNode = data.hotspots.find((h) => h.id === "legs");
    expect(borgNode.level).toBe("overload");
    expect(neuralNode.level).toBe("active");
    expect(neuralNode.totalHL).toBe(21);
    expect(legNode.level).toBe("empty");
  });
});
