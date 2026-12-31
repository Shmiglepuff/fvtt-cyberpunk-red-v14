import { resolveMedia } from "../../../../modules/night-city/legacy.js";
import { citySocket, citySettings } from "../../../../modules/night-city/registry.js";
/**
 * Real-Time Multiplayer State Coordinator & Socket Sync v2 for Foundry VTT v14.
 * Supports Messenger v2 (stickers, polls, pins, burn timers, Foundry doc drops,
 * @mentions, read receipts, anonymous breaches), CitiNet subscriptions & push alerts,
 * N54 Breaking Broadcasts, Fixer Gigs + 1-click crew EB payouts, GM Scripted Drafts,
 * Blackwall Signal Jammer, Living Night City Rumor Generator, and Live Holo-Calls with in-call dialogue.
 */

import {
  GIG_STATUSES,
  MODULE_ID,
  NEWS_PRIORITIES,
  SETTINGS_KEYS,
  SOCKET_CHANNEL,
  STARTER_PACK_VERSION,
} from "../data/constants.js";
import { buildEmptyWorldState, upgradeWorldState } from "../data/starter-pack.js";
import { applyCiti, isCitiNpc, socialProfile } from "./citinet.js";
import { connectNpc, dmContact, npcSide, pulseInbox } from "./citi-dm.js";
import { liveGig, livePhase, beginScene, recordCue, vote, advanceScene } from "./scene.js";
import { pickRandomCitiNetRumor, pickRandomNewsRumor } from "../data/rumors-2077.js";
import {
  buildContactsDirectory,
  deleteCustomContact,
  resolveActivePersona,
  upsertCustomContact,
} from "./contacts-store.js";
import {
  appendMessage,
  countUnreadForChat,
  createGroupChat,
  deleteChat,
  deleteMessage,
  ensureDmChat,
  extractMentionedIds,
  recordReadReceipt,
  toggleMessageReaction,
  togglePinMessage,
  updateGroupChat,
  voteInPoll,
} from "./chat-store.js";
import {
  addPostComment,
  createNewsBulletin,
  createPost,
  deleteNewsBulletin,
  deletePost,
  getSubscribersToNotify,
  togglePostLike,
  toggleSubscription,
} from "./social-store.js";
import {
  computeGigPayoutShare,
  createGig,
  deleteGig,
  toggleGigAssignee,
  updateGig,
} from "./gigs-store.js";
import {
  deleteGmDraft,
  isPersonaJammed,
  saveGmDraft,
  togglePersonaJam,
  updateJammer,
} from "./gm-tools-store.js";
import {
  appendNotification,
  countUnreadNotifications,
  getNotificationsForPersona,
  isNotificationUnread,
} from "./notification-store.js";
import { executeEbTransferOnGM } from "./integrations.js";
import { manageMarket } from "./darknet.js";
import { manageWeb } from "./nightnet.js";
import { cloneData, formatEb, makeId, resolveLang } from "./utils.js";

const stateListeners = new Set();
const toastListeners = new Set();
const callListeners = new Set();
const typingListeners = new Set();

const typingMap = new Map();

export function onStateChange(fn) {
  stateListeners.add(fn);
  return () => stateListeners.delete(fn);
}

export function onToastEvent(fn) {
  toastListeners.add(fn);
  return () => toastListeners.delete(fn);
}

export function onHoloCallEvent(fn) {
  callListeners.add(fn);
  return () => callListeners.delete(fn);
}

export function onTypingChange(fn) {
  typingListeners.add(fn);
  return () => typingListeners.delete(fn);
}

export function notifyStateChange() {
  for (const fn of stateListeners) {
    try {
      fn();
    } catch (err) {
      console.error(`[${MODULE_ID}] state listener error:`, err);
    }
  }
}

export function getWorldState() {
  try {
    const raw = citySettings.get(MODULE_ID, SETTINGS_KEYS.WORLD_STATE);
    if (raw && typeof raw === "object" && Array.isArray(raw.chats)) {
      return resolveMedia(raw);
    }
  } catch {
    // pre-init
  }
  return buildEmptyWorldState(resolveLang());
}

export async function saveWorldStateAsGM(nextState) {
  if (!globalThis.game?.user?.isGM) return false;
  await citySettings.set(MODULE_ID, SETTINGS_KEYS.WORLD_STATE, cloneData(nextState));
  return true;
}

export async function ensureStarterPackSeeded() {
  if (!globalThis.game?.user?.isGM) return;
  const currentVer = Number(
    citySettings.get(MODULE_ID, SETTINGS_KEYS.STARTER_VERSION) ?? 0,
  );
  const existing = citySettings.get(MODULE_ID, SETTINGS_KEYS.WORLD_STATE);
  if (currentVer >= STARTER_PACK_VERSION && existing && Array.isArray(existing.chats)) {
    return;
  }
  const next =
    existing && Array.isArray(existing.chats)
      ? upgradeWorldState(existing, resolveLang())
      : buildEmptyWorldState(resolveLang());
  await citySettings.set(MODULE_ID, SETTINGS_KEYS.WORLD_STATE, next);
  await citySettings.set(MODULE_ID, SETTINGS_KEYS.STARTER_VERSION, STARTER_PACK_VERSION);
}

export function getLiveDirectory() {
  const worldState = getWorldState();
  const actors = globalThis.game?.actors?.contents ?? [];
  const users = globalThis.game?.users?.contents ?? [];
  return buildContactsDirectory(worldState, actors, users);
}

export function getActivePersona() {
  const contacts = getLiveDirectory();
  let preferred = "";
  try {
    preferred = String(
      citySettings.get(MODULE_ID, SETTINGS_KEYS.ACTIVE_PERSONA) || "",
    );
  } catch {
    preferred = "";
  }
  return resolveActivePersona({
    user: globalThis.game?.user,
    contacts,
    preferredPersonaId: preferred,
  });
}

export async function setActivePersona(personaId) {
  if (!globalThis.game?.settings) return;
  await citySettings.set(MODULE_ID, SETTINGS_KEYS.ACTIVE_PERSONA, String(personaId || ""));
  notifyStateChange();
}

