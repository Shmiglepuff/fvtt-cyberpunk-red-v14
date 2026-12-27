/**
 * CitiNet Social Network & Profile Views:
 * - Feed tabs: Following (Subscribed NPCs & Players) / Citywide / Own Profile
 * - Follow / Subscribed toggle directly on posts and profiles (triggers live push alerts!)
 * - Likes, inline comments, hashtags filter, 3D map pin launch, Share-to-Chat
 * - Rich Profile sheet with bio, district, verified badge, follower count, DM & Holo-Call
 */

import { APP_ROUTES, NIGHT_CITY_DISTRICTS } from "../../data/constants.js";
import { filterFeedPosts, isSubscribed } from "../../state/social-store.js";
import { escapeHtml, formatRelativeTime, safeMediaUrl } from "../../state/utils.js";
import { commentKey } from "../../state/citinet.js";
import {
  renderPage,
  socialContext,
  storiesRow,
  word,
  icon,
  face,
  writerBar,
  feedHeader,
  privateButton,
} from "./citi-page.js";
import { localLinks } from "../web-links.js";

function districtName(districtId, lang) {
  const d = NIGHT_CITY_DISTRICTS.find((x) => x.id === districtId);
  return d ? (lang === "ru" ? d.ru : d.en) : districtId || "Night City";
}

