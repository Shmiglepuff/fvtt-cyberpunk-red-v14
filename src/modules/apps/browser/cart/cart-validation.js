import { enabled } from "../../../system/corgo/rules.js";
import { iconic } from "../../../system/corgo/gear.js";
import Rules from "../../../utils/cpr-rules.js";

/**
 * Shopping cart item validation, core/duplicate-role pre-filtering, and
 * post-creation document reconciliation helpers for `cart-checkout.js`.
 */

export async function prepareCartCopies(character, cartSnapshot) {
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
    if (enabled("iconic") && iconic(doc)) {
      Rules.lawyer(false, "CPR.corgo.error.iconic");
      continue;
    }
    if (doc.type === "clothing" && !game.user.isGM) {
      Rules.lawyer(false, "CPR.characterSheet.wardrobe.mapOnly");
      continue;
    }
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

  return { allCopies, lineMeta };
}

export function reconcilePurchasedLines(
  lineMeta,
  newlyCreatedDocs,
  totalExpected,
) {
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
