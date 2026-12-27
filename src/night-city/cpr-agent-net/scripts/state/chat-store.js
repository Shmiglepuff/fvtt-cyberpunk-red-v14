/**
 * Messenger Store v2 (DMs & Group Chats with Players + NPCs):
 * Supports rich messages: text, images, Nano Banana stickers, Foundry Document drops,
 * polls/voting, pinned messages, self-destruct burn timers, anonymous 0x4F9C breaches,
 * @mentions, quote replies, 3D map pins, EB transfers, gig cards, reactions & read receipts.
 */

import { AGENT_STICKERS, CHAT_REACTIONS } from "../data/constants.js";
import { makeId, safeMediaUrl } from "./utils.js";

export function buildDmChatId(idA, idB) {
  const sorted = [String(idA), String(idB)].sort();
  return `dm:${sorted[0]}::${sorted[1]}`;
}

export function getVisibleChats(worldState, personaId, { isGM = false, monitorAll = false } = {}) {
  const chats = Array.isArray(worldState?.chats) ? worldState.chats : [];
  const filtered = chats.filter((chat) => {
    if (isGM && monitorAll) return true;
    if (chat.isPublic) return true;
    return Array.isArray(chat.memberIds) && chat.memberIds.includes(personaId);
  });
  return [...filtered].sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
}

export function ensureDmChat(worldState, personaA, personaB, now = Date.now()) {
  const id = buildDmChatId(personaA, personaB);
  const existing = (worldState.chats ?? []).find((c) => c.id === id);
  if (existing) return { worldState, chat: existing, created: false };

  const chat = {
    id,
    kind: "dm",
    isPublic: false,
    title: "",
    subtitle: "",
    avatar: "",
    memberIds: [...new Set([personaA, personaB])],
    pinnedMessageId: "",
    readBy: {},
    createdBy: personaA,
    createdAt: now,
    updatedAt: now,
    messages: [],
  };
  return {
    worldState: { ...worldState, chats: [chat, ...(worldState.chats ?? [])] },
    chat,
    created: true,
  };
}

export function createGroupChat(
  worldState,
  { title, subtitle = "", avatar = "", memberIds = [], createdBy, isPublic = false },
  now = Date.now(),
) {
  const cleanTitle = String(title ?? "").trim().slice(0, 64) || "NEW CHANNEL";
  const members = [...new Set([createdBy, ...memberIds].filter(Boolean))];
  const chat = {
    id: makeId("grp"),
    kind: "group",
    isPublic: Boolean(isPublic),
    title: cleanTitle,
    subtitle: String(subtitle ?? "").trim().slice(0, 96),
    avatar: safeMediaUrl(avatar),
    memberIds: members,
    pinnedMessageId: "",
    readBy: {},
    createdBy: String(createdBy || ""),
    createdAt: now,
    updatedAt: now,
    messages: [],
  };
  return {
    worldState: { ...worldState, chats: [chat, ...(worldState.chats ?? [])] },
    chat,
  };
}

export function updateGroupChat(worldState, chatId, patch = {}) {
  const chats = (worldState.chats ?? []).map((chat) => {
    if (chat.id !== chatId || chat.kind !== "group") return chat;
    const next = { ...chat };
    if (typeof patch.title === "string" && patch.title.trim()) next.title = patch.title.trim().slice(0, 64);
    if (typeof patch.subtitle === "string") next.subtitle = patch.subtitle.trim().slice(0, 96);
    if (typeof patch.avatar === "string") next.avatar = safeMediaUrl(patch.avatar);
    if (typeof patch.isPublic === "boolean") next.isPublic = patch.isPublic;
    if (Array.isArray(patch.memberIds)) {
      next.memberIds = [...new Set(patch.memberIds.filter(Boolean))];
    }
    return next;
  });
  return { ...worldState, chats };
}

export function deleteChat(worldState, chatId) {
  return {
    ...worldState,
    chats: (worldState.chats ?? []).filter((c) => c.id !== chatId),
  };
}

export function isMessageBurned(msg, now = Date.now()) {
  return Boolean(msg?.burnAt && Number(msg.burnAt) > 0 && now >= Number(msg.burnAt));
}

/**
 * Find contacts explicitly mentioned via `@handle` or `@FirstName` inside `text`.
 */