function renderPostCard(post, ctx) {
  const { lang, t, worldState, activePersona, contacts, contactsById, isGM, expandedCommentsPostId } = ctx;
  const author = contactsById.get(post.authorId) || {
    id: post.authorId,
    name: post.authorId,
    handle: "@unknown",
    role: "Netizen",
    district: "watson",
    avatar: "",
    verified: false,
  };
  const avatarUrl = safeMediaUrl(author.avatar);
  const imgUrl = safeMediaUrl(post.image);
  const sub = isSubscribed(worldState, activePersona.id, author.id, contacts);
  const isSelf = author.id === activePersona.id;
  const liked = (post.likes ?? []).includes(activePersona.id);
  const commentsOpen = expandedCommentsPostId === post.id;
  const canDelete = isGM || isSelf;
  const draftKey = commentKey(activePersona.id, post.id);
  const draft = ctx.citiComments?.get(draftKey) || "";
  const reactions = (post.likes || []).map((id) => contactsById.get(id)).filter(Boolean);
  const likerTitle = word(ctx, "Кому понравилось", "Liked by");
  const who = escapeHtml(activePersona.name);
  const reply = word(ctx, "Комментарий", "Comment");
  const change = word(ctx, "Сменить автора", "Change author");
  const like = word(ctx, liked ? "Убрать лайк" : "Нравится", liked ? "Unlike" : "Like");
  const tagLine = (post.hashtags ?? []).join(" ");
  const bodyText =
    tagLine && (post.text === tagLine || post.text?.endsWith(" " + tagLine))
      ? post.text.slice(0, -tagLine.length).trimEnd()
      : post.text;

  const pinned = ctx.profilePage && post.pinnedAt;
  const tools = ctx.profilePage && isSelf;
  const postTool = (op, fa, label) =>
    `<button type="button" class="cn-tool" data-cn="${op}" data-id="${escapeHtml(post.id)}" title="${label}" aria-label="${label}" ${op === "pin" ? `aria-pressed="${Boolean(pinned)}"` : ""}>${icon(fa)}</button>`;

  return `
    <article class="cpr-post-card" data-cn-author="${escapeHtml(activePersona.id)}" data-post-id="${escapeHtml(post.id)}">
      ${pinned ? `<div class="cn-pinned">${icon("thumbtack")} ${word(ctx, "Закреплено", "Pinned")}</div>` : ""}
      <div class="cpr-post-head">
        <button type="button" class="cpr-post-author" data-open-profile="${escapeHtml(author.id)}">
          ${
            avatarUrl
              ? `<img class="cpr-avatar is-sm" src="${escapeHtml(avatarUrl)}" alt="" loading="lazy">`
              : `<span class="cpr-avatar-fallback is-sm"><i class="fa-solid fa-user"></i></span>`
          }
          <div class="cpr-post-author-meta">
            <div class="cpr-post-name">
              <span>${escapeHtml(author.name)}</span>
              ${author.verified ? `<i class="fa-solid fa-circle-check cpr-verified" aria-hidden="true"></i>` : ""}
            </div>
            <div class="cpr-post-handle">${escapeHtml(author.handle)} · ${escapeHtml(formatRelativeTime(post.timestamp, Date.now(), lang))}${post.editedAt ? word(ctx, " · изм.", " · edited") : ""}</div>
          </div>
        </button>
        <div class="cpr-post-head-right">
          ${
            tools
              ? postTool(
                  "pin",
                  "thumbtack",
                  pinned ? word(ctx, "Открепить", "Unpin") : word(ctx, "Закрепить", "Pin"),
                ) + postTool("edit", "pen", word(ctx, "Изменить", "Edit"))
              : ""
          }
          ${
            !isSelf && !ctx.profilePage
              ? `<button type="button" class="cpr-sub-btn ${sub ? "is-subscribed" : ""}" data-toggle-sub="${escapeHtml(author.id)}">
                  <i class="fa-solid ${sub ? "fa-bell" : "fa-plus"}" aria-hidden="true"></i>
                  <span>${escapeHtml(sub ? t("CPR_AGENT.citinet.subscribed", "Following") : t("CPR_AGENT.citinet.subscribe", "Follow"))}</span>
                </button>`
              : ""
          }
          ${
            canDelete
              ? `<button type="button" class="cpr-micro-btn is-danger" data-delete-post="${escapeHtml(post.id)}" title="Delete">
                  <i class="fa-solid fa-trash" aria-hidden="true"></i>
                </button>`
              : ""
          }
        </div>
      </div>

      ${bodyText ? `<p class="cpr-post-text">${localLinks(bodyText)}</p>` : ""}

      ${
        (post.hashtags ?? []).length
          ? `<div class="cpr-post-tags">
              ${post.hashtags
                .map(
                  (tag) =>
                    `<button type="button" class="cpr-tag-chip" data-filter-hashtag="${escapeHtml(tag)}">${escapeHtml(tag)}</button>`,
                )
                .join("")}
            </div>`
          : ""
      }

      ${imgUrl ? `<img class="cpr-post-image is-zoomable" src="${escapeHtml(imgUrl)}" data-lightbox-img="${escapeHtml(imgUrl)}" alt="" loading="lazy">` : ""}

      ${
        post.mapPin
          ? `<button type="button" class="cpr-mappin-card" data-focus-pin="${escapeHtml(post.mapPin.id)}">
              <span class="cpr-mappin-icon"><i class="fa-solid fa-location-crosshairs"></i></span>
              <span class="cpr-mappin-info">
                <strong>${escapeHtml(post.mapPin.name)}</strong>
                <small>${escapeHtml(districtName(post.mapPin.district, lang))} · ${escapeHtml(t("CPR_AGENT.chats.showOnMap", "3D Map"))}</small>
              </span>
              <i class="fa-solid fa-cube cpr-mappin-go" aria-hidden="true"></i>
            </button>`
          : ""
      }

      <div class="cpr-post-actions">
        <button type="button" class="cpr-post-action ${liked ? "is-liked" : ""}" data-like-post="${escapeHtml(post.id)}" aria-pressed="${liked}" title="${like} · ${who}" aria-label="${like} · ${who}">
          <i class="fa-${liked ? "solid" : "regular"} fa-heart" aria-hidden="true"></i>
          <span>${(post.likes ?? []).length}</span>
        </button>
        ${
          reactions.length
            ? `<button type="button" class="cn-likers" data-cn="likes" data-id="${escapeHtml(post.id)}" aria-label="${likerTitle}" title="${escapeHtml(
                reactions
                  .slice(0, 6)
                  .map((c) => c.name)
                  .join(", "),
              )}">${reactions.slice(-3).reverse().map(face).join("")}</button>`
            : ""
        }
        <button type="button" class="cpr-post-action ${commentsOpen ? "is-active" : ""}" data-toggle-comments="${escapeHtml(post.id)}">
          <i class="fa-solid fa-comment" aria-hidden="true"></i>
          <span>${(post.comments ?? []).length}</span>
        </button>
        ${privateButton(ctx, author, word(ctx, "В личку", "DM"))}
        <button type="button" class="cpr-post-action" data-share-post="${escapeHtml(post.id)}">
          <i class="fa-solid fa-share-nodes" aria-hidden="true"></i>
          <span>${escapeHtml(t("CPR_AGENT.citinet.shareToChat", "Share"))}</span>
        </button>
      </div>

      ${
        commentsOpen
          ? `<div class="cpr-comments-box">
              ${(post.comments ?? [])
                .map((c) => {
                  const ca = contactsById.get(c.authorId);
                  return `
                    <div class="cpr-comment-row">
                      <button type="button" class="cn-person" data-open-profile="${escapeHtml(c.authorId)}">
                        ${face(ca || {})}<strong>${escapeHtml(ca?.name || c.authorId)}</strong>
                      </button>
                      <small>${privateButton(ctx, ca)}${escapeHtml(formatRelativeTime(c.timestamp, Date.now(), lang))}</small>
                      <span>${localLinks(c.text)}</span>
                    </div>
                  `;
                })
                .join("")}
              <form class="cpr-comment-form" data-comment-form="${escapeHtml(post.id)}" data-writer="${escapeHtml(activePersona.id)}">
                ${isGM ? `<button type="button" class="cn-reply-as" data-cn="voices" data-id="${escapeHtml(post.id)}" title="${change} · ${who}" aria-label="${change} · ${who}">${face(activePersona)}${icon("chevron-down")}</button>` : face(activePersona)}
                <input type="text" name="text" aria-label="${reply} · ${who}" maxlength="500" placeholder="${isGM ? who + " · " : ""}${reply}…" value="${escapeHtml(draft)}" required>
                <button type="submit" aria-label="${word(ctx, "Отправить", "Send")}">${icon("paper-plane")}</button>
              </form>
            </div>`
          : ""
      }
    </article>
  `;
}

export function renderCitiNetView(ctx) {
  if (ctx.feedTab === "me") return renderProfileView({ ...ctx, embeddedInFeed: true });
  ctx = socialContext(ctx);
  const { t, worldState, activePersona, contacts, feedTab = "all", hashtagFilter = "" } = ctx;
  const players = ctx.isGM && feedTab === "players";
  const posts = filterFeedPosts(worldState, {
    personaId: activePersona.id,
    mode: feedTab === "subscriptions" ? "subscriptions" : "all",
    hashtag: hashtagFilter,
    contacts,
  }).filter((post) => !players || ctx.contactsById.get(post.authorId)?.kind === "player");

  return `
    <div class="cpr-app-view cpr-citinet-view">
      ${feedHeader(ctx)}
      ${
        hashtagFilter
          ? `<div class="cpr-filter-banner">
              <span>${escapeHtml(hashtagFilter)}</span>
              <button type="button" data-action="clear-hashtag">${escapeHtml(t("CPR_AGENT.citinet.clearFilter", "Clear"))} <i class="fa-solid fa-xmark"></i></button>
            </div>`
          : ""
      }

      <div class="cpr-scroll-body" data-cn-scroll="feed-${escapeHtml(feedTab)}-${escapeHtml(hashtagFilter)}">
        ${hashtagFilter || ctx.singlePost ? "" : storiesRow(ctx)}
        ${
          posts.length === 0
            ? `<div class="cpr-empty-state"><i class="fa-solid fa-globe"></i><p>${escapeHtml(
                players
                  ? word(ctx, "У игроков пока нет публикаций", "No player posts yet")
                  : feedTab === "subscriptions"
                    ? t("CPR_AGENT.citinet.emptySubs", "Follow NPCs to get live alerts.")
                    : t("CPR_AGENT.citinet.emptyAll", "No posts yet."),
              )}</p></div>`
            : posts.map((post) => renderPostCard(post, ctx)).join("")
        }
      </div>
    </div>
  `;
}

export function renderProfileView(ctx) {
  ctx = socialContext(ctx);
  const {
    t,
    worldState,
    activePersona,
    contacts,
    contactsById,
    profileId,
    isGM,
    embeddedInFeed = false,
  } = ctx;
  const target = embeddedInFeed ? activePersona : contactsById.get(profileId) || activePersona;
  const posts = filterFeedPosts(worldState, {
    personaId: activePersona.id,
    mode: "all",
    authorId: target.id,
    contacts,
  });

  return `
    <div class="cpr-app-view cpr-profile-view cpr-citinet-view">
      ${
        embeddedInFeed
          ? feedHeader(ctx)
          : `
            <header class="cpr-view-header">
              <button type="button" class="cpr-icon-btn" data-nav-route="${APP_ROUTES.CITINET}" aria-label="${escapeHtml(t("CPR_AGENT.shell.back", "Back"))}">
                <i class="fa-solid fa-chevron-left" aria-hidden="true"></i>
              </button>
              <h2 class="cpr-view-title">${escapeHtml(target.handle)}</h2>
              ${
                target.id === activePersona.id
                  ? `<button type="button" class="cpr-primary-btn" data-action="open-new-post">${icon("feather-pointed")} ${word(ctx, "Пост", "Post")}</button>`
                  : isGM && target.source === "custom"
                    ? `<button type="button" class="cpr-chip-btn" data-edit-npc="${escapeHtml(target.id)}"><i class="fa-solid fa-pen"></i></button>`
                    : `<span></span>`
              }
            </header>
            ${writerBar(ctx)}
          `
      }

      ${renderPage(ctx, target, posts, renderPostCard)}
    </div>
  `;
}
