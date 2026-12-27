/**
 * Notifications Center View:
 * Persistent inbox of subscribed NPC posts, DMs, group invites, EB transfers, and N54 alerts.
 */

import { escapeHtml, formatRelativeTime, safeMediaUrl } from "../../state/utils.js";
import { isNotificationUnread } from "../../state/notification-store.js";

function iconForType(type) {
  switch (type) {
    case "citinet-post":
    case "citinet-comment":
      return "fa-globe";
    case "eb-transfer":
      return "fa-coins";
    case "news-breaking":
    case "news":
      return "fa-tower-broadcast";
    case "holocall":
      return "fa-phone-volume";
    default:
      return "fa-comment-dots";
  }
}

export function renderNotificationsView(ctx) {
  const { lang, t, notifications, readState } = ctx;
  const cutoff = Number(readState?.notificationsReadAt || 0);

  return `
    <div class="cpr-app-view cpr-notifications-view">
      <header class="cpr-view-header">
        <h2 class="cpr-view-title">${escapeHtml(t("CPR_AGENT.notifications.title", "NOTIFICATIONS"))}</h2>
        ${
          notifications.length
            ? `<button type="button" class="cpr-chip-btn" data-action="mark-all-notifs-read">
                <i class="fa-solid fa-check-double" aria-hidden="true"></i>
                <span>${escapeHtml(t("CPR_AGENT.notifications.markAllRead", "Mark read"))}</span>
              </button>`
            : ""
        }
      </header>

      <div class="cpr-scroll-body">
        ${
          notifications.length === 0
            ? `<div class="cpr-empty-state"><i class="fa-solid fa-bell"></i><p>${escapeHtml(t("CPR_AGENT.notifications.empty", "No alerts yet."))}</p></div>`
            : notifications
                .map((n) => {
                  const isUnread = isNotificationUnread(n, cutoff, readState?.chats);
                  const avatar = safeMediaUrl(n.avatar);
                  return `
                    <button
                      type="button"
                      class="cpr-notif-row is-${escapeHtml(n.type)} ${isUnread ? "is-unread" : ""}"
                      data-nav-route="${escapeHtml(n.route)}"
                      data-nav-params='${escapeHtml(JSON.stringify(n.routeParams || {}))}'
                    >
                      <div class="cpr-notif-media">
                        ${
                          avatar
                            ? `<img src="${escapeHtml(avatar)}" alt="" loading="lazy">`
                            : `<span class="cpr-notif-glyph"><i class="fa-solid ${iconForType(n.type)}"></i></span>`
                        }
                      </div>
                      <div class="cpr-notif-copy">
                        <div class="cpr-notif-top">
                          <strong>${escapeHtml(n.title)}</strong>
                          <span>${escapeHtml(formatRelativeTime(n.timestamp, Date.now(), lang))}</span>
                        </div>
                        <p>${escapeHtml(n.body)}</p>
                        ${n.type === "npc-dm" ? `<small class="cn-reply"><i class="fa-solid fa-reply" aria-hidden="true"></i>${lang === "ru" ? "Ответить в Pulse" : "Reply in Pulse"}</small>` : ""}
                      </div>
                    </button>
                  `;
                })
                .join("")
        }
      </div>
    </div>
  `;
}
