/**
 * Shopping cart actor resolution and line-item CRUD helpers for
 * CPRDocumentBrowser.
 */

export function getOwnedCharacterActors() {
  const actors = {};
  for (const actor of game.actors) {
    if (actor.isOwner && actor.type === "character") {
      actors[actor.id] = actor.name;
    }
  }
  return actors;
}

export function resolveCartActor(cartActorId) {
  if (cartActorId) {
    const chosen = game.actors.get(cartActorId);
    if (chosen?.isOwner && chosen.type === "character") return chosen;
  }
  if (game.user.character?.isOwner) {
    return game.user.character;
  }
  for (const actor of game.actors) {
    if (actor.isOwner && actor.type === "character") return actor;
  }
  return null;
}

export function addItemToCart(browser, target) {
  const row = target.closest("[data-uuid]");
  if (!row) return;
  const { uuid } = row.dataset;

  const entry = browser._results.find((result) => result.uuid === uuid);
  if (!entry || entry.type === "clothing") return;
  const existing = browser.cart.find((item) => item.uuid === uuid);
  if (existing) {
    existing.quantity += 1;
    browser.render({ parts: ["cart"] });
    return;
  }

  browser.cart.push({
    uuid,
    name: entry.name,
    img: entry.img,
    brand: foundry.utils.getProperty(entry, "system.brand") || "",
    price: foundry.utils.getProperty(entry, "system.price.market") ?? 0,
    priceCategory: entry.priceCategory,
    quantity: 1,
  });
  browser.render({ parts: ["cart"] });
}

export function adjustCartQuantity(browser, target) {
  const row = target.closest("[data-cart-uuid]");
  if (!row) return;
  const { cartUuid } = row.dataset;
  const delta = Number(target.dataset.delta);
  if (!Number.isFinite(delta)) return;

  const line = browser.cart.find((item) => item.uuid === cartUuid);
  if (!line) return;
  line.quantity += delta;
  if (line.quantity < 1) {
    browser.cart = browser.cart.filter((item) => item.uuid !== cartUuid);
  }
  browser.render({ parts: ["cart"] });
}

export function removeCartLine(browser, target) {
  const row = target.closest("[data-cart-uuid]");
  if (!row) return;
  const { cartUuid } = row.dataset;
  browser.cart = browser.cart.filter((item) => item.uuid !== cartUuid);
  browser.render({ parts: ["cart"] });
}
