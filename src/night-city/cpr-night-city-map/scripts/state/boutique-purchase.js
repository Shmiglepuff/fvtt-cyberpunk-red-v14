import { collectionOf } from "./boutique-stock.js";
import { boutiqueAt } from "../data/boutiques.js";

const pending = new Set();
const flag = "flags.cyberpunk-red-core.wardrobe2077";

export function canShop(actor, user) {
  return (
    !!actor &&
    actor.type === "character" &&
    actor.isOwner === true &&
    (typeof actor.canUserModify !== "function" || actor.canUserModify(user, "update"))
  );
}

export function previewState(state, item) {
  const slots = { ...state.slots, [item.slot]: item.id },
    tints = { ...state.tints };
  delete tints[item.slot];
  if (item.slot !== "special") slots.special = "__NONE__";
  return { ...state, slots, tints };
}

// No client-supplied prices or remote actor mutations. Resolve everything
// again from active documents at checkout, including the pin's visibility.
export async function purchase({ api, lookup, actor, shopId, itemId, price, wear }) {
  if (!actor || !actor.id) return "noActor";
  const key = actor.uuid || actor.id;
  if (pending.has(key)) return "busy";
  pending.add(key);
  let created;
  try {
    const item = api.getWardrobeItemById(itemId);
    if (!item || collectionOf(item) !== shopId) return "stale";
    const validate = () => {
      const { pin, user, customer } = lookup();
      if (customer !== actor || !canShop(actor, user) || pin?.id !== shopId || !boutiqueAt(pin))
        return "stale";
      if (!Number.isSafeInteger(price) || price < 0 || price !== api.getWardrobeItemPrice(item))
        return "stale";
      const wallet = actor.system?.wealth;
      if (!Number.isFinite(wallet?.value) || !Array.isArray(wallet?.transactions)) return "noWallet";
      if (wallet.value < price) return "short";
    };
    const problem = validate();
    if (problem) return problem;
    if (api.getActorUnlockedWardrobeIds(actor).has(item.id)) return "owned";
    // Hold a real CPR clothing document first. Payment and unlock are a
    // single Actor update, so a failed item creation never charges the wallet.
    created = await api.addWardrobeItemToInventory({ actor, isEditable: true }, item.id, "", {
      equipped: "carried",
      silent: true,
      customTemplates: [],
    });
    if (!created) return "purchaseFailed";
    const changed = validate();
    if (changed) throw new Error(changed);
    const state = api.readActorWardrobeState(actor);
    if (state.unlockedIds.includes(item.id)) throw new Error("owned");
    const reason = lookup().pin.name + " · " + item.title;
    const patch = api.ledgerChange(actor, "wealth", -price, reason);
    patch[flag + ".unlockedIds"] = [...state.unlockedIds, item.id];
    if (wear) {
      patch[flag + ".slots." + item.slot] = item.id;
      if (state.tints[item.slot]) patch[flag + ".tints.-=" + item.slot] = null;
      if (item.slot !== "special" && state.slots.special) patch[flag + ".slots.special"] = "__NONE__";
    }
    if (!(await actor.update(patch))) throw new Error("cancelled");
    return "success";
  } catch (err) {
    if (created) {
      try {
        if (!(await created.delete())) return "review";
      } catch (rollback) {
        console.error("[Night City] Clothing rollback failed", rollback);
        return "review";
      }
    }
    if (["short", "stale", "owned", "noWallet"].includes(err?.message)) return err.message;
    console.error("[Night City] Clothing purchase failed", err);
    return "purchaseFailed";
  } finally {
    pending.delete(key);
  }
}

// The system already owns the catalog, wallet, images and item schema.
// Resolve against the game URL, including Foundry's optional route prefix.
export async function loadWardrobe() {
  if (game.ncmBoutiqueDemo && !game.system?.id) return game.ncmBoutiqueDemo();
  if (game.system?.id !== "cyberpunk-red-core") throw Error("CPR system required");
  const root = new URL("systems/cyberpunk-red-core/modules/actor/", document.baseURI);
  const [wardrobe, ledger] = await Promise.all([
    import(new URL("sheet/blocks/character/character-wardrobe.js", root).href),
    import(new URL("blocks/actor-ledger.js", root).href),
  ]);
  for (const fn of [
    "getAllWardrobeItems",
    "getActorUnlockedWardrobeIds",
    "getWardrobeItemById",
    "buildHologramWardrobeData",
    "addWardrobeItemToInventory",
    "getWardrobeItemPrice",
    "resolveEntryAssetPath",
    "buildWardrobeTintFilter",
    "readActorWardrobeState",
  ]) {
    if (typeof wardrobe[fn] !== "function") throw Error("Missing CPR wardrobe API: " + fn);
  }
  if (typeof ledger.ledgerChange !== "function") throw Error("Missing CPR ledger");
  return { ...wardrobe, ledgerChange: ledger.ledgerChange };
}
