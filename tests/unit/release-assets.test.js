import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";
import {
  checkFiles,
  checkPackIds,
  cssInputs,
} from "../../scripts/verify-release.mjs";
import {
  mapImages,
  mapLevel,
  canRestoreMap,
} from "../../src/modules/kr45/maps.js";

describe("Foundry release integrity", () => {
  it("ships every Interface map even from a clean checkout", () => {
    expect(Object.keys(mapImages).sort()).toEqual(["bar", "track", "train"]);
    for (const image of Object.values(mapImages)) {
      const data = fs.readFileSync(path.join("src", image));
      expect([...data.subarray(0, 3)]).toEqual([255, 216, 255]);
      expect(data.length).toBeGreaterThan(1000);
    }
  });
  it.each(["bar", "train", "track"])(
    "sets the initial v14 level background for %s",
    (key) => {
      const src = "systems/cyberpunk-red-core/" + mapImages[key];
      const { initialLevel, levels } = mapLevel(src);
      expect(levels[0]._id).toBe(initialLevel);
      expect(levels[0].background.src).toBe(src);
    },
  );
  it("only offers restoration for a single blank level", () => {
    const scene = {
      levels: { size: 1 },
      firstLevel: { background: { src: null } },
    };
    expect(canRestoreMap(scene)).toBe(true);
    scene.firstLevel.background.src = "worlds/art.jpg";
    expect(canRestoreMap(scene)).toBe(false);
    scene.firstLevel.background.src = null;
    scene.levels.size = 2;
    expect(canRestoreMap(scene)).toBe(false);
    expect(canRestoreMap(null)).toBe(false);
  });
  it("rejects a missing or case-mismatched map even if absent from the source checkout", () => {
    expect(() =>
      checkFiles(
        Object.values(mapImages),
        new Set([
          "images/kr45/Bar.jpg",
          "images/kr45/track.jpg",
          "images/kr45/train.jpg",
        ]),
      ),
    ).toThrow("images/kr45/bar.jpg");
  });
  it("identifies each missing source and ZIP entry", () => {
    expect(() =>
      checkFiles(
        ["modules/test.js", "night-city/apps/icon.png", "templates/sheet.hbs"],
        new Set(["modules/test.js"]),
      ),
    ).toThrow(/icon\.png[\s\S]*sheet\.hbs/);
  });
  it("checks nested CSS imports relative to the importing stylesheet", () => {
    const files = new Map([
      ["css/main.css", '@import url("apps/base.css");'],
      ["css/apps/base.css", '@import "../controls.css";'],
      ["css/controls.css", ""],
    ]);
    expect([...cssInputs((k) => files.get(k))]).toEqual([...files.keys()]);
    files.delete("css/controls.css");
    expect(() => cssInputs((k) => files.get(k))).toThrow("css/controls.css");
  });
  it("rejects a missing or repeated compendium ID even if the total looks right", () => {
    expect(() =>
      checkPackIds("packs/a", ["first", "second"], ["first", "other"]),
    ).toThrow("second");
    expect(() =>
      checkPackIds("packs/a", ["first", "first"], ["first"]),
    ).toThrow("first");
    expect(() =>
      checkPackIds("packs/a", ["first", "second"], ["second", "first"]),
    ).not.toThrow();
  });
});
