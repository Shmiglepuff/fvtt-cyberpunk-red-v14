import { citySites, parts, sectors, themes } from "../data/city-sites.js";
import { NIGHT_CITY_DISTRICTS } from "../data/constants.js";
import { makeId, cloneData, safeMediaUrl } from "./utils.js";
import { manageMarket, itemSource } from "./darknet.js";
import { appendNotification } from "./notification-store.js";
export const sitesOf = (world) => world?.nightnet?.sites ?? citySites;
export const pageUrl = (site, page) => site.domain + (page.slug ? "/" + page.slug : "");
const text = (v, n) =>
  String(v ?? "")
    .trim()
    .slice(0, n);
const requireThat = (ok, message) => {
  if (!ok) throw new Error(message);
};
const blocks = (site) => site.pages.flatMap((p) => p.blocks);
const reserved = ["n54.nc", "citinet.nc", "darknet.nc", "fixers.nc", "nc.net"];
const slug = /^[a-z0-9](?:[a-z0-9-]{0,30}[a-z0-9])?$/;
export function storefront(world) {
  // These are references to the original blocks. A reserved unit must be
  // persisted in the same world update as the settlement marker.
  const all = sitesOf(world).flatMap(blocks);
  return {
    channel: "nightnet",
    mode: "open",
    lots: all.filter((b) => b.type === "product"),
    posts: all.filter((b) => b.type === "request"),
    results: world?.nightnet?.results ?? [],
  };
}
export function siteImage(url) {
  const val = String(url ?? "")
    .trim()
    .replace(/[а-яё]+/gi, encodeURIComponent);
  const path = safeMediaUrl(val);
  return path && path.length <= 1024 && !/^(?:https?:|data:|\/\/)|(?:^|\/)\.\.(?:\/|$)/i.test(path)
    ? path
    : "";
}
function picture(url) {
  if (!url?.trim()) return "";
  const path = siteImage(url);
  requireThat(path, "Выбери файл изображения в Foundry.");
  return path;
}
export function localAddress(input) {
  const url = text(input, 200)
    .replace(/^nc:\/\//i, "")
    .replace(/\/$/, "")
    .replace(/^[^/]+/, (x) => x.toLowerCase());
  return /^(?:[a-z0-9-]+\.nc|nc\.net)(?:\/[a-zA-Z0-9_%.-]+)*$/.test(url) ? url : "";
}
async function prepareSite(raw, old, existing) {
  const name = text(raw.name, 42),
    domain = text(raw.domain, 48).toLowerCase();
  requireThat(
    name && domain.endsWith(".nc") && slug.test(domain.slice(0, -3)),
    "Укажи название и адрес латиницей вида shop.nc.",
  );
  requireThat(
    !reserved.includes(domain) && !existing.some((s) => s.id !== old?.id && s.domain === domain),
    "Этот адрес уже занят.",
  );
  requireThat(raw.pages?.length && raw.pages.length <= 10, "На сайте должно быть от 1 до 10 страниц.");
  const site = {
    id: old?.id ?? makeId("site"),
    rev: (old?.rev || 0) + 1,
    domain,
    name,
    theme: Object.hasOwn(themes, raw.theme) ? raw.theme : "tower",
    sector: sectors.includes(raw.sector) ? raw.sector : sectors[0],
    district: NIGHT_CITY_DISTRICTS.some((d) => d.id === raw.district) ? raw.district : "",
    tag: text(raw.tag, 64),
    cover: picture(raw.cover),
    logo: picture(raw.logo),
    publishedAt: Date.now(),
    pages: [],
  };
  const previous = new Map((old ? blocks(old) : []).map((b) => [b.id, b]));
  const seen = new Set();
  for (const [index, p] of raw.pages.entries()) {
    const page = {
      slug: index ? text(p.slug, 32).toLowerCase() : "",
      label: text(p.label, 24),
      title: text(p.title, 85),
      lead: text(p.lead, 320),
      blocks: [],
    };
    requireThat(page.label && page.title, "Заполни названия вкладок и заголовки всех страниц.");
    requireThat(
      !index || (slug.test(page.slug) && !site.pages.some((v) => v.slug === page.slug)),
      "Нужен уникальный путь латиницей для вкладки «" + page.label + "».",
    );
    requireThat(Array.isArray(p.blocks) && p.blocks.length <= 16, "На странице может быть до 16 блоков.");
    for (const b of p.blocks) {
      const prior = previous.get(b.id);
      const block = { type: b.type, name: text(b.name, 75), body: text(b.body, 1500), alias: name };
      requireThat(
        block.name && Object.hasOwn(parts, b.type),
        "Укажи заголовок каждого блока на странице «" + page.label + "».",
      );
      if (b.type === "article") block.image = picture(b.image);
      if (["link", "pin", "contact"].includes(b.type)) {
        block.target = b.type === "link" ? localAddress(b.target) : text(b.target, 128);
        requireThat(block.target, "Проверь назначение кнопки «" + block.name + "».");
      }
      if (b.type === "product") {
        const doc = await itemSource(b.uuid);
        block.uuid = doc.uuid;
        block.image = safeMediaUrl(doc.img);
        block.price = Number(b.price);
        block.stock = Number(b.stock);
        requireThat(
          Number.isSafeInteger(block.price) &&
            block.price > 0 &&
            block.price <= 1000000 &&
            Number.isSafeInteger(block.stock) &&
            block.stock >= 0 &&
            block.stock <= 999,
          "Проверь цену и остаток «" + block.name + "».",
        );
      }
      // A changed item, price or application is a new offer. Old orders never silently retarget.
      const same =
        prior &&
        !seen.has(b.id) &&
        prior.type === b.type &&
        prior.name === block.name &&
        prior.uuid === block.uuid &&
        prior.price === block.price &&
        prior.body === block.body &&
        old.domain === domain &&
        old.name === name;
      block.id = same ? b.id : makeId("unit");
      seen.add(block.id);
      page.blocks.push(block);
    }
    site.pages.push(page);
  }
  return site;
}
export async function manageWeb(world, data, save) {
  requireThat(game.user?.isGM && game.user.id === game.users.activeGM?.id, "Доступно активному ГМ.");
  const net = (world.nightnet ??= { sites: cloneData(citySites), results: [] });
  if (data.op === "order") {
    const market = storefront(world);
    const request = data.request;
    if (["accept", "reconcile"].includes(request.op)) {
      const lot =
        request.op === "accept" ? request.ref : market.results.find((r) => r.id === request.id)?.lot;
      const owner = net.sites.find((s) => blocks(s).some((b) => b.id === lot));
      requireThat(owner, "Товар снят с продажи.");
      owner.rev++;
    }
    return manageMarket(world, request, save, market);
  }
  requireThat(["publish", "offline"].includes(data.op), "Неизвестная команда.");
  const old = net.sites.find((s) => s.id === data.site.id);
  requireThat(
    (old?.rev ?? 0) === data.site.rev,
    "Сайт или остаток изменились. Загрузи актуальную версию в редактор.",
  );
  if (old) {
    const ids = new Set(blocks(old).map((b) => b.id));
    requireThat(
      !net.results.some((r) => r.status === "locking" && ids.has(r.lot)),
      "Сначала заверши сверку этой продажи.",
    );
  }
  if (data.op === "offline") {
    requireThat(old, "Сайт уже снят.");
    net.sites = net.sites.filter((s) => s.id !== old.id);
    await save(world);
    return { ok: true };
  }
  requireThat(old || net.sites.length < 48, "Каталог заполнен. Сними неиспользуемый сайт.");
  const published = await prepareSite(data.site, old, net.sites);
  net.sites = [published, ...net.sites.filter((s) => s.id !== published.id)];
  let notice;
  if (data.announce) {
    notice = {
      type: "news",
      title: published.name + " · NIGHTNET",
      body: published.pages[0].title,
      route: "browser",
      routeParams: { url: published.domain },
      targetIds: ["*"],
    };
    world = appendNotification(world, notice).worldState;
  }
  await save(world);
  return { ok: true, published, notice };
}
