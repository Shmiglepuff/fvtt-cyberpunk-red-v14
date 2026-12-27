import { countUnreadForChat, getChatDisplayMeta, isMessageBurned } from "../../state/chat-store.js";
import { dmDirectory, npcSide, pulseInbox } from "../../state/citi-dm.js";
import { cash, inbox, marketOf, privateReceipts } from "../../state/darknet.js";
import { receiptThread } from "../../state/market-fixers.js";
import { escapeHtml as e, formatShortTime, formatRelativeTime } from "../../state/utils.js";
import { icon, photo } from "../story.js";

export const pulseMark = `<svg viewBox="0 0 42 42" aria-hidden="true"><path fill="currentColor" d="M20 3C10 3 2 10 2 20c0 5 2 9 6 12l-2 7 11-3q2 .5 5 .5C33 36.5 40 29 40 20S32 3 20 3Z"/><path d="M9 21h5l4-9 5 16 4-11 2 4h4" stroke="var(--pulse-ink,#0b2232)" stroke-linecap="round" stroke-linejoin="round" stroke-width="3.1" fill="none"/></svg>`;
const cache = new Map();
const keyFor = (persona, kind) =>
  JSON.stringify(["cpr-agent-net", game.world?.id, game.user.id, persona, kind]);
export function starred(persona, kind) {
  const key = keyFor(persona, kind);
  if (!cache.has(key)) {
    let list;
    try {
      list = JSON.parse(localStorage.getItem(key));
    } catch {}
    cache.set(key, new Set(Array.isArray(list) ? list : []));
  }
  return cache.get(key);
}
export function toggleStar(persona, kind, id) {
  const list = starred(persona, kind);
  if (list.has(id)) list.delete(id);
  else list.add(id);
  try {
    localStorage.setItem(keyFor(persona, kind), JSON.stringify([...list]));
  } catch {
    /* In-memory for this session. */
  }
}
export function face(c, group = false) {
  return `<span class="pulse-face">${photo(c.avatar) || icon(group ? "user-group" : "user")}${!group && c.online ? "<i></i>" : ""}</span>`;
}
const normalize = (s) =>
  String(s ?? "")
    .toLocaleLowerCase()
    .replaceAll("ё", "е");
function messageLabel(m, receipt, ru) {
  if (!m) return "";
  if (isMessageBurned(m)) return ru ? "Сообщение удалено" : "Message expired";
  if (receipt) return `${receipt.name} · ${receipt.sale ? "+" : "−"}${cash(receipt.price)}`;
  if (m.ebTransfer) return cash(m.ebTransfer.amount);
  if (m.poll) return (ru ? "Опрос · " : "Poll · ") + m.poll.question;
  if (m.stickerId) return ru ? "Стикер" : "Sticker";
  return m.text || m.gigCard?.title || m.foundryDoc?.name || m.mapPin?.name || (ru ? "Фото" : "Photo");
}

