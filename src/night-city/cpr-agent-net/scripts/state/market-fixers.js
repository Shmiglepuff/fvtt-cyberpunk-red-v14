import { buildContactsDirectory } from "./contacts-store.js";
import { appendMessage, ensureDmChat, buildDmChatId } from "./chat-store.js";

// The UUID survives a reload of a market created before sellers were contacts.
const starterSellers = new Map([
  ["aC234RUXPPUb08cO", "npc-regina"],
  ["AUMkHYqfODTjgtMD", "npc-mrhands"],
  ["r21n9rFplUOtnjHM", "npc-padre"],
  ["Ed0JaqTO1JyAUa47", "npc-wakako"],
  ["xW4PlIcWJ82QSfSh", "npc-rogue"],
]);
const legacyGroups = new Map([
  ["Хром", "npc-regina"],
  ["Техника", "npc-mrhands"],
  ["Медицина", "npc-padre"],
  ["Снаряжение", "npc-rogue"],
]);
export function sellerId(lot) {
  if (!lot) return "";
  return (
    lot.fixerId ||
    starterSellers.get(lot.uuid?.split(".").at(-1)) ||
    legacyGroups.get(lot.group) ||
    "npc-wakako"
  );
}
export function sellerFor(lot, contactsById) {
  const npc = contactsById.get(sellerId(lot));
  return npc?.kind === "npc" ? npc : null;
}
export function marketContacts(world) {
  return new Map(
    buildContactsDirectory(world, game.actors?.contents ?? [], game.users?.contents ?? [])
      .filter((c) => c.kind === "npc")
      .map((c) => [c.id, c]),
  );
}

const lines = new Map([
  ["npc-regina", "Всё на месте. Проверь комплект и маякни, если что-то не так."],
  ["npc-mrhands", "Перевод получен. Полагаю, вы уже проверили содержимое посылки?"],
  ["npc-padre", "Расчёт получен, дитя моё. Береги себя на улицах."],
  ["npc-wakako", "Условия соблюдены. В следующий раз пиши мне напрямую."],
  ["npc-rogue", "Мы в расчёте. Если понадобится ещё что-то, знаешь, где меня искать."],
]);

// Save just a normal NPC line with the final settlement. Item and price stay
// in the participants' existing GM whisper, never in the shared chat payload.
export function postPurchase(world, req, fixer) {
  const buyer = "actor-" + req.actorId;
  const { worldState, chat } = ensureDmChat(world, buyer, fixer.id);
  const text =
    req.kind === "sell"
      ? "Товар у меня. Деньги уже на твоём счету. Будет ещё что-то стоящее — пиши."
      : lines.get(fixer.id) || "Оплата прошла. Всё у тебя. Если есть вопросы, пиши сюда.";
  const result = appendMessage(worldState, chat.id, { senderId: fixer.id, text });
  world.chats = result.worldState.chats;
  return {
    messageId: result.message.id,
    fixerId: fixer.id,
    sellerName: fixer.name,
    actorId: req.actorId,
    name: req.offer.name,
    price: req.price,
    ...(req.kind === "sell" ? { sale: true, quantity: req.quantity } : {}),
    image: req.offer.image,
  };
}
export function receiptThread(receipt) {
  return buildDmChatId("actor-" + receipt.actorId, receipt.fixerId);
}
