import { describe, expect, it } from "vitest";
import {
  GEAR_SLOT_META,
  INVENTORY_HERO_VARIANTS,
  buildGearLoadoutData,
  itemMatchesGearSlot,
} from "../../src/modules/actor/sheet/blocks/character/character-gear-data.js";

function makeInventoryActorFixture() {
  const weapons = [
    {
      id: "w-1",
      name: "Malorian Arms 3516",
      type: "weapon",
      img: "icons/pistol.svg",
      system: {
        equipped: "equipped",
        weaponType: "vHeavyPistol",
        damage: "5d6",
        rof: 1,
        quality: "excellent",
        isRanged: true,
        hasAmmoLoaded: true,
        magazine: { value: 6, max: 8 },
        installedItems: { slots: 3, list: ["upg-1", "upg-2"] },
        price: { market: 10000 },
      },
    },
    {
      id: "w-2",
      name: "Militech M-179E",
      type: "weapon",
      img: "icons/rifle.svg",
      system: {
        equipped: "equipped",
        weaponType: "assaultRifle",
        damage: "5d6",
        rof: 1,
        quality: "standard",
        isRanged: true,
        hasAmmoLoaded: true,
        magazine: { value: 0, max: 25 },
        installedItems: { slots: 3, list: [] },
        price: { market: 1000 },
      },
    },
    {
      id: "w-3",
      name: "Mono-Katana",
      type: "weapon",
      img: "icons/katana.svg",
      system: {
        equipped: "carried",
        weaponType: "heavyMelee",
        damage: "3d6",
        rof: 2,
        isRanged: false,
        price: { market: 500 },
      },
    },
  ];

  const armor = [
    {
      id: "a-head",
      name: "Light Armorjack Helmet",
      type: "armor",
      img: "icons/helmet.svg",
      system: {
        equipped: "equipped",
        isHeadLocation: true,
        isBodyLocation: false,
        isShield: false,
        isTracked: true,
        headLocation: { sp: 11, ablation: 0 },
        price: { market: 100 },
      },
    },
    {
      id: "a-body",
      name: "Light Armorjack Body",
      type: "armor",
      img: "icons/jacket.svg",
      system: {
        equipped: "equipped",
        isHeadLocation: false,
        isBodyLocation: true,
        isShield: false,
        isTracked: true,
        bodyLocation: { sp: 11, ablation: 3 },
        price: { market: 100 },
      },
    },
    {
      id: "a-shield",
      name: "Bulletproof Shield",
      type: "armor",
      img: "icons/shield.svg",
      system: {
        equipped: "equipped",
        isHeadLocation: false,
        isBodyLocation: false,
        isShield: true,
        shieldHitPoints: { value: 10, max: 10 },
        price: { market: 100 },
      },
    },
  ];

  const clothing = [
    {
      id: "c-hat",
      name: "Nomad Stetson",
      type: "clothing",
      img: "icons/hat.svg",
      system: { equipped: "equipped", type: "hats", style: "nomadLeathers", amount: 1 },
    },
    {
      id: "c-jacket",
      name: "Samurai Jacket",
      type: "clothing",
      img: "icons/samurai.svg",
      system: { equipped: "equipped", type: "jacket", style: "urbanFlash", amount: 1 },
    },
    {
      id: "c-pants",
      name: "Cargo Pants",
      type: "clothing",
      img: "icons/pants.svg",
      system: { equipped: "equipped", type: "bottoms", style: "genericChic", amount: 1 },
    },
    {
      id: "c-boots",
      name: "Combat Boots",
      type: "clothing",
      img: "icons/boots.svg",
      system: { equipped: "carried", type: "footwear", style: "nomadLeathers", amount: 1 },
    },
  ];

  const drugs = [
    {
      id: "d-1",
      name: "Speedheal",
      type: "drug",
      img: "icons/speedheal.svg",
      system: { equipped: "equipped", amount: 3, price: { market: 100 } },
    },
  ];

  const gear = [
    {
      id: "g-1",
      name: "Agent",
      type: "gear",
      img: "icons/agent.svg",
      system: { equipped: "equipped", amount: 1, price: { market: 100 } },
    },
  ];

  const cyberdeck = [
    {
      id: "cd-1",
      name: "Kirama Advanced Deck",
      type: "cyberdeck",
      img: "icons/deck.svg",
      system: {
        equipped: "equipped",
        installedItems: { slots: 7, usedSlots: 4, list: ["p1", "p2", "p3", "p4"] },
        price: { market: 500 },
      },
    },
  ];

  return {
    name: "V // MERC",
    img: "tokens/v.webp",
    itemTypes: {
      weapon: weapons,
      armor,
      clothing,
      drug: drugs,
      gear,
      cyberdeck,
      vehicle: [],
      ammo: [],
      cyberware: [],
      program: [],
      itemUpgrade: [],
      netarch: [],
    },
    system: {
      stats: { move: { value: 7 } },
      derivedStats: {
        hp: { value: 18, max: 45 },
        humanity: { value: 42, max: 52 },
      },
      externalData: {
        currentArmorHead: { value: 11, max: 11 },
        currentArmorBody: { value: 8, max: 11 },
      },
      wealth: { value: 35171 },
    },
  };
}