export function getReadState() {
  try {
    const raw = citySettings.get(MODULE_ID, SETTINGS_KEYS.READ_STATE);
    if (raw && typeof raw === "object") {
      return {
        chats: raw.chats && typeof raw.chats === "object" ? { ...raw.chats } : {},
        notificationsReadAt: Number(raw.notificationsReadAt || 0),
      };
    }
  } catch {
    // ignore
  }
  return { chats: {}, notificationsReadAt: 0 };
}

export async function markChatRead(chatId) {
  if (!chatId || !globalThis.game?.settings) return;
  const prev = getReadState();
  const next = { ...prev, chats: { ...prev.chats, [chatId]: Date.now() } };
  await citySettings.set(MODULE_ID, SETTINGS_KEYS.READ_STATE, next);
  // Also transmit read receipt cleanly so senders see ✓✓
  dispatchAction("markReadReceipt", { chatId }).catch(() => {});
  notifyStateChange();
}

export async function markNotificationsRead() {
  if (!globalThis.game?.settings) return;
  const prev = getReadState();
  await citySettings.set(MODULE_ID, SETTINGS_KEYS.READ_STATE, {
    ...prev,
    notificationsReadAt: Date.now(),
  });
  notifyStateChange();
}

export function getUnreadSummary(notifications) {
  const worldState = getWorldState();
  const persona = getActivePersona();
  const read = getReadState();
  const isGM = Boolean(globalThis.game?.user?.isGM);
  const chats = pulseInbox(worldState, persona.id, { isGM });
  let unreadChats = 0;
  for (const chat of chats) {
    unreadChats += countUnreadForChat(chat, (isGM && npcSide(chat)) || persona.id, read.chats);
  }
  const notifs = notifications ?? getNotificationsForPersona(worldState, persona.id, {
    isGM, lang: resolveLang(), contactsById: isGM ? new Map(getLiveDirectory().map(c => [c.id,c])) : null,
  });
  const unreadNotifications = countUnreadNotifications(notifs, read.notificationsReadAt, read.chats);
  // The same incoming DM appears in Pulse and in the GM's notification tray.
  const duplicates = notifs.filter(n => n.type === "npc-dm" &&
    isNotificationUnread(n, read.notificationsReadAt, read.chats)).length;
  return { unreadChats, unreadNotifications, total: unreadChats + unreadNotifications - duplicates };
}

export function getTypingNames(chatId, selfPersonaId) {
  const now = Date.now();
  const entry = typingMap.get(chatId);
  if (!entry) return [];
  const names = [];
  for (const [pid, info] of entry.entries()) {
    if (info.expiresAt <= now) entry.delete(pid);
    else if (pid !== selfPersonaId) names.push(info.name);
  }
  return names;
}

export function pulsePersona(chatId) {
  const state=getWorldState();
  const npc=globalThis.game?.user?.isGM && npcSide(state.chats?.find(c=>c.id===chatId));
  if(!npc)return getActivePersona();
  const contact=getLiveDirectory().find(c=>c.id===npc);
  return isCitiNpc(contact) ? socialProfile(state,contact) : null;
}

export function emitTyping(chatId) {
  const persona = pulsePersona(chatId);
  if (!chatId || !persona) return;
  if (isPersonaJammed(getWorldState(), persona.id, { isGM: Boolean(globalThis.game?.user?.isGM) })) {
    return;
  }
  citySocket.emit(SOCKET_CHANNEL, {
    type: "typing",
    chatId,
    personaId: persona.id,
    personaName: persona.name,
  });
}

function dispatchToastLocally(evt) {
  for (const fn of toastListeners) {
    try {
      fn(evt);
    } catch (err) {
      console.error(`[${MODULE_ID}] toast listener error:`, err);
    }
  }
}

function broadcastToast(evt) {
  citySocket.emit(SOCKET_CHANNEL, { type: "toast", ...evt });
  dispatchToastLocally(evt);
}

/**
 * Live Holo-Call signaling (ring, accept, decline, hangup, and live in-call chat lines!).
 */
export function startHoloCall({
  caller,
  targetPersonaId = "",
  targetAll = false,
  simulateIncoming = false,
}) {
  const isGM = Boolean(globalThis.game?.user?.isGM);
  if (!isGM && isPersonaJammed(getWorldState(), caller?.id, { isGM })) {
    globalThis.ui?.notifications?.error(
      globalThis.game?.i18n?.localize("CPR_AGENT.jammer.blocked") || "Signal jammed!",
    );
    return null;
  }
  const dir = getLiveDirectory();
  const targetContact = targetPersonaId ? dir.find((c) => c.id === targetPersonaId) : null;
  const call = {
    type: "holocall",
    phase: "ring",
    callId: makeId("call"),
    caller: {
      id: caller.id,
      name: caller.name,
      handle: caller.handle,
      role: caller.role,
      avatar: caller.callAvatar || caller.avatar,
    },
    target: targetContact
      ? {
          id: targetContact.id,
          name: targetContact.name,
          handle: targetContact.handle,
          role: targetContact.role,
          avatar: targetContact.callAvatar || targetContact.avatar,
        }
      : null,
    callerUserId: simulateIncoming ? "__sim__" : globalThis.game?.user?.id || "",
    targetPersonaId: String(targetPersonaId || ""),
    targetAll: Boolean(targetAll || simulateIncoming),
    timestamp: Date.now(),
  };
  if (!simulateIncoming) {
    citySocket.emit(SOCKET_CHANNEL, call);
  }
  for (const fn of callListeners) fn({ ...call, isLocalInitiator: !simulateIncoming });
  return call;
}

export function respondHoloCall(callId, phase, responder) {
  const evt = {
    type: "holocall",
    phase,
    callId,
    responder: responder ? { id: responder.id, name: responder.name, avatar: responder.callAvatar || responder.avatar } : null,
    responderUserId: globalThis.game?.user?.id || "",
    timestamp: Date.now(),
  };
  citySocket.emit(SOCKET_CHANNEL, evt);
  for (const fn of callListeners) fn(evt);
}

