import { describe, it, expect, beforeEach, afterEach } from "vitest";
import {
  getAllWardrobeItems,
  getWardrobeIconicSets,
  getWardrobeItemPrice,
  wardrobeInventoryName,
  wardrobeLegacyDescription,
  queryWardrobeCatalog,
} from "../../src/modules/actor/sheet/blocks/character/character-wardrobe-data.js";
import {
  clothingRu,
  titlesRu,
} from "../../src/modules/actor/sheet/blocks/character/wardrobe-ru.js";
describe("Russian clothing names", () => {
  let original;
  beforeEach(() => {
    original = game.i18n;
    game.i18n = { lang: "ru", localize: () => "Верх" };
  });
  afterEach(() => {
    game.i18n = original;
  });
  it("translates every catalog entry and bonus without changing IDs or prices", () => {
    const ru = getAllWardrobeItems();
    expect(ru).toHaveLength(1600);
    expect(new Set(ru.map((x) => x.id))).toEqual(
      new Set(Object.keys(titlesRu)),
    );
    expect(
      ru.every(
        (x) =>
          /[А-Яа-яЁё]/.test(x.title) && !/[a-zA-Z]/.test(x.title + x.intrinsic),
      ),
    ).toBe(true);
    expect(
      getWardrobeIconicSets().every((x) => !/[a-zA-Z]/.test(x.name + x.badge)),
    ).toBe(true);
    game.i18n.lang = "en";
    const en = getAllWardrobeItems();
    expect(en.map((x) => [x.id, x.title, getWardrobeItemPrice(x)])).toEqual(
      ru.map((x) => [x.id, x.catalogTitle, getWardrobeItemPrice(x)]),
    );
    expect(wardrobeInventoryName(ru[0].title, ru[0].id)).toBe(en[0].title);
  });
  it("supports Russian and original searches, including е instead of ё", () => {
    const search = (query) => queryWardrobeCatalog({ query }).map((x) => x.id);
    expect(search("Джонни куртки")).toContain("o_sq031_samurai_jacket");
    expect(search("Jinguji")).toEqual(search("Дзингудзи"));
    expect(search("черный")).toEqual(search("чёрный"));
    expect(search("черный").length).toBeGreaterThan(0);
  });
  it("localizes existing inventory without overwriting player names or descriptions", () => {
    const entry = getAllWardrobeItems().find((x) => x.intrinsic && x.baseId);
    expect(wardrobeInventoryName(entry.catalogTitle, entry.id)).toBe(
      entry.title,
    );
    expect(wardrobeInventoryName("Custom", entry.id)).toBe("Custom");
    expect(wardrobeInventoryName("Personal", "custom-id")).toBe("Personal");
    expect(Object.keys(clothingRu)).toHaveLength(92);
    for (const [name, ru] of Object.entries(clothingRu))
      expect(wardrobeInventoryName(name)).toBe(ru);
    const old =
      "<p><strong>Cyberpunk 2077 Wardrobe</strong> · Outer Torso (Бомбер)</p><p><em>CP2077 Intrinsic:</em> " +
      entry.catalogEffect +
      "</p><p><code>" +
      entry.baseId +
      "</code></p>";
    const localized = wardrobeLegacyDescription(old, entry.id);
    expect(localized).not.toMatch(/Outer Torso|Intrinsic|Wardrobe/);
    expect(localized).toContain(entry.intrinsic);
    expect(wardrobeLegacyDescription(old + "<p>Custom</p>", entry.id)).toBe(
      old + "<p>Custom</p>",
    );
  });
});
