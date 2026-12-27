import { symbols } from "./views/agent-icons.js";
import { APP_ROUTES } from "../data/constants.js";
import { getWorldState, getLiveDirectory, markChatRead } from "../state/socket-sync.js";
import { sellerFor, sellerId, receiptThread } from "../state/market-fixers.js";
import { buysGear } from "../state/resale.js";
import { quotedLot, standing, personalRate, STEP } from "../state/reputation.js";
import { takesItems, specialty, kinds } from "../state/specialties.js";
import { escapeHtml as e, formatShortTime } from "../state/utils.js";
import {
  cash,
  channels,
  sections,
  modes,
  inbox,
  marketOf,
  sendRequest,
  transitions,
  allowedTrade,
  flagOf,
} from "../state/darknet.js";
import { photo, icon } from "./story.js";
import hudNotifications from "./hud-notifications.js";

export const mask = `<svg class="dn-mask" viewBox="0 0 52 46" fill="currentColor" aria-hidden="true">
 <path fill-rule="evenodd" d="M1 6 13 9 10 1 26 9 42 1 39 9 51 6 47 28 34 31 26 44 18 31 5 28Z M8 14 12 23 22 25 19 20Z M44 14 40 23 30 25 33 20Z M26 21 23 29 26 34 29 29Z"/></svg>`;
export const action = (cmd, label, key = "", style = "", disabled = false) =>
  `<button type="button" class="${style}" data-dn="${cmd}" data-key="${e(key)}" ${disabled ? "disabled" : ""}>${label}</button>`;
export const choice = (values, current) =>
  values.map((v) => `<option value="${e(v)}" ${v === current ? "selected" : ""}>${e(v)}</option>`).join("");
export const mark = (group) =>
  icon(
    {
      Хром: "eye",
      Техника: "microchip",
      Медицина: "suitcase-medical",
      Снаряжение: "toolbox",
      Наводка: "satellite-dish",
      Ищу: "magnifying-glass",
      Работа: "briefcase",
      Слух: "ear-listen",
    }[group] || "tag",
  );
export const badge = (group) => `<span class="dn-badge">${mark(group)} ${e(group)}</span>`;
export const statusLabel = (r) =>
  r.kind === "sell" && r.status === "done"
    ? "Продано"
    : r.status
      ? transitions[r.status]
      : r.agreed
        ? "Расчёт"
        : r.side === "fixer"
          ? "Встречная цена"
          : r.side === "buyer"
            ? "У фиксера"
            : "У ведущего";
export const thumb = (lot) =>
  `<span class="dn-thumb" data-sector="${e(lot.group)}">${photo(lot.image) || mark(lot.group)}</span>`;
const error = (err) => globalThis.ui?.notifications?.warn(err.message || "Не удалось отправить заявку.");
const clock = (stamp) => formatShortTime(stamp || Date.now(), "ru");

