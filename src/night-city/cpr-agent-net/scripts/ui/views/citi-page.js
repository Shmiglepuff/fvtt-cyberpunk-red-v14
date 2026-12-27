import { NIGHT_CITY_DISTRICTS } from "../../data/constants.js";
import { accents, socialProfile, pinsFirst, profileGallery, isCitiNpc } from "../../state/citinet.js";
import { buildFallbackUserPersona } from "../../state/contacts-store.js";
import { getSubscribedIds, getFollowerCount, isSubscribed } from "../../state/social-store.js";
import { escapeHtml as e, safeMediaUrl, formatRelativeTime } from "../../state/utils.js";

export const icon = (key) => `<i class="fa-solid fa-${key}" aria-hidden="true"></i>`;
export const word = (ctx, ru, en) => (ctx.lang === "ru" ? ru : en);
function counted(ctx, n, one, few, many, en) {
  if (ctx.lang !== "ru") return en === "following" || n !== 1 ? en : en.slice(0, -1);
  const units = n % 10;
  if (n % 100 >= 11 && n % 100 <= 14) return many;
  return units === 1 ? one : units >= 2 && units <= 4 ? few : many;
}
export const image = (url, cls = "") =>
  safeMediaUrl(url) ? `<img class="${cls}" src="${e(safeMediaUrl(url))}" alt="" loading="lazy">` : "";
export const face = (c) => image(c.avatar, "cn-face") || `<span class="cn-face">${icon("user")}</span>`;
export const button = (op, fa, label, id = "", extra = "") =>
  `<button type="button" class="cn-btn" data-cn="${op}" data-id="${e(id)}" ${extra}>${icon(fa)}${e(label)}</button>`;

export function socialContext(ctx) {
  const { worldState, activePersona } = ctx;
  const roster = new Map(ctx.contactsById);
  roster.set(activePersona.id, activePersona);
  for (const u of globalThis.game?.users?.contents ?? []) {
    if (
      worldState.citiPages?.some((p) => p.id === "user-" + u.id) ||
      worldState.posts?.some((p) => p.authorId === "user-" + u.id)
    ) {
      const c = buildFallbackUserPersona(u);
      roster.set(c.id, c);
    }
  }
  const now = Date.now();
  const contacts = [...roster.values()].map((c) => ({
    ...socialProfile(worldState, c, now),
    contactName: c.name,
    contactAvatar: c.avatar,
  }));
  const contactsById = new Map(contacts.map((c) => [c.id, c]));
  const agentPersona = contactsById.get(activePersona.id);
  const writer = ctx.isGM && contactsById.get(ctx.citiWriterId);
  return {
    ...ctx,
    contacts,
    contactsById,
    agentPersona: activePersona,
    activePersona: isCitiNpc(writer) ? writer : agentPersona,
  };
}

export function agentLine(ctx, targetId) {
  if (!ctx.isGM || ctx.activePersona.id === ctx.agentPersona.id || targetId === ctx.agentPersona.id)
    return "";
  const callsOnly = canCitiDm(ctx, ctx.contactsById.get(targetId));
  return `<small class="cn-outside">${icon("mobile-screen-button")} ${callsOnly ? word(ctx, "Звонки", "Calls") : word(ctx, "Связь через Агент", "Contact via Agent")} · ${e(ctx.agentPersona.name)}</small>`;
}

export function canCitiDm({ isGM, activePersona }, peer) {
  if (!peer || activePersona.id === peer.id) return false;
  return isGM
    ? isCitiNpc(activePersona) && peer.kind === "player"
    : activePersona.kind === "player" && isCitiNpc(peer);
}

export function privateButton(ctx, peer, label = "") {
  if (!canCitiDm(ctx, peer)) return "";
  const title = word(ctx, "Написать", "Message") + " · " + ctx.activePersona.name + " → " + peer.name;
  return `<button type="button" class="cn-private" data-cn="private" data-id="${e(peer.id)}" data-from="${e(ctx.activePersona.id)}" title="${e(title)}" aria-label="${e(title)}">${icon("envelope")}${e(label)}</button>`;
}

export function writerBar(ctx) {
  if (!ctx.isGM) return "";
  const me = ctx.activePersona;
  return `<button type="button" class="cn-writer" data-cn="voices" data-writer="${e(me.id)}" aria-label="${word(ctx, "Сменить автора", "Change author")} · ${e(me.name)}">
    ${face(me)}<small>${word(ctx, "От лица", "Acting as")}</small><b>${e(me.name)}</b>
    <span>${word(ctx, "Сменить", "Switch")} ${icon("chevron-down")}</span>
  </button>`;
}