export function extractMentionedIds(text, contacts = []) {
  const raw = String(text ?? "").toLowerCase();
  if (!raw.includes("@")) return [];
  const hits = new Set();
  for (const c of contacts) {
    const handle = String(c.handle || "").toLowerCase();
    const first = `@${String(c.name || "").split(/\s+/)[0].toLowerCase()}`;
    if ((handle && raw.includes(handle)) || (first.length > 2 && raw.includes(first))) {
      hits.add(c.id);
    }
  }
  return [...hits];
}

export function appendMessage(
  worldState,
  chatId,
  {
    senderId,
    text = "",
    image = "",
    stickerId = "",
    replyTo = null,
    mapPin = null,
    ebTransfer = null,
    sharedPost = null,
    foundryDoc = null,
    gigCard = null,
    poll = null,
    burnSeconds = 0,
    breachAlias = "",
  },
  now = Date.now(),
) {
  const cleanText = String(text ?? "").trim().slice(0, 2000);
  const cleanImage = safeMediaUrl(image);
  const validSticker = AGENT_STICKERS.find((s) => s.id === stickerId)?.id || "";
  const cleanPoll =
    poll && String(poll.question || "").trim() && Array.isArray(poll.options)
      ? {
          question: String(poll.question).trim().slice(0, 140),
          options: poll.options
            .map((opt) => String(opt?.label ?? opt ?? "").trim().slice(0, 64))
            .filter(Boolean)
            .slice(0, 5)
            .map((label, i) => ({ id: `opt-${i + 1}`, label, votes: [] })),
        }
      : null;

  if (
    !cleanText &&
    !cleanImage &&
    !validSticker &&
    !mapPin &&
    !ebTransfer &&
    !sharedPost &&
    !foundryDoc &&
    !gigCard &&
    !cleanPoll
  ) {
    return { worldState, message: null };
  }

  const burnSec = Math.max(0, Math.min(3600, Math.trunc(Number(burnSeconds) || 0)));

  let createdMsg = null;
  const chats = (worldState.chats ?? []).map((chat) => {
    if (chat.id !== chatId) return chat;
    createdMsg = {
      id: makeId("msg"),
      senderId: String(senderId || ""),
      breachAlias: String(breachAlias || "").trim().slice(0, 48),
      text: cleanText,
      image: cleanImage,
      stickerId: validSticker,
      burnAt: burnSec > 0 ? now + burnSec * 1000 : 0,
      replyTo: replyTo
        ? {
            id: String(replyTo.id || ""),
            senderName: String(replyTo.senderName || "").slice(0, 48),
            text: String(replyTo.text || "").slice(0, 120),
          }
        : null,
      mapPin: mapPin
        ? {
            id: String(mapPin.id || ""),
            name: String(mapPin.name || "").slice(0, 80),
            district: String(mapPin.district || "watson"),
            category: String(mapPin.category || "note"),
          }
        : null,
      ebTransfer: ebTransfer
        ? {
            id: String(ebTransfer.id || makeId("tx")),
            fromId: String(ebTransfer.fromId || ""),
            fromName: String(ebTransfer.fromName || "").slice(0, 60),
            toId: String(ebTransfer.toId || ""),
            toName: String(ebTransfer.toName || "").slice(0, 60),
            amount: Math.max(0, Math.trunc(Number(ebTransfer.amount) || 0)),
            reason: String(ebTransfer.reason || "").slice(0, 120),
          }
        : null,
      sharedPost: sharedPost
        ? {
            postId: String(sharedPost.postId || ""),
            authorName: String(sharedPost.authorName || "").slice(0, 60),
            excerpt: String(sharedPost.excerpt || "").slice(0, 140),
          }
        : null,
      foundryDoc: foundryDoc
        ? {
            uuid: String(foundryDoc.uuid || "").slice(0, 120),
            type: String(foundryDoc.type || "Document").slice(0, 32),
            name: String(foundryDoc.name || "Foundry Document").slice(0, 80),
            img: safeMediaUrl(foundryDoc.img || ""),
          }
        : null,
      gigCard: gigCard
        ? {
            gigId: String(gigCard.gigId || ""),
            title: String(gigCard.title || "").slice(0, 96),
            rewardEb: Math.max(0, Math.trunc(Number(gigCard.rewardEb) || 0)),
            district: String(gigCard.district || "watson"),
          }
        : null,
      poll: cleanPoll,
      reactions: {},
      timestamp: now,
    };

    const nextMembers =
      chat.kind === "group" && senderId && !breachAlias && !chat.memberIds.includes(senderId)
        ? [...chat.memberIds, senderId]
        : chat.memberIds;

    const messages = [...(chat.messages ?? []), createdMsg].slice(-250);
    return {
      ...chat,
      memberIds: nextMembers,
      messages,
      readBy: { ...(chat.readBy ?? {}), ...(senderId ? { [senderId]: now } : {}) },
      updatedAt: now,
    };
  });

  return { worldState: { ...worldState, chats }, message: createdMsg };
}