export function updateMarketViews(app, message, hook) {
  const flag = flagOf(message);
  const receipt = message.author?.isGM && flag?.kind === "answer" && flag.receipt;
  if (
    receipt ||
    (app.isOpen &&
      [APP_ROUTES.DARKNET, APP_ROUTES.BROWSER, APP_ROUTES.CHAT_THREAD, APP_ROUTES.CHATS].includes(app.route))
  )
    app.refresh();
  if (flag?.channel === "nightnet") {
    const viewing = app.isOpen && app.route === APP_ROUTES.BROWSER && app.browser.url === "nc.net/orders";
    if (
      !viewing &&
      hook === "createChatMessage" &&
      message.author?.id !== game.user.id &&
      (game.user.isGM || message.author?.isGM)
    ) {
      hudNotifications.handleIncomingToast({
        kind: "news",
        title: "NIGHTNET",
        body: game.user.isGM
          ? flag.kind === "cancel"
            ? "Заявка отозвана"
            : "Новая заявка с сайта"
          : "Ответ на заявку",
        route: "browser",
        routeParams: { url: "nc.net/orders" },
      });
    }
    return;
  }
  if (game.user.isGM && document.querySelector(".dn-broker"))
    void import("./broker.js").then((m) => m.refreshBroker());
  if (flag?.kind === "contest") return;
  if (receipt) {
    if (
      hook !== "createChatMessage" ||
      game.user.isGM ||
      !message.isContentVisible ||
      !message.whisper?.includes(game.user.id)
    )
      return;
    const chatId = receiptThread(receipt);
    if (app.isOpen && app.route === APP_ROUTES.CHAT_THREAD && app.activeChatId === chatId) {
      void markChatRead(chatId);
      return;
    }
    const fixer = getLiveDirectory().find((c) => c.id === receipt.fixerId);
    hudNotifications.handleIncomingToast({
      kind: "chat",
      title: fixer?.name || receipt.sellerName,
      avatar: fixer?.avatar,
      actorId: receipt.fixerId,
      targetIds: ["actor-" + receipt.actorId],
      body: receipt.sale
        ? receipt.name + " × " + receipt.quantity + " · Зачислено " + cash(receipt.price)
        : receipt.name + " · " + cash(receipt.price) + " · В инвентаре",
      route: APP_ROUTES.CHAT_THREAD,
      routeParams: { chatId },
    });
    return;
  }
  if (hook === "createChatMessage" && message.author?.id !== game.user.id) {
    const f = flagOf(message);
    if (
      message.isContentVisible &&
      ["buy", "sell", "counter", "bid", "agree", "answer", "cancel"].includes(f.kind)
    ) {
      const row = inbox(marketOf(getWorldState())).find(
        (r) => r.fixerId && r.id === (["buy", "sell"].includes(f.kind) ? message.id : f.ref),
      );
      if (row) {
        const chatId = receiptThread(row);
        if (app.isOpen && app.route === APP_ROUTES.CHAT_THREAD && app.activeChatId === chatId) return;
        if (
          game.user.isGM &&
          (document.querySelector(".dn-broker") || message.author?.isGM || f.kind === "agree")
        )
          return;
        if (!game.user.isGM && !message.author?.isGM) return;
        const fixer = getLiveDirectory().find((c) => c.id === row.fixerId);
        hudNotifications.handleIncomingToast({
          kind: "chat",
          title: fixer?.name || "Фиксер",
          avatar: fixer?.avatar,
          body:
            (row.kind === "sell" ? "Продажа · " : "") +
            row.name +
            " · " +
            (f.kind === "cancel"
              ? "Заявка отозвана"
              : f.kind === "answer"
                ? "Ответ фиксера"
                : (game.user.isGM ? "Предложение " : "Встречная цена ") + cash(row.price)),
          targetIds: game.user.isGM ? ["*"] : ["actor-" + row.actorId],
          route: APP_ROUTES.CHAT_THREAD,
          routeParams: { chatId, dealId: row.id },
        });
        return;
      }
    }
    const viewing = game.user.isGM
      ? document.querySelector(".dn-broker")
      : app.isOpen && app.route === APP_ROUTES.DARKNET && app.darknet.page === "orders";
    if (!viewing && (game.user.isGM || message.author?.isGM)) {
      hudNotifications.handleIncomingToast({
        kind: "darknet",
        title: "DARKNET",
        body: game.user.isGM
          ? f.kind === "cancel"
            ? "Заявка отозвана"
            : "Новая заявка для ГМ"
          : "Ответ в разделе «Сделки»",
        route: "darknet",
        routeParams: { page: "orders" },
      });
    }
  }
}

function masthead(m, shop = false) {
  const raid = m.mode === "raid";
  return `<div class="ug-caption ${raid ? "ug-raid" : ""}"><strong>${shop ? "Чёрный рынок" : "Тёмный эфир"}</strong>
 <span>${raid ? "NCPD　//　ОБЛАВА" : shop ? e(modes[m.mode]) : "NC　//　96.0 FM"}</span></div>`;
}

