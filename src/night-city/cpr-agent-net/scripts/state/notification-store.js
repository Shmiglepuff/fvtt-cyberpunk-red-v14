/**
 * Persistent Notification Center Store:
 * Records subscribed NPC CitiNet posts, incoming DMs/mentions, Eurobucks transfers,
 * N54 breaking news, and missed Holo-Calls so alerts remain reviewable after toasts close.
 */

import { makeId, safeMediaUrl } from "./utils.js";
import { pendingNpcReplies } from "./citi-dm.js";

/**
 * Push a notification record into worldState.notifications.
 * `targetIds`: array of persona IDs to receive it, or `["*"]` for all users.
 */
export function appendNotification(
  worldState,
  {
    type = "info",
    title = "",
    body = "",
    avatar = "",
    actorId = "",
    targetIds = ["*"],
    route = "notifications",
    routeParams = {},
  },
  now = Date.now(),
) {
  const entry = {
    id: makeId("ntf"),
    type: String(type),
    title: String(title).slice(0, 96),
    body: String(body).slice(0, 220),
    avatar: safeMediaUrl(avatar),
    actorId: String(actorId || ""),
    targetIds: Array.isArray(targetIds) && targetIds.length ? [...new Set(targetIds)] : ["*"],
    route: String(route || "notifications"),
    routeParams: routeParams && typeof routeParams === "object" ? { ...routeParams } : {},
    timestamp: now,
  };

  return {
    worldState: {
      ...worldState,
      notifications: [entry, ...(worldState.notifications ?? [])].slice(0, 120),
    },
    notification: entry,
  };
}

/**
 * Filter notifications relevant to `personaId` (plus global broadcasts `"*"`).
 */
export function getNotificationsForPersona(worldState, personaId, { isGM = false, contactsById, lang } = {}) {
  const list = Array.isArray(worldState?.notifications) ? worldState.notifications : [];
  return list
    .filter((n) => {
      if (n.actorId && n.actorId === personaId && n.type !== "news-breaking") return false;
      if (n.targetIds.includes("*")) return true;
      if (n.targetIds.includes(personaId)) return true;
      if (isGM && n.type === "holocall") return true;
      return false;
    })
    .concat(isGM && contactsById ? pendingNpcReplies(worldState, contactsById, lang) : [])
    .sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0));
}

export function isNotificationUnread(n, lastNotificationsReadAt = 0, chats = {}) {
  const seen = n.type === "npc-dm" ? chats[n.routeParams.chatId] || 0 : 0;
  return n.timestamp > Math.max(Number(lastNotificationsReadAt) || 0, seen);
}

export function countUnreadNotifications(notifications, lastNotificationsReadAt = 0, chats = {}) {
  return notifications.filter((n) => isNotificationUnread(n, lastNotificationsReadAt, chats)).length;
}