export function sendHoloCallLine(callId, senderName, text) {
  const clean = String(text || "").trim().slice(0, 260);
  if (!clean) return;
  const evt = {
    type: "holocall",
    phase: "line",
    callId,
    senderName: String(senderName || "Netrunner").slice(0, 48),
    text: clean,
    timestamp: Date.now(),
  };
  citySocket.emit(SOCKET_CHANNEL, evt);
  for (const fn of callListeners) fn(evt);
}

// A simultaneous vote or chat must not overwrite an in-flight settings write.
let pendingWrite = Promise.resolve();
function enqueueMutation(request) {
  const task = pendingWrite.then(() => applyMutationAsGM(request));
  pendingWrite = task.catch(() => {});
  return task;
}

const socialActions = new Set(["citinet", "createPost", "deletePost", "toggleLike", "toggleSubscribe", "addComment"]);
const threadActions = new Set(["sendMessage","toggleReaction","markReadReceipt","votePoll"]);

export async function writeCitiDm(writerId, targetId, text = null) {
  const senderUser = globalThis.game?.user;
  const payload = { targetId, text };
  if (!senderUser?.isGM) {
    if (!senderUser || getActivePersona().id !== writerId) return { ok:false, reason:"permission" };
    return requestCitiWrite("citiDm", payload);
  }
  return enqueueMutation({ action:"citiDm", payload, senderUser, senderPersonaId:writerId, localGM:true });
}