const filters = (values, selected, cmd) =>
  `<div class="dn-filters">${["", ...values].map((g) => action(cmd, g || "Все", g, (!g && !selected) || selected === g ? "dn-on" : "")).join("")}</div>`;
const empty = (glyph, title, text) =>
  `<div class="dn-empty">${icon(glyph)}<b>${title}</b><p>${text}</p></div>`;

function feed(m, rows, isGM, view) {
  const posts = m.posts.filter((p) => !view.band || p.group === view.band);
  return `${masthead(m)}
 <div class="dn-pad ug-air">
 <div class="dn-tools"><b>Объявления <small data-ug-count>${posts.length}</small></b>${isGM ? action("admin", icon("sliders") + " Управление") : action("tip", icon("plus") + " Подать своё")}</div>
 ${filters(channels, view.band, "band")}
 ${
   posts
     .map((p) => {
       const linked = m.lots.find((l) => l.id === p.link);
       const waiting = rows.some((r) => r.ref === p.id && !r.status);
       return `<article class="dn-post" data-ug-row>
 <div class="dn-by"><b>@${e(p.alias)}</b>${badge(p.group)} <time>${e(clock(p.at))}</time></div>
 <strong>${e(p.name)}</strong><p>${e(p.body)}</p>
 ${linked ? action("buy", thumb(linked) + `<span>${e(linked.name)}</span><b>${linked.stock ? cash(linked.price) : "Продано"}</b>${icon("chevron-right")}`, linked.id, "dn-related") : ""}
 <div class="dn-acts">${p.pin ? `<button type="button" data-focus-pin="${e(p.pin)}">${icon("location-dot")} На карте</button>` : ""}
 ${isGM ? "" : waiting ? action("page", "Отклик отправлен", "orders") : action("contact", icon("reply") + " Откликнуться", p.id, "dn-respond")}</div></article>`;
     })
     .join("") ||
   empty(
     "tower-broadcast",
     "В эфире тихо",
     view.band
       ? "Выбери другую частоту или открой все объявления."
       : isGM
         ? "Добавь наводку или запусти первый завоз в пульте."
         : "Ищешь вещь или команду? Подай объявление.",
   )
 }
 </div>`;
}

