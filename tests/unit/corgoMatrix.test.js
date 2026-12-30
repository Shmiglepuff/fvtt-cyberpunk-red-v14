import { it, describe, expect, vi, afterEach } from "vitest";
import { cards } from "../../src/modules/automation/data.js";
import {
  sys,
  installed,
  shieldHost,
  shieldReady,
  grip,
  helmet,
  rollStart,
  linkedArmor,
  round,
} from "../../src/modules/automation/rules.js";
import {
  readyPair,
  online,
  turn,
  burn,
} from "../../src/modules/automation/c93/profiles.js";
function fixture() {
  const items = [],
    a = {
      items,
      itemTypes: {
        role: [],
        skill: ["Evasion", "Melee Weapon"].map((name) => ({
          name,
          system: { level: 8 },
        })),
      },
      flags: { [sys]: { six: {} } },
    };
  items.get = (id) => items.find((x) => x.id === id);
  function add(n, system = {}, g = {}) {
    const row = cards[n];
    const i = {
      id: "doc" + items.length,
      name: row.name,
      actor: a,
      parent: a,
      type: row.type,
      system: { equipped: "equipped", installedItems: { list: [] }, ...system },
      flags: { [sys]: { sixGear: g } },
    };
    items.push(i);
    return i;
  }
  function mount(n, parent) {
    const item = add(n, { equipped: "owned" }, { host: parent.id });
    parent.system.installedItems.list.push(item.id);
    return item;
  }
  return { a, add, mount };
}
afterEach(() => vi.unstubAllGlobals());
describe("CORGO • сочетания предметов в бою", () => {
  it("selects just one qualified helmet and transfers the bonus", () => {
    const { a, add } = fixture(),
      simple = add(53),
      advanced = add(135),
      other = add(135);
    const active = () => a.items.filter(helmet);
    expect(active()).toEqual([advanced]);
    a.items.reverse();
    expect(active()).toEqual([advanced]);
    advanced.system.disabled = true;
    expect(active()).toEqual([other]);
    a.itemTypes.skill[0].system.level = 3;
    expect(active()).toEqual([simple]);
    simple.system.equipped = "owned";
    expect(active()).toHaveLength(0);
  });
  it("does not grant a second hand cost and keeps the movement limit for the round", () => {
    const { a, add } = fixture(),
      gun = add(19, { handsReq: 2, isRanged: true }),
      shield = add(
        2,
        { shieldHitPoints: { value: 15 }, isShield: true },
        { host: gun.id },
      );
    const combat = { id: "c", round: 1, started: true };
    vi.stubGlobal("game", { combat });
    expect(grip(shield)).toBe(0);
    expect(shieldReady(a, shield)).toBe(true);
    a.flags[sys].six = { shieldRound: round(), shieldMeters: 5, meters: 0 };
    expect(shieldReady(a, shield)).toBe(false);
    combat.round++;
    expect(shieldReady(a, shield)).toBe(true);
    gun.system.equipped = "owned";
    expect(shieldReady(a, shield)).toBe(false);
    gun.system.equipped = "equipped";
    shield.system.shieldHitPoints.value = 0;
    expect(shieldReady(a, shield)).toBe(false);
    gun.system.dvTable = "DV SMG";
    expect(shieldHost(gun)).toBe(false);
  });
  it("does not leave an upgrade active when detached, stowed or deleted", () => {
    const { a, add, mount } = fixture(),
      i = add(98),
      mod = mount(103, i);
    expect(installed(a, mod)).toBe(true);
    i.system.equipped = "owned";
    expect(online(a, mod)).toBe(false);
    i.system.equipped = "equipped";
    i.system.installedItems.list = [];
    expect(installed(a, mod)).toBe(false);
    a.items.shift();
    expect(installed(a, mod)).toBe(false);
  });
  it("uses the chosen subdermal armor for fire and ablation", () => {
    const { a, add, mount } = fixture(),
      one = add(98, { isBodyLocation: true, bodyLocation: { sp: 11 } }),
      two = add(98, { isBodyLocation: true, bodyLocation: { sp: 12 } });
    mount(103, one);
    mount(111, one);
    expect(linkedArmor(a, 103, one)).toBe(true);
    expect(linkedArmor(a, 103, two)).toBe(false);
    expect(burn(a, 7)).toBe(4);
    mount(111, two);
    expect(burn(a, 7)).toBe(0);
  });
  it("requires two different Mantis Blades", () => {
    const { a, add, mount } = fixture(),
      blade = add(116);
    mount(119, blade);
    mount(119, blade);
    expect(readyPair(a, 119)).toBe(false);
    const second = add(116);
    mount(119, second);
    expect(readyPair(a, 119)).toBe(true);
    second.system.disabled = true;
    expect(readyPair(a, 119)).toBe(false);
  });
  it("ignores initiative order changes and duplicate pistols", () => {
    const { a, add } = fixture(),
      combat = {
        id: "battle",
        round: 1,
        started: true,
        turn: 0,
        combatant: { id: "first" },
      };
    vi.stubGlobal("game", { combat });
    add(9);
    add(9);
    expect(rollStart(a)).toBe(1);
    const id = turn();
    combat.turn = 4;
    expect(turn()).toBe(id);
    combat.combatant.id = "second";
    expect(turn()).not.toBe(id);
  });
});
