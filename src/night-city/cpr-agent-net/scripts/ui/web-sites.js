import { escapeHtml as e, formatShortTime, cloneData } from "../state/utils.js";
import { themes } from "../data/city-sites.js";
import { pageUrl, sitesOf, storefront } from "../state/nightnet.js";
import { inbox, cash, sendRequest, allowedTrade, transitions } from "../state/darknet.js";
import { dispatchAction, getWorldState } from "../state/socket-sync.js";
import { icon, photo } from "./story.js";
import { art, insignia as mark, skinOf as theme } from "./nightnet-art.js";

const btn = (a, html, id = "", cls = "", disabled = false) =>
  `<button type="button" class="${cls}" data-city="${a}" data-id="${e(id)}" ${disabled ? "disabled" : ""}>${html}</button>`;
const visit = (url, html, cls = "") =>
  `<button type="button" data-web="visit" data-url="${e(url)}" class="${cls}">${html}</button>`;
const brand = (s) => `<span class="web-brand">${mark(s)}<strong>${e(s.name)}</strong></span>`;
export const webOrders = "nc.net/orders";
export function webIndex(world) {
  return [
    { url: webOrders, name: "Мои заявки", desc: "Ответы магазинов и организаций", fa: "receipt" },
    ...sitesOf(world).flatMap((s) =>
      s.pages.map((p) => ({
        url: pageUrl(s, p),
        name: s.name + (p.slug ? " · " + p.label : ""),
        desc: [p.title, p.lead].join(" · "),
        keywords: [s.tag, s.sector, ...p.blocks.flatMap((b) => [b.name, b.body])].join(" "),
        img: s.cover,
        fa: themes[theme(s)][1],
      })),
    ),
  ];
}
const artwork = (s) => art(theme(s), s.cover);
const rowsOf = (world) => inbox(storefront(world));
export function directory(ctx, t) {
  const all = sitesOf(ctx.worldState);
  const count = rowsOf(ctx.worldState).filter((r) => !r.status).length;
  const categories = ["Все", ...new Set(all.map((s) => s.sector))];
  const filter = categories.includes(t.sector) ? t.sector : "Все";
  const visible = all.filter((s) => filter === "Все" || s.sector === filter);
  return `<div class="web-portal">
 <div class="web-line"><b>Сайты города</b>${visit(webOrders, icon("inbox") + " Заявки" + (count ? " · " + count : ""))}
 ${ctx.isGM ? btn("studio", icon("pen-ruler") + " Студия") : ""}</div>
 <div class="web-filters">${categories.map((c) => btn("sector", e(c), c, c === filter ? "web-on" : "")).join("")}</div>
 <div class="web-grid">${
   visible
     .map((s) =>
       visit(
         s.domain,
         `<div class="web-skin" data-skin="${theme(s)}">${artwork(s)}
 <span>${brand(s)}<small>${e(s.domain)}</small></span></div>`,
         "web-tile",
       ),
     )
     .join("") || "Пока нет сайтов"
 }</div>
 </div>`;
}
const row = (text, fa) => `${icon(fa)}<span>${e(text)}</span>${icon("chevron-right")}`;
function content(b, ctx, rows) {
  const { worldState: world, contactsById, isGM } = ctx;
  const pending = rows.find((r) => !r.status && r.ref === b.id);
  switch (b.type) {
    case "article":
      return `<article class="web-story">${photo(b.image)}<strong>${e(b.name)}</strong><p>${e(b.body)}</p></article>`;
    case "link":
      return visit(b.target, row(b.name, "arrow-up-right-from-square"), "web-row");
    case "contact": {
      const c = contactsById.get(b.target);
      return c
        ? `<button type="button" class="web-row" data-open-profile="${e(c.id)}">${photo(c.avatar) || icon("address-book")}<span>${e(b.name)}</span>${icon("chevron-right")}</button>`
        : `<small>${e(b.name)} · Контакт недоступен</small>`;
    }
    case "pin":
      return `<button type="button" class="web-row" data-focus-pin="${e(b.target)}">${row(b.name, "location-dot")}</button>`;
    case "jobs":
    case "news": {
      const news = b.type === "news";
      const list = news
        ? world.news
        : (world.gigs || []).filter((g) => ["active", "open"].includes(g.status));
      return `<section class="web-list"><strong>${e(b.name)}</strong>${
        (list || [])
          .slice(0, 4)
          .map((n) =>
            visit(
              (news ? "n54.nc/" : "fixers.nc/") + encodeURIComponent(n.id),
              row(news ? n.headline : n.title, news ? "newspaper" : "briefcase"),
              "web-row",
            ),
          )
          .join("") || "<p>Пока нет публикаций</p>"
      }</section>`;
    }
    case "request":
    case "product": {
      const product = b.type === "product";
      const unavailable = product && (!b.stock || !allowedTrade());
      const label = product
        ? !b.stock
          ? "Распродано"
          : !allowedTrade()
            ? "Торговля отключена"
            : "Оформить заказ"
        : b.name;
      return `<section class="web-service" data-offer="${e(b.id)}">
  ${product ? `<div class="web-item"><div>${photo(b.image) || icon("box")}</div><span><strong>${e(b.name)}</strong><b>${cash(b.price)}</b> · ${Number(b.stock) || 0} шт.</span></div>` : ""}
  ${b.body ? `<p>${e(b.body)}</p>` : ""}
  ${pending && !isGM ? visit(webOrders, "Заявка отправлена " + icon("arrow-right"), "web-main") : btn("open", e(label) + " " + icon(product ? "bag-shopping" : "arrow-right"), b.id, "web-main", unavailable)}
  </section>`;
    }
    default:
      return "";
  }
}
export function renderSite(ctx, s, page, preview = false) {
  const rows = preview ? [] : rowsOf(ctx.worldState);
  const skin = theme(s);
  const mast = `<div class="web-mast">${visit(s.domain, brand(s))}${ctx.isGM && !preview ? btn("studio", icon("pen-ruler") + " Править", s.id) : visit(webOrders, icon("receipt") + " Заявки")}</div>`;
  const tabs = `<nav>${s.pages.map((p, i) => visit(pageUrl(s, p), e(p.label || "Страница " + (i + 1)), p === page ? "web-on" : "")).join("")}</nav>`;
  const lead = `<p class="web-intro">${e(page.lead)}</p>`;
  const edition =
    skin === "field"
      ? `<span class="web-serial">NC–${String(s.rev || 1).padStart(2, "0")} / ${String(s.pages.indexOf(page) + 1).padStart(2, "0")}</span>`
      : "";
  const overlay = ["tower", "club", "lens"].includes(skin);
  const hero = `<div class="web-hero">${artwork(s)}${overlay ? mast : edition}<div class="web-title"><small>${e(s.tag || s.sector)}</small><strong>${e(page.title || s.name)}</strong></div></div>`;
  const header = overlay ? hero + tabs : skin === "bazaar" ? mast + hero + tabs : mast + tabs + hero;
  return `<section class="web-site web-skin" data-skin="${skin}">
 ${header}<div class="web-body">${lead}
 ${page.blocks
   .map((b, i) => {
     const html = content(b, ctx, rows);
     return preview ? `<div class="ws-hit" data-edit-block="${i}">${html}</div>` : html;
   })
   .join("")}
 <footer>${mark(s)} ${e(s.domain)}　/　2077</footer></div></section>`;
}
function decision(ctx, tab) {
  const f = tab.form,
    b = f.block,
    r = f.request;
  const product = b?.type === "product";
  const message = (!r && !product) || f.op === "answer";
  const recovery = f.op === "reconcile";
  const label = r
    ? {
        accept: "Подтвердить продажу",
        answer: "Отправить ответ",
        reject: "Отклонить заявку",
        cancel: "Отозвать заявку",
        reconcile: f.returnStock ? "Вернуть единицу в остаток" : "Отметить выдачу",
      }[f.op]
    : product
      ? "Отправить заказ"
      : "Отправить заявку";
  const insufficient = product && Number(ctx.activePersona.eurobucks || 0) < b.price;
  const disabled = tab.busy || (!r && (ctx.isGM || insufficient));
  return `<section class="nc-page web-order"><div class="web-line">${btn("dismiss", icon("arrow-left") + " Назад")}<b>${e(b?.alias || r?.store)}</b></div>
 <form data-city-form>
 ${product ? photo(b.image) : ""}<strong>${e(b?.name || r?.name)}</strong>
 ${r ? `<p>${e(r.alias)} · ${e(r.text)}${r.kind === "buy" ? " · " + cash(r.price) : ""}</p>` : `<p>${e(b.body)}</p>`}
 ${product ? `<div>1 шт. <b>${cash(b.price)}</b></div><div>Баланс <b>${ctx.hideBalance?"•••• €$":cash(ctx.activePersona.eurobucks || 0)}</b></div>` : ""}
 ${r && f.op === "accept" ? `<p>Списать ${cash(r.price)} у персонажа ${e(game.actors.get(r.actorId)?.name)} и выдать один предмет в инвентарь?</p>` : ""}
 ${recovery ? "<p>Сначала сверь инвентарь и баланс. Изменятся только статус и остаток, без повторного списания или выдачи.</p>" : ""}
 ${!r || ["answer", "reject"].includes(f.op) ? `<label>${r ? "Сообщение игроку" : "Комментарий для ГМ"}<textarea name="text" rows="3" maxlength="500" ${message ? "required" : ""}>${e(f.text)}</textarea></label>` : ""}
 ${!r ? `<small>${ctx.isGM ? "Просмотр ГМ. Отправка доступна игрокам." : insufficient ? "Недостаточно средств." : product ? "Деньги спишутся после подтверждения ГМ. Заявка уйдёт шёпотом Foundry." : "Ответ ГМ появится в заявках. Сообщение уйдёт шёпотом Foundry."}</small>` : ""}
 <button type="submit" class="web-main" ${disabled ? "disabled" : ""}>${e(label)}</button></form></section>`;
}
function orders(ctx) {
  const market = storefront(ctx.worldState);
  const rows = inbox(market);
  const gm = ctx.isGM;
  const recovery = gm ? market.results.filter((r) => r.status === "locking") : [];
  return `<section class="nc-page web-order"><div class="web-line"><b>${gm ? "Входящие ГМ" : "Мои заявки"}</b>${gm ? btn("studio", icon("pen-ruler") + " Студия") : ""}</div>
 ${recovery.map((m) => `<article>Сверка · ${e(m.id)}<strong>${e(market.lots.find((l) => l.id === m.lot)?.name)}</strong>${btn("issued", "Предмет выдан", m.id)}${btn("return", "Выдачи не было", m.id)}</article>`).join("")}
 ${
   rows
     .sort((a, b) => Number(!!a.status) - Number(!!b.status))
     .map(
       (r) => `<article>
 <small>${e(r.offer?.alias || r.store)} · ${formatShortTime(r.at)} · ${e(transitions[r.status] || "Ожидает ответа")}</small>
 <strong>${e(r.name)}${r.kind === "buy" ? " · " + cash(r.price) : ""}</strong>
 ${gm ? `<b>${e(game.actors.get(r.actorId)?.name || r.alias)} · ${e(game.users.get(r.author)?.name)}</b>` : ""}
 ${r.text ? `<p>${e(r.text)}</p>` : ""}${r.answer ? `<p class="web-reply">${e(r.answer)}</p>` : ""}
 ${r.status ? "" : gm ? `<div>${btn("reject", "Отклонить", r.id)}${r.kind === "buy" ? btn("accept", "Продать за " + cash(r.price), r.id, "web-main", !allowedTrade() || !r.offer?.stock) : btn("answer", "Ответить", r.id, "web-main")}</div>` : btn("cancel", "Отозвать", r.id)}</article>`,
     )
     .join("") ||
   (!recovery.length ? "<p>Здесь появятся обращения с городских сайтов и ответы на них.</p>" : "")
 }</section>`;
}
export function webPage(ctx, url, tab) {
  if (tab.form?.city) return decision(ctx, tab);
  if (url === webOrders) return orders(ctx);
  const site = sitesOf(ctx.worldState).find((s) => s.domain === url.split("/")[0]);
  const page = site?.pages.find((p) => pageUrl(site, p) === url);
  return page ? renderSite(ctx, site, page) : null;
}
export async function cityClick(phone, btn) {
  const { city: op, id } = btn.dataset;
  const tab = phone.browser.current;
  const world = getWorldState(),
    market = storefront(world);
  if (op === "studio") {
    if (game.user.isGM) (await import("./web-studio.js")).openStudio(phone, id);
    return;
  }
  if (op === "sector") tab.sector = id;
  else if (op === "dismiss") tab.form = null;
  else if (op === "open") {
    const block = [...market.lots, ...market.posts].find((b) => b.id === id);
    if (!block) return ui.notifications.warn("Страница изменилась. Обнови сайт.");
    tab.form = { city: true, block: cloneData(block), text: "" };
  } else {
    const r = inbox(market).find((r) => r.id === id);
    const reconcile = ["issued", "return"].includes(op);
    if (!r && !reconcile) return ui.notifications.warn("Заявка недоступна.");
    const { offer, ...request } = r || { id, name: "Сверка " + id };
    tab.form = {
      city: true,
      op: reconcile ? "reconcile" : op,
      returnStock: op === "return",
      request,
      text: "",
    };
  }
  phone.render();
}
export async function citySubmit(phone, el) {
  const tab = phone.browser.current,
    f = tab.form;
  if (!f?.city || tab.busy) return;
  tab.busy = true;
  el.querySelector("button[type=submit]").disabled = true;
  try {
    const world = getWorldState();
    if (f.op && f.op !== "cancel") {
      const result = await dispatchAction("nightnet", {
        op: "order",
        request: { ...f.request, op: f.op, reply: f.text, returnStock: f.returnStock },
      });
      if (!result?.ok) throw new Error("Недостаточно прав.");
    } else {
      const data =
        f.op === "cancel"
          ? { kind: "cancel", ref: f.request.id }
          : {
              kind: f.block.type === "product" ? "buy" : "contact",
              ref: f.block.id,
              text: f.text,
              price: f.block.price,
            };
      await sendRequest(world, data, storefront(world));
    }
    if (tab.form === f) {
      tab.form = null;
      if (phone.browser.current === tab) phone.browser.visit(webOrders);
    }
  } catch (err) {
    ui.notifications.warn(err.message);
  } finally {
    tab.busy = false;
    phone.render();
  }
}
