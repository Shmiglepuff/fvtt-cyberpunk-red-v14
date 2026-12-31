import { afterEach, describe, expect, it, vi } from "vitest";
import { existsSync } from "node:fs";
import {
  bundledPath,
  registerLegacyAssets,
  resolveMedia,
} from "../../src/modules/night-city/legacy.js";
import { ownedActors } from "../../src/modules/night-city/owners.js";
import { generateCorebookNpc } from "../../src/night-city/cpr-npc-forge/scripts/engine/npc-generator.js";
import { syncNpcToAgentPhone } from "../../src/night-city/cpr-npc-forge/scripts/engine/foundry-spawner.js";
import {
  buildContactsDirectory,
  upsertCustomContact,
} from "../../src/night-city/cpr-agent-net/scripts/state/contacts-store.js";

afterEach(() => vi.unstubAllGlobals());

const base = "systems/cyberpunk-red-core/night-city/";
const phone = "cpr-agent-net";
const old = "modules/cpr-battlemaps/assets/";
const current = base + "cpr-battlemaps/assets/";
describe("Documents saved before integration", () => {
  it("resolves all legacy scene art, portraits and posts to shipped files", () => {
    const files = [
      ...[
        "club.webp",
        "vip.webp",
        "camera.svg",
        "terminal.svg",
        "turret.svg",
        "crate.svg",
      ].map((s) => "cpr-battlemaps/assets/" + s),
      ...["viktor", "rogue", "regina", "padre", "wakako", "mrhands"].map(
        (s) => phone + "/assets/avatars/npc-" + s + ".webp",
      ),
      ...["afterlife", "dogtown-market", "ncpd-raid"].map(
        (s) => phone + "/assets/posts/post-" + s + ".webp",
      ),
    ];
    for (const name of files) {
      expect(bundledPath("modules/" + name)).toBe(base + name);
      expect(
        existsSync(new URL("../../src/night-city/" + name, import.meta.url)),
      ).toBe(true);
    }
  });
  it("keeps GM uploads, chat text and hotlinked URLs intact and honors active modules", () => {
    const src = old + "camera.svg";
    const data = {
      text: src,
      media: [{ src }, { image: "https://cdn.invalid/" + src }],
      other: { src: old + "custom.webp" },
    };
    const result = resolveMedia(data);
    expect(result.media[0].src).toBe(current + "camera.svg");
    expect(result.text).toBe(src);
    expect(result.other).toBe(data.other);
    expect(result.media[1]).toBe(data.media[1]);
    expect(data.media[0].src).toBe(src);
    expect(resolveMedia(result)).toBe(result);
    expect(bundledPath("/" + src + "?v=3")).toBe(current + "camera.svg?v=3");
    vi.stubGlobal("game", {
      modules: new Map([["cpr-battlemaps", { active: true }]]),
    });
    expect(resolveMedia(data)).toBe(data);
  });
  it("prepares every level, tile and token again after a scene reset without editing source data", () => {
    class Scene {
      prepareDerivedData() {
        this.levels = [
          { documentName: "Level", background: { src: old + "club.webp" } },
        ];
        this.tiles = [{ texture: { src: old + "crate.svg" } }];
        this.tokens = [{ texture: { src: old + "camera.svg" } }];
      }
    }
    vi.stubGlobal("CONFIG", { Scene: { documentClass: Scene } });
    registerLegacyAssets();
    const scene = new CONFIG.Scene.documentClass();
    for (let i = 0; i < 2; i++) {
      scene.prepareDerivedData();
      expect(scene.levels[0].background.src).toBe(current + "club.webp");
      expect(scene.tokens[0].texture.src).toBe(current + "camera.svg");
      expect(scene.tiles[0].texture.src).toBe(current + "crate.svg");
    }
  });
});
describe("Character context", () => {
  it("keeps unlinked token actors separate, skips spectators, stale selections and non-characters", () => {
    const a = { name: "A", isOwner: true, type: "character", uuid: "Actor.A" };
    const t = { ...a, isToken: true, uuid: "Scene.S.Token.T.Actor.A" };
    vi.stubGlobal("game", {
      actors: [
        a,
        { ...a, uuid: "Actor.B", type: "container" },
        { ...a, uuid: "Actor.C", isOwner: false },
      ],
    });
    vi.stubGlobal("canvas", {
      tokens: { placeables: [{ actor: t }, { actor: a }] },
    });
    expect(ownedActors({ ...a, uuid: "Actor.removed" })).toEqual([a, t]);
  });
});
describe("Forge and Agent", () => {
  it("resyncs a contact without duplicates, preserves custom notes and separates namesakes", async () => {
    let state = { customContacts: [] };
    const api = {
      getWorldState: () => state,
      dispatch: vi.fn(async (_, p) => {
        state = upsertCustomContact(state, p.contact);
        return { ok: true };
      }),
    };
    vi.stubGlobal("game", {
      user: { isGM: true },
      modules: new Map([[phone, { active: true, api }]]),
    });
    const bp = generateCorebookNpc({ customName: "Нова" });
    const actor = {
      id: "actor1",
      name: "Нова",
      type: "mook",
      img: "icons/svg/sword.svg",
    };
    const other = { ...actor, id: "actor2" };
    await syncNpcToAgentPhone(bp, actor);
    state.customContacts[0].bio = "Сохранённая заметка";
    await syncNpcToAgentPhone(bp, actor);
    await syncNpcToAgentPhone(bp, other);
    const contacts = buildContactsDirectory(state, [actor, other], []);
    expect(state.customContacts).toHaveLength(2);
    expect(contacts).toHaveLength(2);
    expect(contacts.find((c) => c.id === "actor-actor1")).toMatchObject({
      bio: "Сохранённая заметка",
      avatar: actor.img,
    });
    await syncNpcToAgentPhone(bp);
    await syncNpcToAgentPhone(bp);
    expect(state.customContacts).toHaveLength(3);
    game.user.isGM = false;
    expect(await syncNpcToAgentPhone(bp)).toBe(false);
    expect(api.dispatch).toHaveBeenCalledTimes(5);
  });
});

it("explains conditional and competing armor effects with the same rules used by the sheet", async () => {
  const { helmetIssue, helmet } =
    await import("../../src/modules/automation/rules.js");
  const { cards } = await import("../../src/modules/automation/data.js");
  const rank = { name: "Solo", system: { rank: 5 } };
  const actor = { itemTypes: { role: [rank], skill: [] } };
  const item = {
    id: "B",
    name: cards[135].ru,
    parent: actor,
    system: { equipped: "owned" },
  };
  actor.items = [item];
  expect(helmetIssue(item)).toBe("CPR.cityTools.helmetWear");
  item.system.equipped = "equipped";
  expect(helmetIssue(item)).toBe("CPR.cityTools.helmet135");
  rank.system.rank = 6;
  expect(helmetIssue(item)).toBeNull();
  const second = { ...item, id: "A" };
  actor.items.push(second);
  expect(helmetIssue(item)).toBe("CPR.cityTools.helmetOther");
  expect(actor.items.filter(helmet)).toEqual([second]);
});
