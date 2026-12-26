import { describe, it, expect, vi, afterEach } from "vitest";
import {
  keys,
  roleActions,
  bodyRequired,
  shieldReduction,
  recovery,
  materials,
  droneHit,
  ignoreInjury,
  models,
  caches,
} from "../../src/modules/system/corgo/rules.js";
import {
  conflicts,
  bookMagazine,
  shotDamage,
  fireCost,
  iconic,
  info,
  packPenalty,
  tuneEffects,
  effectiveUsed,
  fireProfile,
} from "../../src/modules/system/corgo/gear.js";
import { collectRoleMods } from "../../src/modules/item/types/role/role-modifiers.js";
import { applyRedModifier } from "../../src/modules/rolls/die/die-red-modifier.js";
import ru from "../../src/lang/ru.json";
import en from "../../src/lang/en.json";
const opts = Object.fromEntries(keys.map((k) => [k, true]));
const actor = (name, rank, abilities = []) => ({
  itemTypes: { role: [{ name, system: { rank, abilities } }] },
});
const gun = (name, weaponType = "heavyPistol") => ({
  name,
  type: "weapon",
  system: { weaponType, isRanged: true },
});
const part = (name, size = 0) => ({
  name,
  type: "itemUpgrade",
  system: { size },
});
const set = (rules, module = false) =>
  vi.stubGlobal("game", {
    ...globalThis.game,
    system: { id: "test" },
    settings: { get: () => rules },
    modules: { get: () => (module ? { api: { corgo: {} } } : undefined) },
  });