async function applyMutationAsGM({ action, payload = {}, senderUser, senderPersonaId, localGM = false, npcWriter = false }) {
  const isSenderGM = Boolean(senderUser?.isGM);
  const lang = resolveLang();
  const contacts = getLiveDirectory();
  const byId = new Map(contacts.map((c) => [c.id, c]));
  let actorPersona = byId.get(senderPersonaId) || getActivePersona();
  let state = cloneData(getWorldState());
  const now = Date.now();
  if (action === "citiDm") {
    // Only the local GM chooses an NPC sender. A player's target must be an NPC.
    if (!senderUser || (isSenderGM && !localGM)) return { ok:false, reason:"permission" };
    const player = isSenderGM
      ? dmContact(byId, payload.targetId)
      : resolveActivePersona({ user: senderUser, contacts, preferredPersonaId: senderPersonaId });
    if (!isSenderGM && player.id !== senderPersonaId) return { ok:false, reason:"permission" };
    const npc = byId.get(isSenderGM ? senderPersonaId : payload.targetId);
    const connection = connectNpc(state, npc, player, now);
    if (!connection) return { ok:false, reason:"unavailable" };
    const chatId = connection.chat.id;
    if (payload.text === null) {
      if (!state.chats.some(c => c.id === chatId && npcSide(c) === npc.id))
        await saveWorldStateAsGM(connection.worldState);
      return { ok:true, chatId };
    }
    state = connection.worldState;
    // Send through Pulse's normal delivery and notification path in the same queued write.
    action="sendMessage";
    payload={chatId,text:payload.text};
  }
  if (threadActions.has(action)) {
    const room=state.chats?.find(c=>c.id===payload.chatId);
    if(room?.citiNpcId){
      const npcId=npcSide(room);
      if(!npcId || !isCitiNpc(byId.get(npcId)) || (isSenderGM && !localGM))return {ok:false,reason:"permission"};
      const principal = isSenderGM ? byId.get(npcId)
        : resolveActivePersona({user:senderUser,contacts,preferredPersonaId:senderPersonaId});
      if(!principal || !room.memberIds.includes(principal.id) ||
        (isSenderGM ? !isCitiNpc(principal) : principal.id!==senderPersonaId || principal.id===npcId))
        return {ok:false,reason:"permission"};
      actorPersona=socialProfile(state,principal,now);
    }
  }
  if (socialActions.has(action)) {
    const principal = resolveActivePersona({ user: senderUser, contacts, preferredPersonaId: senderPersonaId });
    if (principal.id !== senderPersonaId || (isSenderGM && !localGM)) return { ok:false, reason:"permission" };
    if (npcWriter && !(localGM && isSenderGM && isCitiNpc(principal))) return { ok:false, reason:"owner" };
    actorPersona = socialProfile(state, principal, now);
  }

  // Enforce Blackwall Signal Jammer on non-GM outbound communications
  const blockedWhenJammed = new Set([
    "sceneVote",
    "sendMessage",
    "createGroup",
    "createPost",
    "citinet",
    "addComment",
    "transferEb",
    "votePoll",
  ]);
  if (!isSenderGM && blockedWhenJammed.has(action) && isPersonaJammed(state, actorPersona.id)) {
    return { ok: false, reason: "jammed" };
  }

  const allowGroups = Boolean(citySettings.get(MODULE_ID, SETTINGS_KEYS.ALLOW_PLAYER_GROUPS));
  const allowPosts = Boolean(citySettings.get(MODULE_ID, SETTINGS_KEYS.ALLOW_PLAYER_POSTS));
  const allowEb = Boolean(citySettings.get(MODULE_ID, SETTINGS_KEYS.ALLOW_EB_TRANSFERS));

  let toastToBroadcast = null;
  let result = { ok: true };

  const current = liveGig(state);
  const onScene = current && current.id === payload.gigId;
  const director = localGM && isSenderGM;
  if (action === "citinet") {
    const result = applyCiti(state, actorPersona, payload, contacts, { canPost: director || allowPosts, now });
    if (result.ok) await saveWorldStateAsGM(state);
    return result;
  }
  if (action==="nightnet") {
    if (!director) return {ok:false,reason:"permission"};
    const outcome=await manageWeb(state,payload,saveWorldStateAsGM);
    if(outcome.notice)broadcastToast({...outcome.notice,kind:"news",directorId:senderUser.id});
    return outcome;
  }
  if(action==="market"){
    if(!director)return {ok:false,reason:"permission"};
    const outcome=await manageMarket(state,payload,saveWorldStateAsGM);
    if(outcome.notice)broadcastToast({...outcome.notice,kind:"darknet",directorId:senderUser.id});
    return outcome;
  }
  if (payload.sceneId && ["createNews","createPost"].includes(action)) {
    const key = action === "createNews" ? "newsId" : "postId";
    if (!director || !current || current.id !== payload.sceneId || current.scene[key] ||
        livePhase(current)==="closed") return {ok:false,reason:"scene-locked"};
  }
  if (onScene && ["sceneVote","toggleJoinGig"].includes(action) &&
      (actorPersona.ownerUserId !== senderUser.id || isPersonaJammed(state,actorPersona.id) || !["choice","approach"].includes(livePhase(current))))
    return {ok:false,reason:"permission"};

  switch (action) {
    case "sceneVote": {
      if (!onScene || !vote(current,actorPersona.id,payload.phase,payload.index,now))
        return {ok:false,reason:"stale"};
      break;
    }
    case "sceneStep": {
      if (!director || !onScene || !advanceScene(current,payload,now)) return {ok:false,reason:"stale"};
      if(payload.step!=="archive"){
        const notice={type:"gig",title:current.title,body:payload.step==="reveal"?"Новый сигнал · Выберите план":"Решение принято · Открыть итог",
          avatar:current.scene.cover,actorId:"",targetIds:["*"],route:"story",routeParams:{gigId:current.id}};
        state=appendNotification(state,notice,now).worldState;
        toastToBroadcast={...notice,kind:"gig"};
        delete toastToBroadcast.type;
      }
      break;
    }
    case "ensureDm": {
      const targetId = String(payload.targetId || "");
      if (!targetId || targetId === actorPersona.id) return { ok: false, reason: "invalid-target" };
      const res = ensureDmChat(state, actorPersona.id, targetId, now);
      state = res.worldState;
      result = { ok: true, chatId: res.chat.id };
      break;
    }

    case "createGroup": {
      if (!isSenderGM && !allowGroups) return { ok: false, reason: "permission" };
      const res = createGroupChat(
        state,
        {
          title: payload.title,
          subtitle: payload.subtitle,
          avatar: payload.avatar,
          memberIds: Array.isArray(payload.memberIds) ? payload.memberIds : [],
          createdBy: actorPersona.id,
          isPublic: isSenderGM ? Boolean(payload.isPublic) : false,
        },
        now,
      );
      state = res.worldState;
      const targets = res.chat.memberIds.filter((id) => id !== actorPersona.id);
      if (targets.length) {
        const nRes = appendNotification(
          state,
          {
            type: "group",
            title: res.chat.title,
            body:
              lang === "ru"
                ? `${actorPersona.name} добавил(а) вас в групповой чат`
                : `${actorPersona.name} added you to a group chat`,
            avatar: res.chat.avatar || actorPersona.avatar,
            actorId: actorPersona.id,
            targetIds: targets,
            route: "chat-thread",
            routeParams: { chatId: res.chat.id },
          },
          now,
        );
        state = nRes.worldState;
        toastToBroadcast = {
          kind: "chat",
          title: res.chat.title,
          body: nRes.notification.body,
          avatar: nRes.notification.avatar,
          actorId: actorPersona.id,
          targetIds: targets,
          route: "chat-thread",
          routeParams: { chatId: res.chat.id },
        };
      }
      result = { ok: true, chatId: res.chat.id };
      break;
    }

    case "updateGroup": {
      const chat = (state.chats ?? []).find((c) => c.id === payload.chatId);
      if (!chat) return { ok: false, reason: "not-found" };
      if (!isSenderGM && chat.createdBy !== actorPersona.id) return { ok: false, reason: "permission" };
      state = updateGroupChat(state, payload.chatId, payload.patch || {});
      break;
    }

    case "deleteChat": {
      const chat = (state.chats ?? []).find((c) => c.id === payload.chatId);
      if (!chat) return { ok: false, reason: "not-found" };
      if (!isSenderGM && chat.createdBy !== actorPersona.id) return { ok: false, reason: "permission" };
      state = deleteChat(state, payload.chatId);
      break;
    }

    case "sendMessage": {
      const chat = (state.chats ?? []).find((c) => c.id === payload.chatId);
      if (!chat) return { ok: false, reason: "not-found" };
      const isBreach = isSenderGM && Boolean(payload.breachAlias);
      const res = appendMessage(
        state,
        payload.chatId,
        {
          senderId: isBreach ? "breach-0x4f9c" : actorPersona.id,
          breachAlias: isBreach ? payload.breachAlias : "",
          text: payload.text,
          image: payload.image,
          stickerId: payload.stickerId,
          replyTo: payload.replyTo,
          mapPin: payload.mapPin,
          sharedPost: payload.sharedPost,
          foundryDoc: payload.foundryDoc,
          gigCard: payload.gigCard,
          poll: payload.poll,
          burnSeconds: payload.burnSeconds,
        },
        now,
      );
      if (!res.message) return { ok: false, reason: "empty" };
      state = res.worldState;

      const updatedChat = state.chats.find((c) => c.id === payload.chatId);
      const targets = updatedChat?.isPublic
        ? ["*"]
        : (updatedChat?.memberIds ?? []).filter((id) => id !== actorPersona.id);
      const mentioned = extractMentionedIds(res.message.text, contacts).filter(
        (id) => id !== actorPersona.id && (!chat.citiNpcId || targets.includes(id)),
      );
      const senderLabel = isBreach ? payload.breachAlias : actorPersona.name;
      const preview =
        res.message.text ||
        (res.message.poll ? `📊 ${res.message.poll.question}` : "") ||
        (res.message.gigCard ? `⚡ ${res.message.gigCard.title}` : "") ||
        (res.message.foundryDoc ? `📄 ${res.message.foundryDoc.name}` : "") ||
        (res.message.stickerId ? "⚡ Стикер" : "") ||
        (res.message.mapPin ? `📍 ${res.message.mapPin.name}` : "") ||
        (res.message.image ? "📷 Media" : "");

      if (mentioned.length && !(chat.citiNpcId && !isSenderGM)) {
        const nRes = appendNotification(
          state,
          {
            type: "mention",
            title: `${senderLabel} @ ${updatedChat?.title || "DM"}`,
            body: preview.slice(0, 140),
            avatar: isBreach ? "" : actorPersona.avatar,
            actorId: isBreach ? "" : actorPersona.id,
            targetIds: mentioned,
            route: "chat-thread",
            routeParams: { chatId: payload.chatId },
          },
          now,
        );
        state = nRes.worldState;
      }

      toastToBroadcast = {
        kind: isBreach ? "news-breaking" : "chat",
        title:
          updatedChat?.kind === "group" ? `${senderLabel} · ${updatedChat.title}` : senderLabel,
        body: preview.slice(0, 130),
        avatar: isBreach ? "" : actorPersona.avatar,
        actorId: isBreach ? "" : actorPersona.id,
        targetIds: targets,
        route: "chat-thread",
        routeParams: { chatId: payload.chatId },
      };
      result = { ok: true, messageId: res.message.id, chatId: payload.chatId };
      break;
    }

    case "deleteMessage": {
      const chat = (state.chats ?? []).find((c) => c.id === payload.chatId);
      const msg = chat?.messages?.find((m) => m.id === payload.messageId);
      if (!msg) return { ok: false, reason: "not-found" };
      if (!isSenderGM && msg.senderId !== actorPersona.id) return { ok: false, reason: "permission" };
      state = deleteMessage(state, payload.chatId, payload.messageId);
      break;
    }

    case "togglePinMessage": {
      const chat = (state.chats ?? []).find((c) => c.id === payload.chatId);
      if (!chat) return { ok: false, reason: "not-found" };
      if (!isSenderGM && chat.createdBy !== actorPersona.id) return { ok: false, reason: "permission" };
      state = togglePinMessage(state, payload.chatId, payload.messageId);
      break;
    }

    case "votePoll": {
      state = voteInPoll(state, payload.chatId, payload.messageId, payload.optionId, actorPersona.id);
      break;
    }

    case "markReadReceipt": {
      state = recordReadReceipt(state, payload.chatId, actorPersona.id, now);
      break;
    }

    case "toggleReaction": {
      state = toggleMessageReaction(
        state,
        payload.chatId,
        payload.messageId,
        payload.emoji,
        actorPersona.id,
      );
      break;
    }

    case "toggleSubscribe": {
      const res = toggleSubscription(state, actorPersona.id, payload.targetId, contacts);
      state = res.worldState;
      result = { ok: true, subscribed: res.subscribed };
      break;
    }

    case "createPost": {
      if (!isSenderGM && !allowPosts) return { ok: false, reason: "permission" };
      const postAuthor =
        !npcWriter && isSenderGM && payload.authorId && byId.has(payload.authorId)
          ? socialProfile(state, byId.get(payload.authorId), now)
          : actorPersona;
      const res = createPost(
        state,
        {
          authorId: postAuthor.id,
          text: payload.text,
          image: payload.image,
          mapPin: payload.mapPin,
        },
        now,
      );
      if (!res.post) return { ok: false, reason: "empty" };
      state = res.worldState;

      const subscribers = getSubscribersToNotify(state, postAuthor.id, contacts);
      if (subscribers.length > 0) {
        const title =
          lang === "ru"
            ? `CitiNet · Новый пост: ${postAuthor.name}`
            : `CitiNet · New post: ${postAuthor.name}`;
        const body = res.post.text.slice(0, 140) || "📷 Photo";
        const nRes = appendNotification(
          state,
          {
            type: "citinet-post",
            title,
            body,
            avatar: postAuthor.avatar,
            actorId: postAuthor.id,
            targetIds: subscribers,
            route: "citinet",
            routeParams: { postId: res.post.id },
          },
          now,
        );
        state = nRes.worldState;
        toastToBroadcast = {
          kind: "citinet-post",
          title,
          body,
          avatar: postAuthor.avatar,
          actorId: postAuthor.id,
          targetIds: subscribers,
          route: "citinet",
          routeParams: { postId: res.post.id },
        };
      }
      result = { ok: true, postId: res.post.id, notifiedCount: subscribers.length };
      break;
    }

    case "deletePost": {
      const post = (state.posts ?? []).find((p) => p.id === payload.postId);
      if (!post) return { ok: false, reason: "not-found" };
      if (!isSenderGM && post.authorId !== actorPersona.id) return { ok: false, reason: "permission" };
      state = deletePost(state, payload.postId);
      break;
    }

    case "toggleLike": {
      state = togglePostLike(state, payload.postId, actorPersona.id);
      break;
    }

    case "addComment": {
      const post = (state.posts ?? []).find((p) => p.id === payload.postId);
      if (!post) return { ok: false, reason: "not-found" };
      const res = addPostComment(
        state,
        payload.postId,
        { authorId: actorPersona.id, text: payload.text },
        now,
      );
      if (!res.comment) return { ok: false, reason: "empty" };
      state = res.worldState;

      if (post.authorId && post.authorId !== actorPersona.id) {
        const nRes = appendNotification(
          state,
          {
            type: "citinet-comment",
            title:
              lang === "ru"
                ? `${actorPersona.name} прокомментировал(а) пост`
                : `${actorPersona.name} commented on your post`,
            body: res.comment.text.slice(0, 120),
            avatar: actorPersona.avatar,
            actorId: actorPersona.id,
            targetIds: [post.authorId],
            route: "citinet",
            routeParams: { postId: post.id },
          },
          now,
        );
        state = nRes.worldState;
        toastToBroadcast = {
          kind: "citinet-post",
          title: nRes.notification.title,
          body: nRes.notification.body,
          avatar: actorPersona.avatar,
          actorId: actorPersona.id,
          targetIds: [post.authorId],
          route: "citinet",
          routeParams: { postId: post.id },
        };
      }
      break;
    }

    case "createNews": {
      if (!isSenderGM) return { ok: false, reason: "permission" };
      const res = createNewsBulletin(state, payload, now);
      if (!res.item) return { ok: false, reason: "empty" };
      state = res.worldState;

      const isBreaking = res.item.priority === NEWS_PRIORITIES.BREAKING;
      const nRes = appendNotification(
        state,
        {
          type: isBreaking ? "news-breaking" : "news",
          title: res.item.authorLabel || "N54 NEWS",
          body: res.item.headline,
          avatar: res.item.image || "",
          actorId: "",
          targetIds: ["*"],
          route: "news",
          routeParams: { newsId: res.item.id },
        },
        now,
      );
      state = nRes.worldState;
      toastToBroadcast = {
        kind: isBreaking ? "news-breaking" : "news",
        title: res.item.authorLabel || "N54 NEWS",
        body: res.item.headline,
        avatar: res.item.image || "",
        actorId: "",
        targetIds: ["*"],
        route: "news",
        routeParams: { newsId: res.item.id },
      };
      result = { ok: true, newsId: res.item.id };
      break;
    }

    case "deleteNews": {
      if (!isSenderGM) return { ok: false, reason: "permission" };
      state = deleteNewsBulletin(state, payload.newsId);
      break;
    }

    /* --- Fixer Gigs / Contracts --- */
    case "createGig": {
      if (!isSenderGM) return { ok: false, reason: "permission" };
      if (payload.scene && (!director || current)) return {ok:false,reason:"scene-locked"};
      const res = createGig(state, payload, now);
      if (!res.gig) return { ok: false, reason: "empty" };
      if (payload.scene) res.gig.scene = beginScene(payload.scene);
      state = res.worldState;
      const fixer = byId.get(res.gig.fixerId);

      // Optionally drop the new Gig card directly into the main group chat
      if (payload.postToChatId) {
        const msgRes = appendMessage(
          state,
          payload.postToChatId,
          {
            senderId: res.gig.fixerId,
            text: res.gig.brief,
            mapPin: res.gig.mapPin,
            gigCard: {
              gigId: res.gig.id,
              title: res.gig.title,
              rewardEb: res.gig.rewardEb,
              district: res.gig.district,
            },
          },
          now,
        );
        state = msgRes.worldState;
      }

      const nRes = appendNotification(
        state,
        {
          type: "gig",
          title: lang === "ru" ? `НОВЫЙ ЗАКАЗ // ${formatEb(res.gig.rewardEb)}` : `NEW GIG // ${formatEb(res.gig.rewardEb)}`,
          body: `${fixer?.name || "Fixer"}: ${res.gig.title}`,
          avatar: fixer?.avatar || "",
          actorId: "",
          targetIds: ["*"],
          route: payload.scene ? "story" : "gigs",
          routeParams: { gigId: res.gig.id },
        },
        now,
      );
      state = nRes.worldState;
      toastToBroadcast = {
        kind: "eb-transfer",
        title: nRes.notification.title,
        body: nRes.notification.body,
        avatar: fixer?.avatar || "",
        actorId: "",
        targetIds: ["*"],
        route: payload.scene ? "story" : "gigs",
        routeParams: { gigId: res.gig.id },
      };
      result = { ok: true, gigId: res.gig.id };
      break;
    }

    case "toggleJoinGig": {
      if (!onScene && state.gigs?.some(g=>g.id===payload.gigId && g.scene)) return {ok:false,reason:"stale"};
      if (onScene && current.assignedIds.includes(actorPersona.id))
        current.scene.votes=current.scene.votes.filter(v=>v.persona!==actorPersona.id);
      state = toggleGigAssignee(state, payload.gigId, actorPersona.id);
      break;
    }

    case "updateGigStatus": {
      if (!isSenderGM) return { ok: false, reason: "permission" };
      if (onScene && (!director || livePhase(current)==="closed" || payload.status!=="failed")) return {ok:false,reason:"stale"};
      state = updateGig(state, payload.gigId, { status: payload.status });
      break;
    }

    case "deleteGig": {
      if (!isSenderGM) return { ok: false, reason: "permission" };
      if (onScene) return {ok:false,reason:"scene-locked"};
      state = deleteGig(state, payload.gigId);
      break;
    }

    case "payoutGig": {
      if (!isSenderGM) return { ok: false, reason: "permission" };
      const gig = (state.gigs ?? []).find((g) => g.id === payload.gigId);
      if (!gig) return { ok: false, reason: "not-found" };
      if (gig.paidAt || (gig.scene && (!director || !onScene || gig.scene.settling || livePhase(gig)!=="result" || !gig.assignedIds.length)))
        return {ok:false,reason:"scene-locked"};
      const fixer = byId.get(gig.fixerId) || actorPersona;

      // Recipients: assigned crew, or all active player characters if none explicitly joined
      const recipientIds =
        gig.assignedIds?.length
          ? gig.assignedIds
          : contacts.filter((c) => c.kind === "player").map((c) => c.id);
      const recipients = recipientIds.map((id) => byId.get(id)).filter(Boolean);
      if (gig.scene && (recipients.length!==recipientIds.length || recipients.some(c=>!c.actorId || !game.actors.get(c.actorId))))
        return {ok:false,reason:"no-recipients"};
      if (!recipients.length) return { ok: false, reason: "no-recipients" };

      const share = computeGigPayoutShare(gig, recipients.length);
      if (share <= 0) return { ok: false, reason: "invalid-amount" };

      // Sheet ledger writes are separate from the settings write. Never replay a
      // partially committed scene automatically after a disconnect.
      if(gig.scene){
        if(recipients.some(c=>c.id===fixer.id) || share>10_000_000) return {ok:false,reason:"invalid-recipient"};
        gig.scene.settling=true;
        await saveWorldStateAsGM(state);
      }
      for (const rec of recipients) {
        const txRes = await executeEbTransferOnGM({
          worldState: state,
          fromContact: fixer,
          toContact: rec,
          amount: share,
          reason: gig.title,
          isSenderGM: true,
          unlimitedNpcBudget: true,
          actorsCollection: globalThis.game?.actors,
          now,
        });
        if (txRes.ok) state = txRes.worldState;
        else if(gig.scene) return {ok:false,reason:txRes.reason};
      }

      if(gig.scene)delete liveGig(state).scene.settling;
      state = updateGig(state, gig.id, { status: GIG_STATUSES.COMPLETED, paidAt: now });

      const targetChat = state.chats.find((c) => c.isPublic) || state.chats[0];
      if (targetChat) {
        const msgRes = appendMessage(
          state,
          targetChat.id,
          {
            senderId: fixer.id,
            text: "",
            ebTransfer: {
              fromId: fixer.id,
              fromName: fixer.name,
              toId: recipients.map((r) => r.id).join(","),
              toName: recipients.map((r) => r.name).join(", "),
              amount: share,
              reason: `${gig.title} (${lang === "ru" ? "каждому" : "each"})`,
            },
          },
          now,
        );
        state = msgRes.worldState;
      }

      const nRes = appendNotification(
        state,
        {
          type: "eb-transfer",
          title: lang === "ru" ? `ВЫПЛАТА ЗА ЗАКАЗ // +${formatEb(share)}` : `GIG PAYOUT // +${formatEb(share)}`,
          body: `${fixer.name}: ${gig.title}`,
          avatar: fixer.avatar,
          actorId: "",
          targetIds: recipients.map((r) => r.id),
          route: "gigs",
          routeParams: { gigId: gig.id },
        },
        now,
      );
      state = nRes.worldState;
      toastToBroadcast = {
        kind: "eb-transfer",
        title: nRes.notification.title,
        body: nRes.notification.body,
        avatar: fixer.avatar,
        actorId: "",
        targetIds: recipients.map((r) => r.id),
        route: "gigs",
        routeParams: { gigId: gig.id },
      };
      result = { ok: true, share, count: recipients.length };
      break;
    }

    /* --- GM Tools: Jammer, Drafts, Living City Rumors --- */
    case "updateJammer": {
      if (!isSenderGM) return { ok: false, reason: "permission" };
      state = updateJammer(state, payload);
      break;
    }

    case "togglePersonaJam": {
      if (!isSenderGM) return { ok: false, reason: "permission" };
      state = togglePersonaJam(state, payload.personaId);
      break;
    }

    case "saveGmDraft": {
      if (!isSenderGM) return { ok: false, reason: "permission" };
      const res = saveGmDraft(state, payload.draft, now);
      state = res.worldState;
      result = { ok: true, draftId: res.draft.id };
      break;
    }

    case "deleteGmDraft": {
      if (!isSenderGM) return { ok: false, reason: "permission" };
      state = deleteGmDraft(state, payload.draftId);
      break;
    }

    case "fireGmDraft": {
      if (!isSenderGM) return { ok: false, reason: "permission" };
      const draft = (state.gmDrafts ?? []).find((d) => d.id === payload.draftId);
      if (!draft) return { ok: false, reason: "not-found" };
      if (draft.kind === "post") {
        return applyMutationAsGM({
          action: "createPost",
          payload: { authorId: draft.senderId, text: draft.text, image: draft.image },
          senderUser,
          senderPersonaId: draft.senderId,
        });
      }
      if (draft.kind === "news") {
        return applyMutationAsGM({
          action: "createNews",
          payload: {
            channelId: draft.channelId,
            priority: draft.priority,
            headline: draft.headline || draft.label,
            body: draft.text,
            district: draft.district,
            image: draft.image,
            authorLabel: `${String(draft.channelId || "n54").toUpperCase()} // LIVE`,
          },
          senderUser,
          senderPersonaId,
        });
      }
      if (draft.kind === "breach") {
        return applyMutationAsGM({
          action: "sendMessage",
          payload: {
            chatId: draft.chatId || state.chats[0]?.id,
            text: draft.text,
            breachAlias: "0x4F9C // НЕИЗВЕСТНЫЙ",
          },
          senderUser,
          senderPersonaId,
        });
      }
      return applyMutationAsGM({
        action: "sendMessage",
        payload: { chatId: draft.chatId || state.chats[0]?.id, text: draft.text, image: draft.image },
        senderUser,
        senderPersonaId: draft.senderId,
      });
    }

    case "spawnRandomRumor": {
      if (!isSenderGM) return { ok: false, reason: "permission" };
      if (payload.mode === "news") {
        const newsRumor = pickRandomNewsRumor({ district: payload.district || "", lang });
        return applyMutationAsGM({
          action: "createNews",
          payload: newsRumor,
          senderUser,
          senderPersonaId,
        });
      }
      const postRumor = pickRandomCitiNetRumor({ district: payload.district || "", lang });
      return applyMutationAsGM({
        action: "createPost",
        payload: postRumor,
        senderUser,
        senderPersonaId: postRumor.authorId,
      });
    }

    case "transferEb": {
      if (!isSenderGM && !allowEb) return { ok: false, reason: "permission" };
      const toContact = byId.get(payload.toId);
      const txRes = await executeEbTransferOnGM({
        worldState: state,
        fromContact: actorPersona,
        toContact,
        amount: payload.amount,
        reason: payload.reason,
        isSenderGM,
        unlimitedNpcBudget: Boolean(payload.unlimitedNpcBudget),
        actorsCollection: globalThis.game?.actors,
        now,
      });
      if (!txRes.ok) return { ok: false, reason: txRes.reason };
      state = txRes.worldState;

      let targetChatId = payload.chatId;
      if (!targetChatId) {
        const dmRes = ensureDmChat(state, actorPersona.id, toContact.id, now);
        state = dmRes.worldState;
        targetChatId = dmRes.chat.id;
      }
      const msgRes = appendMessage(
        state,
        targetChatId,
        { senderId: actorPersona.id, text: "", ebTransfer: txRes.transfer },
        now,
      );
      state = msgRes.worldState;

      const title =
        lang === "ru"
          ? `ПЕРЕВОД EB // +${formatEb(txRes.transfer.amount)}`
          : `EB TRANSFER // +${formatEb(txRes.transfer.amount)}`;
      const body =
        lang === "ru"
          ? `От: ${actorPersona.name}${txRes.transfer.reason ? ` — ${txRes.transfer.reason}` : ""}`
          : `From: ${actorPersona.name}${txRes.transfer.reason ? ` — ${txRes.transfer.reason}` : ""}`;

      const nRes = appendNotification(
        state,
        {
          type: "eb-transfer",
          title,
          body,
          avatar: actorPersona.avatar,
          actorId: actorPersona.id,
          targetIds: [toContact.id],
          route: "chat-thread",
          routeParams: { chatId: targetChatId },
        },
        now,
      );
      state = nRes.worldState;

      toastToBroadcast = {
        kind: "eb-transfer",
        title,
        body,
        avatar: actorPersona.avatar,
        actorId: actorPersona.id,
        targetIds: [toContact.id],
        route: "chat-thread",
        routeParams: { chatId: targetChatId },
      };
      result = { ok: true, transfer: txRes.transfer, chatId: targetChatId };
      break;
    }

    case "upsertNpc": {
      if (!isSenderGM) return { ok: false, reason: "permission" };
      state = upsertCustomContact(state, payload.contact);
      result = { ok: true, contactId: state.customContacts[0].id };
      break;
    }

    case "deleteNpc": {
      if (!isSenderGM) return { ok: false, reason: "permission" };
      state = deleteCustomContact(state, payload.contactId);
      break;
    }

    default:
      return { ok: false, reason: "unknown-action" };
  }

  if(payload.sceneId && (action==="createPost" || action==="createNews")){
    const key = action==="createPost" ? "postId" : "newsId";
    recordCue(liveGig(state),key,result[key],now);
  }
  await saveWorldStateAsGM(state);
  if (toastToBroadcast) {
    if(payload.sceneId || payload.scene || action==="sceneStep")toastToBroadcast.directorId=senderUser.id;
    broadcastToast(toastToBroadcast);
  }
  return result;
}

