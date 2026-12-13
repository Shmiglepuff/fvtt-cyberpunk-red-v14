import SystemUtils from "../../../utils/cpr-systemUtils.js";
import Rules from "../../../utils/cpr-rules.js";
import LOGGER from "../../../utils/cpr-logger.js";
import {
  formatBrowserNumber,
  formatMoney,
  qtySuffix,
} from "../browser-formatting.js";
import { recordPurchaseChat } from "./cart-purchase-log.js";

/**
 * Transactional shopping cart checkout with concurrency lock, pre-filtering,
 * created-document reconciliation, and automatic rollback on ledger failure.
 */

function reconcilePurchasedLines(lineMeta, newlyCreatedDocs, totalExpected) {
  if (newlyCreatedDocs.length === totalExpected) {
    return lineMeta.map(({ line, doc, startIndex }) => ({
      uuid: newlyCreatedDocs[startIndex]?.uuid ?? doc.uuid,
      name: doc.name,
      img: doc.img,
      price: line.price,
      quantity: line.quantity,
    }));
  }

  const pool = [...newlyCreatedDocs];
  const purchased = [];
  for (const { line, doc } of lineMeta) {
    let matched = 0;
    let firstUuid = null;
    for (let i = 0; i < line.quantity; i += 1) {
      const idx = pool.findIndex(
        (created) => created.type === doc.type && created.name === doc.name,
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
  return purchased;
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

    const resolvedDocs = await Promise.all(
      cartSnapshot.map(async (line) => ({
        line,
        doc: await foundry.utils.fromUuid(line.uuid),
      })),
    );

    const allCopies = [];
    const lineMeta = [];
    const existingRoleNames = new Set(
      character.items.filter((i) => i.type === "role").map((i) => i.name),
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
