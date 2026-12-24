import { describe, expect, it } from "vitest";
import {
  dvTableLabel,
  previewBands,
} from "../../src/modules/hud/dv-display.js";

describe("range ruler", () => {
  it("preserves custom compendium names and the empty selection", () => {
    for (const name of ["DV Prototype 2069", "Моя таблица", "constructor", ""])
      expect(dvTableLabel(name)).toBe(name);
  });
  it("uses the supplied ranges, including zero and unavailable distances", () => {
    const results = [
      { type: "text", range: [0, 6], description: " 17 " },
      { type: "text", range: [7, 12], name: "15" },
      { type: "text", range: [13, 25], description: "N/A" },
    ];
    expect(previewBands({ results })).toEqual([
      { range: "0–6", value: "17" },
      { range: "7–12", value: "15" },
      { range: "13–25", value: "—" },
    ]);
    expect(results[0].description).toBe(" 17 ");
  });
  it("omits a blank selection, incomplete ranges and document results", () => {
    expect(previewBands(null)).toEqual([]);
    expect(
      previewBands({
        results: [
          { type: "document", range: [1, 25], name: "item" },
          { type: "text", range: [1] },
          { type: "text", range: [null, 8] },
        ],
      }),
    ).toEqual([]);
  });
});
