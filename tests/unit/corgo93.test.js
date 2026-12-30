import { it, describe, expect } from "vitest";
import { cards } from "../../src/modules/automation/data.js";
import {
  card,
  sys,
  extra,
  movement,
  rollStart,
  armorBonus,
  initialReduction,
} from "../../src/modules/automation/rules.js";
import { threshold } from "../../src/modules/automation/c93/dv.js";
import {
  ids,
  profile,
  slot,
  has,
  accepts,
  burn,
  range,
  skillBonuses,
  online,
} from "../../src/modules/automation/c93/profiles.js";
import {
  shotProfile,
  shotRules,
  sourceOf,
  optic,
} from "../../src/modules/automation/c93/rolls.js";
const actor = (modes = []) => ({
  flags: { [sys]: { six: { loadout: { modes } } } },
  items: [],
  itemTypes: { skill: [], criticalInjury: [] },
  system: {
    stats: { tech: { value: 8 }, int: { value: 4 }, body: { value: 12 } },
    derivedStats: { hp: { value: 10 } },
  },
});
function wear(a, n, patch = {}, flags = {}) {
  const row = cards[n],
    obj = {
      actor: a,
      parent: a,
      type: row.type,
      id: row.id,
      name: row.ru,
      system: { equipped: "equipped", ...patch },
      flags: { [sys]: { sixGear: flags } },
    };
  a.items.push(obj);
  return obj;
}
const skill = (a, name, ctx = {}) =>
  skillBonuses(a, { name }, { d: 5, ...ctx }).reduce((v, x) => v + x.value, 0);
