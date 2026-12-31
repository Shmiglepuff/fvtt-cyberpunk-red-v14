import { describe, expect, it } from "vitest";
import {
  normalizeVersionHeadings,
  checkJournalPages,
} from "../../scripts/changelog-versions.mjs";
const page = (name) => ({ name, text: { content: "<p>Notes</p>" } });
describe("Compiled changelog pages", () => {
  it("normalizes localized headings and the old two-part version without translating content", () => {
    const text =
      "## Версия 0.111.0\n\n### Версия 1.0\n\n## Version 0.92\r\n## Версия: 0.74.2 (Исправление)\n## Versión 0.72.0\n## Versione 0.66.0";
    expect(normalizeVersionHeadings(text)).toBe(
      "## Version 0.111.0\n\n### Версия 1.0\n\n## Version 0.92.0\r\n## Version 0.74.2 (Исправление)\n## Version 0.72.0\n## Version 0.66.0",
    );
  });
  it("detects omitted pages even if the journal itself is present", () => {
    const text = "## Версия 0.111.0\n\n## Version 0.92";
    const old = page("v0.92.0");
    expect(() => checkJournalPages(text, [old], "ru")).toThrow("v0.111.0");
    expect(() => checkJournalPages(text, [old, undefined], "ru")).toThrow(
      "empty page",
    );
    expect(checkJournalPages(text, [old, page("v0.111.0")], "ru")).toBe(2);
  });
  it("counts duplicate sections and checks the version names even when counts match", () => {
    const text = "## Version 0.86.1\n\n## Version 0.86.1";
    const a = page("v0.86.1");
    expect(() => checkJournalPages(text, [a, page("v0.86.2")], "de")).toThrow(
      "expected 2 pages",
    );
    expect(checkJournalPages(text, [a, a], "de")).toBe(2);
  });
});
