import {
  cardPin,
  quote,
  order,
  recoverOrders,
} from "../../src/modules/ops/city.js";
import { progress, schedule, charge } from "../../src/modules/ops/work.js";
import { saveUnit, weaponInfo } from "../../src/modules/ops/gear.js";
import en from "../../src/modules/ops/en.json";
import ru from "../../src/modules/ops/ru.js";
import { describe, it, expect, vi, beforeEach } from "vitest";
import {
  forecast,
  patchChanges,
  hit,
  reverse,
} from "../../src/modules/ops/impact.js";
import { payOne } from "../../src/modules/ops/reward.js";
import { trade } from "../../src/modules/ops/trade.js";
import { prompt, serial, sys } from "../../src/modules/ops/core.js";

function actor(id) {
  const armor = (name, shield = false) => ({
    id: name,
    type: "armor",
    system: {
      equipped: "equipped",
      isBodyLocation: !shield,
      isShield: shield,
      bodyLocation: { sp: 11, ablation: 0 },
      shieldHitPoints: { value: 8, max: 8 },
    },
  });
  const items = [armor("jacket"), armor("shield", true)];
  return {
    id,
    uuid: "Actor." + id,
    name: id,
    flags: {},
    type: "character",
    itemTypes: { armor: items, role: [] },
    items: new Map(items.map((a) => [a.id, a])),
    system: {
      wealth: { value: 0, transactions: [] },
      improvementPoints: { value: 0, transactions: [] },
      derivedStats: { hp: { value: 25 } },
      stats: { luck: { max: 7 } },
      reputation: { value: 0 },
    },
    getFlag(s, k) {
      return this.flags[s]?.[k];
    },
    async update(patch) {
      for (const [k, v] of Object.entries(patch)) {
        if (k === "items")
          for (const row of v) {
            const item = this.items.get(row._id);
            Object.assign(item.system.bodyLocation, row.system.bodyLocation);
            Object.assign(
              item.system.shieldHitPoints,
              row.system.shieldHitPoints,
            );
          }
        else foundry.utils.setProperty(this, k, v);
      }
      return this;
    },
  };
}
const attack = {
  damage: 16,
  bonusDamage: 0,
  ammoVariety: "grenade",
  damageLethal: true,
  location: "body",
  ablation: 1,
  ignoreArmorPercent: 0,
  ignoreBelowSP: 0,
};
describe("Party operations", () => {
  beforeEach(() => {
    foundry.utils.randomID = () => Math.random().toString(36);
    foundry.utils.setProperty = (o, k, v) => {
      const a = k.split("."),
        last = a.pop();
      a.reduce((obj, x) => (obj[x] ??= {}), o)[last] = v;
    };
    game.time = { worldTime: 1 };
  });

  it("keeps two drones of a single model independent and rejects a stale edit", async () => {
    const owner = actor("owner");
    const first = { id: "a", hp: 20, sp: 7, model: "stealth", log: [] },
      second = { ...first, id: "b" };
    await saveUnit(owner, first);
    await saveUnit(owner, second);
    await saveUnit(owner, { ...first, hp: 3 }, first, { at: 1, note: "hit" });
    expect(owner.getFlag(sys, "fleet").map((d) => d.hp)).toEqual([3, 20]);
    await expect(saveUnit(owner, first, first)).rejects.toThrow();
  });
  it("blocks six simultaneous orders for one last item, then recovers an interrupted delivery once", async () => {
    const a = actor("buyer");
    a.system.wealth.value = 500;
    a.testUserPermission = () => true;
    a.items.find = (fn) => [...a.items.values()].find(fn);
    a.createEmbeddedDocuments = vi.fn(async (_, data) => {
      const copy = { getFlag: (scope, k) => data[0].flags[scope][k] };
      a.items.set("delivered", copy);
      return [copy];
    });
    const gm = { isGM: true, id: "gm" };
    const users = [gm];
    users.activeGM = gm;
    const source = {
      type: "gear",
      toObject: () => ({ name: "Radio", type: "gear", system: { amount: 1 } }),
    };
    let state = {
      offers: [
        {
          item: "radio",
          name: "Radio",
          shop: "NC",
          id: "r",
          days: 1,
          count: 1,
          price: 200,
          place: "test",
          hours: 1,
          min: -5,
        },
      ],
      sold: {},
      pending: [],
    };
    const patch = {
      user: gm,
      users,
      actors: new Map([[a.id, a]]),
      items: new Map([["radio", source]]),
      modules: new Map([
        ["cpr-night-city-map", { api: { getPins: () => [{ id: "test" }] } }],
      ]),
      settings: {
        get: (_, key) => (key === "opsCity" ? true : state),
        set: async (_, key, data) => {
          state = data;
        },
      },
    };
    const prev = Object.fromEntries(
      Object.keys(patch).map((k) => [k, game[k]]),
    );
    const escape = foundry.utils.escapeHTML;
    try {
      Object.assign(game, patch);
      foundry.utils.escapeHTML = String;
      vi.stubGlobal("ChatMessage", { create: vi.fn() });
      // Earlier builds reserved stock and charged before discovering that
      // the embedded components could not be copied.
      source.system = { installedItems: { list: ["scope"] } };
      const blocked = () =>
        order(
          {
            actor: a.id,
            id: "separateOrders09",
            cost: 200,
            offer: "r",
            cycle: 0,
          },
          { user: gm },
        );
      expect(await blocked()).toBe(false);
      source.system.installedItems.list = [];
      const offer = state.offers[0];
      offer.hours = Number.NaN;
      expect(await blocked()).toBe(false);
      offer.hours = 1;
      expect(a.system.wealth.value).toBe(500);
      expect(state.pending).toHaveLength(0);
      expect(state.sold).toEqual({});
      const results = await Promise.all(
        Array.from({ length: 6 }, (_, n) =>
          order(
            {
              actor: a.id,
              id: "separateOrders0" + n,
              cost: 200,
              offer: "r",
              cycle: 0,
            },
            { user: gm },
          ),
        ),
      );
      expect(results.filter(Boolean)).toHaveLength(1);
      expect(
        await order({ id: "separateOrders00", actor: a.id }, { user: gm }),
      ).toBe(true);
      expect(a.system.wealth.value).toBe(300);
      expect(state.pending).toHaveLength(1);
      game.time.worldTime = 3700;
      await recoverOrders();
      await recoverOrders();
      expect(state.pending).toHaveLength(0);
      expect(a.createEmbeddedDocuments).toHaveBeenCalledTimes(1);
      expect(a.getFlag(sys, "orders")[0].done).toBe(true);
      expect(a.system.wealth.transactions).toHaveLength(1);
    } finally {
      Object.assign(game, prev);
      foundry.utils.escapeHTML = escape;
      vi.unstubAllGlobals();
    }
  });
  it("releases a reservation before debit without duplicating inventory", async () => {
    const a = actor("pending");
    let state = {
      sold: { "0:r": 1 },
      pending: [{ actor: a.id, id: "pending", key: "0:r" }],
    };
    const old = {
      users: game.users,
      actors: game.actors,
      settings: game.settings,
    };
    try {
      game.users = { activeGM: game.user };
      game.actors = new Map([[a.id, a]]);
      game.settings = {
        get: (_, k) => (k === "opsCity" ? true : state),
        set: async (_, k, v) => {
          state = v;
        },
      };
      await recoverOrders();
      expect(state.pending).toEqual([]);
      expect(state.sold["0:r"]).toBe(0);
    } finally {
      Object.assign(game, old);
    }
  });
  it("resumes six payments after four acknowledgements without replaying ledgers", async () => {
    const party = Array.from({ length: 6 }, (_, i) => actor(i));
    const pay = (a) =>
      payOne(
        a,
        { ip: 30, coins: 101, rep: 1 },
        { id: "job", reason: "mission", resetLuck: true },
      );
    await Promise.all(party.slice(0, 4).map(pay));
    await Promise.all([...party, ...party].map(pay));
    for (const a of party) {
      expect(a.system.wealth.value).toBe(101);
      expect(a.system.improvementPoints.transactions).toHaveLength(1);
      expect(a.system.reputation.value).toBe(1);
    }
  });
  it("uses the same forecast for area damage and reverses the original unequipped jacket", async () => {
    const a = actor("a");
    const form = { useShield: true };
    const f = forecast(a, attack, form);
    expect(f.newHp).toBe(20);
    expect(f.card.shieldAblation).toBe(8);
    const show = vi.fn();
    await Promise.all(
      Array.from({ length: 6 }, () => hit(a, attack, form, "blast", show)),
    );
    expect(show).toHaveBeenCalledTimes(1);
    const key = show.mock.calls[0][0].operation;
    a.items.get("jacket").system.equipped = "carried";
    expect(await reverse(a, key)).toBe(true);
    expect(await reverse(a, key)).toBe(false);
    expect(a.items.get("jacket").system.bodyLocation.ablation).toBe(0);
    expect(a.items.get("shield").system.shieldHitPoints.value).toBe(8);
    expect(a.system.derivedStats.hp.value).toBe(25);
  });
  it("refuses stale rollback, clamps non-lethal HP, accounts for brain reduction", () => {
    const a = actor("a");
    expect(
      forecast(a, { ...attack, damage: 100, damageLethal: false }).newHp,
    ).toBe(1);
    a.bonuses = { brainDamageReduction: 4 };
    expect(
      forecast(
        a,
        { ...attack, location: "brain" },
        { brainDamageReduction: true },
      ).newHp,
    ).toBe(13);
    expect(() => patchChanges(a, forecast(a, attack).changes, true)).toThrow();
  });
  it("continues after errors in a queue", async () => {
    await expect(
      serial("a", () => {
        throw new Error("offline");
      }),
    ).rejects.toThrow();
    expect(await serial("a", () => 1)).toBe(1);
  });
});