export function feedHeader(ctx) {
  const { t, feedTab = "all", isGM } = ctx;
  const tabs = [
    ["subscriptions", t("CPR_AGENT.citinet.tabSubs", "Following")],
    ["all", t("CPR_AGENT.citinet.tabAll", "Citywide")],
  ];
  if (isGM) tabs.push(["players", word(ctx, "Игроки", "Players")]);
  tabs.push(["me", t("CPR_AGENT.citinet.tabMe", "Profile")]);
  const search = word(ctx, "Поиск людей", "Find people");
  return `<header class="cpr-view-header">
    <h2 class="cpr-view-title">CitiNet</h2>
    <button type="button" class="cn-find-btn" data-cn="people" title="${search}" aria-label="${search}">${icon("magnifying-glass")}</button>
    <button type="button" class="cpr-primary-btn" data-action="open-new-post">${icon("plus")} ${word(ctx, "Пост", "Post")}</button>
  </header>
  ${writerBar(ctx)}
  <div class="cpr-tablist" role="tablist" aria-label="CitiNet">
    ${tabs.map(([id, label]) => `<button type="button" role="tab" class="cpr-tab" aria-selected="${feedTab === id}" data-feed-tab="${id}">${e(label)}</button>`).join("")}
  </div>`;
}

export function storiesRow(ctx) {
  const { activePersona: me, contacts, worldState, feedTab } = ctx;
  const subs = new Set(getSubscribedIds(worldState, me.id, contacts));
  const users = contacts
    .filter(
      (c) =>
        c.stories.length &&
        (feedTab === "players"
          ? c.kind === "player"
          : c.id === me.id || feedTab !== "subscriptions" || subs.has(c.id)),
    )
    .sort(
      (a, b) =>
        Number(b.id === me.id) - Number(a.id === me.id) ||
        b.stories.at(-1).timestamp - a.stories.at(-1).timestamp,
    );
  if (feedTab === "players" && !users.length) return "";
  return `<div class="cn-strip ${users.length ? "" : "cn-lone"}" data-cn-scroll="strip-${e(feedTab)}">
    ${
      me.stories.length || feedTab === "players"
        ? ""
        : `<button type="button" data-cn="story">
      <span class="cn-orbit cn-add">${face(me)}${icon("plus")}</span>
      <span>${users.length ? word(ctx, "Создать", "Create") : word(ctx, "Добавить историю", "Add a story")}${users.length ? "" : `<small>${word(ctx, "Фото или текст на 24 часа", "Photo or text for 24 hours")}</small>`}</span>
    </button>`
    }
    ${users
      .map(
        (
          c,
        ) => `<div class="cn-cell"><button type="button" data-cn="watch" data-owner="${e(c.id)}" data-cn-until="${c.stories[0].expiresAt}" title="${e(c.name)}">
      <span class="cn-orbit" style="--ink:${accents[c.accent]}">${face(c)}</span>
      <span>${c.id === me.id ? word(ctx, "Моя", "Yours") : e(c.name.split(" ")[0])}</span></button>
      ${c.id === me.id ? `<button type="button" class="cn-more" data-cn="story" aria-label="${word(ctx, "Добавить историю", "Add a story")}">${icon("plus")}</button>` : ""}</div>`,
      )
      .join("")}
  </div>`;
}

