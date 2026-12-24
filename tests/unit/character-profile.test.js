import { describe, it, expect } from "vitest";
import { careText } from "../../src/modules/actor/sheet/blocks/character/character-medical.js";
import { backpackSelection } from "../../src/modules/actor/sheet/blocks/character/character-backpack.js";
import {
  changeOutfit,
  selectProfileView,
} from "../../src/modules/actor/sheet/blocks/character/character-profile.js";

describe("character profile", () => {
  it("starts on skills and returns to the outfit after scanning implants", () => {
    expect(selectProfileView({})).toEqual({ view: "skills", scan: false });
    const s = selectProfileView({}, "chrome");
    expect(s.scan).toBe(true);
    expect(selectProfileView(s, "skills")).toMatchObject({
      scan: false,
      view: "skills",
    });
    expect(selectProfileView(s, "effects")).toMatchObject({
      scan: true,
      view: "effects",
    });
    expect(selectProfileView(s, "outfit").scan).toBe(false);
  });
  it("remembers the last tab when opening the backpack after a scan", () => {
    const chrome = selectProfileView({}, "chrome");
    const pack = selectProfileView(chrome, "backpack");
    expect(pack).toMatchObject({ returnView: "chrome", scan: false });
    expect(selectProfileView(pack, pack.returnView)).toMatchObject(chrome);
    const fight = selectProfileView(pack, "fight");
    expect(selectProfileView(fight, "backpack").returnView).toBe("fight");
  });
  it("combines item filters while counting matches in other categories", () => {
    const items = [
      {
        id: "a",
        name: "Heavy pistol",
        type: "weapon",
        equipped: "equipped",
        pinned: true,
      },
      {
        id: "b",
        name: "Heavy coat",
        type: "clothing",
        equipped: "carried",
        pinned: true,
      },
      { id: "c", name: "Heavy pistol", type: "weapon", equipped: "owned" },
      { id: "d", name: "Radio", type: "gear", equipped: "carried" },
    ];
    const result = backpackSelection(items, {
      type: "weapon",
      query: " HEAVY ",
      filter: "pinned",
    });
    expect([...result.visible]).toEqual(["a"]);
    expect(result.counts.get("")).toBe(2);
    expect(result.counts.get("clothing")).toBe(1);
    expect([
      ...backpackSelection(items, { filter: "carried" }).visible,
    ]).toEqual(["b", "d"]);
    expect(backpackSelection(items, { type: "armor" }).visible.size).toBe(0);
  });
  it("returns from the backpack to each embedded detail view", () => {
    for (const view of ["registry", "injuries"]) {
      const current = selectProfileView({}, view);
      const bag = selectProfileView(current, "backpack");
      expect(bag.returnView).toBe(view);
      expect(selectProfileView(bag, bag.returnView)).toMatchObject(current);
      expect(current.scan).toBe(view === "injuries");
    }
  });
  it("uses only the relevant difficulties for an injury", () => {
    const label = (key) => key.split(".").at(-1);
    const care = { dvFirstAid: 11, dvSurgery: 13, dvParamedic: 15 };
    expect(careText({ ...care, type: "firstAidParamedic" }, label)).toBe(
      "firstAid dv 11 / paramedic dv 15",
    );
    expect(careText({ ...care, type: "paramedicSurgery" }, label)).toBe(
      "paramedic dv 15 / surgery dv 13",
    );
    expect(careText({ ...care, type: "quickFix" }, label)).toBe("quickfix");
    expect(careText(undefined, label)).toBe("notApplicable");
  });
  it("only equips owned pieces and preserves unrelated layers and presets", () => {
    const actor = {
      itemTypes: {},
      flags: {
        "cyberpunk-red-core": {
          wardrobe2077: {
            slots: { special: "suit", legs: "cargo" },
            tints: { outerTorso: "#abcdef", legs: "#000000" },
            presets: [{ name: "A" }],
            unlockedIds: ["coat"],
          },
        },
      },
    };
    const coat = { slot: "outerTorso", id: "coat" };
    expect(
      changeOutfit(actor, { ...coat, id: "locked" }, false, false),
    ).toBeNull();
    const next = changeOutfit(actor, coat, false, false);
    expect(next.slots).toEqual({
      legs: "cargo",
      outerTorso: "coat",
      special: "__NONE__",
    });
    expect(next.tints).toEqual({ legs: "#000000" });
    expect(next.presets).toEqual([{ name: "A" }]);
    expect(changeOutfit(actor, coat, true, false).slots.outerTorso).toBe(
      "__NONE__",
    );
    expect(actor.flags["cyberpunk-red-core"].wardrobe2077.slots.special).toBe(
      "suit",
    );
  });
});
