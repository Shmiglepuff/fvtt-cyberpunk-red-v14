import { describe, it, expect } from "vitest";
import {
  pickPilot,
  portrait,
  quickSkills,
  fraction,
} from "../../src/modules/hooks/hotbar/pilot.js";

describe("character hotbar", () => {
  const a = {
    id: "a",
    isOwner: true,
    type: "character",
    name: "Искра",
    itemTypes: {
      role: [{ name: "Медтех" }],
      skill: [{ name: "Уклонение" }, { name: "Perception" }],
    },
  };
  const b = {
    id: "b",
    isOwner: true,
    type: "mook",
    name: "MaxTac",
    itemTypes: { role: [] },
  };
  it("uses the controlled token before an assigned or locally selected character", () => {
    const document = { id: "t" };
    expect(pickPilot([{ actor: b, document }], [a, b], a, "a")).toEqual({
      actor: b,
      token: document,
    });
    expect(pickPilot([], [a, b], a, "b").actor).toBe(b);
    expect(pickPilot([], [b, a], a).actor).toBe(a);
  });
  it("does not point at another actor when control is ambiguous or unavailable", () => {
    expect(pickPilot([{ actor: a }, { actor: b }], [a, b], b)).toBeNull();
    expect(pickPilot([{ actor: { ...a, isOwner: false } }], [b], b)).toBeNull();
    expect(pickPilot([], [{ ...a, isOwner: false }], null, "a")).toBeNull();
  });
  it("falls back to the role, and uses the user's portrait or token art first", () => {
    expect(portrait(a)).toEqual({ tile: 3 });
    expect(portrait(b)).toEqual({ tile: 6 });
    const token = { texture: { src: "token.png" } };
    expect(portrait({ ...a, img: "icons/svg/mystery-man.svg" }, token)).toEqual(
      { src: "token.png" },
    );
    expect(portrait({ ...a, img: "face.webp" }, token)).toEqual({
      src: "face.webp",
    });
  });
  it("limits gauge arcs and looks up real owned skills", () => {
    expect(fraction({ value: 20, max: 40 })).toBe(0.5);
    expect(fraction({ value: 99, max: 1 })).toBe(1);
    expect(fraction({ value: -9, max: 0 })).toBe(0);
    expect(quickSkills(a).evade).toBe(a.itemTypes.skill[0]);
    expect(quickSkills(a).perception).toBe(a.itemTypes.skill[1]);
    expect(quickSkills(b).evade).toBeUndefined();
  });
});
