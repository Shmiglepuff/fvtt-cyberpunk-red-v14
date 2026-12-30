import { describe, expect, it } from "vitest";
import { nextSection } from "../../src/modules/hooks/foundry/ui/window-tools.js";
import {
  terms,
  matchesPack,
} from "../../src/modules/apps/settings/pack-filter.js";

describe("Keyboard navigation in a CPR window", () => {
  it("wraps at both ends and jumps to bookends", () => {
    expect(nextSection("ArrowLeft", 0, 7)).toBe(6);
    expect(nextSection("ArrowRight", 6, 7)).toBe(0);
    expect(nextSection("Home", 4, 7)).toBe(0);
    expect(nextSection("End", 2, 4)).toBe(3);
  });
  it("ignores missing sections, ordinary keys and an empty toolbar", () => {
    expect(nextSection("End", 0, 0)).toBeNull();
    expect(nextSection("ArrowRight", -1, 7)).toBeNull();
    expect(nextSection("Tab", 2, 4)).toBeNull();
  });
});
describe("Compendium search", () => {
  it("matches an unordered combination of collection name and folder", () => {
    expect(
      matchesPack(terms(" оружие  2077  "), "Киберпанк 2077", "Оружие"),
    ).toBe(true);
    expect(matchesPack(terms("оружие 2077"), "Киберпанк 2077", "Вещи")).toBe(
      false,
    );
  });
  it("keeps all results on reset and ignores spelling with ё", () => {
    expect(matchesPack(terms("  "), "Pack", "Books")).toBe(true);
    expect(matchesPack(terms("черный"), "Чёрный хром", "Снаряжение")).toBe(
      true,
    );
    expect(matchesPack(terms("ХРОМ"), "Чёрный хром", "Снаряжение")).toBe(true);
  });
});
