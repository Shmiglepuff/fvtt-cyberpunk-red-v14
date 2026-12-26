import { describe, expect, it } from "vitest";
import { catalog } from "../../src/modules/everyday/catalog.js";
import {
  endurance,
  wins,
  canFill,
  restored,
  patchable,
  firearm,
  chopTransfer,
  matches,
} from "../../src/modules/everyday/rules.js";

describe("Everyday Items v1.3", () => {
  it("tracks all 28 entries and pack sizes, without assigning a sale price to the cigarillo", () => {
    expect(new Set(catalog.map((x) => x.key)).size).toBe(28);
    expect(catalog.map((x) => x.price)).toEqual([
      10,
      1,
      10,
      50,
      null,
      10,
      10,
      500,
      20,
      10,
      500,
      20,
      50,
      50,
      50,
      100,
      20,
      100,
      10,
      20,
      20,
      50,
      50,
      500,
      5,
      20,
      100,
      100,
    ]);
    expect(catalog.filter((x) => x.pack > 1).map((x) => x.pack)).toEqual([
      20, 20, 10,
    ]);
  });
  it("uses elapsed world seconds including a start at zero", () => {
    expect(
      [-1, 0, 7199, 7200, 10799, 10800].map((t) => endurance(0, t)),
    ).toEqual([0, 1, 1, -1, -1, 0]);
    expect(endurance(null, 0)).toBe(0);
  });
  it("uses strict DV and localized skill names", () => {
    expect(wins(21, 21)).toBe(false);
    expect(wins(22, 21)).toBe(true);
    expect(matches({ type: "skill", name: "Фальсификация" }, "fake")).toBe(
      true,
    );
    expect(matches({ type: "skill", name: "Human Perception" }, "face")).toBe(
      true,
    );
  });
  it("prevents reloading WORM, overdrafts and locked transfers", () => {
    const chip = { model: "WORM", locked: false, balance: 100 };
    expect(() => chopTransfer(chip, 10, true, 50)).toThrow();
    expect(() => chopTransfer(chip, 101, false, 100)).toThrow();
    expect(() =>
      chopTransfer({ ...chip, locked: true }, 10, false, 100),
    ).toThrow();
    expect(chopTransfer(chip, 99, false, 0)).toEqual({
      balance: 1,
      change: 99,
    });
    expect(chopTransfer({ ...chip, model: "R/WM" }, 10, true, 10)).toEqual({
      balance: 110,
      change: -10,
    });
  });
  it("only patches worn armor locations with 1 to 3 SP loss, never shields", () => {
    for (const n of [0, 1, 2, 3, 4, 10]) {
      const item = {
        type: "armor",
        system: { isBodyLocation: true, bodyLocation: { sp: 11, ablation: n } },
      };
      expect(patchable(item, "bodyLocation")).toBe(n > 0 && n <= 3);
      item.system.isShield = true;
      expect(patchable(item, "bodyLocation")).toBe(false);
    }
  });
  it("caps the single 3d6 repair on an intact section", () => {
    expect(restored(2, 30, 3)).toBe(5);
    expect(restored(9, 10, 18)).toBe(10);
    expect(canFill({ hp: 1, max: 10 }, {})).toBe(true);
    for (const [hp, flag] of [
      [0, {}],
      [10, {}],
      [2, { filled: true }],
      [2, { fill: { until: 10 } }],
    ])
      expect(canFill({ hp, max: 10 }, flag)).toBe(false);
  });
  it("distinguishes firearms from bows", () => {
    expect(
      firearm({ type: "weapon", system: { weaponType: "heavyPistol" } }),
    ).toBe(true);
    expect(firearm({ type: "weapon", system: { weaponType: "bow" } })).toBe(
      false,
    );
  });
});