// Wait for the GM's write before discarding a publication draft.
const publications = new Map();
export async function publishCiti(action, payload, writerId) {
  if (!socialActions.has(action)) return {ok:false,reason:"permission"};
  const user = globalThis.game?.user;
  // Only the local GM can select another CitiNet writer. This option never travels over the socket.
  if (writerId && writerId !== getActivePersona().id) {
    if (!user?.isGM) return {ok:false,reason:"permission"};
    return enqueueMutation({action, payload, senderUser:user, senderPersonaId:writerId, localGM:true, npcWriter:true});
  }
  return requestCitiWrite(action, payload);
}

async function requestCitiWrite(action, payload) {
  if (globalThis.game?.user?.isGM || !globalThis.game?.users?.activeGM) return dispatchAction(action, payload);
  const requestId = makeId("citi");
  let timer;
  const response = new Promise(resolve => {
    publications.set(requestId, resolve);
    timer = setTimeout(() => resolve({ok:false,reason:"timeout"}), 12000);
  });
  try {
    const result = await dispatchAction(action, payload, requestId);
    return result.relayed ? await response : result;
  } finally {
    clearTimeout(timer);
    publications.delete(requestId);
  }
}

export async function dispatchAction(action, payload = {}, requestId) {
  const user = globalThis.game?.user;
  const persona = getActivePersona();

  if (user?.isGM) {
    return enqueueMutation({
      localGM:true,
      action,
      payload,
      senderUser: user,
      senderPersonaId: persona.id,
    });
  }

  if (!globalThis.game?.users?.activeGM) {
    globalThis.ui?.notifications?.warn(
      globalThis.game?.i18n?.localize("CPR_AGENT.errors.noActiveGm") ||
        "An active GM must be connected to sync Agent data.",
    );
    return { ok: false, reason: "no-gm" };
  }

  citySocket.emit(SOCKET_CHANNEL, {
    type: "mutate",
    ...(requestId ? { requestId } : {}),
    senderUserId: user.id,
    senderPersonaId: persona.id,
    action,
    payload,
  });
  return { ok: true, relayed: true };
}