describe("Campaign automation", () => {
  it("queues work consecutively and clamps elapsed time", () => {
    const job = schedule([], { hours: 2 }, 100);
    const two = schedule([job], { hours: 3 }, 200);
    expect(two.start).toBe(7300);
    expect(progress(job, 3700)).toBe(0.5);
    expect(progress(two, 7200)).toBe(0);
    expect(progress(two, 23000)).toBe(1);
    expect(progress({ start: null, hours: 1 }, 123456)).toBe(0);
  });
  it("does not accept fractional or unaffordable charges", () => {
    const a = actor(1);
    for (const n of [1, -1, 0.1, Infinity, NaN])
      expect(() => charge(a, n, "test")).toThrow();
  });
  it("replenishes stock on campaign days and gates rare orders", () => {
    const row = {
      count: 2,
      price: 200,
      days: 2,
      id: "a",
      min: 2,
      rare: true,
      phase: 0,
    };
    expect(quote(row, 3, 0, { "0:a": 1 })).toEqual({
      price: 176,
      cycle: 0,
      locked: false,
      left: 1,
    });
    expect(quote(row, -2, 172800, {})).toEqual({
      price: 216,
      cycle: 1,
      locked: true,
      left: 0,
    });
    expect(quote(row, 8, 518400, {}).left).toBe(2);
  });
  it("preserves explicit cancellation under DialogV2's nullish fallback", async () => {
    const apps = foundry.applications;
    const i18n = game.i18n;
    try {
      game.i18n = { lang: "ru" };
      foundry.applications = {
        api: {
          DialogV2: {
            wait: async ({ buttons }) => {
              const cancel = buttons.find((b) => b.action === "cancel");
              return (await cancel.callback()) ?? cancel.action;
            },
          },
        },
      };
      expect(await prompt("test", "")).toBe(false);
    } finally {
      foundry.applications = apps;
      game.i18n = i18n;
    }
  });
  it("does not grant a simultaneous second transfer on another recipient's consent", async () => {
    const source = actor("from"),
      a = actor("first"),
      b = actor("second");
    const gm = { isGM: true };
    const users = [gm];
    users.activeGM = gm;
    const prior = { user: game.user, users: game.users, actors: game.actors };
    const item = {
      type: "gear",
      id: "radio",
      uuid: "Item.radio",
      system: { amount: 1 },
      toObject: () => ({ name: "Radio", system: { amount: 1 } }),
    };
    source.items.set(item.id, item);
    source.deleteEmbeddedDocuments = async () => source.items.delete(item.id);
    for (const h of [source, a, b]) {
      h.testUserPermission = () => true;
      h.items.find = () => undefined;
      h.createEmbeddedDocuments = vi.fn(async (_, data) => [
        { getFlag: (scope, k) => data[0].flags[scope][k] },
      ]);
    }
    try {
      Object.assign(game, {
        user: gm,
        users,
        actors: new Map([source, a, b].map((h) => [h.id, h])),
      });
      const give = (h) =>
        trade({ item: item.id, from: source.id, to: h.id }, { user: gm });
      expect(await Promise.all([give(a), give(b)])).toEqual([true, false]);
      expect(a.createEmbeddedDocuments).toHaveBeenCalledTimes(1);
      expect(b.createEmbeddedDocuments).not.toHaveBeenCalled();
    } finally {
      Object.assign(game, prior);
    }
  });
  it("rejects orders from non-owners", async () => {
    const prior = {
      users: game.users,
      actors: game.actors,
      settings: game.settings,
    };
    try {
      game.users = { activeGM: game.user };
      game.actors = new Map([
        ["a", { type: "character", testUserPermission: () => false }],
      ]);
      game.settings = { get: () => true };
      expect(
        await order({ id: "0123456789abcdef", actor: "a" }, { user: {} }),
      ).toBe(false);
    } finally {
      Object.assign(game, prior);
    }
  });
  it("rejects ambiguous map titles but matches the selected district", () => {
    const a = { id: "A", name: "Clinic", district: "Watson" };
    const b = { id: "B", name: "Clinic", district: "Westbrook" };
    expect(cardPin([a, b], "Clinic", "Vendor · Westbrook")).toBe(b);
    expect(cardPin([a, b], "Clinic", "Vendor")).toBeUndefined();
    expect(
      cardPin([a, { ...a, id: "C" }], "Clinic", "Vendor · Watson"),
    ).toBeUndefined();
    expect(cardPin([a], "Clinic", "")).toBe(a);
  });
  it("matches the two language catalogs", () => {
    expect(Object.keys(en).sort()).toEqual(Object.keys(ru).sort());
    expect(Object.values(ru).every(Boolean)).toBe(true);
  });
  it("shows magazine consumption from the actual selected attack mode", () => {
    const gun = {
      system: { isRanged: true, damage: "4d6", magazine: { value: 8 } },
      bulletConsumption: () => 10,
    };
    const data = weaponInfo(gun, {}, { weaponType: "smg" });
    expect(data.warning).toBe(true);
    expect(data.summary).toContain("8 → 0");
  });
});
