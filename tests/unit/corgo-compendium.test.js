import { afterEach, describe, expect, it, vi } from "vitest";
import { readFileSync, readdirSync } from "node:fs";
import manifest from "../../src/system.json";
import { packs } from "../../src/modules/system/russian-pack-data.js";
import {
  CORGO_PACK,
  directoryTree,
  isSelected,
  withPackVisibility,
} from "../../src/modules/apps/browser/pack-visibility.js";
import { keys } from "../../src/modules/system/corgo/rules.js";
import { info } from "../../src/modules/system/corgo/gear.js";
import { corgoDistances } from "../../src/modules/system/corgo/distances.js";

import CPRBrowserIndex from "../../src/modules/apps/browser/cpr-browser-index.js";
import { buildBrowserIndexEntries } from "../../src/modules/apps/browser/index/browser-index-builder.js";

vi.mock(
  "../../src/modules/apps/browser/index/browser-index-builder.js",
  () => ({
    buildBrowserIndexEntries: vi.fn(),
  }),
);
vi.mock("../../src/modules/apps/browser/index/browser-index-fields.js", () => ({
  ITEM_INDEX_FIELDS: [],
  ACTOR_INDEX_FIELDS: [],
}));

const key = manifest.id + ".core_weapons";
function setup(rules, choices = {}) {
  vi.stubGlobal("game", {
    system: { id: manifest.id },
    settings: {
      get: (id, name) => (name === "corgoRules" ? rules : choices),
    },
  });
}
afterEach(() => vi.unstubAllGlobals());

describe("World catalog and Compendium sidebar", () => {
  it("does not restore stale results when a previous scan finishes after a settings save", async () => {
    vi.stubGlobal("Hooks", { on: vi.fn() });
    let finish;
    const slow = new Promise((resolve) => {
      finish = resolve;
    });
    const updated = [{ source: CORGO_PACK }];
    buildBrowserIndexEntries
      .mockReturnValueOnce(slow)
      .mockResolvedValueOnce(updated);
    const previousRender = CPRBrowserIndex.getEntries("Item");
    await CPRBrowserIndex.rebuild();
    expect(await CPRBrowserIndex.getEntries("Item")).toBe(updated);
    finish([{ source: key }]);
    expect(await previousRender).toBe(updated);
    expect(await CPRBrowserIndex.getEntries("Item")).toBe(updated);
    expect(buildBrowserIndexEntries).toHaveBeenCalledTimes(2);
  });

  it("uses explicit pack choices, including previously expanded keys", () => {
    expect(isSelected(key, {})).toBe(true);
    expect(isSelected(key, { [key]: false })).toBe(false);
    expect(isSelected(key, { [manifest.id]: { core_weapons: false } })).toBe(
      false,
    );
    expect(
      isSelected(key, { [manifest.id]: { core_weapons: false }, [key]: true }),
    ).toBe(true);
  });

  it("filters nested folders without deleting packs, changing the tree or pruning existing empty folders", () => {
    const empty = { folder: {}, entries: [], children: [] };
    const child = { folder: {}, entries: [{ collection: key }], children: [] };
    const folder = { folder: {}, entries: [], children: [child] };
    const root = {
      entries: [{ collection: "world.keep" }],
      children: [empty, folder],
    };
    const visible = directoryTree(root, { [key]: false });
    expect(visible.children).toEqual([empty]);
    expect(visible.entries).toEqual(root.entries);
    expect(directoryTree(root, {})).toEqual(root);
    expect(root.children[1]).toBe(folder);
  });

  it("uses the current rules for every render and filters document search hits", async () => {
    const rules = {};
    const choices = { [key]: false };
    setup(rules, choices);
    vi.stubGlobal("foundry", {
      utils: { parseUuid: (id) => ({ collection: { collection: id } }) },
    });
    const tree = {
      children: [],
      entries: [key, CORGO_PACK, "world.keep"].map((collection) => ({
        collection,
      })),
    };
    class Base {
      source = tree;
      async _prepareDirectoryContext(context) {
        context.tree = this.source;
      }
      _matchSearchDocuments(q, set) {
        for (const pack of this.source.entries)
          set.add({ uuid: pack.collection });
      }
    }
    const Directory = withPackVisibility(Base);
    const dir = new Directory();
    const check = async (expected) => {
      const context = {};
      await dir._prepareDirectoryContext(context, {});
      const hits = new Set();
      dir._matchSearchDocuments("test", hits);
      expect(context.tree.entries.map((e) => e.collection)).toEqual(expected);
      expect(Array.from(hits, (e) => e.uuid)).toEqual(expected);
    };
    await check(["world.keep"]);
    for (const k of keys) {
      rules[k] = true;
      await check([CORGO_PACK, "world.keep"]);
      rules[k] = false;
    }
    rules.chrome = true;
    choices[CORGO_PACK] = false;
    choices[key] = true;
    await check([key, "world.keep"]);
    expect(tree.entries).toHaveLength(3);
  });
});

describe("Corgo 77 item pack", () => {
  it("ships 909 unique localized items in 16 folders with usable source pages and mechanical IDs", () => {
    const pack = manifest.packs.find(
      (row) => manifest.id + "." + row.name === CORGO_PACK,
    );
    expect(pack.type).toBe("Item");
    const dir = "src/" + pack.path;
    const docs = readdirSync(dir)
      .filter((n) => n.endsWith(".yaml"))
      .map((n) => JSON.parse(readFileSync(dir + "/" + n, "utf8")));
    const folders = new Set(
      docs.filter((d) => d._key.startsWith("!folders!")).map((d) => d._id),
    );
    const items = docs.filter((d) => d._key.startsWith("!items!"));
    expect(folders.size).toBe(16);
    expect(new Set(items.map((d) => d._id)).size).toBe(909);
    const dvNames = new Set(corgoDistances.map((t) => t.name));
    for (const n of readdirSync("src/packs/internal/dv-tables").filter((n) =>
      n.endsWith(".yaml"),
    )) {
      dvNames.add(
        readFileSync("src/packs/internal/dv-tables/" + n, "utf8").match(
          /^name: (.*)$/m,
        )?.[1],
      );
    }
    for (const doc of items) {
      expect(doc.flags["cpr-night-city-2077"].original).toBe(
        doc.flags.babele.originalName,
      );
      expect(folders.has(doc.folder)).toBe(true);
      expect(packs[pack.name][doc._id].name).toBe(doc.name);
      expect(doc.system.sources[0].book).toContain("Корго");
      if (doc.system.dvTable)
        expect(dvNames.has(doc.system.dvTable)).toBe(true);
      if (doc.system.weaponSkill)
        expect(doc.system.weaponSkill).toMatch(/^[a-z ]+$/i);
    }
    expect(
      info({
        _stats: {
          compendiumSource:
            "Compendium." + CORGO_PACK + ".Item.0Qc0Tuo04qutd93N",
        },
        name: "Переименовано",
      }).dl,
    ).toBe(1);
  });
});