function vendor(n, m) {
  const profile = specialty(m, n.id);
  const { score } = standing(m, n.id, game.user.id);
  const rates = Object.entries(profile.rates).sort((a, b) => b[1] - a[1]);
  const tags = rates
    .slice(0, 2)
    .map(([type, rate]) => kinds[type] + " " + personalRate(rate, score) + "%")
    .join(" · ");
  return `<button type="button" data-trade="vendor" data-id="${e(n.id)}">${photo(n.avatar)}<span><b>${e(n.name)}</b><small>${e(profile.name)} · Реп. ${score > 0 ? "+" : ""}${score}</small><small>${e(tags)}${rates.length > 2 ? " · +" + (rates.length - 2) : ""}</small></span>${icon("comments")}</button>`;
}
function stockCard(l, rows, npc) {
  const waiting = rows.some((r) => !r.status && r.ref === l.id);
  const tag = waiting ? "Заявка" : !l.stock ? "Продано" : l.stock === 1 ? "Последний" : "×" + l.stock;
  return action(
    "buy",
    `${thumb(l)}<span class="ug-description">
    <span class="dn-seller">${photo(npc?.avatar)}<span>${e(npc?.name || "Фиксер недоступен")}</span></span>
    <b>${e(l.name)}</b>
    <small>${l.secondhand ? `<span class="ug-used">${icon("arrows-rotate")} Скупка</span> · ` : ""}${e(l.group)} · <span class="${l.stock === 1 ? "dn-low" : ""}">${l.stock > 1 && !waiting ? l.stock + " шт." : tag}</span></small></span>
    <strong>${l.rep ? `<s class="rep-old">${cash(l.shelfPrice)}</s>` : ""}${cash(l.price)}</strong>`,
    l.id,
    "dn-slot" + (!l.stock ? " dn-sold" : ""),
  );
}
function shop(m, rows, view, contacts) {
  const sellers = new Map();
  for (const lot of m.lots) {
    const npc = sellerFor(lot, contacts);
    if (npc) sellers.set(npc.id, npc);
  }
  const current = sellers.get(view.stall);
  const faces = current ? [current] : [...sellers.values()].slice(0, 3);
  const lots = m.lots
    .filter((l) => (!view.category || l.group === view.category) && (!current || sellerId(l) === current.id))
    .sort((a, b) => Number(!a.stock) - Number(!b.stock));
  const buyers =
    !game.user.isGM && m.mode === "open" && allowedTrade()
      ? [...contacts.values()].filter((c) => buysGear(c, m) && takesItems(m, c.id))
      : [];
  return `${masthead(m, true)}
 <div class="dn-pad ug-market">
 ${m.mode !== "open" || !allowedTrade() ? `<div class="dn-warning">${m.mode === "raid" ? "Продавцы ушли с радаров. Торговля приостановлена." : !allowedTrade() ? "Ведущий отключил переводы." : "Торговля приостановлена. Можно посмотреть ассортимент."}</div>` : ""}
 <div class="ug-stalls">
 ${
   sellers.size
     ? `<label class="ug-selector"><span>${faces.map((n) => photo(n.avatar)).join("")}</span><b>${e(current?.name || "Все фиксеры")}</b>${icon("chevron-down")}
 <select data-ug-stall aria-label="Фиксер на витрине"><option value="">Все фиксеры</option>${[...sellers.values()].map((n) => `<option value="${e(n.id)}" ${n === current ? "selected" : ""}>${e(n.name)}</option>`).join("")}</select></label>`
     : `<b>Витрина</b>`
 }
 ${buyers.length ? `<details class="dn-buyers"><summary>${icon("box-open")} Продать ${icon("chevron-down")}</summary><div><b>Из инвентаря · выбери скупщика</b>${buyers.map((n) => vendor(n, m)).join("")}</div></details>` : ""}
 </div>
 ${filters(sections, view.category, "group")}
 ${lots.length ? `<div class="ug-stock">${lots.map((l) => stockCard(l, rows, sellerFor(l, contacts))).join("")}</div>` : empty("box-open", "Витрина пуста", m.lots.length ? "Выбери другую категорию или посмотри у других фиксеров." : "Ждём следующий завоз.")}
 </div>`;
}

function orders(rows, m, ctx) {
  const { isGM, contactsById, activePersona, worldState } = ctx;
  function openThread(r) {
    if (
      r.fixerId &&
      !r.receipt &&
      contactsById.has(r.fixerId) &&
      (isGM || "actor-" + r.actorId === activePersona.id)
    ) {
      const npc = contactsById.get(r.fixerId);
      return `<button type="button" class="dn-chat-link" data-trade="resume" data-id="${e(r.id)}">${photo(npc.avatar)}<span>${e(npc.name)}<small>${isGM ? "Ответить от лица фиксера" : r.status ? "Открыть переписку" : "Перейти к торгу"}</small></span>${icon("comments")}</button>`;
    }
    const receipt = r.receipt;
    if (!receipt || "actor-" + receipt.actorId !== activePersona.id) return "";
    const id = receiptThread(receipt);
    if (!worldState.chats.some((c) => c.id === id)) return "";
    const npc = contactsById.get(receipt.fixerId);
    return `<button type="button" class="dn-chat-link" data-open-chat="${e(id)}">${photo(npc?.avatar)}<span>${e(npc?.name || receipt.sellerName)}<small>Открыть переписку</small></span>${icon("comment-dots")}</button>`;
  }
  return `<div class="dn-pad ug-ledger"><div class="dn-tools"><b>${isGM ? "Заявки игроков" : "Мои сделки"}</b>${isGM ? action("admin", "Управление") : action("page", "На рынок", "shop")}</div>
 ${
   [...rows]
     .sort((a, b) => Number(!!a.status) - Number(!!b.status))
     .map(
       (r) => `<article class="dn-post" data-ug-row data-outcome="${e(r.status || "pending")}">
 <div class="dn-by"><span class="dn-badge">${r.kind === "sell" ? "Продажа · " + cash(r.price) : r.kind === "buy" ? "Покупка · " + cash(r.price) : r.kind === "tip" ? "Объявление" : "Отклик"}</span><b>${e(statusLabel(r))}</b><time>${clock(r.at)}</time></div>
 <strong>${e(r.name)}</strong><small>@${e(r.alias)}</small>${r.text ? `<p>${e(r.text)}</p>` : ""}
 ${r.answer ? `<div class="dn-answer">${icon("lock")} ${e(r.answer)}</div>` : ""}
 ${r.status === "done" ? (r.kind === "sell" ? `<small>Продано ${Number(r.quantity)} шт. · Зачислено ${cash(r.price)}</small>` : `<small>Одна единица в инвентаре персонажа</small>`) : ""}
 ${openThread(r)}
 ${!r.status && !isGM ? action("cancel", "Отозвать заявку", r.id, "dn-cancel") : ""}</article>`,
     )
     .join("") ||
   `<div class="dn-empty">${icon("envelope-open")}<b>Пока нет заявок</b><p>Здесь появятся отклики, ответы и результаты торгов.</p></div>`
 }
 </div>`;
}

