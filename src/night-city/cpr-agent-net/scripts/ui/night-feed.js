import { escapeHtml as e, formatRelativeTime, formatShortTime } from "../state/utils.js";
import { sitesOf, storefront, pageUrl } from "../state/nightnet.js";
import { cash, inbox } from "../state/darknet.js";
import { icon } from "./story.js";
import { art, insignia, nightLogo, skinOf } from "./nightnet-art.js";
import { districtName } from "../state/districts.js";

const tabs = { mix: "Для тебя", news: "Новости", shop: "Магазины", events: "События" };
const link = (url, html, cls = "", id = "") =>
  `<button type="button" class="${cls}" data-web="visit" ${id ? `data-product="${e(id)}"` : ""} data-url="${e(url)}">${html}</button>`;
const badge = (s) => `<span class="nn-badge" data-skin="${skinOf(s)}">${insignia(s)}</span>`;
const siteStory = (s, p = s.pages[0]) => ({
  site: s,
  source: s.name,
  theme: skinOf(s),
  image: s.cover,
  url: pageUrl(s, p),
  title: p.title || s.name,
  at: s.publishedAt,
});
const latest = (a, b) => (b.at || 0) - (a.at || 0);
function stories(ctx, sites, stream) {
  const w = ctx.worldState;
  const news = (w.news || [])
    .map((n) => ({
      url: "n54.nc/" + encodeURIComponent(n.id),
      title: n.headline,
      source: n.channelId === "n54" ? "N54" : n.authorLabel || "N54",
      at: n.timestamp,
      fa: "newspaper",
      zone: districtName(n.district),
      image: n.id === "news-seed-1" && n.image?.endsWith("/post-ncpd-raid.webp") ? "" : n.image,
    }))
    .sort(latest);
  const posts = (w.posts || []).map((p) => ({
    url: "citinet.nc/" + encodeURIComponent(p.id),
    title: p.text || "Фотография",
    source: ctx.contactsById.get(p.authorId)?.name || "CitiNet",
    image: p.image,
    at: p.timestamp,
    fa: "at",
  }));
  const jobs = (w.gigs || [])
    .filter((g) => ["active", "open"].includes(g.status))
    .map((g) => ({
      url: "fixers.nc/" + encodeURIComponent(g.id),
      title: g.title,
      source: "Фиксеры",
      zone: districtName(g.district),
      image: g.scene?.cover,
      at: g.createdAt,
      fa: "briefcase",
    }))
    .sort(latest);
  const clubs = sites.filter((s) => s.sector === "Клубы").map((s) => siteStory(s));
  const shops = [],
    products = [];
  for (const s of sites) {
    let featured = false;
    for (const p of s.pages) {
      const goods = p.blocks.filter((b) => b.type === "product");
      if (!goods.length) continue;
      const story = siteStory(s, p);
      if (!featured) shops.push(story);
      featured = true;
      if (stream === "shop")
        for (const b of goods)
          products.push({
            ...story,
            id: b.id,
            title: b.name,
            price: b.stock ? cash(b.price) : "Распродано",
            stock: b.stock,
          });
    }
  }
  const headlines = [...news, ...posts].sort(latest);
  const front = sites.map((s) => siteStory(s));
  const edited = front.filter((v) => v.at || !v.site.id.startsWith("city-"));
  switch (stream) {
    case "shop":
      return { slides: shops, rows: products, heading: "В продаже" };
    case "events":
      return { slides: [...clubs, ...jobs], rows: [...jobs, ...clubs], heading: "Афиша и заказы" };
    case "news":
      return { slides: headlines, rows: headlines, heading: "Новости и публикации" };
    default:
      return {
        slides: [news[0], edited[0], clubs[0], shops[0], ...front, ...headlines].filter(Boolean),
        rows: [...edited, ...jobs, ...headlines].sort(latest).slice(0, 8),
        heading: "Сейчас в городе",
      };
  }
}
function cover(slides, t) {
  const list = slides
    .slice(0, 7)
    .filter((v, i, items) => items.findIndex((h) => h.url === v.url) === i)
    .slice(0, 3);
  const selected = list[t.slide] ? t.slide : 0;
  const v = list[selected] || { source: "NIGHTNET", title: "Сайты города", url: "nc.net/sites" };
  const title =
    v.title === "ЭКСТРЕННО: РЕЙД MAXTAC И NCPD В ДЕЛОВОМ ЦЕНТРЕ" ? "Рейд MaxTac и NCPD в центре" : v.title;
  const credit = `<span class="nn-credit"><b>${e(v.source)}</b>${e(v.zone || "")} ${v.at ? e(formatShortTime(v.at)) : ""}</span>`;
  return `<div class="nn-scene" data-skin="${v.theme || "sky"}">${art(v.theme, v.image)}
 ${link(v.url, credit + `<strong>${e(title)}</strong>`, "nn-headline")}
 ${list.length > 1 ? `<div class="nn-slider">${list.map((h, i) => `<button type="button" data-web="slide" data-url="${i}" aria-label="${e(h.title)}" aria-pressed="${i === selected}"></button>`).join("")}</div>` : ""}</div>`;
}
const row = (r) =>
  link(
    r.url,
    `${r.site ? badge(r.site) : `<span class="nn-badge">${icon(r.fa)}</span>`}
 <span><small>${e(r.source)} ${r.at ? " · " + e(formatRelativeTime(r.at)) : ""}${r.stock ? " · " + Number(r.stock) + " шт." : ""}</small><b>${e(r.title)}</b></span>
 ${r.price ? `<em>${e(r.price)}</em>` : ""}${icon("chevron-right")}`,
    "nn-entry",
    r.id,
  );