export function registerSocketListener() {
  citySocket.on(SOCKET_CHANNEL, async (data) => {
    if (!data || typeof data !== "object") return;

    if (data.type === "citinet-result" && data.recipient === globalThis.game.user.id) {
      publications.get(data.requestId)?.({ok:data.ok===true, reason:data.reason});
      return;
    }
    if (data.type === "mutate") {
      if (globalThis.game.users.activeGM !== globalThis.game.user) return;
      const senderUser = globalThis.game.users.get(data.senderUserId);
      if (!senderUser) return;
      const task = enqueueMutation({
        action: data.action,
        payload: data.payload,
        senderUser,
        senderPersonaId: data.senderPersonaId,
      });
      if (typeof data.requestId === "string" && (socialActions.has(data.action) || data.action === "citiDm")) {
        const result = await task.catch(() => ({ok:false, reason:"save"}));
        citySocket.emit(SOCKET_CHANNEL, {
          type:"citinet-result", recipient:senderUser.id, requestId:data.requestId, ok:result.ok, reason:result.reason,
        });
      } else await task;
      return;
    }

    if (data.type === "toast") {
      dispatchToastLocally(data);
      return;
    }

    if (data.type === "typing") {
      const chatId = String(data.chatId || "");
      const pid = String(data.personaId || "");
      if (!chatId || !pid) return;
      if (!typingMap.has(chatId)) typingMap.set(chatId, new Map());
      typingMap.get(chatId).set(pid, {
        name: String(data.personaName || "Netrunner").slice(0, 40),
        expiresAt: Date.now() + 3200,
      });
      for (const fn of typingListeners) fn(chatId);
      setTimeout(() => {
        for (const fn of typingListeners) fn(chatId);
      }, 3300);
      return;
    }

    if (data.type === "holocall") {
      for (const fn of callListeners) fn(data);
    }
  });
}
