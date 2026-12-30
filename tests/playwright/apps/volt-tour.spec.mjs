import { test, expect } from "../../../tools/playwright/test.mjs";

test("VOLT highlights both routes without editing the map or activating a scene", async ({
  page,
}) => {
  await page.evaluate(async () => {
    await game.cpr.nightCity.volt.open();
  });
  const app = page.locator("#volt-battlemaps");
  const tour = app.locator("[data-tour]");
  const snapshot = () =>
    page.evaluate(() => {
      const editor = Array.from(foundry.applications.instances.values()).find(
        (a) => a.id === "volt-battlemaps",
      );
      return [
        editor.snapshot(),
        editor.index,
        editor.undo.length,
        game.scenes.size,
        game.scenes.active?.id,
      ];
    });
  const launch = app.locator('[data-b="tour"]:visible');
  await expect(launch).toBeVisible();
  const before = await snapshot();
  await launch.click();
  const next = tour.locator('[data-guide="next"]');
  for (const [route, count] of [
    ["club", 6],
    ["custom", 9],
  ]) {
    await tour.locator('[data-route="' + route + '"]').click();
    for (let i = 0; i < count; i++) {
      await expect(tour.locator('[aria-current="step"]')).toHaveAttribute(
        "data-step",
        String(i),
      );
      const ring = tour.locator(".vb-tour-ring");
      await expect(ring).toBeVisible();
      const bounds = await ring.boundingBox();
      const panel = await tour.locator(".vb-tour-card").boundingBox();
      expect(
        bounds.x + bounds.width <= panel.x ||
          panel.x + panel.width <= bounds.x ||
          bounds.y + bounds.height <= panel.y ||
          panel.y + panel.height <= bounds.y,
      ).toBe(true);
      if (i + 1 < count) await next.click();
    }
  }
  await tour.locator('[data-step="4"]').click();
  await tour.locator('[data-guide="try"]').click();
  await expect(app.locator('[data-b="prop-entry"]')).toBeFocused();
  await launch.click();
  await expect(tour.locator('[aria-current="step"]')).toHaveAttribute(
    "data-step",
    "4",
  );
  await page.keyboard.press("End");
  await page.keyboard.press("ArrowLeft");
  await page.keyboard.press("Escape");
  await expect(tour).toBeHidden();
  await expect(app).toBeVisible();
  await launch.click();
  await expect(tour.locator('[aria-current="step"]')).toHaveAttribute(
    "data-step",
    "7",
  );
  await next.click();
  await next.click();
  await expect(tour).toBeHidden();
  expect(await snapshot()).toEqual(before);
  await app.locator('.window-header [data-action="close"]').click();
});
