import SystemUtils from "../../utils/cpr-systemUtils.js";
import Rules from "../../utils/cpr-rules.js";
import LOGGER from "../../utils/cpr-logger.js";
import {
  formatBrowserNumber,
  formatMoney,
  qtySuffix,
} from "./browser-formatting.js";

/**
 * Shopping cart helpers, checkout transaction with concurrency lock & rollback,
 * and escaped chat purchase log for CPRDocumentBrowser.
 */

export const PURCHASE_LOG_WINDOW = 10 * 60 * 1000;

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

  const existing = browser.cart.find((item) => item.uuid === uuid);
  if (existing) {
    existing.quantity += 1;
    browser.render({ parts: ["cart"] });
    return;
  }

  const entry = browser._results.find((result) => result.uuid === uuid);
  if (!entry) return;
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

function buildPurchaseLogContent(items) {
  const total = items.reduce(
    (sum, item) => sum + item.price * item.quantity,
    0,
  );
  const lines = items
    .map((item) => {
      const qty = qtySuffix(item.quantity);
      const lineTotal = formatMoney(item.price * item.quantity);
      const safeImg = foundry.utils.escapeHTML(item.img ?? "");
      const safeName = foundry.utils.escapeHTML(item.name ?? "");
      const safeUuid = foundry.utils.escapeHTML(item.uuid ?? "");
      return (
        `<li class="cpr-purchase-log-line">` +
        `<img class="cpr-purchase-log-icon" src="${safeImg}" alt="" />` +
        ` @UUID[${safeUuid}]{${safeName}}${qty} ` +
        `<span class="cpr-purchase-log-cost">${lineTotal}</span></li>`
      );
    })
    .join("");
  return (
    `<div class="cpr-purchase-log">` +
    `<p class="cpr-purchase-log-header">${SystemUtils.Localize(
      "CPR.browser.purchase.logHeader",
    )}:</p>` +
    `<ul class="cpr-purchase-log-list">${lines}</ul>` +
    `<p class="cpr-purchase-log-total">${SystemUtils.Format(
      "CPR.browser.purchase.logTotal",
      { total: formatBrowserNumber(total) },
    )}</p>` +
    `</div>`
  );
}

async function recordPurchaseChat(character, entries) {
  const now = Date.now();

  const existing = game.messages.contents
    .filter((message) => {
      const log = message.getFlag(game.system.id, "purchaseLog");
      return log && log.actorId === character.id && log.userId === game.user.id;
    })
    .sort((a, b) => b.timestamp - a.timestamp)[0];
  const log = existing?.getFlag(game.system.id, "purchaseLog");

  if (existing && now - log.updated <= PURCHASE_LOG_WINDOW) {
    const items = [...log.items, ...entries];
    await existing.update({
      content: buildPurchaseLogContent(items),
      [`flags.${game.system.id}.purchaseLog.items`]: items,
      [`flags.${game.system.id}.purchaseLog.updated`]: now,
    });
    return;
  }

  await ChatMessage.create({
    speaker: ChatMessage.getSpeaker({ actor: character }),
    content: buildPurchaseLogContent(entries),
    flags: {
      [game.system.id]: {
        purchaseLog: {
          actorId: character.id,
          userId: game.user.id,
          updated: now,
          items: entries,
        },
      },
    },
  });
}

