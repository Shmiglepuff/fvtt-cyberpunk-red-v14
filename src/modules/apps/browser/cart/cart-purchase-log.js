import SystemUtils from "../../../utils/cpr-systemUtils.js";
import {
  formatBrowserNumber,
  formatMoney,
  qtySuffix,
} from "../browser-formatting.js";

/**
 * Escaped chat purchase log consolidation within a rolling 10-minute window
 * for CPRDocumentBrowser.
 */

export const PURCHASE_LOG_WINDOW = 10 * 60 * 1000;

export function buildPurchaseLogContent(items) {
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

export async function recordPurchaseChat(character, entries) {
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
