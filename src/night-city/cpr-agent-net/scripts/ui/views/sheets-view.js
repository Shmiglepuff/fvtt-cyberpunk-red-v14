import { starred, face } from "./messenger.js";
/**
 * In-Phone Overlay Modals / Drawers:
 * Clean self-contained overlay sheets rendered inside the vertical Agent frame:
 * - `new-chat`: Start 1-on-1 DM or create Group Chat with Players & NPCs
 * - `group-members`: Edit group title / public flag / add & remove Players & NPCs
 * - `citi`: Publish a CitiNet post with optional photo & 3D Map pin
 * - `new-news`: Publish N54 / WNS / Dogtown Screamsheet bulletin (GM)
 * - `transfer-eb`: Send Eurobucks with live Foundry character sheet deduction
 * - `pin-picker`: Search & pick any of the 101+ Night City 3D Map pins
 * - `npc-editor`: Create or edit a custom NPC contact profile (GM)
 * - `persona-picker`: Switch active GM persona ("Act as...")
 * - `holocall`: Dial a contact or ring the entire party
 * - `share-post`: Forward a CitiNet post into any DM or Group chat
 */

import { citiDialog } from "./citi-dialog.js";
import { AGENT_THEMES, N54_CHANNELS, NEWS_PRIORITIES, NIGHT_CITY_DISTRICTS } from "../../data/constants.js";
import { getVisibleChats, getChatDisplayMeta } from "../../state/chat-store.js";
import { listNightCityPins } from "../../state/integrations.js";
import { escapeHtml, formatEb, formatShortTime, safeMediaUrl } from "../../state/utils.js";

