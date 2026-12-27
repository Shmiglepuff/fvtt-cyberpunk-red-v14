/**
 * Messenger Views v2:
 * - Chat List with search, All/DMs/Groups tabs, GM All-Chats eye toggle
 * - Active Thread with Pinned Message banner, in-chat message search, Polls & live voting,
 *   Nano Banana 2077 Sticker tray, Self-Destruct Burn timer (60s), Anonymous 0x4F9C Breach styling,
 *   Foundry Document Drag & Drop cards, Gig cards, 3D Map pin cards, EB Transfer receipts,
 *   @Mention highlighting + autocomplete popover, Read Receipts (✓✓), Lightbox images,
 *   and GM Instant NPC Quick-Reply chips!
 */

import { AGENT_STICKERS, APP_ROUTES, CHAT_REACTIONS, NIGHT_CITY_DISTRICTS } from "../../data/constants.js";
import { getChatDisplayMeta, isMessageBurned } from "../../state/chat-store.js";
import { npcSide } from "../../state/citi-dm.js";
import { isCitiNpc } from "../../state/citinet.js";
import { localLinks } from "../web-links.js";
import { cash, privateReceipts } from "../../state/darknet.js";
import { renderChatsListView } from "./messenger.js";
export { renderChatsListView };
import { negotiations, previewRoom } from "../negotiation.js";
import { escapeHtml, formatEb, formatShortTime, safeMediaUrl } from "../../state/utils.js";

function purchaseCard(receipt) {
  if (!receipt) return "";
  const img = safeMediaUrl(receipt.image);
  return `<div class="dn-receipt">
 <div><i class="fa-solid fa-check" aria-hidden="true"></i> ${receipt.sale ? "Деньги зачислены" : "В инвентаре"} <span>Чёрный рынок</span></div>
 <section>${img ? `<img src="${escapeHtml(img)}" alt="">` : ""}<span><strong>${escapeHtml(receipt.name)}</strong><small>${receipt.sale ? Number(receipt.quantity) + " шт. · Продано" : "1 шт. · Оплачено"}</small></span><b>${receipt.sale ? "+" : ""}${cash(receipt.price)}</b></section>
 </div>`;
}
function districtName(districtId, lang) {
  const d = NIGHT_CITY_DISTRICTS.find((x) => x.id === districtId);
  return d ? (lang === "ru" ? d.ru : d.en) : districtId || "";
}

function renderMessageTextWithMentions(text) {
  const escaped = localLinks(text);
  return escaped.replace(
    /(^|\s)(@[a-zA-Z0-9а-яА-ЯёЁ_.-]{2,26})/g,
    '$1<span class="cpr-mention-tag">$2</span>',
  );
}