describe("CORGO • происхождение и состояние", () => {
  it("tracks the audited set", () => expect(new Set(ids).size).toBe(93));
  for (const n of ids)
    it(cards[n].ru, () => {
      const a = actor(),
        doc = wear(a, n);
      expect(profile(doc)).toBe(n);
      expect(card({ name: cards[n].name })).toBe(n);
      expect(
        profile({
          _stats: { compendiumSource: "Compendium.corgo.Item." + doc.id },
          name: "новое имя",
        }),
      ).toBe(n);
      expect(online(a, doc)).toBe(true);
      doc.system.equipped = "owned";
      expect(online(a, doc)).toBe(false);
      doc.system.isInstalledInActor = true;
      expect(has(a, n)).toBe(true);
      doc.system.disabled = true;
      expect(has(a, n)).toBe(false);
    });
});
describe("CORGO • бой и снаряжение", () => {
  it("reads ordinary and optional range bands", () => {
    expect(threshold("DV Long-Barrel Pistol", 6)).toBe(14);
    expect(threshold("DV Subcompact SMG", 6.01)).toBe(13);
    expect(threshold("DV Battle Rifle", 26)).toBe(14);
    expect(threshold("DV Pistol", 402)).toBeNull();
    expect(threshold("DV Pistol", null)).toBeNull();
  });
  it("range uses centres, elevation and scene identity", () => {
    const parent = { grid: { size: 100, distance: 2 } },
      u = { parent, x: 0, y: 0, width: 1, height: 1 };
    expect(range(u, { ...u, x: 150, elevation: 4 })).toBe(5);
    expect(range(u, { ...u, parent: {} })).toBeNull();
  });
  it("sight cannot double count enhancement and is absent on auditory checks", () => {
    const a = actor(["small", "hazard", "ambush"]);
    for (const n of [66, 78, 79, 82, 133]) wear(a, n);
    expect(skill(a, "Perception")).toBe(10);
    expect(skill(a, "Perception", { d: 13 })).toBe(9);
    a.flags[sys].six.loadout.modes.push("hearing");
    expect(skill(a, "Perception")).toBe(2);
  });
  it("specialized checks", () => {
    const a = actor(["braindance", "drone", "throw"]);
    for (const n of [74, 113, 130]) wear(a, n);
    expect(skill(a, "Athletics")).toBe(2);
    a.itemTypes.skill.push({
      name: "Electronics/Security Tech",
      system: { level: 6 },
    });
    expect(skill(a, "Athletics")).toBe(4);
  });
  it("modes switch style bonuses", () => {
    const a = actor();
    wear(a, 25);
    wear(a, 59);
    expect(extra(a, "Wardrobe & Style")).toBe(-2);
    a.flags[sys].six.loadout.modes = ["concealed", "glow"];
    expect(extra(a, "Wardrobe & Style")).toBe(2);
    expect(skill(a, "Stealth")).toBe(-2);
  });
  it("visor and multiple protection sources", () => {
    const a = actor(),
      b = actor();
    wear(b, 92, {}, { closed: true });
    expect(skill(a, "Lip Reading", { target: b })).toBe(-2);
    wear(b, 87);
    expect(initialReduction(b, { criticalName: "Broken Ribs" })).toBe(5);
    expect(initialReduction(b, { criticalName: "Broken Leg" })).toBe(0);
  });
  for (const n of [41, 42, 43, 44])
    it("HVAP " + n, () => {
      const a = actor(),
        gun = wear(a, 9, {
          weaponSkill: "Handgun",
          isRanged: true,
          dvTable: "DV Pistol",
        }),
        ammo = wear(a, n, { type: "armorPiercing" });
      gun.getInstalledItems = (k) => (k === "ammo" ? [ammo] : []);
      const shot = (type) => shotProfile(a, gun, type, { d: 5 });
      expect(shot("attack").bonuses).toHaveLength(0);
      a.itemTypes.skill.push({ name: "Handgun", system: { level: 7 } });
      expect(shot("attack").bonuses[0].value).toBe(1);
      expect(shot("aimed").bonuses[0].value).toBe(2);
      expect(shot("aimed").evade).toBe(-2);
      expect(shot("autofire").bonuses).toHaveLength(0);
    });
  it("parallax only changes the aimed table", () => {
    const a = actor(),
      i = wear(a, 9, { dvTable: "DV Pistol" });
    wear(a, 6, {}, { host: i.id });
    expect(optic(i, true)).toBe("DV Subcompact SMG");
    expect(optic(i, false)).toBe("DV Pistol");
  });
  it("bonus windows and smart-ammo countermeasures", () => {
    const a = actor(),
      b = actor(),
      i = wear(a, 9, { isRanged: true });
    wear(a, 81);
    wear(a, 85);
    wear(b, 96);
    wear(b, 135);
    i.getInstalledItems = (k) =>
      k === "ammo" ? [{ system: { type: "smart" } }] : [];
    const at = (d) =>
      shotProfile(a, i, "attack", { d, target: b }).bonuses.map((v) => v.value);
    expect(at(12)).toEqual([-2]);
    expect(at(13)).toEqual([1, -2]);
    expect(at(50)).toEqual([1, -2]);
    expect(at(51)).toEqual([-2]);
  });
  it("checks real hosts, not other weapons or loose mods", () => {
    const a = actor(),
      w = wear(a, 107, { weaponSkill: "Brawling" }),
      blade = wear(a, 116);
    for (const n of [109, 112]) wear(a, n, {}, { host: w.id });
    wear(a, 114, {}, { host: blade.id });
    wear(a, 88);
    expect(shotRules(a, w)).toMatchObject({
      extraSP: 1,
      hyper: true,
      edge: false,
      marrow: true,
    });
    expect(shotRules(a, blade)).toMatchObject({
      extraSP: 0,
      hyper: false,
      edge: true,
    });
    expect(shotRules(a, wear(a, 29, { isRanged: true })).headChoices).toBe(2);
  });
  it("initiative, fire and repair eligibility", () => {
    const a = actor();
    wear(a, 9);
    wear(a, 67);
    expect(rollStart(a)).toBe(3);
    wear(a, 111);
    expect(burn(a, 5)).toBe(3);
    const i = wear(a, 98, { isBodyLocation: true, bodyLocation: { sp: 12 } });
    i.name = "Subdermal Armor";
    wear(a, 100, {}, { host: i.id });
    expect(burn(a, 5)).toBe(0);
    expect(armorBonus(i, "body")).toBe(1);
  });
  it("evacuation exempts movement but not ordinary wounds", () => {
    const a = actor();
    a.itemTypes.criticalInjury.push({ name: "Broken Ribs" });
    wear(a, 94);
    expect(movement(a, 5).damage).toBe(5);
    a.system.derivedStats.hp.value = 0;
    expect(movement(a, 5).damage).toBe(0);
  });
  it("only compatible upgrades fit", () => {
    const a = actor(),
      w = wear(a, 9, { isRanged: true, handsReq: 1 });
    expect(accepts(wear(a, 31), w)).toBe(true);
    expect(accepts(wear(a, 126), w)).toBe(false);
    expect(accepts(wear(a, 127), w)).toBe(true);
    expect(
      accepts(wear(a, 69), { type: "program", system: { type: "booster" } }),
    ).toBe(true);
    expect(accepts(wear(a, 64), w)).toBe(false);
    expect(slot(null)).toEqual({});
  });
  it("refuses arbitrary document paths", () => {
    expect(sourceOf({ weaponRef: "Item.notActor" })).toBeNull();
  });
});
