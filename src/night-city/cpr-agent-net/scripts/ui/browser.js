import { escapeHtml as e, safeMediaUrl } from "../state/utils.js";
import { icon, photo } from "./story.js";
import { marketOf } from "../state/darknet.js";
import { renderDarknet } from "./darknet.js";
import { socialProfile } from "../state/citinet.js";
import { renderCitiNetView } from "./views/citinet-view.js";
import { renderNewsView } from "./views/news-view.js";
import { renderGigsView } from "./views/gigs-view.js";
import { directory, webIndex, webPage } from "./web-sites.js";
import { renderNightFeed } from "./night-feed.js";

const start = "nc.net";
const sites = [
  ["citinet.nc", "CitiNet", "at", "Публикации и фотографии"],
  ["n54.nc", "N54", "satellite-dish", "Новости Найт-Сити"],
  ["darknet.nc", "Даркнет", "mask", "Тёмный эфир"],
  ["darknet.nc/market", "Рынок", "basket-shopping", "Чёрный рынок"],
  ["fixers.nc", "Фиксеры", "briefcase", "Заказы и контракты"],
  ["darknet.nc/orders", "Сделки", "receipt", "Личные обращения"],
];
const tab = () => ({ stack: [start], index: 0, form: null, alias: "", category: "", page: "feed" });
const dc = { feed: "darknet.nc", shop: "darknet.nc/market", orders: "darknet.nc/orders" };
const entry = (url, name, desc, img, fa) => ({ url, name, desc, img, fa });
const basic = sites.map(([path, title, fa, desc]) => entry(path, title, desc, null, fa));
const canonical = (s) =>
  String(s ?? "")
    .toLowerCase()
    .trim()
    .replace(/^(https?:\/\/|nc:\/\/)/, "")
    .replace(/\/$/, "");
const encode = (x) => encodeURIComponent(x);
const tool = (id, fa, label, arg = "", disabled = false) =>
  `<button type="button" data-web="${id}" data-url="${e(arg)}" title="${label}" aria-label="${label}" ${disabled ? "disabled" : ""}>${icon(fa)}</button>`;