function formView(ctx, m, rows, view) {
  const f = view.form,
    trade = f.kind === "buy",
    tip = f.kind === "tip";
  const item = (trade ? m.lots : m.posts).find((x) => x.id === f.ref);
  const back = action("back", icon("arrow-left") + " Назад", "", "dn-back");
  if (!tip && !item) return `<div class="dn-pad">${back}<p>Объявление снято.</p></div>`;
  const pending = rows.find((r) => r.ref === f.ref && !r.status && !tip);
  const npc = trade ? sellerFor(item, ctx.contactsById) : null;
  const changed = trade && f.fixerId !== sellerId(item);
  const repriced =
    trade && ((f.revision ?? 0) !== (item.revision ?? 0) || (f.repRevision ?? 0) !== item.repRevision);
  const blocked =
    trade && (changed || repriced || !npc || m.mode !== "open" || !item.stock || !allowedTrade());
  const prompt = tip ? "Объявление в эфир" : "Ответить автору";
  return `<div class="dn-pad ${trade ? "dn-checkout" : ""}">${back}
 ${
   item
     ? `<div class="dn-feature">${trade ? thumb(item) : ""}<div>${badge(item.group)}<strong>${e(item.name)}</strong>${trade ? "" : `<small>@${e(item.alias)}</small>`}</div></div>
 ${npc ? `<button type="button" class="dn-chat-link" data-open-profile="${e(npc.id)}">${photo(npc.avatar)}<span>${e(npc.name)}<small>Фиксер · ${e(npc.handle)}</small></span>${icon("chevron-right")}</button>` : ""}
 <p>${e(item.body)}</p>
 ${trade && item.rep ? `<span class="rep-text ${item.rep > 0 ? "rep-high" : "rep-low"}">Репутация ${item.rep > 0 ? "+" : ""}${item.rep} · ${item.rep > 0 ? "Скидка" : "Наценка"} ${Math.abs(item.rep) * STEP}% от ${cash(item.shelfPrice)}</span>` : ""}
 ${trade ? `<div class="dn-tools"><span>В наличии · ${item.stock}</span><b>${cash(item.price)}</b></div>` : ""}`
     : ""
 }
 ${trade && !ctx.isGM && !blocked ? `<button type="button" class="dn-to-chat" data-trade="${pending ? "resume" : "start"}" data-id="${e(pending?.id || f.ref)}" data-seller="${e(f.fixerId)}">${icon("comments")} ${pending ? "Продолжить торг" : "Торговаться в Pulse"}</button>` : ""}
 ${
   ctx.isGM
     ? action("admin", "Управлять через NETWATCH")
     : pending
       ? action("page", "Открыть заявку", "orders")
       : blocked
         ? `<div class="dn-warning">${!npc ? "Фиксер недоступен. ГМ может назначить другого." : changed ? "Фиксер сменился. Открой лот заново." : !item.stock ? "Товар закончился." : repriced ? "Цена изменилась. Проверь новые условия." : "Торговля приостановлена."}</div>${repriced && item.stock && npc ? action("buy", "Обновить предложение", item.id, "dn-primary") : ""}`
         : `<form data-dn-form>
 ${trade ? "" : `<h3>${prompt}</h3>`}
 ${tip ? `<label>Раздел<select name="group">${choice(channels, f.group)}</select></label><label>Заголовок<input name="name" required maxlength="75" value="${e(f.name)}"></label>` : ""}
 ${trade ? `<div class="dn-pair"><label>Твоя цена, €$<input type="number" name="price" value="${e(f.price)}" min="1" max="${item.price}" step="1" required></label>` : ""}
 <label>Псевдоним<input name="alias" maxlength="28" required value="${e(f.alias)}"></label>
 ${trade ? "</div>" : ""}
 <label>${tip ? "Текст объявления" : trade ? "Сообщение продавцу · по желанию" : "Сообщение"}<textarea name="text" rows="3" maxlength="500" ${trade ? "" : "required"}>${e(f.text)}</textarea></label>
 <small>${icon("lock")} ${tip ? "ГМ видит автора. После одобрения в эфир попадут только псевдоним и объявление." : trade ? "Скидку решит бросок Торговли против фиксера. После оплаты товар появится в инвентаре, чек — в Pulse." : "Ведущий видит персонажа и ответит лично от имени контакта."}</small>
 <button type="submit" class="dn-primary">${trade ? "Отправить предложение" : tip ? "На модерацию" : "Отправить отклик"}</button></form>`
 }
 </div>`;
}