function dayLabel(ts, now, lang) {
  const date = new Date(ts);
  if (!Number.isFinite(date.getTime())) return "";
  const today = new Date(now);
  if (today.toDateString() === date.toDateString()) return lang === "ru" ? "Сегодня" : "Today";
  today.setDate(today.getDate() - 1);
  if (today.toDateString() === date.toDateString()) return lang === "ru" ? "Вчера" : "Yesterday";
  return date.toLocaleDateString(lang, { day: "numeric", month: "long" });
}
export function renderChatThreadView(ctx) {
  const {
    lang,
    t,
    worldState,
    activePersona,
    contacts,
    contactsById,
    isGM,
    activeChatId,
    typingNames = [],
    draftReply = null,
    draftAttachment = null,
    burnTimerActive = false,
    stickerTrayOpen = false,
    chatSearchOpen = false,
    chatSearchQuery = "",
    mentionSuggestions = [],
  } = ctx;

  const chat = (worldState.chats ?? []).find((c) => c.id === activeChatId) || previewRoom(ctx);
  if (!chat) return renderChatsListView(ctx);
  if(chat.citiNpcId && (!npcSide(chat) || !chat.memberIds.includes(activePersona.id) ||
      (isGM && (!isCitiNpc(activePersona) || activePersona.id!==chat.citiNpcId)))){
    return `<div class="cpr-app-view cpr-thread-view"><div class="cpr-empty-state">
      <p>${lang==="ru"?"Участник переписки недоступен":"Chat participant unavailable"}</p>
      <button type="button" class="cpr-chip-btn" data-nav-route="${APP_ROUTES.CHATS}">Pulse</button>
    </div></div>`;
  }
  const deal = negotiations(ctx, chat);
  const getReceipt = privateReceipts(activePersona.id);

  const now = Date.now();
  const meta = getChatDisplayMeta(chat, activePersona.id, contactsById, lang);
  const avatarUrl = safeMediaUrl(meta.avatar);
  const canEditGroup = chat.kind === "group" && (isGM || chat.createdBy === activePersona.id);
  const members = (chat.memberIds ?? []).map((id) => contactsById.get(id)).filter(Boolean);
  const pinnedMsg = chat.pinnedMessageId
    ? (chat.messages ?? []).find((m) => m.id === chat.pinnedMessageId && !isMessageBurned(m, now))
    : null;

  const searchLower = String(chatSearchQuery || "")
    .trim()
    .toLowerCase();
  const messages = (chat.messages ?? []).filter((m) => {
    if (!searchLower) return true;
    if (isMessageBurned(m, now)) return false;
    const hay =
      `${m.text || ""} ${m.mapPin?.name || ""} ${m.poll?.question || ""} ${m.foundryDoc?.name || ""} ${getReceipt(chat, m)?.name || ""}`.toLowerCase();
    return hay.includes(searchLower);
  });

  const linkedNpc=isGM && npcSide(chat);
  const gmQuickNpcs = isGM && !linkedNpc
    ? (chat.kind === "group"
        ? members
        : [deal.active ? activePersona : null, contactsById.get(meta.peerId), ...contacts]
      )
        .filter((c) => c && c.kind === "npc")
        .filter((c, i, arr) => arr.findIndex((x) => x.id === c.id) === i)
        .slice(0, 5)
    : [];

  // Read receipt summary for the latest message
  const lastMessage = (chat.messages ?? [])[chat.messages.length - 1];
  const readers = lastMessage
    ? Object.entries(chat.readBy ?? {})
        .filter(([pid, ts]) => pid !== lastMessage.senderId && Number(ts) >= lastMessage.timestamp)
        .map(([pid]) => contactsById.get(pid)?.name?.split(" ")[0])
        .filter(Boolean)
    : [];

  return `
    <div class="cpr-app-view cpr-thread-view" data-active-chat-id="${escapeHtml(chat.id)}" data-drop-zone="chat">
      <header class="cpr-thread-header">
        <button type="button" class="cpr-icon-btn" data-nav-route="${APP_ROUTES.CHATS}" aria-label="${escapeHtml(t("CPR_AGENT.shell.back", "Back"))}">
          <i class="fa-solid fa-chevron-left" aria-hidden="true"></i>
        </button>
        <div class="cpr-thread-peer" ${chat.kind === "dm" && meta.peerId ? `data-open-profile="${escapeHtml(meta.peerId)}"` : `data-action="open-group-members"`}>
          ${
            avatarUrl
              ? `<img class="cpr-avatar is-sm" src="${escapeHtml(avatarUrl)}" alt="">`
              : `<span class="cpr-avatar-fallback is-sm"><i class="fa-solid ${chat.kind === "group" ? "fa-users" : "fa-user"}"></i></span>`
          }
          <div class="cpr-thread-peer-text">
            <div class="cpr-thread-title">${escapeHtml(meta.title)}</div>
            <div class="cpr-thread-sub">
              ${
                chat.kind === "group"
                  ? `${chat.isPublic ? `${escapeHtml(t("CPR_AGENT.chats.publicChannel", "Public"))} · ` : ""}${members.length} ${escapeHtml(t("CPR_AGENT.chats.members", "members"))}`
                  : escapeHtml(meta.subtitle)
              }
            </div>
          </div>
        </div>
        <div class="cpr-thread-tools">
          <button type="button" class="cpr-icon-btn ${chatSearchOpen ? "is-cyan" : ""}" data-action="toggle-chat-search" title="${escapeHtml(t("CPR_AGENT.chats.searchMessages", "Поиск"))}">
            <i class="fa-solid fa-magnifying-glass" aria-hidden="true"></i>
          </button>
          ${
            chat.kind === "dm" && meta.peerId
              ? `<button type="button" class="cpr-icon-btn is-cyan" data-call-target="${escapeHtml(meta.peerId)}" title="${escapeHtml(t("CPR_AGENT.citinet.callAuthor", "Holo-Call"))}"><i class="fa-solid fa-phone-volume" aria-hidden="true"></i></button>`
              : ""
          }
          ${
            canEditGroup
              ? `<button type="button" class="cpr-icon-btn" data-action="open-group-members" title="${escapeHtml(t("CPR_AGENT.chats.members", "Members"))}"><i class="fa-solid fa-user-plus" aria-hidden="true"></i></button>`
              : ""
          }
          <button type="button" class="cpr-icon-btn is-gold" data-action="open-transfer-modal" data-transfer-chat="${escapeHtml(chat.id)}" data-transfer-target="${escapeHtml(meta.peerId || "")}" title="${escapeHtml(t("CPR_AGENT.chats.sendEb", "Transfer eb"))}">
            <i class="fa-solid fa-coins" aria-hidden="true"></i>
          </button>
        </div>
      </header>

      ${
        chatSearchOpen
          ? `<div class="cpr-search-bar">
              <i class="fa-solid fa-magnifying-glass"></i>
              <input type="search" value="${escapeHtml(chatSearchQuery)}" placeholder="${escapeHtml(t("CPR_AGENT.chats.searchPlaceholder", "Поиск в переписке..."))}" data-chat-search-input>
            </div>`
          : ""
      }

      ${
        pinnedMsg
          ? `<div class="cpr-pinned-bar">
              <i class="fa-solid fa-thumbtack" aria-hidden="true"></i>
              <button type="button" class="cpr-pinned-jump" data-jump-msg="${escapeHtml(pinnedMsg.id)}">
                <strong>${escapeHtml(t("CPR_AGENT.chats.pinned", "Закреплено"))}:</strong>
                <span>${escapeHtml(pinnedMsg.text || pinnedMsg.gigCard?.title || pinnedMsg.poll?.question || "Media")}</span>
              </button>
              ${
                canEditGroup || isGM
                  ? `<button type="button" class="cpr-micro-btn" data-pin-msg="${escapeHtml(pinnedMsg.id)}" title="Unpin"><i class="fa-solid fa-xmark"></i></button>`
                  : ""
              }
            </div>`
          : ""
      }

      <div class="cpr-messages-scroll" data-messages-scroll>
        ${deal.past}
        ${
          messages.length === 0 && !deal.active && !deal.past
            ? `<div class="cpr-empty-state"><i class="fa-solid fa-lock"></i><p>${escapeHtml(t("CPR_AGENT.chats.noMessages", "Encrypted channel open."))}</p></div>`
            : messages
                .map((msg, index) => {
                  const newDay =
                    !index ||
                    new Date(messages[index - 1].timestamp).toDateString() !==
                      new Date(msg.timestamp).toDateString();
                  const isBreach = Boolean(msg.breachAlias);
                  const sender = isBreach ? null : contactsById.get(msg.senderId);
                  const isMine = !isBreach && msg.senderId === activePersona.id;
                  const senderAvatar = safeMediaUrl(sender?.avatar);
                  const msgImg = safeMediaUrl(msg.image);
                  const stickerObj = msg.stickerId
                    ? AGENT_STICKERS.find((s) => s.id === msg.stickerId)
                    : null;
                  const burned = isMessageBurned(msg, now);
                  const burnRemaining = msg.burnAt && !burned ? Math.ceil((msg.burnAt - now) / 1000) : 0;
                  const reactionsEntries = Object.entries(msg.reactions ?? {}).filter(
                    ([, list]) => Array.isArray(list) && list.length > 0,
                  );

                  return `
                    ${newDay ? `<span class="pulse-day">${dayLabel(msg.timestamp, now, lang)}</span>` : ""}
                    <article class="cpr-msg-row ${isMine ? "is-mine" : "is-theirs"} ${isBreach ? "is-breach" : ""}" data-msg-id="${escapeHtml(msg.id)}">
                      ${
                        !isMine && (chat.kind === "group" || isBreach)
                          ? `<button type="button" class="cpr-msg-avatar-btn" ${isBreach ? "" : `data-open-profile="${escapeHtml(msg.senderId)}"`}>
                              ${
                                isBreach
                                  ? `<i class="fa-solid fa-skull-crossbones cpr-breach-skull"></i>`
                                  : senderAvatar
                                    ? `<img src="${escapeHtml(senderAvatar)}" alt="" loading="lazy">`
                                    : `<i class="fa-solid fa-user"></i>`
                              }
                            </button>`
                          : ""
                      }
                      <div class="cpr-msg-bubble">
                        ${
                          isBreach
                            ? `<div class="cpr-msg-sender is-breach">
                                <span><i class="fa-solid fa-triangle-exclamation"></i> ${escapeHtml(msg.breachAlias)}</span>
                              </div>`
                            : (chat.kind === "group" && !isMine) || !chat.memberIds.includes(activePersona.id)
                              ? `<div class="cpr-msg-sender">
                                  <span>${escapeHtml(sender?.name || msg.senderId)}</span>
                                  ${sender?.role ? `<small>${escapeHtml(sender.role)}</small>` : ""}
                                </div>`
                              : ""
                        }

                        ${
                          burned
                            ? `<div class="cpr-burned-box"><i class="fa-solid fa-fire"></i> ${escapeHtml(t("CPR_AGENT.chats.burnedText", "[ДАННЫЕ УНИЧТОЖЕНЫ // BURN]"))}</div>`
                            : `
                              ${
                                msg.replyTo
                                  ? `<div class="cpr-msg-quote">
                                      <strong>${escapeHtml(msg.replyTo.senderName)}</strong>
                                      <span>${escapeHtml(msg.replyTo.text)}</span>
                                    </div>`
                                  : ""
                              }
                              ${
                                msg.ebTransfer
                                  ? `<div class="cpr-eb-card">
                                      <div class="cpr-eb-card-head">
                                        <i class="fa-solid fa-coins" aria-hidden="true"></i>
                                        <span>${escapeHtml(t("CPR_AGENT.chats.ebTransferTitle", "EB TRANSFER"))}</span>
                                      </div>
                                      <div class="cpr-eb-card-amount">+${escapeHtml(formatEb(msg.ebTransfer.amount))}</div>
                                      <div class="cpr-eb-card-flow">${escapeHtml(msg.ebTransfer.fromName)} → ${escapeHtml(msg.ebTransfer.toName)}</div>
                                      ${msg.ebTransfer.reason ? `<div class="cpr-eb-card-note">${escapeHtml(msg.ebTransfer.reason)}</div>` : ""}
                                    </div>`
                                  : ""
                              }
                              ${
                                msg.gigCard
                                  ? `<button type="button" class="cpr-chat-gig-card" data-nav-route="${APP_ROUTES.GIGS}" data-nav-params='${escapeHtml(JSON.stringify({ gigId: msg.gigCard.gigId }))}'>
                                      <span class="cpr-chat-gig-tag"><i class="fa-solid fa-crosshairs"></i> КОНТРАКТ // ${escapeHtml(formatEb(msg.gigCard.rewardEb))}</span>
                                      <strong>${escapeHtml(msg.gigCard.title)}</strong>
                                      <small>${escapeHtml(districtName(msg.gigCard.district, lang))}</small>
                                    </button>`
                                  : ""
                              }
                              ${
                                msg.foundryDoc
                                  ? `<button type="button" class="cpr-foundry-doc-card" data-open-uuid="${escapeHtml(msg.foundryDoc.uuid)}">
                                      ${msg.foundryDoc.img ? `<img src="${escapeHtml(msg.foundryDoc.img)}" alt="">` : `<span class="cpr-doc-glyph"><i class="fa-solid fa-microchip"></i></span>`}
                                      <span class="cpr-doc-info">
                                        <strong>${escapeHtml(msg.foundryDoc.name)}</strong>
                                        <small>${escapeHtml(msg.foundryDoc.type)} · Foundry VTT</small>
                                      </span>
                                      <i class="fa-solid fa-up-right-from-square cpr-doc-open"></i>
                                    </button>`
                                  : ""
                              }
                              ${
                                msg.sharedPost
                                  ? `<button type="button" class="cpr-shared-post-card" data-nav-route="${APP_ROUTES.CITINET}" data-nav-params='${escapeHtml(JSON.stringify({ postId: msg.sharedPost.postId }))}'>
                                      <span class="cpr-shared-post-tag"><i class="fa-solid fa-globe"></i> CITINET // ${escapeHtml(msg.sharedPost.authorName)}</span>
                                      <span class="cpr-shared-post-excerpt">${escapeHtml(msg.sharedPost.excerpt)}</span>
                                    </button>`
                                  : ""
                              }
                              ${msg.text ? `<div class="cpr-msg-text">${renderMessageTextWithMentions(msg.text)}</div>` : ""}
                              ${purchaseCard(getReceipt(chat, msg))}
                              ${
                                stickerObj
                                  ? `<img class="cpr-msg-sticker" src="${escapeHtml(stickerObj.src)}" alt="${escapeHtml(lang === "ru" ? stickerObj.labelRu : stickerObj.labelEn)}" loading="lazy">`
                                  : ""
                              }
                              ${
                                msgImg
                                  ? `<img class="cpr-msg-media is-zoomable" src="${escapeHtml(msgImg)}" data-lightbox-img="${escapeHtml(msgImg)}" alt="" loading="lazy">`
                                  : ""
                              }
                              ${
                                msg.poll
                                  ? (() => {
                                      const totalVotes = msg.poll.options.reduce(
                                        (sum, o) => sum + (o.votes?.length || 0),
                                        0,
                                      );
                                      return `
                                        <div class="cpr-poll-card">
                                          <div class="cpr-poll-q"><i class="fa-solid fa-square-poll-horizontal"></i> ${escapeHtml(msg.poll.question)}</div>
                                          ${msg.poll.options
                                            .map((opt) => {
                                              const count = opt.votes?.length || 0;
                                              const pct = totalVotes
                                                ? Math.round((count / totalVotes) * 100)
                                                : 0;
                                              const voted = (opt.votes ?? []).includes(activePersona.id);
                                              return `
                                                <button type="button" class="cpr-poll-opt ${voted ? "is-voted" : ""}" data-vote-poll="${escapeHtml(msg.id)}" data-vote-opt="${escapeHtml(opt.id)}">
                                                  <span class="cpr-poll-bar" style="width:${pct}%"></span>
                                                  <span class="cpr-poll-label">${escapeHtml(opt.label)}</span>
                                                  <span class="cpr-poll-pct">${count} (${pct}%)</span>
                                                </button>
                                              `;
                                            })
                                            .join("")}
                                        </div>
                                      `;
                                    })()
                                  : ""
                              }
                              ${
                                msg.mapPin
                                  ? `<button type="button" class="cpr-mappin-card" data-focus-pin="${escapeHtml(msg.mapPin.id)}">
                                      <span class="cpr-mappin-icon"><i class="fa-solid fa-location-crosshairs"></i></span>
                                      <span class="cpr-mappin-info">
                                        <strong>${escapeHtml(msg.mapPin.name)}</strong>
                                        <small>${escapeHtml(districtName(msg.mapPin.district, lang))} · ${escapeHtml(t("CPR_AGENT.chats.showOnMap", "3D Map"))}</small>
                                      </span>
                                      <i class="fa-solid fa-cube cpr-mappin-go" aria-hidden="true"></i>
                                    </button>`
                                  : ""
                              }
                            `
                        }

                        <div class="cpr-msg-footer">
                          <span class="cpr-msg-time">
                            ${escapeHtml(formatShortTime(msg.timestamp, lang))}
                            ${burnRemaining > 0 ? `<em class="cpr-burn-countdown">💣 ${burnRemaining}s</em>` : ""}
                          </span>
                          <button type="button" class="pulse-more" data-pulse-more aria-expanded="false" aria-label="${lang === "ru" ? "Действия с сообщением" : "Message actions"}"><i class="fa-solid fa-ellipsis"></i></button>
                          <div class="cpr-msg-hover-actions" hidden>
                            <button type="button" class="cpr-micro-btn" data-reply-msg="${escapeHtml(msg.id)}" title="${escapeHtml(t("CPR_AGENT.chats.replyingTo", "Reply"))}"><i class="fa-solid fa-reply"></i></button>
                            ${
                              canEditGroup || isGM
                                ? `<button type="button" class="cpr-micro-btn" data-pin-msg="${escapeHtml(msg.id)}" title="${escapeHtml(t("CPR_AGENT.chats.pin", "Закрепить"))}"><i class="fa-solid fa-thumbtack"></i></button>`
                                : ""
                            }
                            <button type="button" class="cpr-micro-btn" data-mirror-msg="${escapeHtml(msg.id)}" title="${escapeHtml(t("CPR_AGENT.common.mirrorFoundry", "В чат Foundry"))}"><i class="fa-solid fa-share-from-square"></i></button>
                            ${CHAT_REACTIONS.slice(0, 3)
                              .map(
                                (emoji) =>
                                  `<button type="button" class="cpr-micro-btn" data-react-msg="${escapeHtml(msg.id)}" data-react-emoji="${emoji}">${emoji}</button>`,
                              )
                              .join("")}
                            ${
                              isGM || isMine
                                ? `<button type="button" class="cpr-micro-btn is-danger" data-delete-msg="${escapeHtml(msg.id)}" title="Delete"><i class="fa-solid fa-trash"></i></button>`
                                : ""
                            }
                          </div>
                        </div>
                        ${
                          reactionsEntries.length
                            ? `<div class="cpr-reactions-row">
                                ${reactionsEntries
                                  .map(
                                    ([emoji, users]) => `
                                      <button type="button" class="cpr-react-chip ${users.includes(activePersona.id) ? "is-mine" : ""}" data-react-msg="${escapeHtml(msg.id)}" data-react-emoji="${emoji}">
                                        <span>${emoji}</span>
                                        <small>${users.length}</small>
                                      </button>
                                    `,
                                  )
                                  .join("")}
                              </div>`
                            : ""
                        }
                      </div>
                    </article>
                  `;
                })
                .join("")
        }
        ${
          readers.length
            ? `<div class="cpr-read-receipt"><i class="fa-solid fa-check-double"></i> ${escapeHtml(t("CPR_AGENT.chats.readBy", "Прочитано"))}: ${escapeHtml(readers.slice(0, 5).join(", "))}</div>`
            : ""
        }
        ${
          typingNames.length
            ? `<div class="cpr-typing-bar"><span class="cpr-typing-dots"><i></i><i></i><i></i></span> ${escapeHtml(typingNames.join(", "))} ${escapeHtml(t("CPR_AGENT.chats.typing", "typing..."))}</div>`
            : ""
        }
        ${deal.active}
      </div>

      ${
        linkedNpc
          ? `<div class="pulse-identity" data-pulse-writer="${escapeHtml(linkedNpc)}">
               ${safeMediaUrl(activePersona.avatar)?`<img src="${escapeHtml(safeMediaUrl(activePersona.avatar))}" alt="">`:""}
               <small>${lang==="ru"?"От лица":"As"}</small>
               <b>${escapeHtml(activePersona.name)}</b>
               <button type="button" data-open-profile="${escapeHtml(linkedNpc)}"><i class="fa-solid fa-at"></i>CitiNet</button>
             </div>`
          : gmQuickNpcs.length
          ? `<div class="cpr-gm-quick-bar">
              <span class="cpr-gm-quick-label">${escapeHtml(t("CPR_AGENT.chats.quickReplyAs", "Reply as:"))}</span>
              <div class="cpr-gm-quick-chips">
                ${gmQuickNpcs
                  .map(
                    (npc) => `
                      <button type="button" class="cpr-gm-chip ${npc.id === activePersona.id ? "is-active" : ""}" data-switch-persona="${escapeHtml(npc.id)}">
                        ${escapeHtml(npc.name.split(" ")[0])}
                      </button>
                    `,
                  )
                  .join("")}
              </div>
            </div>`
          : ""
      }

      ${
        stickerTrayOpen
          ? `<div class="cpr-sticker-tray">
              ${AGENT_STICKERS.map(
                (st) => `
                  <button type="button" class="cpr-sticker-btn" data-send-sticker="${escapeHtml(st.id)}" title="${escapeHtml(lang === "ru" ? st.labelRu : st.labelEn)}">
                    <img src="${escapeHtml(st.src)}" alt="${escapeHtml(lang === "ru" ? st.labelRu : st.labelEn)}">
                  </button>
                `,
              ).join("")}
            </div>`
          : ""
      }

      ${
        mentionSuggestions.length
          ? `<div class="cpr-mention-popover">
              ${mentionSuggestions
                .slice(0, 5)
                .map(
                  (c) => `
                    <button type="button" class="cpr-mention-opt" data-insert-mention="${escapeHtml(c.handle)}">
                      <strong>${escapeHtml(c.name)}</strong>
                      <span>${escapeHtml(c.handle)}</span>
                    </button>
                  `,
                )
                .join("")}
            </div>`
          : ""
      }

      ${
        draftReply || draftAttachment?.mapPin || draftAttachment?.image || burnTimerActive
          ? `<div class="cpr-draft-strip">
              ${
                burnTimerActive
                  ? `<div class="cpr-draft-pill is-crimson">
                      <i class="fa-solid fa-bomb"></i>
                      <span>${escapeHtml(t("CPR_AGENT.chats.burnActive", "Самоуничтожение: 60с"))}</span>
                      <button type="button" data-action="toggle-burn-timer"><i class="fa-solid fa-xmark"></i></button>
                    </div>`
                  : ""
              }
              ${
                draftReply
                  ? `<div class="cpr-draft-pill">
                      <i class="fa-solid fa-reply"></i>
                      <span>${escapeHtml(draftReply.senderName)}: ${escapeHtml(draftReply.text)}</span>
                      <button type="button" data-action="clear-draft-reply"><i class="fa-solid fa-xmark"></i></button>
                    </div>`
                  : ""
              }
              ${
                draftAttachment?.mapPin
                  ? `<div class="cpr-draft-pill is-cyan">
                      <i class="fa-solid fa-location-crosshairs"></i>
                      <span>${escapeHtml(draftAttachment.mapPin.name)}</span>
                      <button type="button" data-action="clear-draft-pin"><i class="fa-solid fa-xmark"></i></button>
                    </div>`
                  : ""
              }
              ${
                draftAttachment?.image
                  ? `<div class="cpr-draft-pill is-gold">
                      <i class="fa-solid fa-image"></i>
                      <span>Media attached</span>
                      <button type="button" data-action="clear-draft-image"><i class="fa-solid fa-xmark"></i></button>
                    </div>`
                  : ""
              }
            </div>`
          : ""
      }

      <form class="cpr-composer" data-chat-composer>
        <div class="cpr-composer-tools" ${burnTimerActive || stickerTrayOpen ? "" : "hidden"}>
          <button type="button" class="cpr-icon-btn ${stickerTrayOpen ? "is-gold" : ""}" data-action="toggle-sticker-tray" title="${escapeHtml(t("CPR_AGENT.chats.stickers", "Стикеры 2077"))}">
            <i class="fa-solid fa-face-grin-stars" aria-hidden="true"></i>
          </button>
          <button type="button" class="cpr-icon-btn" data-action="attach-chat-image" title="${escapeHtml(t("CPR_AGENT.chats.attachImage", "Attach image"))}">
            <i class="fa-solid fa-image" aria-hidden="true"></i>
          </button>
          <button type="button" class="cpr-icon-btn" data-action="attach-chat-pin" title="${escapeHtml(t("CPR_AGENT.chats.attachPin", "3D Map pin"))}">
            <i class="fa-solid fa-location-dot" aria-hidden="true"></i>
          </button>
          <button type="button" class="cpr-icon-btn" data-action="open-poll-modal" title="${escapeHtml(t("CPR_AGENT.chats.createPoll", "Опрос"))}">
            <i class="fa-solid fa-square-poll-horizontal" aria-hidden="true"></i>
          </button>
          <button type="button" class="cpr-icon-btn ${burnTimerActive ? "is-crimson" : ""}" data-action="toggle-burn-timer" title="${escapeHtml(t("CPR_AGENT.chats.burnToggle", "Самоуничтожение 60с"))}">
            <i class="fa-solid fa-bomb" aria-hidden="true"></i>
          </button>
        </div>
        <div class="cpr-composer-row">
          <button type="button" class="pulse-add" data-pulse-tools aria-expanded="${!!(burnTimerActive || stickerTrayOpen)}" aria-label="${lang === "ru" ? "Вложения, опросы и таймер" : "Attachments, polls and timer"}"><i class="fa-solid fa-plus"></i></button>
          <label class="cpr-agent-sr-only" for="cpr-agent-chat-input">${escapeHtml(t("CPR_AGENT.chats.placeholder", "Message"))}</label>
          <textarea
            id="cpr-agent-chat-input"
            class="cpr-composer-input"
            name="text"
            rows="1"
            placeholder="${escapeHtml(t("CPR_AGENT.chats.placeholder", "Сообщение (@ник, Drag&Drop)..."))}"
            data-ime-chat-input
          ></textarea>
          <button type="submit" class="cpr-send-btn" aria-label="${escapeHtml(t("CPR_AGENT.chats.send", "Send"))}">
            <i class="fa-solid fa-paper-plane" aria-hidden="true"></i>
          </button>
        </div>
      </form>
    </div>
  `;
}