function indexOfWorld(ctx) {
  const state = ctx.worldState,
    m = marketOf(state);
  return [
    ...basic,
    entry("nc.net/sites", "Все сайты", "Каталог Найт-Сити", null, "globe"),
    ...(state.news || []).map((n) =>
      entry("n54.nc/" + encode(n.id), n.headline, n.body, n.image, "newspaper"),
    ),
    ...(state.posts || []).map((p) =>
      entry(
        "citinet.nc/" + encode(p.id),
        socialProfile(state, ctx.contactsById.get(p.authorId) || {id:p.authorId}).name || "CitiNet",
        p.text,
        p.image,
        "at",
      ),
    ),
    ...(state.gigs || []).map((g) =>
      entry("fixers.nc/" + encode(g.id), g.title, g.brief, g.scene?.cover, "briefcase"),
    ),
    ...m.lots.map((l) =>
      entry(
        "darknet.nc/market/" + encode(l.id),
        l.name,
        l.group + " · " + l.body,
        l.image,
        "basket-shopping",
      ),
    ),
    ...m.posts.map((p) => entry("darknet.nc/air/" + encode(p.id), p.name, p.body, null, "mask")),
    ...webIndex(state),
  ];
}
function card(item) {
  return `<button type="button" data-web="visit" data-url="${e(item.url)}" class="nc-link">${safeMediaUrl(item.img) ? photo(item.img) : icon(item.fa || "globe")}<span><small>${e(item.url.split("/")[0])}</small><b>${e(item.name)}</b>${item.desc ? `<span>${e(item.desc)}</span>` : ""}</span></button>`;
}
function list(items) {
  return items.length ? items.map(card).join("") : '<p class="nc-empty">Ничего не найдено</p>';
}
export class CityBrowser {
  tabs = [tab()];
  active = 0;
  panel = "";
  query = "";
  history = [];
  indexItems = [];
  rememberScroll() {
    const s = this.viewport;
    this.viewport = null;
    if (!s) return;
    const offsets = (s.tab.offsets ??= new Map());
    offsets.set(s.url, s.el.scrollTop);
    if (offsets.size > 60) offsets.delete(offsets.keys().next().value);
  }
  restoreScroll(root) {
    if (this.current.form || this.panel) return;
    const el = root.querySelector(".nc-frame > :is(.web-site,.nc-launch,.web-order)");
    if (!el) return;
    this.viewport = { tab: this.current, url: this.url, el };
    el.scrollTop = this.current.offsets?.get(this.url) || 0;
    if (this.current.offer) {
      const item = [...el.querySelectorAll("[data-offer]")].find(
        (node) => node.dataset.offer === this.current.offer,
      );
      item?.scrollIntoView({ block: "center" });
      item?.classList.add("web-selected");
      this.current.offer = "";
    }
    const active = el.querySelector(".web-on");
    if (active) active.parentElement.scrollLeft = active.offsetLeft - active.parentElement.offsetLeft - 30;
  }
  get current() {
    return this.tabs[this.active];
  }
  get url() {
    return this.current.stack[this.current.index];
  }
  get key() {
    return ["cpr-agent-net", "web", game.world?.id, game.user.id, game.user.character?.id].join(".");
  }
  get saved() {
    try {
      const items = JSON.parse(localStorage.getItem(this.key) || "[]");
      return Array.isArray(items) ? items.filter((u) => typeof u === "string") : [];
    } catch {
      return [];
    }
  }
  visit(url) {
    const t = this.current;
    if (this.url !== url) {
      t.stack = [...t.stack.slice(0, t.index + 1), url].slice(-60);
      t.index = t.stack.length - 1;
    }
    if (url !== start) this.history = [url, ...this.history.filter((u) => u !== url)].slice(0, 40);
    this.sync();
  }
  sync() {
    const t = this.current;
    t.form = null;
    t.category = "";
    t.stall = "";
    delete t.listPosition;
    t.band = "";
    t.search = false;
    t.term = "";
    t.page = this.url.startsWith(dc.shop) ? "shop" : this.url === dc.orders ? "orders" : "feed";
    this.panel = "";
    this.query = "";
  }
  goBack() {
    if (this.panel) {
      this.panel = "";
      return true;
    }
    if (this.current.form) {
      this.current.form = null;
      return true;
    }
    if (!this.current.index) return false;
    this.current.index--;
    this.sync();
    return true;
  }
  results(q) {
    const value = canonical(q);
    if (!value) return list(this.indexItems.slice(0, 6));
    return list(
      this.indexItems
        .filter((i) => [i.url, i.name, i.desc, i.keywords].some((s) => s?.toLowerCase().includes(value)))
        .slice(0, 40),
    );
  }
  dialog() {
    const find = (url) =>
      this.indexItems.find((i) => i.url === url) || {
        url,
        name: url === start ? "Новая вкладка" : "Страница недоступна",
      };
    const section = { address: "Поиск по сети", tabs: "Вкладки", bookmarks: "Закладки", history: "История" }[
      this.panel
    ];
    return `<section class="nc-page nc-dialog">
 <header>${section}${tool("dismiss", "xmark", "Закрыть")}</header>
 ${
   this.panel === "address"
     ? `<form data-nc-form><input type="search" name="ncQuery" autocomplete="off" placeholder="Например, киберглаз или n54.nc" value="${e(this.query)}" aria-label="Поиск по городу">${tool("submit", "arrow-right", "Перейти")}</form>
 <div data-nc-results>${this.results(this.query)}</div>`
     : this.panel === "tabs"
       ? `<button class="nc-new" type="button" data-web="plus">${icon("plus")} Открыть вкладку</button>
 ${this.tabs
   .map((t, i) => {
     const page = find(t.stack[t.index]);
     return `<div class="nc-line ${i === this.active ? "nc-active" : ""}"><button type="button" data-web="select" data-url="${i}">${icon(page.fa || "globe")}${e(page.name)}</button>${tool("remove", "xmark", "Закрыть вкладку", i)}</div>`;
   })
   .join("")}`
       : this.panel === "history"
         ? `${this.history.length ? '<button class="nc-new" type="button" data-web="clear">Очистить историю</button>' + list(this.history.map(find)) : '<p class="nc-empty">Пока нет посещённых страниц</p>'}`
         : this.saved.length
           ? this.saved
               .map(
                 (u) =>
                   `<div class="nc-line">${card(find(u))}${tool("forget", "trash", "Удалить закладку", u)}</div>`,
               )
               .join("")
           : '<p class="nc-empty">Открой сайт и нажми звёздочку рядом с адресом.</p>'
 }
 </section>`;
  }
  content(ctx) {
    if (this.panel) return this.dialog();
    const path = this.url;
    if (path === start) return renderNightFeed(ctx, this.current, basic);
    if (path === "nc.net/sites")
      return `<section class="nc-page nc-launch nn-directory">${directory(ctx, this.current)}</section>`;
    if (!this.indexItems.some((i) => i.url === path))
      return '<div class="nc-page"><p class="nc-empty">Публикация больше недоступна</p></div>';
    const site = webPage(ctx, path, this.current);
    if (site) return site;
    const [host, key, last] = path.split("/");
    const state = { ...ctx.worldState };
    const only = (list, id) => (id ? list.filter((i) => encode(i.id) === id) : list);
    switch (host) {
      case "n54.nc":
        state.news = only(state.news, key);
        return renderNewsView({ ...ctx, worldState: state });
      case "citinet.nc":
        state.posts = only(state.posts, key);
        return renderCitiNetView({
          ...ctx,
          worldState: state,
          singlePost: Boolean(key),
          feedTab: key ? "all" : ctx.feedTab,
          hashtagFilter: key ? "" : ctx.hashtagFilter,
        });
      case "fixers.nc":
        state.gigs = only(state.gigs, key);
        return renderGigsView({ ...ctx, worldState: state });
      case "darknet.nc": {
        const m = marketOf(state);
        state.darknet = {
          ...m,
          lots: key === "market" && last ? only(m.lots, last) : m.lots,
          posts: key === "air" ? only(m.posts, last) : m.posts,
        };
        return renderDarknet({ ...ctx, worldState: state }, this.current);
      }
    }
  }
  render(ctx) {
    this.indexItems = indexOfWorld(ctx);
    const t = this.current,
      url = this.url;
    const saved = this.saved.includes(url);
    return `<div class="nc-browser">
 <div class="nc-address">${tool("home", "house", "На стартовую")}
 <button type="button" data-web="address">${icon("lock")}<span>${e(url)}</span></button>
 ${tool("star", "star", saved ? "Снять закладку" : "В закладки", saved ? "saved" : "")}${tool("refresh", "rotate-right", "Обновить")}</div>
 <div class="nc-frame">${this.content(ctx)}</div>
 <nav class="nc-controls">${tool("prev", "chevron-left", "Назад", "", !this.panel && !t.index && !t.form)}${tool("next", "chevron-right", "Вперёд", "", t.index >= t.stack.length - 1)}
 ${tool("share", "arrow-up-from-bracket", "Поделиться в чате", "", !!this.panel || !!t.form || url === "nc.net/orders" || url === "darknet.nc/orders")}${tool("bookmarks", "book-open", "Закладки")}${tool("history", "clock-rotate-left", "История")}
 <button type="button" data-web="tabs" aria-label="Вкладки"><span>${this.tabs.length}</span></button></nav>
 </div>`;
  }
  submit(form) {
    const q = canonical(form.elements.namedItem("ncQuery").value);
    if (q === start) return this.visit(start);
    const direct = this.indexItems.find((i) => canonical(i.url) === q || canonical(i.name) === q);
    if (direct) return this.visit(direct.url);
    const links = form.parentElement.querySelectorAll("[data-web=visit]");
    if (links.length === 1) return this.visit(links[0].dataset.url);
    this.query = q;
  }
  handle(btn, phone) {
    const { web: id, url } = btn.dataset;
    const t = this.current;
    switch (id) {
      case "stream":
        t.stream = url;
        t.slide = 0;
        btn.closest(".nn-home").scrollTop = 0;
        break;
      case "slide":
        t.slide = Number(url);
        break;
      case "share":
        phone.modal = { type: "share-post", site: this.url };
        break;
      case "home":
        if (this.url === start && this.viewport) this.viewport.el.scrollTop = 0;
        t.offsets?.delete(start);
        this.visit(start);
        break;
      case "visit":
        this.visit(url);
        t.offer = btn.dataset.product || "";
        break;
      case "prev":
        this.goBack();
        break;
      case "next":
        if (t.index < t.stack.length - 1) t.index++;
        this.sync();
        break;
      case "plus":
        if (this.tabs.length >= 12) {
          ui.notifications.warn("Сначала закрой одну из 12 вкладок.");
          return;
        }
        this.tabs.push(tab());
        this.active = this.tabs.length - 1;
        this.panel = "";
        break;
      case "select":
        this.active = Number(url);
        this.panel = "";
        break;
      case "remove": {
        const n = Number(url);
        this.tabs.splice(n, 1);
        if (!this.tabs.length) this.tabs.push(tab());
        if (n < this.active || this.active >= this.tabs.length) this.active--;
        this.active = Math.max(this.active, 0);
        break;
      }
      case "star":
      case "forget": {
        const target = id === "star" ? this.url : url;
        const next = this.saved.filter((u) => u !== target);
        if (id === "star" && !this.saved.includes(target)) next.unshift(target);
        try {
          localStorage.setItem(this.key, JSON.stringify(next.slice(0, 80)));
        } catch {
          ui.notifications.warn("Не удалось сохранить закладки.");
        }
        break;
      }
      case "address":
        this.query = this.url === start ? "" : this.url;
        this.panel = "address";
        break;
      case "submit":
        this.submit(btn.form);
        break;
      case "dismiss":
      case "refresh":
        this.panel = "";
        break;
      case "clear":
        this.history = [];
        break;
      default:
        this.panel = this.panel === id ? "" : id;
    }
    phone.render();
    if (this.panel === "address") {
      const input = phone.rootEl.querySelector("[name=ncQuery]");
      input?.focus();
      input?.select();
    }
  }
}
