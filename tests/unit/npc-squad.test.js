import { describe, it, expect } from "vitest";
import { planTurn } from "../../src/modules/combat/npc-planner.js";
import {
  burstDV,
  blastDV,
  fireOptions,
  inBlast,
  settings,
  multiplier,
  assignment,
  crossfire,
  suppressionRound,
  inSight25,
  blastTargets,
} from "../../src/modules/combat/npc-squad.js";
const pt = (x, y = 0) => ({ x, y });
const board = {
  scale: 1,
  distance: (a, b) => Math.hypot(a.x - b.x, a.y - b.y),
  clear: () => true,
  snap: (p) => p,
};
const rifle = {
  id: "gun",
  row: 3,
  shots: 1,
  base: 12,
  power: 5,
  autoBase: 16,
  burst: 4,
  suppress: true,
  rounds: 25,
};
const self = { p: pt(0), walk: 0, run: 0, hp: 30, max: 30 };
const hero = { id: "pc", p: pt(15), hp: 30, max: 30, threat: 3, evade: 8 };
const two = [hero, { ...hero, id: "pc2", p: pt(16, 3) }];
const ally = { id: "mate", p: pt(-30), ranged: true, role: "assault" };
const squad = {
  options: settings({ enabled: true }),
  lead: true,
  grenades: [],
  others: [],
  allies: [],
};
const decide = (targets = [hero], info = squad, w = rifle) =>
  planTurn({ ...board, squad: info }, self, targets, [w], "guard", "");
describe("squad tactics", () => {
  it.each([
    [1, 6, 20],
    [1, 12, 17],
    [1, 25, 20],
    [1, 50, 25],
    [1, 100, 30],
    [3, 6, 22],
    [3, 12, 20],
    [3, 25, 17],
    [3, 50, 20],
    [3, 100, 25],
    [3, 100.1, null],
    [0, 9, null],
  ])("burst row %i distance %f", (row, d, dv) =>
    expect(burstDV(row, d)).toBe(dv),
  );
  it("requires a compatible fire mode and 10 rounds", () => {
    const modes = { autoFire: 4, suppressiveFire: true };
    expect(fireOptions(3, 9, modes)).toEqual({ burst: 0, suppress: false });
    expect(fireOptions(3, 10, modes)).toEqual({ burst: 4, suppress: true });
    expect(fireOptions(1, 10, { autoFire: 3 })).toEqual({
      burst: 3,
      suppress: false,
    });
    expect(fireOptions(0, 30, modes)).toEqual({ burst: 0, suppress: false });
  });
  it("caps autofire damage and never awards a tied hit", () => {
    expect(multiplier(17, 17, 3)).toBe(0);
    expect(multiplier(19, 17, 4)).toBe(2);
    expect(multiplier(29, 17, 3)).toBe(3);
  });
  it("remains opt-in and respects individual overrides", () => {
    expect(settings().enabled).toBe(false);
    expect(decide([hero], null).action).toBe("attack");
    expect(decide().action).toBe("burst");
    expect(
      decide([hero], {
        ...squad,
        options: settings({ enabled: true, burst: false }),
      }).action,
    ).toBe("attack");
    expect(decide([hero], squad, { ...rifle, autoBase: 6 }).action).toBe(
      "attack",
    );
  });
  it("avoids suppression on allies, excludes targets behind cover and limits radius", () => {
    const base = { ...squad, allies: [ally] };
    expect(decide(two, base).action).toBe("suppress");
    expect(decide(two, { ...base, others: [{ p: pt(5) }] }).action).not.toBe(
      "suppress",
    );
    expect(inSight25(board, self.p, { p: pt(25) })).toBe(true);
    expect(inSight25(board, self.p, { p: pt(25.1) })).toBe(false);
    expect(inSight25({ ...board, clear: () => false }, self.p, hero)).toBe(
      false,
    );
    expect(suppressionRound(5, 1, 0)).toBe(6);
    expect(suppressionRound(5, 1, 2)).toBe(5);
  });
  it("does not suppress the same lane twice and uses a new angle after supporting fire", () => {
    const info = {
      ...squad,
      allies: [
        { ...ally, order: { action: "suppress", area: ["pc"], target: "pc" } },
      ],
    };
    expect(decide(two, info).action).not.toBe("suppress");
    const job = assignment(info, "assault", two);
    expect(job.role).toBe("flank");
    expect(job.priority).toBe("pc");
    expect(assignment(info, "assault", two, "pc2").priority).toBe("pc2");
    expect(crossfire(board, pt(15, 8), hero, [ally])).toBeGreaterThan(
      crossfire(board, pt(4), hero, [ally]),
    );
  });
  it("throws at clusters with one action and protects bystanders", () => {
    const info = {
      ...squad,
      grenades: [{ id: "grenade", row: 6, base: 13, launcher: false }],
    };
    const plan = decide(two, info);
    expect(plan.action).toBe("grenade");
    expect(plan.area).toEqual(["pc", "pc2"]);
    expect(plan.weapon.shots).toBe(1);
    expect(
      decide(two, { ...info, others: [{ p: pt(15, 2) }] }).action,
    ).not.toBe("grenade");
    expect(blastTargets(board, pt(13), pt(15), two, [])).toEqual([]);
    expect(blastTargets(board, pt(1), pt(15), two, [{ p: pt(19) }])).toEqual(
      [],
    );
    expect(
      blastTargets({ ...board, clear: () => false }, pt(1), pt(15), two, []),
    ).toEqual([]);
  });
  it("uses a 5 by 5 square and throw cap, not a circle", () => {
    expect(inBlast(pt(0), pt(4, 4), 1)).toBe(true);
    expect(inBlast(pt(0), pt(6, 0), 1)).toBe(false);
    expect(blastDV(25, false)).toBe(15);
    expect(blastDV(25.1, false)).toBeNull();
    expect(blastDV(26, true)).toBe(17);
  });
});
it("prefers an exposed threat near a wounded partner and honors the GM override", () => {
  const info = {
    ...squad,
    allies: [{ ...ally, hurt: true, p: pt(-25) }],
    options: settings({ enabled: true, suppress: false }),
  };
  const foes = [hero, { ...hero, id: "threat", p: pt(-15) }];
  expect(decide(foes, info).target).toBe("threat");
  expect(
    planTurn({ ...board, squad: info }, self, foes, [rifle], "guard", "pc")
      .target,
  ).toBe("pc");
  expect(
    decide(foes, {
      ...info,
      options: settings({ enabled: true, suppress: false, team: false }),
    }).target,
  ).toBe("pc");
});
it("the armour estimate can change the firing mode but not the DV", () => {
  const w = { ...rifle, base: 14, autoBase: 14 };
  expect(decide([hero], squad, w).action).toBe("attack");
  const againstArmor = decide([{ ...hero, sp: 13 }], squad, w);
  expect(againstArmor.action).toBe("burst");
  expect(againstArmor.dv).toBe(17);
});
