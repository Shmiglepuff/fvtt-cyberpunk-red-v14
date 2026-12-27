import { escapeHtml as e, formatRelativeTime, getNightCityClock, safeMediaUrl } from "../../state/utils.js";
import { liveGig } from "../../state/scene.js";
import { marketOf, inbox } from "../../state/darknet.js";
import { icon, photo } from "../story.js";
import { symbols as glyph } from "./agent-icons.js";

const catalog = {
  bookmarks: ["Закладки", "Bookmarks", "bookmark"],
  citinet: ["CitiNet", "CitiNet"],
  news: ["Новости", "News"],
  darknet: ["Даркнет", "Darknet"],
  shop: ["Рынок", "Market", "basket-shopping"],
  gigs: ["Заказы", "Gigs", "briefcase"],
  map: ["Карта", "Map", "map-location-dot", "open-night-city-map"],
  scanner: ["Сканер", "Scanner", "satellite-dish"],
  wallet: ["Кошелёк", "Wallet"],
  gallery: ["Галерея", "Gallery", "images"],
  notifications: ["События", "Alerts", "bell"],
  settings: ["Настройки", "Settings", "gear", "open-settings-modal"],
  profile: ["Профиль", "Profile", "user", "open-self-profile"],
  netwatch: ["Пульт ГМ", "GM", "tower-broadcast", "open-netwatch"],
  calls: ["Звонки", "Calls", "phone", "open-holocall-modal"],
  chats: ["Мессенджер", "Messenger", "comment-dots"],
  browser: ["Браузер", "Browser"],
  contacts: ["Контакты", "Contacts", "address-book"],
  story: ["Сцена", "Scene", "clapperboard"],
  "gm-deck": ["Инструменты", "Tools", "sliders"],
  "chat-thread": ["Переписка", "Thread", "comments"],
};
const nav = (route, params = {}) =>
  `data-nav-route="${route}" data-nav-params="${e(JSON.stringify(params))}"`;
export function appTile(id, ctx, link = "", count = 0, current = false) {
  const [ru, en, fa, action] = catalog[id] || catalog.browser;
  const label = ctx.lang === "ru" ? ru : en;
  const target =
    link ||
    (id === "shop"
      ? nav("darknet", { page: "shop" })
      : id === "darknet"
        ? nav("darknet", { page: "feed" })
        : action
          ? `data-action="${action}"`
          : nav(id));
  return `<button type="button" class="os-tile ${current ? "is-current" : ""} ${id === "darknet" ? "dn-launch" : ""}" data-app="${id}" ${target} aria-label="${label}" title="${label}">
  <span class="os-glyph">${glyph[id] || icon(fa)}${count ? `<em>${Math.min(count, 99)}</em>` : ""}</span><span class="os-label">${label}</span></button>`;
}

function widget(ctx) {
  const { worldState: s, lang, contactsById } = ctx;
  const gig = liveGig(s);
  const slides = [
    ...(gig
      ? [
          {
            title: gig.title,
            tag: "Заказ   /   " + gig.rewardEb.toLocaleString("ru-RU") + " €$",
            route: "story",
          },
        ]
      : []),
    ...(s.news ?? []).slice(0, 3).map((n) => ({
      title: n.headline,
      tag: "N54 NEWS",
      route: "news",
      params: { newsId: n.id },
      at: n.timestamp,
    })),
    ...(s.posts ?? []).slice(0, 3).map((p) => ({
      title: p.text,
      tag: "CitiNet  /  " + (contactsById.get(p.authorId)?.name || ""),
      route: "citinet",
      params: { postId: p.id },
      at: p.timestamp,
    })),
  ];
  if (!slides.length) return "";
  const i = ((ctx.homeSlideIndex % slides.length) + slides.length) % slides.length;
  const v = slides[i];
  return `<div class="os-widget"><button type="button" ${nav(v.route, v.params)} class="os-feature ${v.route === "story" ? "nw-mini" : ""}">
 <span><small>${e(v.tag)} ${v.at ? " · " + e(formatRelativeTime(v.at, Date.now(), lang)) : ""}</small><strong>${e(v.title)}</strong></span></button>
 ${slides.length > 1 ? `<div><button type="button" data-action="home-slide-prev" aria-label="Назад">${icon("chevron-left")}</button><button type="button" data-action="home-slide-next" aria-label="Вперёд">${icon("chevron-right")}</button></div>` : ""}</div>`;
}
const layoutKey = () => `cpr-agent-net.home.${game.world?.id || ""}.${game.user.id}`;
function listLayout() {
  try {
    return localStorage.getItem(layoutKey()) === "list";
  } catch {
    return false;
  }
}

