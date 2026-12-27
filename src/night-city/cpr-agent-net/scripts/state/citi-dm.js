import { buildDmChatId, ensureDmChat, getVisibleChats, isMessageBurned } from "./chat-store.js";
import { isCitiNpc, socialProfile } from "./citinet.js";
import { buildFallbackUserPersona } from "./contacts-store.js";

// A CitiNet DM is an ordinary Pulse conversation with the GM side fixed to one NPC.
export function npcSide(chat) {
  const members = chat?.memberIds;
  return chat?.kind === "dm" &&
    !chat.isPublic &&
    chat.citiNpcId &&
    members?.length === 2 &&
    members.includes(chat.citiNpcId) &&
    members[0] !== members[1] &&
    chat.id === buildDmChatId(...members)
    ? chat.citiNpcId
    : "";
}

export function dmContact(byId, id) {
  const contact = byId.get(id);
  if (contact || typeof id !== "string" || !id.startsWith("user-")) return contact;
  const user = globalThis.game?.users?.get?.(id.slice(5));
  if (user && !user.isGM) return buildFallbackUserPersona(user);
}

export function connectNpc(state, writer, player, now = Date.now()) {
  if (!isCitiNpc(writer) || player?.kind !== "player" || writer.id === player.id) return null;
  const { worldState, chat } = ensureDmChat(state, writer.id, player.id, now);
  const linked = { ...chat, citiNpcId: writer.id };
  if (
    !npcSide(linked) ||
    !chat.memberIds.includes(player.id) ||
    (chat.citiNpcId && chat.citiNpcId !== writer.id)
  )
    return null;
  return {
    chat: linked,
    worldState: { ...worldState, chats: worldState.chats.map((c) => (c.id === chat.id ? linked : c)) },
  };
}

export function pulseInbox(state, id, { isGM = false, monitorAll = false } = {}) {
  const list = getVisibleChats(state, id, { isGM, monitorAll });
  if (!isGM || monitorAll) return list;
  const seen = new Set(list.map((c) => c.id));
  for (const chat of state.chats ?? []) if (npcSide(chat) && !seen.has(chat.id)) list.push(chat);
  return list;
}

export function dmDirectory(state, chat, byId) {
  if (!npcSide(chat)) return byId;
  const scoped = new Map(byId);
  for (const id of chat.memberIds) {
    const c = dmContact(byId, id);
    if (c) scoped.set(id, socialProfile(state, c));
  }
  return scoped;
}

// One pending reply per conversation. Derive it from Pulse so dismissed popups,
// reconnections and expired messages don't require a second copy in world settings.
export function pendingNpcReplies(state, byId, lang, now = Date.now()) {
  const alerts = [];
  for (const chat of state.chats ?? []) {
    const npcId = npcSide(chat);
    if (!npcId) continue;
    const last = chat.messages?.findLast((msg) => !isMessageBurned(msg, now));
    if (!last || last.senderId === npcId || !chat.memberIds.includes(last.senderId)) continue;
    const npc = byId.get(npcId);
    const from = dmContact(byId, last.senderId);
    if (!isCitiNpc(npc) || from?.kind !== "player") continue;
    const player = socialProfile(state, from, now);
    const recipient = socialProfile(state, npc, now);
    alerts.push({
      id: `reply-${chat.id}`,
      type: "npc-dm",
      actorId: player.id,
      title: `${player.name} → ${recipient.name}`,
      body: (
        last.text ||
        last.poll?.question ||
        last.mapPin?.name ||
        last.sharedPost?.excerpt ||
        (lang === "ru" ? "Вложение в Pulse" : "Attachment in Pulse")
      ).slice(0, 130),
      avatar: player.avatar,
      timestamp: last.timestamp,
      route: "chat-thread",
      routeParams: { chatId: chat.id },
    });
  }
  return alerts;
}
