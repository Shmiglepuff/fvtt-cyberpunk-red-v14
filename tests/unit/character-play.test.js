import { describe, it, expect } from "vitest";
import { skillSelection } from "../../src/modules/actor/sheet/blocks/character/character-skill-map.js";
import {
  weaponState,
  countEffectStates,
} from "../../src/modules/actor/sheet/blocks/character/character-play.js";
import {
  rollTerms,
  showRollSummary,
} from "../../src/modules/chat/roll-summary.js";
describe("compact character sheet", () => {
  const gun = {
    id: "gun",
    filled: true,
    isRanged: true,
    ammoMax: 25,
    ammoValue: 0,
    hasAmmoLoaded: false,
  };
  const knife = { id: "knife", filled: true, isRanged: false };
  it("only reloads a magazine when needed and cycles filled slots", () => {
    expect(
      weaponState([{ filled: false }, gun, knife], "missing"),
    ).toMatchObject({ gun, empty: true, reload: true, next: knife });
    expect(weaponState([gun, knife], "knife")).toMatchObject({
      gun: knife,
      empty: false,
      reload: false,
      next: gun,
    });
    expect(
      weaponState([{ ...gun, hasAmmoLoaded: true, ammoValue: 25 }]),
    ).toMatchObject({ empty: false, reload: false, next: null });
    expect(weaponState([{ ...gun, ammoMax: 0 }])).toMatchObject({
      empty: false,
      reload: false,
    });
    expect(weaponState([]).gun).toBeUndefined();
  });
  it("counts a multi-part effect once", () => {
    const row = (effectId, effectState) => ({
      dataset: { effectId, effectState },
    });
    expect(
      countEffectStates([
        row("a", "permanent"),
        row("a", "situational"),
        row("b", "inactive"),
      ]),
    ).toEqual({ all: 2, active: 1, inactive: 1 });
  });
  it("can show all skills including zero ranks across groups", () => {
    const choices = [
      { id: "a", group: "bodySkills", level: 0 },
      { id: "b", group: "performanceSkills", level: 5 },
    ];
    const { visible, chosen } = skillSelection(choices, {
      mode: "all",
      id: "a",
    });
    expect(visible).toEqual(choices);
    expect(chosen).toBe(choices[0]);
  });
  it("uses the evaluated RED die and preserves negative modifiers", () => {
    expect(rollTerms(6, "18")).toEqual({ die: 6, bonus: 12, total: 18 });
    expect(rollTerms(-5, 7)).toEqual({ die: -5, bonus: 12, total: 7 });
    expect(rollTerms(19, "17").bonus).toBe(-2);
    expect(rollTerms(9, "?")).toBeNull();
    expect(rollTerms(null, 11)).toBeNull();
  });
  it("does not read hidden or multi-roll chat cards", () => {
    expect(
      showRollSummary({ isContentVisible: false, rolls: [{}] }, null),
    ).toBeUndefined();
    expect(showRollSummary({ rolls: [{}, {}] }, null)).toBeUndefined();
  });
});