afterEach(() => vi.unstubAllGlobals());
describe("Corgo V3 optional rules", () => {
  it("provides unique switches and descriptions in both languages", () => {
    expect(new Set(keys).size).toBe(26);
    for (const k of keys)
      for (const lang of [ru, en])
        for (const suffix of ["", "Info"])
          expect(lang["CPR.corgo." + k + suffix]).toBeTruthy();
  });
  it("checks actual role thresholds and disables actions independently", () => {
    expect(roleActions(actor("Нетраннер", 3), opts)).toMatchObject({
      order: true,
      netTech: false,
      chemistry: false,
    });
    expect(roleActions(actor("Netrunner", 5), opts).netTech).toBe(true);
    expect(roleActions(actor("Exec", 4), opts).crew).toBe(true);
    expect(roleActions(actor("Корпорат", 3), opts).crew).toBe(false);
    expect(roleActions(actor("Medtech", 5), opts)).toMatchObject({
      chemistry: true,
      therapy: false,
    });
    expect(roleActions(actor("Медтех", 6), opts).therapy).toBe(true);
    expect(roleActions(actor("Netrunner", 9), {}).order).toBeFalsy();
  });
  it("uses Solo ranks without changing the saved ability cost", () => {
    const a = actor("Solo", 7, [
      { rank: 3, bonusRatio: 4, universalBonuses: ["fumbleRecovery"] },
      { rank: 4, bonusRatio: 2, universalBonuses: ["damageReduction"] },
    ]);
    const get = () =>
      collectRoleMods(a.itemTypes.role[0], "fumbleRecovery", true)[0].value;
    set({});
    expect(get()).toBe(0);
    set(opts);
    expect(get()).toBe(1);
    expect(recovery(a)).toBe(3);
    expect(shieldReduction(a)).toBe(2);
    expect(a.itemTypes.role[0].system.abilities[0].bonusRatio).toBe(4);
  });
  it("adds exactly one to an attack die of one at five points", async () => {
    const die = {
      faces: 10,
      results: [
        { result: 1, active: true },
        { result: 2, active: true },
      ],
      options: { cprIgnoreCritFail: true, corgoRecovery: true },
    };
    await applyRedModifier(die, "red");
    expect(die.results.map((r) => r.count ?? r.result)).toEqual([2, 2]);
    expect(die.results[0].result).toBe(1);
  });
  it("uses fixed magazine additions for all nine V3 classes", () => {
    const table = {
      heavyPistol: [6, 18, 38, 76],
      heavySmg: [10, 20, 40, 80],
      Crossbow: [5, 11, 19, 39],
      shotgun: [4, 12, 24, 48],
      assaultRifle: [10, 25, 50, 100],
      "Machine Gun": [20, 40, 80, 160],
      sniperRifle: [4, 8, 16, 32],
      grenadeLauncher: [2, 4, 8, 16],
      rocketLauncher: [1, 2, 4, 8],
    };
    for (const [type, values] of Object.entries(table))
      expect(
        [
          "Extended Magazine",
          "Drum Magazine",
          "Belt Box",
          "Backpack Magazine",
        ].map((name) => bookMagazine(gun(type, type), part(name)).value),
      ).toEqual(values);
    expect(
      bookMagazine(gun("Пистолет-пулемёт", "smg"), part("Барабанный магазин"))
        .value,
    ).toBe(20);
    expect(info(part("Карбоновые пластины")).max).toBe(11);
    expect(bookMagazine(gun("Лук", "bow"), part("Барабан"))).toBeNull();
  });
  it("rejects multiple magazines and distinguishes locked weapons", () => {
    const first = part("Extended Magazine"),
      second = part("Drum Magazine");
    expect(conflicts(gun("p"), [], [first, second], opts)).toBe("one");
    expect(
      conflicts(gun("Darra Polytechnic DR5 Nova"), [], [first], opts),
    ).toBe("locked");
    expect(conflicts(gun("p"), [], [first, second], {})).toBe("");
    expect(conflicts(gun("bow", "bow"), [], [part("Bayonet")], opts)).toBe(
      "wrong",
    );
  });
  it("calculates power slots without rewriting the stored slot count", () => {
    const a = gun("A");
    a.system.installedItems = { usedSlots: 3 };
    a.getInstalledItems = () => [part("Power Rebuild", 2)];
    set(opts);
    expect(effectiveUsed(a)).toBe(2);
    set({});
    expect(effectiveUsed(a)).toBe(3);
  });
  it("does not mistake the default shield HP field on armor for a shield", () => {
    const armor = {
      type: "armor",
      system: {
        isShield: false,
        shieldHitPoints: { max: 10 },
        bodyLocation: { sp: 11, ablation: 5 },
      },
    };
    expect(conflicts(armor, [], [part("Carbon Plated")], opts)).toBe("");
    expect(conflicts(armor, [], [part("Armored Hide")], opts)).toBe("wrong");
    expect(
      conflicts(armor, [part("Dragon Skin")], [part("Combat Weave")], opts),
    ).toBe("one");
    expect(
      conflicts(armor, [], [part("Nanoweave Rebuild (Padded)")], opts),
    ).toBe("wrong");
    armor.system.isShield = true;
    expect(conflicts(armor, [], [part("Armored Hide")], opts)).toBe("");
  });
  it("checks weapon, vehicle and chrome conflicts without conflating ordinary attachments", () => {
    expect(
      conflicts(gun("a"), [part("Gambiteer")], [part("Low Latency")], opts),
    ).toBe("one");
    expect(
      conflicts(
        { type: "vehicle", system: {} },
        [part("AUTOLOADER")],
        [part("BARBED WIRE TRIM")],
        opts,
      ),
    ).toBe("one");
    const socket = { type: "cyberware", name: "C-Link Socket" };
    expect(conflicts({ system: {} }, [socket], [socket], opts)).toBe(
      "duplicate",
    );
  });
  it("prevents duplicate automation with the companion module", () => {
    const g = gun("Techtronika RT-46 Burya");
    g.system.equipped = "equipped";
    g.getInstalledItems = () => [part("Backpack Magazine")];
    const a = {
      system: { stats: { body: { value: 12 } } },
      itemTypes: { weapon: [g] },
    };
    set(opts);
    expect(packPenalty(a, "dex")).toBe(-1);
    expect(packPenalty(a, "ref")).toBe(0);
    expect(fireProfile(g).dl).toBe(1);
    set(opts, true);
    expect(packPenalty(a, "dex")).toBe(0);
    expect(fireProfile(g)).toEqual({});
  });
  it("keeps weapon-specific damage modifiers and ammo costs separate", () => {
    expect(shotDamage("6d6+3", { dl: 1 })).toBe("6d6dl1+3");
    expect(shotDamage("6d6dl1", { dl: 1 })).toBe("6d6dl1");
    expect(fireCost(info(gun("Budget Arms Fatality")), "auto")).toBe(6);
    expect(fireCost({ shot: 1, aimCost: 3 }, "aim")).toBe(3);
    expect(
      iconic({
        name: "x",
        flags: { "cpr-night-city-2077": { original: "Scalpel" } },
      }),
    ).toBe(true);
  });
  it("matches V3 recoil and weapon tuning examples", () => {
    expect(bodyRequired(4, true, 2, false, 0)).toBe(11);
    expect(bodyRequired(4, false, 2, false, 0)).toBe(9);
    expect(tuneEffects("BAAA")).toMatchObject({
      attack: -1,
      slots: 1,
      bonus: 3,
      slow: true,
    });
    expect(tuneEffects("ABBB")).toMatchObject({
      attack: 1,
      bonus: -3,
      heavy: true,
      ablate: 1,
    });
    expect(materials(500)).toEqual({ upgrade: 500, make: 100 });
  });
  it("handles immunity, head damage, SP and cash estimates independently", () => {
    expect(models.combat).toEqual([4, 11, 30, 14]);
    expect(ignoreInjury("environment", "lostEye")).toBe(true);
    expect(ignoreInjury("drone", "concussion")).toBe(true);
    expect(ignoreInjury("drone", "lostEye")).toBe(false);
    expect(droneHit("combat", { hp: 30, sp: 11 }, 15, true, true)).toEqual({
      model: "combat",
      hp: 17,
      sp: 10,
    });
    expect(caches).toEqual([500, 100, 500, 100, 1000, null]);
  });
});
