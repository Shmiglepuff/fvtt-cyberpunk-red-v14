import { test, expect } from "../../../tools/playwright/test.mjs";
import {
  closeDocSheet,
  deleteActorViaUI,
} from "../../../tools/playwright/ui/index.mjs";
import { createCharacterViaUI } from "./character-sheet-helpers.mjs";

test("the single character profile survives redraws and old sheet preferences without duplicating starter gear", async ({
  page,
}) => {
  const initial = await page.evaluate(() => ({
    registered: game.settings.settings.has(
      game.system.id + ".fullCharacterSheet",
    ),
    era: game.settings.get(game.system.id, "eraMode"),
  }));
  expect(initial.registered).toBe(false);
  let actorId;
  try {
    await page.evaluate(() =>
      game.settings.set(game.system.id, "eraMode", "2077"),
    );
    const character = await createCharacterViaUI(page);
    actorId = character.actorId;
    const root = page.locator(`#${character.sheetId} .actor-sheet.character`);
    const nav = root.locator(".cp-nav");
    await expect(nav).toBeVisible();
    const ports = () =>
      page.evaluate(
        (id) =>
          game.actors
            .get(id)
            .items.filter((item) =>
              item.getFlag(game.system.id, "isNeuroport2077"),
            )
            .map((item) => item.id),
        actorId,
      );
    await expect.poll(ports).toHaveLength(1);
    const original = await ports();
    for (const view of ["fight", "skills"]) {
      await nav.locator(`[data-view="${view}"]`).click();
      await expect(root).toHaveAttribute("data-play-tab", view);
    }
    await root.locator(".cp-dock [data-backpack]").click();
    await expect(root).toHaveAttribute("data-play-tab", "backpack");
    await expect(root.locator(".cp-pack")).toBeVisible();

    await page.evaluate(async (id) => {
      const pc = game.actors.get(id);
      await pc.sheet.render({ force: true });
    }, actorId);
    await expect(root).toHaveAttribute("data-play-tab", "backpack");
    await expect(root.locator(".cp-pack")).toBeVisible();
    await expect(
      root.locator(".left-pane,.right-pane,.bottom-pane,.cpr-hud-header"),
    ).toHaveCount(0);
    await closeDocSheet(page, { collection: "actors", id: actorId });
    await page.evaluate(async (id) => {
      const pc = game.actors.get(id);
      await pc.setFlag(
        "core",
        "sheetClass",
        game.system.id + ".CPRMookActorSheet",
      );
      await pc.sheet.render({ force: true });
    }, actorId);
    await expect(nav).toBeVisible();
    await expect(root).toHaveAttribute("data-profile", "play");
    expect(await ports()).toEqual(original);
  } finally {
    await page.evaluate(
      (era) => game.settings.set(game.system.id, "eraMode", era),
      initial.era,
    );
    if (actorId) {
      await closeDocSheet(page, { collection: "actors", id: actorId });
      await deleteActorViaUI(page, actorId);
    }
  }
});
