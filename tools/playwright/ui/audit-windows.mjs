/**
 * Run against a disposable, already running UI test world.
 * node tools/playwright/ui/audit-windows.mjs --port 31974 --world netlab --out ./artifacts --axe /path/to/axe.min.js
 * No remote targets, world startup, setting writes or form submissions.
 */
import { chromium } from "playwright";
import { mkdir, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { parseArgs } from "node:util";
import { joinAsUser } from "../setup/foundry-setup.mjs";

const { values } = parseArgs({
  options: {
    port: { type: "string" },
    world: { type: "string" },
    out: { type: "string" },
    axe: { type: "string" },
    user: { type: "string", default: "Gamemaster" },
  },
});
if (!/^\d+$/.test(values.port) || !values.world || !values.out)
  throw Error("Provide --port, --world and --out for an isolated test world.");
const url = "http://127.0.0.1:" + Number(values.port);
const status = await (
  await fetch(url + "/api/status", {
    redirect: "error",
    signal: AbortSignal.timeout(5000),
  })
).json();
if (status.system !== "cyberpunk-red-core" || status.world !== values.world)
  throw Error("Different world. Audit cancelled.");
const report = {
  system: status.system,
  world: status.world,
  errors: [],
  screens: [],
};
const out = resolve(values.out);
await mkdir(out, { recursive: true });
const browser = await chromium.launch({
  args: ["--enable-unsafe-swiftshader"],
});
try {
  const page = await browser.newPage({
    viewport: { width: 1440, height: 900 },
    locale: "ru-RU",
  });
  page.on("pageerror", (error) => report.errors.push(error.message));
  page.setDefaultTimeout(7500);
  await page.addInitScript(() => {
    localStorage.setItem("core.noCanvas", "true");
    localStorage.setItem("core.language", JSON.stringify("ru"));
  });
  await joinAsUser(page, { url }, values.user);
  await page.waitForFunction(() => globalThis.game?.ready);
  if (values.axe) await page.addScriptTag({ path: resolve(values.axe) });
  report.version = await page.evaluate(() => game.system.version);
  async function inspect(name, selector) {
    const window = page.locator(selector).last();
    await window.waitFor({ state: "visible" });
    await page.evaluate(() => document.fonts.ready);
    await page.waitForTimeout(260);
    const state = await window.evaluate(async (root, runAxe) => {
      const { x, y, width, height } = root.getBoundingClientRect();
      const offscreen =
        x < -1 ||
        y < -1 ||
        x + width > innerWidth + 1 ||
        y + height > innerHeight + 1;
      const nav = root.querySelector(".cp-nav");
      const clipped = nav ? nav.scrollWidth > nav.clientWidth + 1 : false;
      const violations = [];
      if (runAxe) {
        const audit = await globalThis.axe.run(root, {
          runOnly: {
            type: "rule",
            values: [
              "label",
              "button-name",
              "link-name",
              "select-name",
              "color-contrast",
              "aria-dialog-name",
              "aria-required-children",
              "aria-valid-attr-value",
              "scrollable-region-focusable",
              "tabindex",
            ],
          },
          resultTypes: ["violations"],
        });
        for (const rule of audit.violations)
          violations.push({
            rule: rule.id,
            count: rule.nodes.length,
            selectors: rule.nodes.slice(0, 6).map((n) => n.target),
          });
      }
      return { offscreen, clipped, width, height, violations };
    }, !!values.axe);
    const file = name + ".png";
    await page.screenshot({ path: join(out, file), animations: "disabled" });
    report.screens.push({ name, file, ...state });
  }
  const actor = await page.evaluate(async () => {
    const owned = game.actors
      .filter((a) => a.isOwner && a.type === "character")
      .sort((a, b) => b.items.size - a.items.size);
    const doc = owned[0];
    if (!doc) throw Error("Test world requires an owned character.");
    await doc.sheet.render({ force: true });
    return doc.id;
  });
  const frame = ".application:has(.cp-pages)";
  const sections = await page
    .locator(frame + " .cp-pages [data-view]")
    .evaluateAll((tabs) => tabs.map((b) => b.dataset.view));
  if (!sections.includes("backpack") || !sections.includes("outfit"))
    throw Error("Missing character sections");
  for (const [width, height] of [
    [1440, 900],
    [1366, 768],
  ]) {
    await page.setViewportSize({ width, height });
    await page.evaluate((id) => {
      const sheet = game.actors.get(id).sheet;
      sheet.setPosition({
        left: 8,
        top: 6,
        width: Math.min(innerWidth - 16, 1050),
        height: Math.min(850, innerHeight - 12),
      });
    }, actor);
    for (const name of sections) {
      await page
        .locator(frame + ' .cp-pages [data-view="' + name + '"]')
        .click();
      await page
        .locator(frame + ' [data-view="' + name + '"][aria-pressed=true]')
        .first()
        .waitFor();
      await inspect(name + "-" + width, frame);
    }
  }
  await page.evaluate(async (id) => {
    await game.actors.get(id).sheet.close({ animate: false });
  }, actor);
  if (await page.evaluate(() => game.user.isGM)) {
    const selector = "#cpr-browser-compendia";
    await page.evaluate(async () => {
      const menu = game.settings.menus.get(
        game.system.id + ".browserCompendiaMenu",
      );
      await new menu.type().render({ force: true });
    });
    await inspect("packs", selector);
    await page.locator(selector + " [data-pack-search]").fill("2077");
    await inspect("packs-filter", selector);
    await page.locator(selector + ' [data-action="close"]').click();
  }
} finally {
  await browser.close();
  await writeFile(join(out, "audit.json"), JSON.stringify(report, null, 2));
}
const failures = report.screens.filter(
  (s) => s.clipped || s.offscreen || s.violations.length,
);
console.log(
  "Inspected",
  report.screens.length,
  "views. Review",
  failures.map((s) => s.name),
  "Page errors",
  report.errors.length,
);
if (report.errors.length || failures.length) process.exitCode = 1;
