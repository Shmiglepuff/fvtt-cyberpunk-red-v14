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
  // Foundry closes the dialog asynchronously after the document is persisted.
  // Submitting again or trying to close a departing dialog races its removal.
  await clearNotifications(page);
  await confirm.click();
  const handle = await page.waitForFunction(
    ({ documentTab, name }) => {
      const collection = documentTab === "actors" ? game.actors : game.items;
      return collection.getName(name)?.id;
    },
    { documentTab, name },
    { timeout: 20000 },
  );
  const id = await handle.jsonValue();
  await expect(dialog).toHaveCount(0, { timeout: 10000 });

  return id;
}

async function deleteDirectoryEntryViaUI(
  page,
  { documentTab, id, deleteInstalled = false },
) {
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
  if (deleteInstalled) {
    const prompt = page.locator(".cpr-dialog", {
      has: page.locator('input[name="deleteInstalled"]'),
    });
    await prompt.locator('input[name="deleteInstalled"]').check();
    await prompt.locator('button[data-action="confirm"]').click();
  }
  await expect(entry).toHaveCount(0);
  await expect(dialog).toHaveCount(0);
}

export async function deleteActorViaUI(page, actorId) {
  await deleteDirectoryEntryViaUI(page, { documentTab: "actors", id: actorId });
}

export async function deleteItemViaUI(
  page,
  itemId,
  { deleteInstalled = false } = {},
) {
  await deleteDirectoryEntryViaUI(page, {
    documentTab: "items",
    id: itemId,
    deleteInstalled,
  });
}