export function deleteMessage(worldState, chatId, messageId) {
  const chats = (worldState.chats ?? []).map((chat) => {
    if (chat.id !== chatId) return chat;
    return {
      ...chat,
      pinnedMessageId: chat.pinnedMessageId === messageId ? "" : chat.pinnedMessageId,
      messages: (chat.messages ?? []).filter((m) => m.id !== messageId),
    };
  });
  return { ...worldState, chats };
}

export function togglePinMessage(worldState, chatId, messageId) {
  const chats = (worldState.chats ?? []).map((chat) => {
    if (chat.id !== chatId) return chat;
    return {
      ...chat,
      pinnedMessageId: chat.pinnedMessageId === messageId ? "" : messageId,
    };
  });
  return { ...worldState, chats };
}

export function voteInPoll(worldState, chatId, messageId, optionId, personaId) {
  if (!personaId) return worldState;
  const chats = (worldState.chats ?? []).map((chat) => {
    if (chat.id !== chatId) return chat;
    const messages = (chat.messages ?? []).map((msg) => {
      if (msg.id !== messageId || !msg.poll) return msg;
      const options = msg.poll.options.map((opt) => {
        const cleaned = (opt.votes ?? []).filter((id) => id !== personaId);
        if (opt.id === optionId && !(opt.votes ?? []).includes(personaId)) {
          cleaned.push(personaId);
        }
        return { ...opt, votes: cleaned };
      });
      return { ...msg, poll: { ...msg.poll, options } };
    });
    return { ...chat, messages };
  });
  return { ...worldState, chats };
}

export function recordReadReceipt(worldState, chatId, personaId, now = Date.now()) {
  if (!chatId || !personaId) return worldState;
  const chats = (worldState.chats ?? []).map((chat) => {
    if (chat.id !== chatId) return chat;
    return {
      ...chat,
      readBy: { ...(chat.readBy ?? {}), [personaId]: now },
    };
  });
  return { ...worldState, chats };
}

export function toggleMessageReaction(worldState, chatId, messageId, emoji, personaId) {
  if (!CHAT_REACTIONS.includes(emoji) || !personaId) return worldState;
  const chats = (worldState.chats ?? []).map((chat) => {
    if (chat.id !== chatId) return chat;
    const messages = (chat.messages ?? []).map((msg) => {
      if (msg.id !== messageId) return msg;
      const reactions = { ...(msg.reactions ?? {}) };
      const current = Array.isArray(reactions[emoji]) ? [...reactions[emoji]] : [];
      const idx = current.indexOf(personaId);
      if (idx >= 0) current.splice(idx, 1);
      else current.push(personaId);
      if (current.length === 0) delete reactions[emoji];
      else reactions[emoji] = current;
      return { ...msg, reactions };
    });
    return { ...chat, messages };
  });
  return { ...worldState, chats };
}

export function countUnreadForChat(chat, personaId, readTimestamps = {}) {
  const lastRead = Number(readTimestamps?.[chat.id] ?? 0);
  let count = 0;
  for (const msg of chat.messages ?? []) {
    if (msg.timestamp > lastRead && msg.senderId !== personaId && !isMessageBurned(msg)) {
      count += 1;
    }
  }
  return count;
}

export function getChatDisplayMeta(chat, personaId, contactsById, lang = "ru") {
  if (chat.kind === "dm") {
    const peerId = (chat.memberIds ?? []).find((id) => id !== personaId) || chat.memberIds?.[0];
    const peer = contactsById.get(peerId);
    return {
      title: peer?.name || (lang === "ru" ? "Собеседник" : "Contact"),
      subtitle: peer ? `${peer.handle} · ${peer.role}` : "",
      avatar: peer?.avatar || "",
      online: Boolean(peer?.online),
      peerId: peer?.id || peerId || "",
    };
  }
  return {
    title: chat.title || (lang === "ru" ? "Групповой канал" : "Group Channel"),
    subtitle:
      chat.subtitle ||
      `${(chat.memberIds ?? []).length} ${lang === "ru" ? "участн." : "members"}`,
    avatar: chat.avatar || "",
    online: true,
    peerId: "",
  };
}