export function filterDarknet(root, term) {
  const input = root.querySelector("[data-ug-search]");
  if (!input) return;
  const q = term.trim().toLowerCase();
  const rows = root.querySelectorAll("[data-ug-row], .ug-stock .dn-slot");
  let matches = 0;
  for (const row of rows) {
    row.hidden = !!q && !row.textContent.toLowerCase().includes(q);
    if (!row.hidden) matches++;
  }
  const count = root.querySelector("[data-ug-count]");
  if (count) count.textContent = String(matches);
  root.querySelector("[data-ug-miss]").hidden = !rows.length || !!matches;
}

export function renderDarknet(ctx, view) {
  const raw = marketOf(ctx.worldState),
    m = { ...raw, lots: raw.lots.map((l) => quotedLot(raw, l, game.user.id)) },
    rows = inbox(raw),
    count = rows.filter((r) => !r.status).length;
  const searching = view.search && !view.form;
  const key = [
    view.page,
    view.category,
    view.stall,
    view.band,
    searching,
    view.form?.kind,
    view.form?.ref,
  ].join("|");
  const head = searching
    ? `<input type="search" data-ug-search maxlength="80" placeholder="${view.page === "shop" ? "Товар или фиксер" : view.page === "orders" ? "Поиск по сделкам" : "Объявление или псевдоним"}" aria-label="Поиск" value="${e(view.term || "")}">${action("search", icon("xmark") + " Закрыть")}`
    : `${symbols.darknet}<b>DARKNET</b>${ctx.isGM ? action("admin", icon("sliders") + " Пульт ГМ") : `<strong>${ctx.hideBalance ? "•••• €$" : cash(ctx.activePersona.eurobucks || 0)}</strong>`}
 ${view.form ? "" : `<button type="button" class="ug-lens" data-dn="search" aria-label="Поиск">${icon("magnifying-glass")}</button>`}`;
  return `<div class="cpr-dn dn-phone under" data-net-view="${e(view.page)}">
 <div class="dn-head">${head}</div>
 <div class="dn-scroll" data-view="${e(key)}">
 ${view.form ? formView(ctx, m, rows, view) : view.page === "shop" ? shop(m, rows, view, ctx.contactsById) : view.page === "orders" ? orders(rows, m, ctx) : feed(m, rows, ctx.isGM, view)}
 ${searching ? " <p data-ug-miss hidden>Совпадений нет. Попробуй другое имя или измени фильтр.</p>" : ""}</div>
 <nav aria-label="Даркнет">${[
   ["feed", "Эфир"],
   ["shop", "Рынок"],
   ["orders", "Сделки"],
 ]
   .map(([id, label]) =>
     action(
       "page",
       symbols[id] + label + (id === "orders" && count ? `<span>${count}</span>` : ""),
       id,
       view.page === id ? "dn-on" : "",
     ),
   )
   .join("")}</nav>
 </div>`;
}