export function renderChatsListView(ctx) {
  const {
    worldState,
    activePersona: me,
    contactsById,
    lang,
    readState,
    isGM,
    gmMonitorAll,
    chatFilter = "all",
    pulseQuery = "",
  } = ctx;
  const ru = lang === "ru",
    tr = (a, b) => (ru ? a : b);
  const q = normalize(pulseQuery.trim());
  const chats = pulseInbox(worldState, me.id, { isGM, monitorAll: gmMonitorAll });
  const getReceipt = privateReceipts(me.id);
  const pins = starred(me.id, "chat"),
    favorites = starred(me.id, "people");
  const deals = new Map();
  for (const r of inbox(marketOf(worldState))) {
    if (!r.fixerId || r.status) continue;
    const thread = receiptThread(r);
    if (!deals.has(thread)) deals.set(thread, r);
  }
  // An order may arrive from a storefront before either party opens a DM.
  const rooms = new Set(chats.map((c) => c.id));
  for (const [id, r] of deals) {
    const memberIds = ["actor-" + r.actorId, r.fixerId];
    if (!rooms.has(id) && (memberIds.includes(me.id) || (isGM && gmMonitorAll))) {
      chats.push({ id, memberIds, kind: "dm", messages: [], updatedAt: r.at });
    }
  }
  const rows = chats.map((chat) => {
    const deal = deals.get(chat.id);
    const at = Math.max(chat.updatedAt || 0, deal?.rounds.at(-1)?.at || deal?.at || 0);
    const speaker = (isGM && npcSide(chat)) || me.id;
    const directory = dmDirectory(worldState, chat, contactsById);
    const npc = isGM && npcSide(chat) ? directory.get(speaker) : null;
    const meta = getChatDisplayMeta(chat, speaker, directory, lang);
    if (isGM && gmMonitorAll && !npc && chat.kind === "dm" && !chat.memberIds.includes(me.id)) {
      meta.title = chat.memberIds.map((id) => contactsById.get(id)?.name || "…").join(" ↔ ");
    }
    return {
      chat,
      meta,
      at,
      speaker,
      npc,
      unread: countUnreadForChat(chat, speaker, readState.chats),
      deal,
      pin: pins.has(chat.id),
    };
  });
  rows.sort((a, b) => Number(b.pin) - Number(a.pin) || b.at - a.at);
  const peopleOnly = chatFilter === "people",
    showDeals = chatFilter === "deals";
  const existing = new Set(rows.map((r) => r.meta.peerId));
  const people = [...contactsById.values()]
    .filter(
      (c) =>
        c.id !== me.id &&
        (peopleOnly || !existing.has(c.id)) &&
        (!q || normalize([c.name, c.handle, c.role].join(" ")).includes(q)),
    )
    .sort(
      (a, b) =>
        Number(favorites.has(b.id)) - Number(favorites.has(a.id)) ||
        Number(!!b.online) - Number(!!a.online) ||
        a.name.localeCompare(b.name, lang),
    );
  const total = rows.filter((r) => r.unread).length;
  const dealCount = rows.filter((r) => r.deal).length;
  const messages = peopleOnly
    ? ""
    : rows
        .map(({ chat, meta, unread, deal, pin, speaker, npc }) => {
          if (
            (showDeals && !deal) ||
            (chatFilter === "unread" && !unread) ||
            (["dm", "group"].includes(chatFilter) && chat.kind !== chatFilter)
          )
            return "";
          const list = chat.messages || [];
          let m = list.at(-1);
          const group = chat.kind === "group";
          const foundByName =
            !q ||
            normalize(
              [
                meta.title,
                meta.subtitle,
                deal?.name,
                npc?.name,
                npc?.handle,
                contactsById.get(npc?.id)?.name,
              ].join(" "),
            ).includes(q);
          if (!foundByName) {
            m = list.findLast(
              (x) => !isMessageBurned(x) && normalize(messageLabel(x, getReceipt(chat, x), ru)).includes(q),
            );
            if (!m) return "";
          }
          const draft = !q && !deal && ctx.chatDrafts?.get(JSON.stringify([speaker, chat.id]))?.text.trim();
          const preview =
            draft ||
            (deal && foundByName
              ? `${deal.name} · ${cash(deal.price)}`
              : messageLabel(m, getReceipt(chat, m), ru) || meta.subtitle);
          const sender = draft
            ? tr("Черновик", "Draft")
            : !m || isMessageBurned(m) || (deal && foundByName)
              ? ""
              : m.breachAlias ||
                (m.senderId === speaker
                  ? tr("Вы", "You")
                  : group
                    ? contactsById.get(m.senderId)?.name.split(" ")[0]
                    : "");
          const at = deal && foundByName ? deal.rounds.at(-1)?.at || deal.at : m?.timestamp;
          const time = at
            ? Date.now() - at < 86400000
              ? formatShortTime(at, lang)
              : formatRelativeTime(at, Date.now(), lang)
            : "";
          const pinTitle = pin ? tr("Открепить", "Unpin") : tr("Закрепить", "Pin");
          const target =
            deal && (!rooms.has(chat.id) || showDeals)
              ? `data-trade="resume" data-id="${e(deal.id)}"`
              : `data-open-chat="${e(chat.id)}"`;
          return `<article class="pulse-row ${unread ? "new" : ""}">
 <button type="button" class="pulse-open" ${target} ${!foundByName ? `data-pulse-match="${e(m.id)}"` : ""} ${m?.burnAt && !isMessageBurned(m) ? `data-pulse-burn="${Number(m.burnAt)}"` : ""}>${face(meta, group)}
 <span class="pulse-copy"><span><strong>${group ? icon("user-group") : ""}${e(meta.title)}</strong><time>${e(time)}</time></span>
 ${npc ? `<small class="pulse-writer" data-pulse-writer="${e(speaker)}">${icon("masks-theater")} ${tr("От лица", "As")} · ${e(npc.name)}</small>` : ""}
 <span><span class="pulse-snippet">${deal && foundByName ? icon("handshake") : ""}${sender ? e(sender) + " · " : ""}${e(preview)}</span>${unread ? `<b>${Math.min(unread, 99)}${unread > 99 ? "+" : ""}</b>` : ""}</span></span></button>
 <button type="button" class="pulse-pin" aria-label="${pinTitle}" title="${pinTitle}" aria-pressed="${pin}" data-favorite="chat" data-id="${e(chat.id)}">${icon("thumbtack")}</button></article>`;
        })
        .join("");
  const suggest = peopleOnly || ["all", "dm"].includes(chatFilter);
  const directory =
    suggest && people.length
      ? `<h4>${peopleOnly ? tr("Контакты", "Contacts") : tr("Начать переписку", "Start a conversation")}</h4>
 ${people.map((c) => `<button type="button" class="pulse-person" data-start-dm="${e(c.id)}">${face(c)}<span><strong>${e(c.name)} ${favorites.has(c.id) ? icon("star") : ""}</strong><small>${e(c.handle)}${c.role ? " · " + e(c.role) : ""}</small></span>${icon("comment")}</button>`).join("")}`
      : "";
  const filter = (id, label, count, mark) =>
    `<button type="button" data-chat-filter="${id}" aria-pressed="${id === "inbox" ? !peopleOnly : chatFilter === id}">${mark ? icon(mark) : ""}${label}${count ? `<b>${count}</b>` : ""}</button>`;
  const empty = q
    ? tr("Ничего не найдено", "No matches")
    : showDeals
      ? tr("Сейчас нет открытых торгов", "No active negotiations")
      : chatFilter === "unread"
        ? tr("Всё прочитано", "All caught up")
        : tr("Здесь пока нет чатов", "No conversations yet");
  return `<section class="cpr-app-view cpr-chats-list-view pulse">
 <header><h2>${pulseMark}Pulse</h2>${isGM ? `<button type="button" aria-pressed="${gmMonitorAll}" data-action="toggle-gm-monitor" title="${tr("Все чаты мира", "All chats")}">${icon("eye")}</button>` : ""}
 <button type="button" data-action="open-new-chat" title="${tr("Новый чат или группа", "New chat or group")}">${icon("pen-to-square")}</button></header>
 <label class="pulse-search">${icon("magnifying-glass")}<input type="search" id="pulse-search" data-pulse-search maxlength="100" value="${e(pulseQuery)}" placeholder="${peopleOnly ? tr("Имя или ник", "Name or handle") : tr("Поиск по чатам и сообщениям", "Search chats and messages")}"></label>
 <div class="pulse-tabs" ${peopleOnly ? "hidden" : ""}>${filter("all", tr("Все", "All"))}${filter("unread", tr("Новые", "Unread"), total)}${filter("dm", tr("Личные", "Direct"))}${filter("group", tr("Группы", "Groups"))}${filter("deals", tr("Сделки", "Deals"), dealCount)}</div>
 <div class="cpr-scroll-body">${messages}${directory}${messages || directory ? "" : `<div class="pulse-empty">${icon(showDeals ? "handshake" : q ? "magnifying-glass" : "check-double")}${empty}${!q && showDeals ? `<button type="button" data-nav-route="darknet" data-nav-params='{"page":"shop"}'>${tr("На рынок", "Visit market")} ${icon("arrow-right")}</button>` : ""}</div>`}</div>
 <nav>${filter("inbox", tr("Чаты", "Chats"), 0, "comments")}${filter("people", tr("Люди", "People"), 0, "address-book")}<button type="button" data-action="open-holocall-modal">${icon("phone")}${tr("Звонки", "Calls")}</button></nav>
 </section>`;
}
