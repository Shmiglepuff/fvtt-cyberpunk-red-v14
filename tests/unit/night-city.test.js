import { afterEach, describe, expect, it, vi } from "vitest";
import manifest from "../../src/system.json";

const system = manifest.id;
const id = "cpr-agent-net";
const registry = () => import("../../src/modules/night-city/registry.js");

afterEach(() => {
  vi.unstubAllGlobals();
  vi.resetModules();
});

describe("Integrated Night City applications", () => {
  it("uses the active standalone application without registering a second copy", async () => {
    const standalone = { active: true };
    vi.stubGlobal("game", { modules: new Map([[id, standalone]]), cpr: {} });
    const { exposeFeatures, installFeature } = await registry();
    const start = vi.fn();
    exposeFeatures();
    installFeature(id, start);
    standalone.api = { open: vi.fn() };
    expect(start).not.toHaveBeenCalled();
    expect(game.cpr.nightCity.phone).toBe(standalone.api);
  });

  it("installs once even with a disabled module, without changing its metadata", async () => {
    const disabled = { active: false };
    vi.stubGlobal("game", { modules: new Map([[id, disabled]]), cpr: {} });
    const { exposeFeatures, installFeature, feature } = await registry();
    const api = {};
    const start = vi.fn(() => {
      feature(id).api = api;
    });
    installFeature(id, start);
    installFeature(id, start);
    exposeFeatures();
    expect(start).toHaveBeenCalledTimes(1);
    expect(game.cpr.nightCity.phone).toBe(api);
    expect(disabled).toEqual({ active: false });
  });

  it("inherits old preferences but leaves world records at the existing key", async () => {
    const data = new Map([
      [id + ".volume", 0],
      [id + ".world", { contacts: 3 }],
    ]);
    vi.stubGlobal("game", {
      settings: {
        register: (owner, key, config) => {
          const k = owner + "." + key;
          if (!data.has(k)) data.set(k, config.default);
        },
        get: (owner, key) => data.get(owner + "." + key),
        set: (owner, key, value) => data.set(owner + "." + key, value),
      },
    });
    const { citySettings } = await registry();
    citySettings.register(id, "volume", {
      config: true,
      type: Number,
      scope: "client",
      default: 50,
    });
    citySettings.register(id, "world", {
      config: false,
      scope: "world",
      type: Object,
      default: {},
    });
    expect(citySettings.get(id, "volume")).toBe(0);
    expect(citySettings.get(id, "world")).toEqual({ contacts: 3 });
    citySettings.set(id, "volume", 12);
    citySettings.set(id, "world", { contacts: 4 });
    expect(data.get(system + ".nightCity_phone_volume")).toBe(12);
    expect(data.get(id + ".world")).toEqual({ contacts: 4 });
  });

  it("isolates map pings from chats and other system socket messages", async () => {
    const listeners = [];
    vi.stubGlobal("game", {
      socket: {
        on: (channel, fn) => listeners.push([channel, fn]),
        emit: (channel, msg) => {
          for (const [c, fn] of listeners) if (channel === c) fn(msg);
        },
      },
    });
    const { citySocket } = await registry();
    const chat = vi.fn();
    citySocket.on("phone", chat);
    citySocket.emit("city", { pin: 1 });
    game.socket.emit("system." + system, {
      type: "core",
      topic: "phone",
      payload: { test: true },
    });
    citySocket.emit("phone", { chat: 2 });
    expect(chat).toHaveBeenCalledTimes(1);
    expect(chat).toHaveBeenCalledWith({ chat: 2 });
  });

  it("preserves flag paths and limits deletion to a single key", async () => {
    const { updateFeatureFlag } = await registry();
    const doc = { update: vi.fn() };
    updateFeatureFlag(doc, id, "avatar", "art.webp");
    updateFeatureFlag(doc, id, "avatar", null);
    expect(doc.update.mock.calls).toEqual([
      [{ ["flags." + id + ".avatar"]: "art.webp" }],
      [{ ["flags." + id + ".-=avatar"]: null }],
    ]);
    expect(() => updateFeatureFlag(doc, id, "-=other", null)).toThrow();
  });

  it("ships six game collections without book packs or NPC access for players", () => {
    const packs = manifest.packs.filter((p) => p.name.startsWith("nightcity_"));
    expect(packs.map((p) => p.name.slice(10)).sort()).toEqual([
      "dv-tables",
      "gm",
      "guide",
      "macros",
      "npcs",
      "quick",
    ]);
    for (const p of packs.filter((p) =>
      ["nightcity_npcs", "nightcity_gm"].includes(p.name),
    )) {
      expect(p.ownership.PLAYER).toBe("NONE");
      expect(p.ownership.TRUSTED).toBe("NONE");
    }
  });
});

it("redirects the old DV selection only when the module is disabled", async () => {
  const old = "cpr-night-city-2077.dv-tables";
  const get = vi.fn(() => old);
  const modules = new Map();
  vi.stubGlobal("game", { modules, settings: { get } });
  const { distancePack } = await registry();
  expect(distancePack()).toBe(system + ".nightcity_dv-tables");
  modules.set("cpr-night-city-2077", { active: true });
  expect(distancePack()).toBe(old);
  get.mockReturnValue("world.custom");
  expect(distancePack()).toBe("world.custom");
});