export async function handleDarknet(phone, btn) {
  const { dn, key } = btn.dataset;
  const v = phone.route === APP_ROUTES.BROWSER ? phone.browser.current : phone.darknet;
  if (dn === "admin") {
    if (game.user.isGM) (await import("./broker.js")).openBroker(phone);
    return;
  }
  if (dn === "page") {
    delete v.listPosition;
    if (phone.route === APP_ROUTES.BROWSER)
      phone.browser.visit(
        { shop: "darknet.nc/market", orders: "darknet.nc/orders", feed: "darknet.nc" }[key],
      );
    v.search = false;
    v.term = "";
    v.stall = "";
    v.band = "";
    v.category = "";
    v.page = key;
    v.form = null;
  }
  if (dn === "search") {
    v.search = !v.search;
    v.term = "";
  }
  if (dn === "band") {
    if (phone.route === APP_ROUTES.BROWSER && phone.browser.url.startsWith("darknet.nc/air/"))
      phone.browser.visit("darknet.nc");
    v.band = key;
  }
  if (dn === "group") {
    if (phone.route === APP_ROUTES.BROWSER && phone.browser.url.startsWith("darknet.nc/market/"))
      phone.browser.visit("darknet.nc/market");
    v.category = key;
  }
  if (dn === "back") v.form = null;
  if (["buy", "contact", "tip"].includes(dn)) {
    const list = phone.rootEl.querySelector(".dn-scroll");
    if (!v.form && list) v.listPosition = { key: list.dataset.view, top: list.scrollTop };
    const m = marketOf(getWorldState()),
      lot = quotedLot(
        m,
        m.lots.find((l) => l.id === key),
        game.user.id,
      );
    v.alias ||= "Тень-" + Math.floor(10 + Math.random() * 90);
    v.form = {
      kind: dn,
      ref: key,
      price: lot?.price,
      fixerId: sellerId(lot),
      revision: lot?.revision ?? 0,
      repRevision: lot?.repRevision ?? 0,
      alias: v.alias,
      text: "",
    };
  }
  if (dn === "cancel") {
    btn.disabled = true;
    try {
      await sendRequest(getWorldState(), { kind: dn, ref: key });
    } catch (err) {
      error(err);
    }
  }
  phone.render();
  if (dn === "search" && v.search) phone.rootEl.querySelector("[data-ug-search]")?.focus();
}
export async function submitDarknet(phone, form) {
  const v = phone.route === APP_ROUTES.BROWSER ? phone.browser.current : phone.darknet;
  if (!v.form || v.busy) return;
  const draft = v.form;
  v.busy = true;
  form.querySelector("button[type=submit]").disabled = true;
  try {
    await sendRequest(getWorldState(), { ...draft, ...Object.fromEntries(new FormData(form)) });
    if (v.form === draft) {
      delete v.listPosition;
      v.alias = draft.alias;
      v.page = "orders";
      v.search = false;
      v.term = "";
      if (v === phone.browser.current) phone.browser.visit("darknet.nc/orders");
      v.form = null;
    }
  } catch (err) {
    error(err);
  } finally {
    v.busy = false;
    phone.render();
  }
}