export function toggleHomeLayout(phone, button) {
  phone.homeList = !button.closest(".os-home").classList.contains("ag-list");
  try {
    localStorage.setItem(layoutKey(), phone.homeList ? "list" : "grid");
  } catch {
    // The selection still works for the open phone without browser storage.
  }
  phone.render();
  phone.rootEl.querySelector("[data-home-layout]")?.focus({ preventScroll: true });
}

export function renderHomeView(ctx) {
  const { lang, activePersona: me, unreadSummary: u, worldState: s, isGM } = ctx;
  const clock = getNightCityClock(ctx.inWorldYear, lang);
  const pending = inbox(marketOf(s)).filter((r) => !r.status).length;
  const counts = {
    notifications: u.unreadNotifications,
    chats: u.unreadChats,
    darknet: pending,
    gigs: s.gigs?.filter((g) => g.status === "open" || g.status === "active").length || 0,
  };
  const tile = (id) => appTile(id, ctx, "", counts[id]);
  const ru = lang === "ru";
  const list = ctx.homeList ?? listLayout();
  const sections = [
    [ru ? "Сеть" : "Network", ["chats", "citinet", "news", "gallery"]],
    [ru ? "Дела" : "Business", ["gigs", "wallet", "darknet", "shop"]],
    [ru ? "Инструменты" : "Tools", ["map", "scanner", isGM ? "netwatch" : "bookmarks", "settings"]],
  ];
  const apps = sections.flatMap(([, ids]) => ids);
  const active = apps.includes(ctx.selectedApp) ? ctx.selectedApp : apps[0];
  const entry = (id) =>
    appTile(id, ctx, id === "bookmarks" ? 'data-os="bookmarks"' : "", counts[id], id === active);
  const layoutLabel = list ? (ru ? "В две колонки" : "Two columns") : ru ? "Показать списком" : "List view";
  const grid = sections
    .map(
      ([title, ids]) => `<div class="ag-group" role="group" aria-label="${title}">
    <div class="ag-group-title" aria-hidden="true">${title}</div>
    <div class="os-grid">${ids.map(entry).join("")}</div></div>`,
    )
    .join("");
  return `<section class="os-home ${list ? "ag-list" : "ag-columns"}">
 <div class="ag-title">${glyph.phone}<div><strong>${ru ? "Телефон" : "Phone"}</strong><time data-os-time>${clock.time}</time></div>
 <button type="button" data-home-layout aria-label="${layoutLabel}" title="${layoutLabel}"><svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="${list ? "M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z" : "M2 5h3m3 0h14M2 12h3m3 0h14M2 19h3m3 0h14"}"/></svg></button></div>
 <div class="ag-profile"><button type="button" class="os-owner" data-app="profile" title="${isGM ? "Сменить лицо" : "Профиль"}" data-action="${isGM ? "open-persona-picker" : "open-self-profile"}">${glyph.contacts}<b>${e(me.name)}</b>${icon("chevron-down")}</button><span>${isGM ? (ru ? "Ведущий" : "GM") : ctx.hideBalance ? "•••• €$" : Number(me.eurobucks || 0).toLocaleString("ru-RU") + " €$"}</span></div>
 <div class="ag-menu">
  ${
    list
      ? `<div class="ag-projection" aria-hidden="true"><div class="ag-deck"><i></i><i></i><div data-ag-projection>${glyph[active]}</div></div><small><b data-ag-index>${String(apps.indexOf(active) + 1).padStart(2, "0")}</b> / ${apps.length}</small></div>
  <div class="os-grid">${apps.map(entry).join("")}</div>`
      : grid
  }
 </div>
 <button type="button" class="os-search" data-os="search">${icon("magnifying-glass")}${ru ? "Поиск в сети Найт-Сити" : "Search Night City"}${glyph.browser}</button>
 ${widget(ctx)}
 <nav class="os-dock">${["calls", "contacts", "browser", "notifications"].map(tile).join("")}</nav>
 </section>`;
}

// This is view state only. Don't update a Foundry document on pointer movement.
export function previewApp(event, phone) {
  const button = event.target.closest(".os-home .os-grid .os-tile");
  if (!button) return;
  const root = button.closest(".os-home");
  if (event.type === "keydown") {
    const cols = root.classList.contains("ag-columns") ? 2 : 1;
    const steps = { ArrowUp: -cols, ArrowDown: cols, ArrowLeft: -1, ArrowRight: 1 };
    if (!Object.hasOwn(steps, event.key) && !["Home", "End"].includes(event.key)) return;
    event.preventDefault();
    event.stopPropagation();
    const keys = Array.from(root.querySelectorAll(".os-grid .os-tile"));
    const next =
      event.key === "Home"
        ? 0
        : event.key === "End"
          ? keys.length - 1
          : (keys.indexOf(button) + steps[event.key] + keys.length) % keys.length;
    keys[next].focus();
    return;
  }
  if (button.classList.contains("is-current")) return;
  root.querySelector(".os-grid .is-current")?.classList.remove("is-current");
  button.classList.add("is-current");
  phone.selectedApp = button.dataset.app;
  if (!root.classList.contains("ag-list")) return;
  root.querySelector("[data-ag-projection]").innerHTML = glyph[button.dataset.app] || "";
  root.querySelector("[data-ag-index]").textContent = String(
    [...button.parentElement.children].indexOf(button) + 1,
  ).padStart(2, "0");
}

