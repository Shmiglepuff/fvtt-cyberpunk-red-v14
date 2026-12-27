import { test as base, expect } from "@playwright/test";
import { gotoReadyWorld } from "./session/world.mjs";

/**
 * The suite-wide Playwright test. Every spec imports `test` from here so no
 * spec can opt out of the shared page fixture: it loads the ready world
 * before each test and fails the test when a console error or uncaught
 * exception occurs during it.
 *
 * Tests that intentionally trigger a console error (e.g. via
 * DisplayMessage("error")) register a matching RegExp on
 * page.expectedConsoleErrors so afterEach ignores exactly those messages.
 * Uncaught exceptions always fail the test. Warnings are captured but never
 * fail a test: Foundry emits routine deprecation warnings, so specs that care
 * opt in by polling for exact text. Log-level lines (CPR LOG | ...) are
 * likewise opt-in evidence.
 */
export const test = base.extend({
  page: async ({ page }, use) => {
    page.consoleErrors = [];
    page.expectedConsoleErrors = [];
    page.consoleWarnings = [];
    page.consoleLogs = [];
    page.on("console", (msg) => {
      if (msg.type() === "error") page.consoleErrors.push(msg.text());
      else if (msg.type() === "warning") page.consoleWarnings.push(msg.text());
      else if (msg.type() === "log") page.consoleLogs.push(msg.text());
    });
    page.on("pageerror", (err) => {
      page.consoleErrors.push(
        `uncaught exception: ${err.stack ?? err.message}`,
      );
    });
    await gotoReadyWorld(page);
    await use(page);
    const unexpected = page.consoleErrors.filter(
      (text) =>
        text.startsWith("uncaught exception:") ||
        !page.expectedConsoleErrors.some((re) => re.test(text)),
    );
    expect(
      unexpected,
      `console errors during test:\n${unexpected.join("\n")}`,
    ).toEqual([]);
  },
});

export { expect };