function hero(ctx, c, count) {
  const { worldState, activePersona: me, contacts, isGM } = ctx;
  const t = (ru, en) => word(ctx, ru, en);
  const own = c.id === me.id,
    id = e(c.id);
  const following = isSubscribed(worldState, me.id, c.id, contacts);
  const subs = getSubscribedIds(worldState, c.id, contacts);
  const followers = getFollowerCount(worldState, c, contacts);
  const district = NIGHT_CITY_DISTRICTS.find((d) => d.id === c.district);
  const stories = c.stories.length;
  const avatar = stories
    ? `data-cn="watch" data-owner="${id}" data-cn-until="${c.stories[0].expiresAt}"`
    : safeMediaUrl(c.avatar)
      ? `data-lightbox-img="${e(safeMediaUrl(c.avatar))}"`
      : "disabled";
  return `<section class="cn-hero">
    <div class="cn-cover">${image(c.cover)}</div>
    <div class="cn-stats">
      <button type="button" class="cn-orbit cn-portrait ${stories ? "" : "cn-idle"}" ${avatar} aria-label="${stories ? t("Открыть историю", "Open story") : e(c.name)}">${face(c)}</button>
      <button type="button" data-cn="tab" data-id="posts"><b>${count}</b>${counted(ctx, count, "пост", "поста", "постов", "posts")}</button>
      <button type="button" data-cn="followers" data-owner="${id}"><b>${followers.toLocaleString(ctx.lang === "ru" ? "ru-RU" : "en-US")}</b>${counted(ctx, followers, "подписчик", "подписчика", "подписчиков", "followers")}</button>
      <button type="button" data-cn="following" data-owner="${id}"><b>${subs.length}</b>${counted(ctx, subs.length, "подписка", "подписки", "подписок", "following")}</button>
    </div>
    <h3>${e(c.name)} ${c.verified ? '<i class="fa-solid fa-circle-check cpr-verified"></i>' : ""}</h3>
    <div class="cn-handle">${e(c.handle)}${c.role ? " · " + e(c.role) : ""}</div>
    ${c.statusText ? `<div class="cn-status">${icon("wave-square")} ${e(c.statusText)}</div>` : ""}
    ${c.bio ? `<p>${e(c.bio)}</p>` : ""}
    <div class="cn-place"><span>${icon("location-dot")} ${e(district?.[ctx.lang === "ru" ? "ru" : "en"] || "Night City")}</span>
      ${c.faction ? `<span>${icon("users")} ${e(c.faction)}</span>` : ""}</div>
    <div class="cn-actions">
      ${
        own
          ? button("profile", "pen", t("Изменить профиль", "Edit profile")) +
            button("story", "circle-plus", t("История", "Story"))
          : `<button type="button" data-toggle-sub="${id}">${icon(following ? "bell" : "plus")}${following ? t("Вы подписаны", "Following") : t("Подписаться", "Follow")}</button>
       ${privateButton(ctx, c, t("Написать", "Message")) || (c.id !== ctx.agentPersona.id ? `<button type="button" data-start-dm="${id}">${icon("comment-dots")}${t("Написать", "Message")}</button>` : "")}
       ${c.id !== ctx.agentPersona.id ? `<button type="button" data-call-target="${id}" aria-label="${t("Позвонить", "Call")}">${icon("phone")}</button>` : ""}`
      }
      ${isGM && !own && isCitiNpc(c) ? button("select-writer", "masks-theater", t("Вести страницу", "Manage page"), c.id) : ""}
      ${c.mapPinId ? `<button type="button" data-focus-pin="${e(c.mapPinId)}" aria-label="${t("На карте", "Map")}">${icon("map-location-dot")}</button>` : ""}
    </div>
    ${own ? "" : agentLine(ctx, c.id)}
  </section>`;
}

export function renderPage(ctx, target, posts, renderPost) {
  const t = (ru, en) => word(ctx, ru, en);
  const own = target.id === ctx.activePersona.id;
  const tab = ctx.citiTab || "posts",
    id = e(target.id);
  const gallery = profileGallery(target, posts);
  const stories = target.stories;
  const tabs = [
    ["posts", "align-left", t("Посты", "Posts")],
    ["photos", "image", t("Фото", "Photos"), gallery.length],
    ["stories", "circle-play", t("Истории", "Stories"), stories.length],
  ];
  let html = "";
  if (tab === "posts") {
    html =
      posts
        .sort(pinsFirst)
        .map((p) => renderPost(p, { ...ctx, profilePage: true }))
        .join("") ||
      `<div class="cn-empty">${t("Пока нет публикаций", "No posts yet")}${own ? button("post", "feather-pointed", t("Первый пост", "First post")) : ""}</div>`;
  } else if (tab === "photos") {
    html = `<div class="cn-grid">
      ${own ? button("photo", "camera", t("Добавить", "Add")) : ""}
      ${gallery.map((p) => `<button type="button" data-cn="inspect" data-owner="${id}" data-id="${e(p.id)}" aria-label="${e(p.text || t("Фото", "Photo"))}">${image(p.image)}${p.post ? icon("align-left") : ""}</button>`).join("")}
      </div>`;
  } else {
    html = `<div class="cn-grid cn-vertical">
      ${own ? button("story", "plus", t("На 24 часа", "For 24 hours")) : ""}
      ${stories
        .map(
          (
            p,
          ) => `<button type="button" data-cn="watch" data-owner="${id}" data-id="${e(p.id)}" data-cn-until="${p.expiresAt}">
        ${image(p.image)}<span>${e(p.text)}</span><small>${e(formatRelativeTime(p.timestamp, Date.now(), ctx.lang))}</small></button>`,
        )
        .join("")}
      </div>`;
  }
  return `<div class="cpr-scroll-body cn-page" style="--ink:${accents[target.accent]}" data-cn-scroll="${id}-${tab}">
    ${hero(ctx, target, posts.length)}
    <div class="cn-tabs" role="tablist">${tabs.map(([key, fa, title, n]) => `<button type="button" data-cn="tab" data-id="${key}" role="tab" aria-selected="${tab === key}">${icon(fa)}${title}${n ? ` <small>${n}</small>` : ""}</button>`).join("")}</div>
    <div class="cpr-profile-feed">${html}${!own && ((tab === "stories" && !stories.length) || (tab === "photos" && !gallery.length)) ? `<p class="cn-empty">${tab === "stories" ? t("Нет активных историй", "No active stories") : t("Пока нет фото", "No photos yet")}</p>` : ""}</div>
    </div>`;
}