export async function executeCartPurchase(browser) {
  if (browser._purchasing) return;

  const character = browser.cartActor;
  if (!character) {
    SystemUtils.DisplayMessage(
      "warn",
      SystemUtils.Localize("CPR.browser.purchase.noCharacter"),
    );
    return;
  }
  if (!browser.cart.length) return;

  // Snapshot cart lines before awaiting confirmation so concurrent edits can't drift.
  const cartSnapshot = browser.cart.map((line) => ({ ...line }));
  const total = cartSnapshot.reduce(
    (sum, line) => sum + line.price * line.quantity,
    0,
  );
  const count = cartSnapshot.reduce((sum, line) => sum + line.quantity, 0);

  if (character.system.wealth.value < total) {
    SystemUtils.DisplayMessage(
      "warn",
      SystemUtils.Localize("CPR.browser.purchase.insufficientFunds"),
    );
    return;
  }

  browser._purchasing = true;
  try {
    const confirmed = await foundry.applications.api.DialogV2.confirm({
      window: {
        title: SystemUtils.Localize("CPR.browser.purchase.confirmTitle"),
      },
      content: SystemUtils.Format("CPR.browser.purchase.confirmContent", {
        count,
        total: formatBrowserNumber(total),
      }),
    });
    if (!confirmed) return;

    // Re-check funds after confirmation in case actor wealth changed while prompt was open.
    if (character.system.wealth.value < total) {
      SystemUtils.DisplayMessage(
        "warn",
        SystemUtils.Localize("CPR.browser.purchase.insufficientFunds"),
      );
      return;
    }

    // Resolve all source items in parallel, then create all copies in one batched DB write.
    const resolvedDocs = await Promise.all(
      cartSnapshot.map(async (line) => ({
        line,
        doc: await fromUuid(line.uuid),
      })),
    );

    const allCopies = [];
    const lineMeta = [];
    const existingRoleNames = new Set(
      character.items
        .filter((i) => i.type === "role")
        .map((i) => i.name),
    );
    for (const { line, doc } of resolvedDocs) {
      if (!doc) continue;
      if (doc.system?.core) {
        Rules.lawyer(false, "CPR.messages.dontAddCoreItems");
        continue;
      }
      if (doc.type === "role") {
        if (existingRoleNames.has(doc.name)) {
          Rules.lawyer(false, "CPR.messages.roleDuplicates");
          continue;
        }
        existingRoleNames.add(doc.name);
      }
      const copyCount = doc.type === "role" ? 1 : line.quantity;
      const startIndex = allCopies.length;
      for (let i = 0; i < copyCount; i += 1) {
        allCopies.push(doc.toObject());
      }
      lineMeta.push({ line: { ...line, quantity: copyCount }, doc, startIndex });
    }

    if (!allCopies.length) {
      browser.cart = [];
      browser.render({ parts: ["cart"] });
      return;
    }

    const preExistingIds = new Set(character.items.map((i) => i.id));
    const createdDocs = await character.createEmbeddedDocuments(
      "Item",
      allCopies,
      { CPRsplitStack: true },
    );

    const newlyCreatedDocs = (createdDocs ?? []).filter(
      (d) => d?.id && !preExistingIds.has(d.id),
    );

    // Reconcile created docs with line metadata so filtered/cancelled items are never charged.
    let purchased;
    if (newlyCreatedDocs.length === allCopies.length) {
      purchased = lineMeta.map(({ line, doc, startIndex }) => ({
        uuid: newlyCreatedDocs[startIndex]?.uuid ?? doc.uuid,
        name: doc.name,
        img: doc.img,
        price: line.price,
        quantity: line.quantity,
      }));
    } else {
      const pool = [...newlyCreatedDocs];
      purchased = [];
      for (const { line, doc } of lineMeta) {
        let matched = 0;
        let firstUuid = null;
        for (let i = 0; i < line.quantity; i += 1) {
          const idx = pool.findIndex(
            (created) =>
              created.type === doc.type && created.name === doc.name,
          );
          if (idx === -1) break;
          const [taken] = pool.splice(idx, 1);
          if (!firstUuid) firstUuid = taken.uuid;
          matched += 1;
        }
        if (matched > 0) {
          purchased.push({
            uuid: firstUuid ?? doc.uuid,
            name: doc.name,
            img: doc.img,
            price: line.price,
            quantity: matched,
          });
        }
      }
    }

    if (!purchased.length) {
      browser.cart = [];
      browser.render({ parts: ["cart"] });
      return;
    }

    const spent = purchased.reduce(
      (sum, line) => sum + line.price * line.quantity,
      0,
    );
    const lines = purchased
      .map(
        (line) =>
          `- ${foundry.utils.escapeHTML(line.name)}${qtySuffix(
            line.quantity,
          )}: ${formatMoney(line.price * line.quantity)}`,
      )
      .join("<br />");
    const reason = `<p>${SystemUtils.Localize(
      "CPR.browser.purchase.reason",
    )}:</p>${lines}`;

    try {
      await character.deltaLedgerProperty("wealth", -spent, reason);
    } catch (error) {
      LOGGER.error(
        `Purchase ledger update failed; rolling back ${newlyCreatedDocs.length} created items: ${error}`,
      );
      const createdIds = newlyCreatedDocs.map((d) => d.id).filter(Boolean);
      if (createdIds.length) {
        await character.deleteEmbeddedDocuments("Item", createdIds, {
          deleteInstalled: true,
        });
      }
      throw error;
    }

    await recordPurchaseChat(character, purchased);

    browser.cart = [];
    browser.render({ parts: ["cart"] });
  } finally {
    browser._purchasing = false;
  }
}