const all = () => link("nc.net/sites", "Все сайты " + icon("chevron-right"));
export function renderNightFeed(ctx, t, basic) {
  const sites = sitesOf(ctx.worldState);
  const shortcuts = new Set(["darknet.nc", "darknet.nc/market", "citinet.nc"]);
  const quickLinks = (items) =>
    `<div class="nn-links">${items.map((i) => link(i.url, icon(i.fa) + i.name)).join("")}</div>`;
  const stream = t.stream || "mix";
  const { slides, rows, heading } = stories(ctx, sites, stream);
  const pending = inbox(storefront(ctx.worldState)).filter((r) => !r.status).length;
  return `<section class="nc-page nc-launch nn-home">
 <div class="nn-top"><div>${nightLogo}<b>NIGHT<span>NET</span></b></div>
 ${link("nc.net/orders", icon("inbox") + " Заявки" + (pending ? ` <b>${pending}</b>` : ""))}
 ${ctx.isGM ? `<button type="button" data-city="studio">${icon("pen-ruler")} Студия</button>` : ""}</div>
 ${cover(slides, t)}
 <nav class="nn-tabs">${Object.entries(tabs)
   .map(
     ([id, label]) =>
       `<button type="button" data-web="stream" data-url="${id}" aria-pressed="${stream === id}">${label}</button>`,
   )
   .join("")}</nav>
 <div class="nn-pad">
 ${
   stream === "mix"
     ? `<button type="button" class="nn-find" data-web="address">${icon("magnifying-glass")}Поиск по Найт-Сити ${icon("arrow-right")}</button>
 <div class="nn-section">Сайты города ${all()}</div>
 <div class="nn-grid">${sites
   .slice(0, 6)
   .map((s) => link(s.domain, `${badge(s)}<span>${e(s.name)}</span>`))
   .join("")}</div>
 ${quickLinks(basic.filter((i) => shortcuts.has(i.url)))}`
     : ""
 }
 <div class="nn-section">${heading} ${stream !== "mix" ? all() : ""}</div>
 ${
   rows
     .filter((r) => stream !== "mix" || r.url !== slides[0]?.url || rows.length === 1)
     .map(row)
     .join("") || '<p class="nc-empty">Пока нет публикаций</p>'
 }
 ${quickLinks(basic.filter((i) => stream !== "mix" || !shortcuts.has(i.url)))}</div></section>`;
}
