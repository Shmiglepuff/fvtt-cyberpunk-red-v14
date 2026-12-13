import SystemUtils from "../../../utils/cpr-systemUtils.js";
import LOGGER from "../../../utils/cpr-logger.js";
import {
  formatBrowserNumber,
  formatMoney,
  qtySuffix,
} from "../browser-formatting.js";
import { recordPurchaseChat } from "./cart-purchase-log.js";
import {
  prepareCartCopies,
  reconcilePurchasedLines,
} from "./cart-validation.js";

/**
 * Transactional shopping cart checkout with concurrency lock, ledger billing,
 * and automatic rollback on failure. Pre-filtering and reconciliation live in
 * `cart-validation.js`.
 */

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

    if (character.system.wealth.value < total) {
      SystemUtils.DisplayMessage(
        "warn",
        SystemUtils.Localize("CPR.browser.purchase.insufficientFunds"),
      );
      return;
    }

    const { allCopies, lineMeta } = await prepareCartCopies(
      character,
      cartSnapshot,
    );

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

    const purchased = reconcilePurchasedLines(
      lineMeta,
      newlyCreatedDocs,
      allCopies.length,
    );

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