export function renderModalSheet(ctx) {
  const { modal, lang, t, worldState, activePersona, contacts, contactsById, isGM } = ctx;
  if (!modal?.type) return "";

  let title = "";
  let body = "";

  switch (modal.type) {
    case "new-chat": {
      const mode = modal.mode === "group" ? "group" : "dm";
      const others = contacts.filter((c) => c.id !== activePersona.id);
      title = t("CPR_AGENT.modals.newChatTitle", "NEW CHAT OR GROUP");
      body = `
        <div class="cpr-tablist is-compact" role="tablist">
          <button type="button" role="tab" class="cpr-tab" aria-selected="${mode === "dm"}" data-modal-chat-mode="dm">${escapeHtml(t("CPR_AGENT.modals.modeDm", "Direct 1-on-1"))}</button>
          <button type="button" role="tab" class="cpr-tab" aria-selected="${mode === "group"}" data-modal-chat-mode="group">${escapeHtml(t("CPR_AGENT.modals.modeGroup", "Group Channel"))}</button>
        </div>
        ${
          mode === "dm"
            ? `<div class="cpr-sheet-list">
                ${others
                  .map((c) => {
                    const av = safeMediaUrl(c.avatar);
                    return `
                      <button type="button" class="cpr-sheet-pick-row" data-start-dm="${escapeHtml(c.id)}">
                        ${av ? `<img class="cpr-avatar is-sm" src="${escapeHtml(av)}" alt="">` : `<span class="cpr-avatar-fallback is-sm"><i class="fa-solid fa-user"></i></span>`}
                        <span class="cpr-sheet-pick-meta">
                          <strong>${escapeHtml(c.name)}</strong>
                          <small>${escapeHtml(c.handle)} · ${escapeHtml(c.role)}</small>
                        </span>

                      </button>
                    `;
                  })
                  .join("")}
              </div>`
            : `<form class="cpr-sheet-form" data-form-create-group>
                <label class="cpr-field">
                  <span>${escapeHtml(t("CPR_AGENT.modals.groupName", "Group Name"))}</span>
                  <input type="text" name="title" required maxlength="64" placeholder="ОПЕРГРУППА // КАБУКИ">
                </label>
                <label class="cpr-field">
                  <span>${escapeHtml(t("CPR_AGENT.modals.groupSubtitle", "Subtitle"))}</span>
                  <input type="text" name="subtitle" maxlength="96" placeholder="Обсуждение заказа...">
                </label>
                ${
                  isGM
                    ? `<label class="cpr-check-row">
                        <input type="checkbox" name="isPublic">
                        <span>${escapeHtml(t("CPR_AGENT.modals.groupPublic", "Public channel"))}</span>
                      </label>`
                    : ""
                }
                <div class="cpr-field-label">${escapeHtml(t("CPR_AGENT.modals.pickMembers", "Members (Players & NPCs)"))}</div>
                <div class="cpr-member-checklist">
                  ${others
                    .map(
                      (c) => `
                        <label class="cpr-member-check">
                          <input type="checkbox" name="memberIds" value="${escapeHtml(c.id)}">
                          ${face(c)}
                          <span class="cpr-member-check-name">${escapeHtml(c.name)}</span>

                        </label>
                      `,
                    )
                    .join("")}
                </div>
                <div class="cpr-sheet-footer">
                  <button type="button" class="cpr-chip-btn" data-action="close-modal">${escapeHtml(t("CPR_AGENT.modals.cancel", "Cancel"))}</button>
                  <button type="submit" class="cpr-primary-btn">${escapeHtml(t("CPR_AGENT.modals.create", "Create"))}</button>
                </div>
              </form>`
        }
      `;
      break;
    }

    case "group-members": {
      const chat = (worldState.chats ?? []).find((c) => c.id === modal.chatId);
      if (!chat) return "";
      const memberSet = new Set(chat.memberIds ?? []);
      title = t("CPR_AGENT.modals.editMembersTitle", "GROUP MEMBERS");
      body = `
        <form class="cpr-sheet-form" data-form-edit-group="${escapeHtml(chat.id)}">
          <label class="cpr-field">
            <span>${escapeHtml(t("CPR_AGENT.modals.groupName", "Group Name"))}</span>
            <input type="text" name="title" required maxlength="64" value="${escapeHtml(chat.title)}">
          </label>
          <label class="cpr-field">
            <span>${escapeHtml(t("CPR_AGENT.modals.groupSubtitle", "Subtitle"))}</span>
            <input type="text" name="subtitle" maxlength="96" value="${escapeHtml(chat.subtitle || "")}">
          </label>
          ${
            isGM
              ? `<label class="cpr-check-row">
                  <input type="checkbox" name="isPublic" ${chat.isPublic ? "checked" : ""}>
                  <span>${escapeHtml(t("CPR_AGENT.modals.groupPublic", "Public channel"))}</span>
                </label>`
              : ""
          }
          <div class="cpr-member-checklist">
            ${contacts
              .map(
                (c) => `
                  <label class="cpr-member-check">
                    <input type="checkbox" name="memberIds" value="${escapeHtml(c.id)}" ${memberSet.has(c.id) ? "checked" : ""}>
                    <span class="cpr-member-check-name">${escapeHtml(c.name)}</span>

                  </label>
                `,
              )
              .join("")}
          </div>
          <div class="cpr-sheet-footer">
            <button type="button" class="cpr-chip-btn is-danger" data-delete-chat="${escapeHtml(chat.id)}">${escapeHtml(t("CPR_AGENT.chats.deleteChat", "Delete"))}</button>
            <button type="submit" class="cpr-primary-btn">${escapeHtml(t("CPR_AGENT.modals.save", "Save"))}</button>
          </div>
        </form>
      `;
      break;
    }

    case "citi": {
      ({ title, body } = citiDialog(ctx));
      break;
    }

    case "new-news": {
      const pins = listNightCityPins(lang);
      title = t("CPR_AGENT.modals.newNewsTitle", "N54 / SCREAMSHEET");
      body = `
        <form class="cpr-sheet-form" data-form-create-news>
          <div class="cpr-two-col">
            <label class="cpr-field">
              <span>${escapeHtml(t("CPR_AGENT.modals.newsChannel", "Channel"))}</span>
              <select name="channelId">
                ${N54_CHANNELS.map((c) => `<option value="${c.id}">${escapeHtml(lang === "ru" ? c.labelRu : c.labelEn)}</option>`).join("")}
              </select>
            </label>
            <label class="cpr-field">
              <span>${escapeHtml(t("CPR_AGENT.modals.newsPriority", "Priority"))}</span>
              <select name="priority">
                <option value="${NEWS_PRIORITIES.BREAKING}">${escapeHtml(t("CPR_AGENT.news.breakingBadge", "BREAKING"))}</option>
                <option value="${NEWS_PRIORITIES.CITY}" selected>${escapeHtml(t("CPR_AGENT.news.cityBadge", "CITY"))}</option>
                <option value="${NEWS_PRIORITIES.RUMOR}">${escapeHtml(t("CPR_AGENT.news.rumorBadge", "RUMOR"))}</option>
                <option value="${NEWS_PRIORITIES.GIG}">${escapeHtml(t("CPR_AGENT.news.gigBadge", "GIG"))}</option>
              </select>
            </label>
          </div>
          <label class="cpr-field">
            <span>${escapeHtml(t("CPR_AGENT.modals.newsHeadline", "Headline"))}</span>
            <input type="text" name="headline" required maxlength="140" placeholder="ЭКСТРЕННО: ...">
          </label>
          <label class="cpr-field">
            <span>${escapeHtml(t("CPR_AGENT.modals.newsBody", "Body"))}</span>
            <textarea name="body" rows="4" maxlength="1600" required></textarea>
          </label>
          <div class="cpr-two-col">
            <label class="cpr-field">
              <span>${escapeHtml(t("CPR_AGENT.modals.npcDistrict", "District"))}</span>
              <select name="district">
                ${NIGHT_CITY_DISTRICTS.map((d) => `<option value="${d.id}">${escapeHtml(lang === "ru" ? d.ru : d.en)}</option>`).join("")}
              </select>
            </label>
            <label class="cpr-field">
              <span>${escapeHtml(t("CPR_AGENT.modals.attachLocation", "3D Pin"))}</span>
              <select name="pinId">
                <option value="">—</option>
                ${pins.map((p) => `<option value="${escapeHtml(p.id)}">${escapeHtml(p.name)}</option>`).join("")}
              </select>
            </label>
          </div>
          <label class="cpr-field">
            <span>${escapeHtml(t("CPR_AGENT.modals.imageUrlLabel", "Image"))}</span>
            <div class="cpr-input-with-btn">
              <input type="text" name="image" placeholder="modules/...">
              <button type="button" class="cpr-chip-btn" data-filepicker-for="image">${escapeHtml(t("CPR_AGENT.modals.pickFile", "Browse"))}</button>
            </div>
          </label>
          <p class="cpr-hint-text">${escapeHtml(t("CPR_AGENT.modals.breakingHint", "Breaking flashes HUD alert."))}</p>
          <div class="cpr-sheet-footer">
            <button type="button" class="cpr-chip-btn" data-action="close-modal">${escapeHtml(t("CPR_AGENT.modals.cancel", "Cancel"))}</button>
            <button type="submit" class="cpr-primary-btn is-crimson">${escapeHtml(t("CPR_AGENT.modals.publish", "Publish"))}</button>
          </div>
        </form>
      `;
      break;
    }

    case "transfer-eb": {
      const others = contacts.filter((c) => c.id !== activePersona.id);
      title = t("CPR_AGENT.modals.transferTitle", "EUROBUCKS TRANSFER");
      body = `
        <form class="cpr-sheet-form" data-form-transfer-eb>
          <input type="hidden" name="chatId" value="${escapeHtml(modal.chatId || "")}">
          <div class="cpr-posting-as is-gold">
            <span>${escapeHtml(activePersona.name)}:</span>
            <strong>${ctx.hideBalance ? "•••• €$" : Number(activePersona.eurobucks || 0).toLocaleString(lang) + " €$"}</strong>
          </div>
          <label class="cpr-field">
            <span>${escapeHtml(t("CPR_AGENT.modals.recipient", "Recipient"))}</span>
            <select name="toId" required>
              ${others
                .map(
                  (c) =>
                    `<option value="${escapeHtml(c.id)}" ${c.id === modal.targetId ? "selected" : ""}>${escapeHtml(c.name)} (${escapeHtml(c.role)})</option>`,
                )
                .join("")}
            </select>
          </label>
          <label class="cpr-field">
            <span>${escapeHtml(t("CPR_AGENT.modals.amount", "Amount (eb)"))}</span>
            <input type="number" name="amount" min="1" max="10000000" step="1" placeholder="0" required>
          </label>
          <label class="cpr-field">
            <span>${escapeHtml(t("CPR_AGENT.modals.reason", "Reason"))}</span>
            <input type="text" name="reason" maxlength="120" placeholder="Оплата заказа / хром...">
          </label>
          ${
            isGM
              ? `<label class="cpr-check-row">
                  <input type="checkbox" name="unlimitedNpcBudget" ${!activePersona.actorId ? "checked" : ""}>
                  <span>${escapeHtml(t("CPR_AGENT.modals.unlimitedNpc", "Fixer/Corp budget"))}</span>
                </label>`
              : ""
          }
          <div class="cpr-sheet-footer">
            <button type="button" class="cpr-chip-btn" data-action="close-modal">${escapeHtml(t("CPR_AGENT.modals.cancel", "Cancel"))}</button>
            <button type="submit" class="cpr-primary-btn is-gold">${escapeHtml(t("CPR_AGENT.modals.transferBtn", "Send eb"))}</button>
          </div>
        </form>
      `;
      break;
    }

    case "pin-picker": {
      const q = String(modal.query || "")
        .trim()
        .toLowerCase();
      const pins = listNightCityPins(lang).filter((p) => {
        if (!q) return true;
        return `${p.name} ${p.district} ${p.category}`.toLowerCase().includes(q);
      });
      title = t("CPR_AGENT.modals.pinPickerTitle", "3D MAP LOCATION");
      body = `
        <div class="cpr-search-bar">
          <i class="fa-solid fa-magnifying-glass"></i>
          <input type="search" value="${escapeHtml(modal.query || "")}" placeholder="${escapeHtml(t("CPR_AGENT.modals.pinSearchPlaceholder", "Search location..."))}" data-pin-picker-search>
        </div>
        <div class="cpr-sheet-list">
          ${pins
            .slice(0, 50)
            .map(
              (p) => `
                <button type="button" class="cpr-sheet-pick-row" data-pick-pin='${escapeHtml(JSON.stringify(p))}'>
                  <span class="cpr-mappin-icon"><i class="fa-solid fa-location-crosshairs"></i></span>
                  <span class="cpr-sheet-pick-meta">
                    <strong>${escapeHtml(p.name)}</strong>
                    <small>${escapeHtml(p.district)} · ${escapeHtml(p.category)}</small>
                  </span>
                </button>
              `,
            )
            .join("")}
        </div>
      `;
      break;
    }

    case "npc-editor": {
      const existing = modal.contactId ? contactsById.get(modal.contactId) : null;
      title = t("CPR_AGENT.modals.npcEditorTitle", "NPC CONTACT");
      body = `
        <form class="cpr-sheet-form" data-form-save-npc>
          <input type="hidden" name="id" value="${escapeHtml(existing?.id || "")}">
          <label class="cpr-field">
            <span>${escapeHtml(t("CPR_AGENT.modals.npcName", "Name"))}</span>
            <input type="text" name="name" required maxlength="60" value="${escapeHtml(existing?.name || "")}">
          </label>
          <label class="cpr-field"><span>База Торговли · без 1d10</span>
            <input type="number" name="tradeBase" min="0" max="40" step="1" required value="${existing?.tradeBase ?? 12}">
          </label>
          <div class="cpr-two-col">
            <label class="cpr-field">
              <span>${escapeHtml(t("CPR_AGENT.modals.npcHandle", "Handle"))}</span>
              <input type="text" name="handle" maxlength="28" value="${escapeHtml(existing?.handle || "")}" placeholder="@fixer">
            </label>
            <label class="cpr-field">
              <span>${escapeHtml(t("CPR_AGENT.modals.npcRole", "Role"))}</span>
              <input type="text" name="role" maxlength="40" value="${escapeHtml(existing?.role || "Фиксер")}">
            </label>
          </div>
          <div class="cpr-two-col">
            <label class="cpr-field">
              <span>${escapeHtml(t("CPR_AGENT.modals.npcFaction", "Faction"))}</span>
              <input type="text" name="faction" maxlength="48" value="${escapeHtml(existing?.faction || "")}">
            </label>
            <label class="cpr-field">
              <span>${escapeHtml(t("CPR_AGENT.modals.npcDistrict", "District"))}</span>
              <select name="district">
                ${NIGHT_CITY_DISTRICTS.map((d) => `<option value="${d.id}" ${d.id === (existing?.district || "watson") ? "selected" : ""}>${escapeHtml(lang === "ru" ? d.ru : d.en)}</option>`).join("")}
              </select>
            </label>
          </div>
          <label class="cpr-field">
            <span>${escapeHtml(t("CPR_AGENT.modals.imageUrlLabel", "Avatar"))}</span>
            <div class="cpr-input-with-btn">
              <input type="text" name="avatar" value="${escapeHtml(existing?.avatar || "")}" placeholder="modules/...">
              <button type="button" class="cpr-chip-btn" data-filepicker-for="avatar">${escapeHtml(t("CPR_AGENT.modals.pickFile", "Browse"))}</button>
            </div>
          </label>
          <label class="cpr-field">
            <span>${escapeHtml(t("CPR_AGENT.modals.npcBio", "Bio"))}</span>
            <textarea name="bio" rows="2" maxlength="260">${escapeHtml(existing?.bio || "")}</textarea>
          </label>
          <label class="cpr-check-row">
            <input type="checkbox" name="defaultSubscribed" ${existing?.defaultSubscribed ? "checked" : ""}>
            <span>${escapeHtml(t("CPR_AGENT.modals.npcDefaultSub", "Auto-subscribe new players"))}</span>
          </label>
          <div class="cpr-sheet-footer">
            ${
              existing
                ? `<button type="button" class="cpr-chip-btn is-danger" data-delete-npc="${escapeHtml(existing.id)}">${escapeHtml(t("CPR_AGENT.contacts.delete", "Delete"))}</button>`
                : `<button type="button" class="cpr-chip-btn" data-action="close-modal">${escapeHtml(t("CPR_AGENT.modals.cancel", "Cancel"))}</button>`
            }
            <button type="submit" class="cpr-primary-btn">${escapeHtml(t("CPR_AGENT.modals.save", "Save"))}</button>
          </div>
        </form>
      `;
      break;
    }

    case "persona-picker": {
      title = t("CPR_AGENT.modals.personaTitle", "SELECT PERSONA");
      body = `
        <div class="cpr-sheet-list">
          ${contacts
            .map((c) => {
              const av = safeMediaUrl(c.avatar);
              const active = c.id === activePersona.id;
              return `
                <button type="button" class="cpr-sheet-pick-row ${active ? "is-selected" : ""}" data-switch-persona="${escapeHtml(c.id)}">
                  ${av ? `<img class="cpr-avatar is-sm" src="${escapeHtml(av)}" alt="">` : `<span class="cpr-avatar-fallback is-sm"><i class="fa-solid fa-user"></i></span>`}
                  <span class="cpr-sheet-pick-meta">
                    <strong>${escapeHtml(c.name)}</strong>
                    <small>${escapeHtml(c.handle)} · ${escapeHtml(c.role)}</small>
                  </span>
                  <span class="cpr-kind-pill is-${c.kind}">${c.kind === "player" ? "PC" : "NPC"}</span>
                </button>
              `;
            })
            .join("")}
        </div>
      `;
      break;
    }

    case "holocall": {
      const others = contacts.filter((c) => c.id !== activePersona.id);
      const recent = (ctx.recentCalls || []).filter((r) => contactsById.has(r.peer));
      const speed = others.filter((c) => starred(activePersona.id, "people").has(c.id));
      const query = (modal.filter || "").trim().toLowerCase();
      const ru = lang === "ru";
      const key = (c) => [c.name, c.handle, c.role].join(" ").toLowerCase();
      const callRow = (c, call) => {
        const av = safeMediaUrl(c.avatar);
        const missed = call && !call.outgoing && ["decline", "hangup"].includes(call.phase);
        const direction = missed
          ? ru
            ? "Пропущенный"
            : "Missed"
          : call?.outgoing
            ? ru
              ? "Исходящий"
              : "Outgoing"
            : ru
              ? "Входящий"
              : "Incoming";
        const meta = call ? `${direction} · ${formatShortTime(call.at, lang)}` : c.role;
        const filter = call
          ? ""
          : `data-dial-name="${escapeHtml(key(c))}" ${key(c).includes(query) ? "" : "hidden"}`;
        return `<button type="button" class="cpr-sheet-pick-row ${missed ? "os-missed" : ""}" data-call-target="${escapeHtml(c.id)}" ${filter}>
          ${av ? `<img class="cpr-avatar" src="${escapeHtml(av)}" alt="">` : '<span class="cpr-avatar-fallback"><i class="fa-solid fa-user"></i></span>'}
          <span class="cpr-sheet-pick-meta"><strong>${escapeHtml(c.name)}</strong><small>${escapeHtml(meta)}</small></span>
          <i class="fa-solid fa-phone"></i></button>`;
      };
      title = t("CPR_AGENT.modals.holocallTitle", "Calls");
      body = `
        <section class="os-dial">
          <div class="os-line-id"><i class="fa-solid fa-signal"></i> NC CELL <span>${escapeHtml(activePersona.name)}</span></div>
          <label><i class="fa-solid fa-magnifying-glass"></i><input type="search" data-dial-search value="${escapeHtml(modal.filter || "")}" placeholder="${ru ? "Имя, ник или роль" : "Name, handle or role"}"></label>
          ${
            speed.length
              ? `<div data-speed-dial ${query ? "hidden" : ""}><h4>${ru ? "Быстрый набор" : "Speed dial"}</h4>
 <div>${speed.map((c) => `<button type="button" data-call-target="${escapeHtml(c.id)}">${face(c)}<span>${escapeHtml(c.name.split(" ")[0])}</span></button>`).join("")}</div></div>`
              : ""
          }
 ${
   recent.length
     ? `<div data-recent-calls ${query ? "hidden" : ""}><h4>${ru ? "Недавние" : "Recents"}</h4>
            ${recent.map((call) => callRow(contactsById.get(call.peer), call)).join("")}</div>`
     : ""
 }
          <h4>${ru ? "Контакты" : "Contacts"}</h4>
          ${others.map((c) => callRow(c, null)).join("")}
          <p data-no-numbers ${others.some((c) => key(c).includes(query)) ? "hidden" : ""}>${ru ? "Нет контактов" : "No contacts"}</p>
        </section>
      `;
      break;
    }

    case "share-post": {
      const chats = getVisibleChats(worldState, activePersona.id, { isGM, monitorAll: isGM });
      title = modal.site ? "Ссылка в черновик чата" : t("CPR_AGENT.citinet.shareToChat", "SHARE TO CHAT");
      body = `
        ${modal.postId && isGM ? `<div class="cn-note">${lang==="ru"?"Агент":"Agent"} · ${escapeHtml(activePersona.name)}</div>` : ""}
        ${modal.site ? `<p>${escapeHtml(modal.site)}</p>${!chats.length ? "Сначала создай чат в сообщениях." : ""}` : ""}
        <div class="cpr-sheet-list">
          ${chats
            .map((chat) => {
              const meta = getChatDisplayMeta(chat, activePersona.id, contactsById, lang);
              return `
                <button type="button" class="cpr-sheet-pick-row" ${modal.site ? "data-insert-site" : `data-confirm-share-post="${escapeHtml(modal.postId)}"`} data-share-chat="${escapeHtml(chat.id)}">
                  <span class="cpr-avatar-fallback is-sm"><i class="fa-solid ${chat.kind === "group" ? "fa-users" : "fa-comment"}"></i></span>
                  <span class="cpr-sheet-pick-meta">
                    <strong>${escapeHtml(meta.title)}</strong>
                    <small>${escapeHtml(meta.subtitle)}</small>
                  </span>
                </button>
              `;
            })
            .join("")}
        </div>
      `;
      break;
    }

    case "new-gig": {
      const pins = listNightCityPins(lang);
      const npcs = contacts.filter((c) => c.kind === "npc");
      const chats = getVisibleChats(worldState, activePersona.id, { isGM: true, monitorAll: true });
      title = t("CPR_AGENT.modals.newGigTitle", "НОВЫЙ КОНТРАКТ ФИКСЕРА");
      body = `
        <form class="cpr-sheet-form" data-form-create-gig>
          <label class="cpr-field">
            <span>${escapeHtml(t("CPR_AGENT.modals.gigTitle", "Название заказа"))}</span>
            <input type="text" name="title" required maxlength="96" placeholder="КОНТРАКТ: ...">
          </label>
          <div class="cpr-two-col">
            <label class="cpr-field">
              <span>${escapeHtml(t("CPR_AGENT.modals.gigFixer", "Фиксер"))}</span>
              <select name="fixerId">
                ${npcs.map((n) => `<option value="${escapeHtml(n.id)}" ${n.id === activePersona.id ? "selected" : ""}>${escapeHtml(n.name)}</option>`).join("")}
              </select>
            </label>
            <label class="cpr-field">
              <span>${escapeHtml(t("CPR_AGENT.modals.gigReward", "Награда (eb)"))}</span>
              <input type="number" name="rewardEb" min="0" max="10000000" step="100" value="2000" required>
            </label>
          </div>
          <label class="cpr-check-row">
            <input type="checkbox" name="splitReward">
            <span>${escapeHtml(t("CPR_AGENT.modals.gigSplit", "Делить сумму на всех участников (иначе — каждому)"))}</span>
          </label>
          <label class="cpr-field">
            <span>${escapeHtml(t("CPR_AGENT.modals.gigBrief", "Брифинг / Условия"))}</span>
            <textarea name="brief" rows="3" maxlength="800" required></textarea>
          </label>
          <div class="cpr-two-col">
            <label class="cpr-field">
              <span>${escapeHtml(t("CPR_AGENT.modals.npcDistrict", "Район"))}</span>
              <select name="district">
                ${NIGHT_CITY_DISTRICTS.map((d) => `<option value="${d.id}">${escapeHtml(lang === "ru" ? d.ru : d.en)}</option>`).join("")}
              </select>
            </label>
            <label class="cpr-field">
              <span>${escapeHtml(t("CPR_AGENT.modals.attachLocation", "Точка 3D"))}</span>
              <select name="pinId">
                <option value="">—</option>
                ${pins.map((p) => `<option value="${escapeHtml(p.id)}">${escapeHtml(p.name)}</option>`).join("")}
              </select>
            </label>
          </div>
          <label class="cpr-field">
            <span>${escapeHtml(t("CPR_AGENT.modals.gigDropChat", "Скинуть карточку в чат"))}</span>
            <select name="postToChatId">
              <option value="">— ${escapeHtml(t("CPR_AGENT.modals.noLocation", "Не кидать"))} —</option>
              ${chats.map((ch) => `<option value="${escapeHtml(ch.id)}" ${ch.isPublic ? "selected" : ""}>${escapeHtml(getChatDisplayMeta(ch, activePersona.id, contactsById, lang).title)}</option>`).join("")}
            </select>
          </label>
          <div class="cpr-sheet-footer">
            <button type="button" class="cpr-chip-btn" data-action="close-modal">${escapeHtml(t("CPR_AGENT.modals.cancel", "Cancel"))}</button>
            <button type="submit" class="cpr-primary-btn is-gold">${escapeHtml(t("CPR_AGENT.modals.create", "Create"))}</button>
          </div>
        </form>
      `;
      break;
    }

    case "new-poll": {
      title = t("CPR_AGENT.modals.newPollTitle", "ГОЛОСОВАНИЕ В ЧАТЕ");
      body = `
        <form class="cpr-sheet-form" data-form-create-poll>
          <label class="cpr-field">
            <span>${escapeHtml(t("CPR_AGENT.modals.pollQuestion", "Вопрос"))}</span>
            <input type="text" name="question" required maxlength="140" placeholder="Куда выдвигаемся?">
          </label>
          <label class="cpr-field">
            <span>${escapeHtml(t("CPR_AGENT.modals.pollOptions", "Варианты (по одному на строку)"))}</span>
            <textarea name="options" rows="4" required placeholder="В Посмертие&#10;В клинику Виктора&#10;На штурм склада"></textarea>
          </label>
          <div class="cpr-sheet-footer">
            <button type="button" class="cpr-chip-btn" data-action="close-modal">${escapeHtml(t("CPR_AGENT.modals.cancel", "Cancel"))}</button>
            <button type="submit" class="cpr-primary-btn">${escapeHtml(t("CPR_AGENT.modals.create", "Create"))}</button>
          </div>
        </form>
      `;
      break;
    }

    case "new-draft": {
      const npcs = contacts.filter((c) => c.kind === "npc");
      const chats = getVisibleChats(worldState, activePersona.id, { isGM: true, monitorAll: true });
      title = t("CPR_AGENT.modals.newDraftTitle", "СЦЕНАРНАЯ ЗАГОТОВКА ГМА");
      body = `
        <form class="cpr-sheet-form" data-form-save-draft>
          <label class="cpr-field">
            <span>${escapeHtml(t("CPR_AGENT.modals.draftLabel", "Название триггера"))}</span>
            <input type="text" name="label" required maxlength="72" placeholder="Засада в Кабуки">
          </label>
          <div class="cpr-two-col">
            <label class="cpr-field">
              <span>${escapeHtml(t("CPR_AGENT.modals.draftKind", "Тип события"))}</span>
              <select name="kind">
                <option value="post">CitiNet Пост НПС</option>
                <option value="message">Сообщение в чат</option>
                <option value="news">N54 Экстренно</option>
                <option value="breach">Анонимный взлом 0x4F9C</option>
              </select>
            </label>
            <label class="cpr-field">
              <span>${escapeHtml(t("CPR_AGENT.modals.gigFixer", "От НПС"))}</span>
              <select name="senderId">
                ${npcs.map((n) => `<option value="${escapeHtml(n.id)}">${escapeHtml(n.name)}</option>`).join("")}
              </select>
            </label>
          </div>
          <label class="cpr-field">
            <span>${escapeHtml(t("CPR_AGENT.modals.gigDropChat", "Канал чата (если чат/взлом)"))}</span>
            <select name="chatId">
              ${chats.map((ch) => `<option value="${escapeHtml(ch.id)}">${escapeHtml(getChatDisplayMeta(ch, activePersona.id, contactsById, lang).title)}</option>`).join("")}
            </select>
          </label>
          <label class="cpr-field">
            <span>${escapeHtml(t("CPR_AGENT.modals.newsBody", "Текст"))}</span>
            <textarea name="text" rows="4" required maxlength="1500"></textarea>
          </label>
          <div class="cpr-sheet-footer">
            <button type="button" class="cpr-chip-btn" data-action="close-modal">${escapeHtml(t("CPR_AGENT.modals.cancel", "Cancel"))}</button>
            <button type="submit" class="cpr-primary-btn is-crimson">${escapeHtml(t("CPR_AGENT.modals.save", "Save"))}</button>
          </div>
        </form>
      `;
      break;
    }

    case "send-breach": {
      const chats = getVisibleChats(worldState, activePersona.id, { isGM: true, monitorAll: true });
      title = t("CPR_AGENT.gmDeck.breachTitle", "АНОНИМНЫЙ ВЗЛОМ 0x4F9C");
      body = `
        <form class="cpr-sheet-form" data-form-send-breach>
          <label class="cpr-field">
            <span>${escapeHtml(t("CPR_AGENT.modals.breachAlias", "Позывной взлома"))}</span>
            <input type="text" name="breachAlias" value="0x4F9C // НЕИЗВЕСТНЫЙ" maxlength="48" required>
          </label>
          <label class="cpr-field">
            <span>${escapeHtml(t("CPR_AGENT.modals.gigDropChat", "Канал-цель"))}</span>
            <select name="chatId">
              ${chats.map((ch) => `<option value="${escapeHtml(ch.id)}">${escapeHtml(getChatDisplayMeta(ch, activePersona.id, contactsById, lang).title)}</option>`).join("")}
            </select>
          </label>
          <label class="cpr-field">
            <span>${escapeHtml(t("CPR_AGENT.modals.newsBody", "Текст перехвата"))}</span>
            <textarea name="text" rows="3" required maxlength="1500" placeholder="НЕ ОГЛЯДЫВАЙТЕСЬ. СЛЕЖКА НА 6 ЧАСАХ."></textarea>
          </label>
          <div class="cpr-sheet-footer">
            <button type="button" class="cpr-chip-btn" data-action="close-modal">${escapeHtml(t("CPR_AGENT.modals.cancel", "Cancel"))}</button>
            <button type="submit" class="cpr-primary-btn is-crimson">${escapeHtml(t("CPR_AGENT.chats.send", "Отправить"))}</button>
          </div>
        </form>
      `;
      break;
    }

    case "agent-settings": {
      const curTheme = ctx.agentTheme || "crimson";
      const curScale = Number(ctx.phoneScale || 1);
      const curFx = ctx.fxEnabled !== false;
      const curDnd = Boolean(ctx.dndMode);
      const curWp = ctx.customWallpaper || "";
      title = t("CPR_AGENT.modals.skinsTitle", "СКИНЫ, ОБОИ И НАСТРОЙКИ");
      body = `
        <div class="cpr-sheet-form">
          <div class="cpr-field-label">${escapeHtml(t("CPR_AGENT.modals.chooseTheme", "Скин Агента"))}</div>
          <div class="cpr-theme-grid">
            ${AGENT_THEMES.map(
              (th) => `
                <button type="button" class="cpr-theme-card ${th.id === curTheme ? "is-active" : ""}" data-select-theme="${escapeHtml(th.id)}" style="--th-a:${th.accent};--th-b:${th.secondary}">
                  <span class="cpr-theme-swatch"></span>
                  <strong>${escapeHtml(lang === "ru" ? th.labelRu : th.labelEn)}</strong>
                </button>
              `,
            ).join("")}
          </div>

          <div class="cpr-field-label">${escapeHtml(t("CPR_AGENT.modals.phoneScale", "Масштаб телефона"))}</div>
          <div class="cpr-scale-row">
            ${[0.85, 1, 1.15]
              .map(
                (s) => `
                  <button type="button" class="cpr-chip-btn ${Math.abs(curScale - s) < 0.02 ? "is-gold" : ""}" data-set-scale="${s}">
                    ${Math.round(s * 100)}%
                  </button>
                `,
              )
              .join("")}
          </div>

          <form class="cpr-sheet-form" data-form-custom-wallpaper>
            <label class="cpr-field">
              <span>${escapeHtml(t("CPR_AGENT.modals.customWallpaper", "Свои обои (пусто = из скина)"))}</span>
              <div class="cpr-input-with-btn">
                <input type="text" name="customWallpaper" value="${escapeHtml(curWp)}" placeholder="worlds/.../bg.webp">
                <button type="button" class="cpr-chip-btn" data-filepicker-for="customWallpaper">${escapeHtml(t("CPR_AGENT.modals.pickFile", "Файл"))}</button>
              </div>
            </label>
            <div class="cpr-toggles-row">
              <button type="button" class="cpr-chip-btn ${curFx ? "is-cyan" : ""}" data-action="toggle-fx">
                <i class="fa-solid fa-sparkles"></i> FX: ${curFx ? "ON" : "OFF"}
              </button>
              <button type="button" class="cpr-chip-btn ${curDnd ? "is-danger" : ""}" data-action="toggle-dnd">
                <i class="fa-solid fa-bell-slash"></i> DND: ${curDnd ? "ON" : "OFF"}
              </button>
              <button type="button" class="cpr-chip-btn" data-action="reset-phone-pos">
                <i class="fa-solid fa-arrows-to-dot"></i> ${escapeHtml(t("CPR_AGENT.modals.snapDock", "К краю"))}
              </button>
            </div>
            <div class="cpr-sheet-footer">
              <button type="submit" class="cpr-primary-btn">${escapeHtml(t("CPR_AGENT.modals.save", "Сохранить обои"))}</button>
            </div>
          </form>
        </div>
      `;
      break;
    }

    default:
      return "";
  }

  return `
    <div class="cpr-sheet-backdrop" data-action="close-modal">
      <div ${modal.type==="citi"||modal.fromCiti?`data-cn-modal="${escapeHtml(modal.choosing?"voices":modal.op||modal.type)}"`:""} class="cpr-sheet-dialog ${modal.type==="citi"||modal.fromCiti?"cn-dialog":""} ${["new-chat", "group-members"].includes(modal.type) ? "pulse-sheet" : ""}" role="dialog" aria-modal="true" aria-label="${escapeHtml(title)}" data-stop-backdrop>
        <header class="cpr-sheet-header">
          <h3>${escapeHtml(title)}</h3>
          <button type="button" class="cpr-icon-btn" data-action="close-modal" aria-label="${escapeHtml(t("CPR_AGENT.modals.cancel", "Close"))}">
            <i class="fa-solid fa-xmark" aria-hidden="true"></i>
          </button>
        </header>
        <div class="cpr-sheet-content">${body}</div>
      </div>
    </div>
  `;
}