describe("character-gear-data", () => {
  it("matches CPR items cleanly to each paper-doll slot definition", () => {
    expect(Object.keys(GEAR_SLOT_META)).toHaveLength(10);
    expect(
      itemMatchesGearSlot(
        { type: "armor", system: { isHeadLocation: true, isBodyLocation: false } },
        "headArmor",
      ),
    ).toBe(true);
    expect(
      itemMatchesGearSlot(
        { type: "armor", system: { isHeadLocation: false, isBodyLocation: true } },
        "headArmor",
      ),
    ).toBe(false);
    expect(
      itemMatchesGearSlot({ type: "clothing", system: { type: "hats" } }, "headWear"),
    ).toBe(true);
    expect(
      itemMatchesGearSlot({ type: "clothing", system: { type: "footwear" } }, "headWear"),
    ).toBe(false);
    expect(
      itemMatchesGearSlot({ type: "armor", system: { isShield: true } }, "special"),
    ).toBe(true);
  });

  it("builds 3 weapon holsters, 2x2 armor/clothing paper-doll, quick access, cyberdeck dots, and stats", () => {
    const data = buildGearLoadoutData(makeInventoryActorFixture());

    // Weapons: 2 equipped + 1 empty holster = 3 total slots, 1 carried weapon available.
    expect(data.weapons).toHaveLength(3);
    expect(data.weaponsEquippedCount).toBe(2);
    expect(data.unequippedWeaponsCount).toBe(1);
    expect(data.weapons[0]).toMatchObject({
      filled: true,
      tier: "gold",
      damage: "5d6",
      ammoDisplay: "6/8",
      isEmpty: false,
    });
    expect(data.weapons[0].modDots.filter((d) => d.filled)).toHaveLength(2);
    expect(data.weapons[1].isEmpty).toBe(true);
    expect(data.weapons[2].filled).toBe(false);

    // Paper-doll slots
    expect(data.paperDoll.head[0]).toMatchObject({
      filled: true,
      badge: "11/11",
      tier: "gold",
      isAblated: false,
    });
    expect(data.paperDoll.head[1]).toMatchObject({ filled: true, name: "Nomad Stetson" });
    expect(data.paperDoll.upperBody[0]).toMatchObject({
      filled: true,
      badge: "8/11",
      isAblated: true,
    });
    expect(data.paperDoll.upperBody[1]).toMatchObject({ filled: true, tier: "gold" });
    expect(data.paperDoll.lowerBody[0].filled).toBe(true);
    // Footwear is carried (not equipped), so slot is empty with +1 available badge!
    expect(data.paperDoll.lowerBody[1]).toMatchObject({
      filled: false,
      availableCount: 1,
    });
    expect(data.paperDoll.special).toMatchObject({
      filled: true,
      badge: "10/10",
      tier: "crimson",
    });

    // Quick access (Speedheal x3 + Agent)
    expect(data.quickAccess[0]).toMatchObject({
      filled: true,
      name: "Speedheal",
      amount: 3,
      showAmount: true,
    });
    expect(data.quickAccess[1]).toMatchObject({ filled: true, name: "Agent" });

    // Cyberdeck with 4/7 installed -> 4 filled dots + 2 open dots out of 6
    expect(data.cyberdeck).toMatchObject({
      filled: true,
      usedSlots: 4,
      maxSlots: 7,
    });
    expect(data.cyberdeck.dots.filter((d) => d.filled)).toHaveLength(4);
    expect(data.cyberdeck.dots.filter((d) => d.open)).toHaveLength(2);

    // Telemetry stats
    expect(data.stats).toMatchObject({
      armorTotal: 19,
      hpCurrent: 18,
      hpMax: 45,
      moveMeters: 14,
      eurobucks: 35171,
    });
  });

  it("synchronizes inventory avatar gender/body with the shared ripperdocBody flag and supports portrait override", () => {
    const actor = makeInventoryActorFixture();

    // Default (no flag) -> female holo-avatar; only female and male variants exist
    expect(Object.keys(INVENTORY_HERO_VARIANTS)).toEqual(["female", "male"]);
    const defaultData = buildGearLoadoutData(actor);
    expect(defaultData.bodyVariant).toBe("female");
    expect(defaultData.isHeroFemale).toBe(true);
    expect(defaultData.characterImg).toBe(INVENTORY_HERO_VARIANTS.female);

    // Flag set to male in Ripperdoc -> Inventory automatically shows male holo-avatar
    actor.getFlag = (_scope, key) => (key === "ripperdocBody" ? "male" : undefined);
    const maleData = buildGearLoadoutData(actor);
    expect(maleData.bodyVariant).toBe("male");
    expect(maleData.isHeroMale).toBe(true);
    expect(maleData.characterImg).toBe(INVENTORY_HERO_VARIANTS.male);

    // Portrait mode displays actor.img without losing synced bodyVariant
    const portraitData = buildGearLoadoutData(actor, { heroMode: "portrait" });
    expect(portraitData.isHeroPortrait).toBe(true);
    expect(portraitData.bodyVariant).toBe("male");
    expect(portraitData.characterImg).toBe("tokens/v.webp");
  });
});
