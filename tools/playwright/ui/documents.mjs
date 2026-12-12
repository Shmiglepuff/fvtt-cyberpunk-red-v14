import { expect } from "@playwright/test";
import { createButtonForSidebarTab, openSidebarTab } from "./sidebar.mjs";

async function clearNotifications(page) {
  await page
    .evaluate(() =>
      document
        .querySelectorAll("#notifications li")
        .forEach((el) => el.remove()),
    )
    .catch(() => {});
}

async function clickThroughOverlays(page, locator) {
  await clearNotifications(page);
  await locator.click().catch(() => locator.dispatchEvent("click"));
}

export async function createDocumentViaUI(page, { documentTab, type, name }) {
  const createButton = await createButtonForSidebarTab(page, documentTab);
  await clickThroughOverlays(page, createButton);

  const dialog = page
    .locator(".application.dialog")
    .filter({ has: page.locator('select[name="type"]') });
  await expect(dialog).toBeVisible();
  await dialog.locator('select[name="type"]').selectOption(type);
  await dialog.locator('input[name="name"]').fill(name);

  const confirm = dialog.locator('button[data-action="ok"]').first();
  await expect(async () => {
    const exists = await page.evaluate(
      ({ documentTab, name }) => {
        const collection = documentTab === "actors" ? game.actors : game.items;
        return !!collection.getName(name);
      },
      { documentTab, name },
    );
    if (!exists && (await confirm.isEnabled())) {
      await clickThroughOverlays(page, confirm);
    }
    await page.waitForFunction(
      ({ documentTab, name }) => {
        const collection = documentTab === "actors" ? game.actors : game.items;
        return !!collection.getName(name);
      },
      { documentTab, name },
      { timeout: 2000 },
    );
  }).toPass({ timeout: 20000 });

  const wedged = (await dialog.count()) > 0 && !(await confirm.isEnabled());
  if (wedged) {
    await clickThroughOverlays(
      page,
      dialog.locator('header.window-header button[data-action="close"]'),
    );
  }
  await expect(dialog).toHaveCount(0, { timeout: 5000 });

  const id = await page.evaluate(
    ({ documentTab, name }) => {
      const collection = documentTab === "actors" ? game.actors : game.items;
      return collection.getName(name).id;
    },
    { documentTab, name },
  );

  if (wedged) {
    await openSidebarTab(page, documentTab);
    const entry = page.locator(`#${documentTab} [data-entry-id="${id}"]`);
    await expect(entry).toBeVisible();
    if (documentTab === "items") await entry.dblclick();
    else await entry.click();
    await page.waitForFunction(
      ({ documentTab, id }) => {
        const collection = documentTab === "actors" ? game.actors : game.items;
        return collection.get(id)?.sheet?.rendered === true;
      },
      { documentTab, id },
      { timeout: 15000 },
    );
  }

  return id;
}

async function deleteDirectoryEntryViaUI(page, { documentTab, id }) {
  await openSidebarTab(page, documentTab);
  const entry = page.locator(`#${documentTab} [data-entry-id="${id}"]`);
  await expect(entry).toBeVisible();
  const deleteItem = page.locator("#context-menu .context-item", {
    hasText: "Delete",
  });
  const dialog = page
    .locator(".application.dialog")
    .filter({ hasText: /Delete|Remove/ });
  await expect(async () => {
    await clearNotifications(page);
    await entry.click({ button: "right" });
    await expect(deleteItem).toBeVisible({ timeout: 2000 });
    await page.waitForFunction(
      () => {
        const menu = document.querySelector("#context-menu");
        return !!menu && menu.style.height === "";
      },
      { timeout: 2000 },
    );
    await clickThroughOverlays(page, deleteItem);
    await expect(dialog).toBeVisible({ timeout: 2000 });
  }).toPass({ timeout: 15000 });
  await clickThroughOverlays(
    page,
    dialog
      .locator('button[data-action="yes"], button[data-action="ok"]')
      .first(),
  );
  await expect(entry).toHaveCount(0);
  await expect(dialog).toHaveCount(0);
}

export async function deleteActorViaUI(page, actorId) {
  await deleteDirectoryEntryViaUI(page, { documentTab: "actors", id: actorId });
}

export async function deleteItemViaUI(page, itemId) {
  await deleteDirectoryEntryViaUI(page, { documentTab: "items", id: itemId });
}