export function renderAlbum(ctx) {
  const { worldState: s, activePersona: me } = ctx;
  const sources = [
    [me.avatar, me.name],
    [me.callAvatar, me.name],
    ...(s.posts || []).map((p) => [p.image, ctx.contactsById.get(p.authorId)?.name || "CitiNet"]),
    ...(s.news || []).map((n) => [n.image, n.headline]),
    ...(s.gigs || []).map((g) => [g.scene?.cover, g.title]),
  ];
  const seen = new Set(),
    images = sources.filter(([url]) => safeMediaUrl(url) && !seen.has(url) && seen.add(url));
  return `<section class="cpr-app-view os-album"><header class="cpr-view-header"><h2 class="cpr-view-title">${ctx.lang === "ru" ? "Галерея" : "Gallery"}</h2><button type="button" class="cpr-chip-btn" data-action="open-self-profile">${icon("portrait")} ${e(me.name)}</button></header>
 <div class="cpr-scroll-body"><small>${images.length}　/　CitiNet · N54 · ${ctx.lang === "ru" ? "Мои фото" : "My photos"}</small><div>
 ${images.map(([url, name]) => `<button type="button" data-lightbox-img="${e(url)}" title="${e(name)}">${photo(url)}<span>${e(name)}</span></button>`).join("")}
 </div></div></section>`;
}

export function statusBar(ctx, isHome) {
  const clock = getNightCityClock(ctx.inWorldYear, ctx.lang);
  return `<header class="cpr-phone-statusbar os-status" data-phone-drag-handle>
 <button type="button" data-os="quick">${isHome ? "<b>NC CELL</b>" : `<b data-os-time>${clock.time}</b>`}${ctx.dndMode ? icon("moon") : ""}${ctx.unreadSummary.total ? icon("bell") : ""}</button>
 <button type="button" data-os="quick" aria-label="Быстрые настройки">${icon(ctx.jammed ? "ban" : "signal")}${icon("wifi")}${icon("battery-three-quarters")}</button>
 <button type="button" data-action="close-phone" aria-label="Закрыть">${icon("xmark")}</button></header>`;
}
export function switcher(phone, ctx) {
  const quick = phone.osPanel === "quick";
  const list = [
    ...new Set(
      [
        phone.route,
        ...phone.history.map((o) => o.route).reverse(),
        "chats",
        "browser",
        "scanner",
        "darknet",
        "gigs",
        "citinet",
        "notifications",
      ].filter((x) => catalog[x]),
    ),
  ].slice(0, 12);
  const action = (a, i, label, lit) =>
    `<button type="button" data-action="${a}" class="${lit ? "lit" : ""}">${icon(i)}${label}</button>`;
  return `<aside class="os-swipe"><header>${quick ? "Пункт управления" : "Недавние приложения"}<button type="button" data-os="dismiss">${icon("xmark")}</button></header>
 ${
   quick
     ? `<div class="os-toggles">${action("toggle-dnd", "moon", "Не беспокоить", ctx.dndMode)}${action("toggle-sound", "volume-high", "Звук", ctx.soundsEnabled)}${action("toggle-dock-side", "right-left", "Сменить сторону")}${action("open-settings-modal", "gear", "Настройки")}</div>
 <button class="os-account" type="button" data-action="${ctx.isGM ? "open-persona-picker" : "open-self-profile"}">${photo(ctx.activePersona.avatar)}${e(ctx.activePersona.name)} ${icon("chevron-right")}</button>
 <button class="os-account" type="button" data-nav-route="notifications">${icon("bell")}Уведомления · ${ctx.unreadSummary.unreadNotifications}</button>
 ${ctx.notifications
   .slice(0, 4)
   .map(
     (n) =>
       `<button class="os-alert" type="button" ${nav(e(n.route), n.routeParams)}><b>${e(n.title)}</b><span>${e(n.body)}</span></button>`,
   )
   .join("")}`
     : `<div class="os-grid">${list.map((k) => appTile(k, ctx, `data-os="resume" data-id="${k}"`)).join("")}</div>`
 }</aside>`;
}
