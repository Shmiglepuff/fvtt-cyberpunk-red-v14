import { starred } from "./messenger.js";
/**
 * Unified Contacts Directory View:
 * Players (Foundry Characters) + NPCs (Foundry Actors + Iconic 2077 & Custom GM NPCs).
 * Offers instant Follow/Unfollow, DM, Holo-Call, Eurobucks Transfer, GM Act-As, and NPC Creator.
 */

import { NIGHT_CITY_DISTRICTS } from "../../data/constants.js";
import { isSubscribed } from "../../state/social-store.js";
import { escapeHtml, safeMediaUrl } from "../../state/utils.js";

function districtLabel(id, lang) {
  const d = NIGHT_CITY_DISTRICTS.find((x) => x.id === id);
  return d ? (lang === "ru" ? d.ru : d.en) : id || "";
}

function renderContactRow(contact, ctx) {
  const { lang, t, worldState, activePersona, contacts, isGM } = ctx;
  const fav = starred(activePersona.id, "people").has(contact.id);
  const isSelf = contact.id === activePersona.id;
  const sub = isSubscribed(worldState, activePersona.id, contact.id, contacts);
  const avatar = safeMediaUrl(contact.avatar);

  return `
    <div class="cpr-contact-card ${isSelf ? "is-self" : ""}">
      <button type="button" class="cpr-contact-main" data-open-profile="${escapeHtml(contact.id)}">
        <div class="cpr-avatar-wrap">
          ${
            avatar
              ? `<img class="cpr-avatar" src="${escapeHtml(avatar)}" alt="" loading="lazy">`
              : `<span class="cpr-avatar-fallback"><i class="fa-solid fa-user"></i></span>`
          }
          ${contact.online ? `<span class="cpr-online-dot" aria-hidden="true"></span>` : ""}
        </div>
        <div class="cpr-contact-info">
          <div class="cpr-contact-name">
            <span>${escapeHtml(contact.name)}</span>
            ${contact.verified ? `<i class="fa-solid fa-circle-check cpr-verified" aria-hidden="true"></i>` : ""}
          </div>
          <div class="cpr-contact-meta">${escapeHtml(contact.handle)} · ${escapeHtml(contact.role)}</div>
          <div class="cpr-contact-sub">${escapeHtml(districtLabel(contact.district, lang))}${contact.faction ? ` · ${escapeHtml(contact.faction)}` : ""}</div>
        </div>
      </button>
      <div class="cpr-contact-actions">
       ${!isSelf ? `<button type="button" data-favorite="people" data-id="${escapeHtml(contact.id)}" aria-pressed="${fav}" title="${lang === "ru" ? "Быстрый набор" : "Speed dial"}"><i class="${fav ? "fa-solid" : "fa-regular"} fa-star"></i></button>` : ""}
        ${
          !isSelf
            ? `
              <button type="button" class="cpr-icon-btn ${sub ? "is-gold" : ""}" data-toggle-sub="${escapeHtml(contact.id)}" title="${escapeHtml(sub ? t("CPR_AGENT.citinet.subscribed", "Following") : t("CPR_AGENT.citinet.subscribe", "Follow"))}">
                <i class="fa-solid ${sub ? "fa-bell" : "fa-bell-slash"}" aria-hidden="true"></i>
              </button>
              <button type="button" class="cpr-icon-btn" data-start-dm="${escapeHtml(contact.id)}" title="${escapeHtml(t("CPR_AGENT.citinet.dmAuthor", "DM"))}">
                <i class="fa-solid fa-comment-dots" aria-hidden="true"></i>
              </button>
              <button type="button" class="cpr-icon-btn is-cyan" data-call-target="${escapeHtml(contact.id)}" title="${escapeHtml(t("CPR_AGENT.citinet.callAuthor", "Holo-Call"))}">
                <i class="fa-solid fa-phone-volume" aria-hidden="true"></i>
              </button>
            `
            : ""
        }
        ${
          isGM && !isSelf
            ? `<button type="button" class="cpr-icon-btn is-crimson" data-switch-persona="${escapeHtml(contact.id)}" title="${escapeHtml(t("CPR_AGENT.contacts.actAs", "Act as"))}">
                <i class="fa-solid fa-masks-theater" aria-hidden="true"></i>
              </button>`
            : ""
        }
        ${
          isGM && contact.source === "custom"
            ? `<button type="button" class="cpr-icon-btn" data-edit-npc="${escapeHtml(contact.id)}" title="${escapeHtml(t("CPR_AGENT.contacts.edit", "Edit"))}">
                <i class="fa-solid fa-pen" aria-hidden="true"></i>
              </button>`
            : ""
        }
      </div>
    </div>
  `;
}

export function renderContactsView(ctx) {
  const { lang, t, contacts, isGM, contactSearch = "" } = ctx;
  const q = String(contactSearch || "")
    .trim()
    .toLowerCase();

  const matches = contacts.filter((c) => {
    if (!q) return true;
    const hay =
      `${c.name} ${c.handle} ${c.role} ${c.faction} ${districtLabel(c.district, lang)}`.toLowerCase();
    return hay.includes(q);
  });

  const stars = starred(ctx.activePersona.id, "people");
  const groups = new Map();
  const self = ctx.activePersona.id;
  for (const c of matches.sort((a, b) => a.name.localeCompare(b.name, lang))) {
    const section =
      c.id === self ? "self" : stars.has(c.id) ? "star" : c.name.trim()[0]?.toUpperCase() || "#";
    if (!groups.has(section)) groups.set(section, []);
    groups.get(section).push(c);
  }
  const names = {
    self: lang === "ru" ? "Моя карточка" : "My card",
    star: lang === "ru" ? "Избранные" : "Favorites",
  };
  const labels = [...new Set(["self", "star", ...groups.keys()])].filter((k) => groups.has(k));
  return `
    <div class="cpr-app-view cpr-contacts-view">
      <header class="cpr-view-header">
        <h2 class="cpr-view-title">${escapeHtml(t("CPR_AGENT.contacts.title", "CONTACTS 2077"))}</h2>
        ${
          isGM
            ? `<button type="button" class="cpr-primary-btn" data-action="open-npc-editor">
                <i class="fa-solid fa-user-plus" aria-hidden="true"></i>
                <span>${escapeHtml(t("CPR_AGENT.contacts.newNpc", "+ NPC").replace(/^\+\s*/, ""))}</span>
              </button>`
            : ""
        }
      </header>

      <div class="cpr-search-bar">
        <i class="fa-solid fa-magnifying-glass" aria-hidden="true"></i>
        <label class="cpr-agent-sr-only" for="cpr-contact-search">${escapeHtml(t("CPR_AGENT.contacts.searchPlaceholder", "Search"))}</label>
        <input
          id="cpr-contact-search"
          type="search"
          value="${escapeHtml(contactSearch)}"
          placeholder="${escapeHtml(t("CPR_AGENT.contacts.searchPlaceholder", "Search..."))}"
          data-contact-search
        >
      </div>

      <div class="cpr-scroll-body">
        ${
          labels
            .map(
              (k) =>
                `<h4>${escapeHtml(names[k] || k)}</h4>${groups
                  .get(k)
                  .map((c) => renderContactRow(c, ctx))
                  .join("")}`,
            )
            .join("") || `<p>${lang === "ru" ? "Контакты не найдены" : "No contacts found"}</p>`
        }
      </div>
    </div>
  `;
}
