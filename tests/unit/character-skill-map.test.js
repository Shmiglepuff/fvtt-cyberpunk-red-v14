import { describe, expect, it } from "vitest";
import { skillSelection } from "../../src/modules/actor/sheet/blocks/character/character-skill-map.js";

describe("skill map", () => {
  const items = [
    {
      id: "gun",
      group: "rangedweaponSkills",
      name: "Пистолеты",
      level: 5,
      pinned: false,
    },
    {
      id: "rifle",
      group: "rangedweaponSkills",
      name: "Тяжёлое оружие",
      level: 0,
      pinned: true,
    },
    {
      id: "eye",
      group: "awarenessSkills",
      name: "Внимательность",
      level: 4,
      pinned: true,
    },
  ];
  it("opens on ranged skills or the first populated group", () => {
    expect(skillSelection(items, {}).visible.map((s) => s.id)).toEqual([
      "gun",
      "rifle",
    ]);
    expect(skillSelection(items.slice(2), {}).chosen.id).toBe("eye");
    expect(skillSelection([], {}).chosen).toBeUndefined();
  });
  it("keeps a selection by ID across renders and falls back when removed", () => {
    expect(skillSelection(items, { id: "rifle" }).chosen.id).toBe("rifle");
    expect(skillSelection(items, { id: "removed" }).chosen.id).toBe("gun");
    expect(skillSelection(items, { group: "bodySkills" }).visible).toEqual([]);
  });
  it("searches all groups, normalizing Cyrillic and spacing", () => {
    expect(skillSelection(items, { query: " ТЯЖЕЛОЕ  " }).chosen.id).toBe(
      "rifle",
    );
    expect(skillSelection(items, { query: "вним" }).chosen.id).toBe("eye");
    expect(skillSelection(items, { query: "missing" }).chosen).toBeUndefined();
  });
  it("uses trained levels locally and pins across categories", () => {
    expect(
      skillSelection(items, { mode: "trained" }).visible.map((s) => s.id),
    ).toEqual(["gun"]);
    expect(
      skillSelection(items, { mode: "pinned" }).visible.map((s) => s.id),
    ).toEqual(["rifle", "eye"]);
    expect(
      skillSelection(items, { mode: "pinned", query: "пист" }).visible,
    ).toEqual([]);
  });
});
