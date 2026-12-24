import { describe, it, expect } from "vitest";
import {
  getShortcuts,
  injuryRegion,
} from "../../src/modules/actor/sheet/blocks/character/character-extensions.js";
import { SetTheme } from "../../src/modules/utils/system/theme-utils.js";
import { vi, afterEach } from "vitest";

const item = (id, system = {}) => ({ id, name: id, system });
const actor = {
  system: { weapons: { equipped: [item("pistol")] } },
  itemTypes: {
    drug: [
      { ...item("dose", { amount: 1, equipped: "carried" }), type: "drug" },
      item("empty", { amount: 0, equipped: "equipped" }),
      item("stored", { amount: 5, equipped: "owned" }),
    ],
  },
  hasItemTypeEquipped: () => true,
  getEquippedCyberdeck: () =>
    item("deck", {
      installedPrograms: [
        item("shield", { class: "defender", isRezzed: true }),
        item("sword", { class: "attacker" }),
      ],
    }),
};
const cp = {
  is2077: true,
  isNetrunner: true,
  neuroport: {
    canQuickhack: true,
    quickhacks: [
      { id: "low", unlocked: true, nameKey: "low" },
      { id: "high", unlocked: false },
    ],
  },
};
afterEach(() => vi.unstubAllGlobals());
describe("Character extensions", () => {
  it("maps canonical injuries independently of translation, with head/body fallback", () => {
    expect(injuryRegion({ img: "critical_injuries/crushed_fingers.svg" })).toBe(
      "arms",
    );
    expect(injuryRegion({ name: "Перелом ноги" })).toBe("legs");
    expect(
      injuryRegion({ name: "Broken Arm", system: { location: "head" } }),
    ).toBe("head");
    expect(injuryRegion({ name: "Broken Ribs" })).toBe("torso");
  });
  it("shows only available supplies and delegates attacks, programs and unlocked scripts", () => {
    vi.stubGlobal("game", { i18n: { localize: (k) => k } });
    const bar = getShortcuts(actor, cp);
    expect(bar.map((b) => b.kind)).toEqual([
      "weapon",
      "drug",
      "program",
      "program",
      "script",
    ]);
    expect(bar.map((b) => b.data.executionType).filter(Boolean)).toEqual([
      "derez",
      "atk",
    ]);
    expect(bar.at(-1).data.quickhackId).toBe("low");
    expect(bar[0].data).toEqual({ rollType: "attack", itemId: "pistol" });
  });
  it("keeps unavailable scripts out of RED and non-netrunner sheets", () => {
    for (const patch of [
      { is2077: false },
      { isNetrunner: false },
      { neuroport: { canQuickhack: false } },
    ])
      expect(
        getShortcuts(actor, { ...cp, ...patch }).some(
          (e) => e.kind === "script",
        ),
      ).toBe(false);
    expect(
      getShortcuts({ ...actor, hasItemTypeEquipped: () => false }, cp).map(
        (b) => b.kind,
      ),
    ).toEqual(["weapon", "drug"]);
  });
  it.each(["arasaka", "militech", "kiroshi", "street"])(
    "applies %s on a dark Foundry background",
    (theme) => {
      const set = vi.fn(),
        setAttribute = vi.fn();
      vi.stubGlobal("game", {
        system: { id: "test" },
        settings: {
          get: (_, key) => ({ theme, themeFoundry: true, uiConfig: {} })[key],
          set,
        },
      });
      vi.stubGlobal("document", {
        documentElement: { setAttribute, toggleAttribute: vi.fn() },
      });
      SetTheme();
      expect(setAttribute).toHaveBeenCalledWith("data-cpr-theme", theme);
      expect(set).toHaveBeenCalledWith("core", "uiConfig", {
        colorScheme: { applications: "dark", interface: "dark" },
      });
    },
  );
});
