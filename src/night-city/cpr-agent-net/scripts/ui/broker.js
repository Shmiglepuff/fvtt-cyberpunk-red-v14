import { withFeature } from "../../../../modules/night-city/registry.js";
import { dispatchAction, getWorldState, onStateChange } from "../state/socket-sync.js";
import { marketContacts, sellerFor, sellerId } from "../state/market-fixers.js";
import { wallet, locked } from "../state/fixer-funds.js";
import {
  walletList,
  walletEditor,
  updateWallet,
  budgetSummary,
  specialtyEditor,
  updateRates,
} from "./fixer-wallets.js";
import { specialty, types, affectedBids } from "../state/specialties.js";
import { standing, reputationBids } from "../state/reputation.js";
import { reputationList, repEditor, renderScore, repNote } from "./rep-view.js";
let repFixer = "";
import { openDeal } from "./negotiation.js";
import { canAccept } from "../state/trade-roll.js";
import { buildStarterNpcs } from "../data/starter-pack.js";
import {
  cash,
  inbox,
  marketOf,
  modes,
  sections,
  channels,
  seed,
  itemSource,
  allowedTrade,
  marketCommand as pack,
} from "../state/darknet.js";
import { escapeHtml as e, formatShortTime } from "../state/utils.js";
import { mask, action, choice, badge, statusLabel, thumb } from "./darknet.js";
import { icon, photo } from "./story.js";
import { pins, options } from "./director-drafts.js";

let panel,
  app,
  page = "queue",
  editing = null,
  confirmation = null,
  busy = false;
const current = () => marketOf(getWorldState());
const rows = () => inbox(current());
const warn = (msg) => globalThis.ui?.notifications?.warn(msg);
const btn = (cmd, label, key = "", style = "") => action(cmd, label, key, style);
const getName = (r) => game.actors.get(r.actorId)?.name || game.users.get(r.author)?.name || "Игрок";
const primary = (cmd, label, key) => btn(cmd, label, key, "dn-primary");
const contacts = () => marketContacts(getWorldState());
const builtIn = new Set(buildStarterNpcs().map((c) => c.id));
function fixerOptions(list, id) {
  const groups = [
    ["Мои НИП", []],
    ["Стартовые контакты", []],
    ["НИП мира", []],
  ];
  for (const c of list.values()) {
    const index = c.source === "foundry-actor" ? 2 : builtIn.has(c.id) ? 1 : 0;
    groups[index][1].push({ id: c.id, name: `${c.name} · ${c.handle}` });
  }
  return groups
    .map(([title, group]) =>
      group.length ? `<optgroup label="${title}">${options(group, id)}</optgroup>` : "",
    )
    .join("");
}
function fixerPreview(npc) {
  return npc
    ? `${photo(npc.avatar)}<span><b>${e(npc.name)}</b><small>${e(npc.handle)} · ${e(npc.role)}</small></span>`
    : "Контакт недоступен. Выбери другого НИП.";
}
function fixerPicker(lot) {
  const list = contacts(),
    id = lot
      ? sellerId(lot)
      : [...list.values()].find((c) => c.source === "custom" && !builtIn.has(c.id))?.id ||
        list.keys().next().value;
  return `<div class="dn-fixer-picker">
 <div class="dn-fixer-preview">${fixerPreview(list.get(id))}</div>
 <label>Фиксер<select name="fixerId" required>${!list.has(id) ? '<option value="">Выбери контакт</option>' : ""}${fixerOptions(list, id)}</select></label>
 </div><small>После выдачи товара покупатель получит личное сообщение от фиксера. Новых НИП можно создать в «Контактах» Агента.</small>`;
}
const input = (name, label, opts = "", val = "") =>
  `<label>${label}<input name="${name}" ${opts} value="${e(val)}" required></label>`;
const field = (name, label, opts = "") => `<label>${label}<select name="${name}">${opts}</select></label>`;
const textArea = (label) =>
  `<label>${label}<textarea name="body" rows="3" maxlength="500" required></textarea></label>`;
const rowTitle = (title, extra = "") => `<div class="dn-tools"><h3>${title}</h3>${extra}</div>`;
const instructions = (list) => `<div class="dn-welcome">
 ${rowTitle("Ночной завоз")}
 <p>Пять лотов из компендиумов RED и две зацепки для начала игры. Ведущий выбирает, кому продать последний товар.</p>
 ${seed()
   .lots.map(
     (l) =>
       `<div class="dn-preview-line">${thumb(l)}<span><b>${e(l.name)}</b><small>${e(sellerFor(l, list)?.name || "Выбери фиксера")}</small></span><small>×${l.stock}</small><strong>${cash(l.price)}</strong></div>`,
   )
   .join("")}
 ${primary("start", "Добавить партию и открыть рынок")}</div>`;

function side(m, pending) {
  const counts = [pending, m.lots.length, null, null, m.posts.length];
  return `<aside>
 <div class="dn-art"><div>${mask}<div><small>NETWATCH</small><strong>Даркнет</strong></div></div></div>
 <nav>${[
   ["queue", "Заявки", "inbox"],
   ["goods", "Товары", "boxes-stacked"],
   ["wallets", "Фиксеры", "wallet"],
   ["reputations", "Репутация", "handshake"],
   ["posts", "Эфир", "tower-broadcast"],
   ["log", "Архив", "receipt"],
 ]
   .map(([key, title, fa], i) =>
     btn("tab", icon(fa) + title + `<b>${counts[i] ?? ""}</b>`, key, page === key ? "dn-on" : ""),
   )
   .join("")}</nav>
 <div class="dn-modes"><small>Режим рынка</small>
 ${Object.entries(modes)
   .map(([id, title]) =>
     btn(
       "mode",
       icon({ open: "store", closed: "lock", raid: "triangle-exclamation" }[id]) + title,
       id,
       (m.mode === id ? "dn-on " : "") + (id === "raid" ? "dn-red" : ""),
     ),
   )
   .join("")}
 </div>
 ${!m.seeded ? btn("tab", "Ночной завоз", "launch", "dn-special") : ""}
 ${btn("phone", icon("mobile-screen") + " Открыть Агент")}</aside>`;
}

function requestCard(r, list) {
  const buyer = game.actors.get(r.actorId),
    sale = r.kind === "sell",
    buy = sale || r.kind === "buy";
  const review = !r.status;
  return `<article class="dn-record">
 <div class="dn-by">${photo(buyer?.img)}<b>${e(getName(r))}</b> <span>@${e(r.alias)}</span><time>${formatShortTime(r.at)}</time></div>
 <strong>${sale ? "Скупка · " + Number(r.quantity) + " шт." : buy ? "Покупка" : r.kind === "tip" ? "На модерации" : "Отклик"}　/　${e(r.name)}</strong>
 ${buy ? `<small>Фиксер · ${e(r.receipt?.sellerName || list.get(r.fixerId)?.name || "Контакт недоступен")}</small>` : ""}
 ${
   buy
     ? `<div class="dn-offer">${r.offer ? thumb(r.offer) : ""}<div>Предложение <b>${cash(r.price)}</b><small>${sale ? "Рынок · " + cash(r.offer.market) : r.offer ? "Витрина　" + cash(r.offer.price) + "　/　Остаток " + r.offer.stock : "Лот снят"}</small></div>
 <div>Баланс <b>${cash(buyer?.system?.wealth?.value ?? 0)}</b></div></div>`
     : badge(r.offer?.group || r.group)
 }
 ${buy && review ? repNote(r.offer.rep) : ""}
 ${sale && review ? `<small class="dn-quote">${e(r.offer.group)} · Ставка ${r.offer.adjustedRate}% · ${r.offer.base ? cash(r.offer.base) + " за партию" : "Цена по договорённости"}</small>` : ""}
 ${r.contest ? `<small>Торговля · Игрок ${r.contest.player.total} / Фиксер ${r.contest.fixer.total}</small>` : ""}
 ${buy && review && list.has(r.fixerId) ? budgetSummary(current(), r) : ""}
 ${r.text ? `<p>${e(r.text)}</p>` : ""}
 ${
   !review
     ? `<small>${e(statusLabel(r))}</small>${r.answer ? `<p>${e(r.answer)}</p>` : ""}`
     : `<div class="dn-acts">${btn("reject", "Отклонить", r.id, "dn-red")}
 ${!buy ? btn("answer", icon("lock") + " Личный ответ", r.id) : list.has(r.fixerId) ? btn("bargain", icon("comments") + " В чат", r.id, "dn-to-chat") : ""}
 ${
   r.side === "fixer"
     ? "<small>Ждём ответ игрока</small>"
     : buy && !canAccept(r)
       ? `<small>${r.contest ? "Своя цена в чате" : "Бросок в чате"}</small>`
       : buy
         ? action(
             "accept",
             (sale ? "Купить за " : "Продать за ") + cash(r.price),
             r.id,
             "dn-primary",
             current().mode !== "open" ||
               !list.has(r.fixerId) ||
               !r.offer?.stock ||
               !allowedTrade() ||
               locked(current(), r.fixerId) ||
               (sale && wallet(current(), r.fixerId).balance < r.price) ||
               (!sale && !(buyer?.system?.wealth?.value >= r.price)),
           )
         : r.kind === "tip"
           ? primary("publish", "В эфир", r.id)
           : ""
 }</div>`
 }
 </article>`;
}
function content(m, all) {
  const queue = all.filter((r) => !r.status),
    locked = m.results.filter((r) => r.status === "locking");
  const list = contacts();
  if (page === "launch" && !m.seeded) return instructions(list);
  if (page === "wallets") return walletList(m, list);
  if (page === "reputations") return reputationList(m, list, repFixer);
  if (page === "goods")
    return `${rowTitle("Прилавок", primary("lot", icon("plus") + " Новый лот"))}
 ${
   m.lots
     .map((l) => {
       const npc = sellerFor(l, list);
       return `<article class="dn-product ${l.secondhand ? "dn-resold" : ""}">${thumb(l)}<div><b>${e(l.name)}</b>
       <strong>${l.secondhand ? `<span class="dn-used">${icon("arrows-rotate")} Скупка</span>` : ""}${cash(l.price)} × ${l.stock}${l.secondhand ? "" : " · " + e(l.group)}</strong>
       <button type="button" class="dn-change-fixer" data-dn="fixer" data-key="${e(l.id)}" title="Сменить фиксера">${photo(npc?.avatar)}<span>${e(npc?.name || "Назначить фиксера")}</span>${icon("pen")}</button></div>
 ${!l.secondhand || l.stock ? btn("price", icon("pen") + " Цена", l.id, "dn-edit-price") : ""}${l.secondhand ? "" : btn("restock", "+1", l.id)}${btn("advertise", "В эфир", l.id)}${btn("removeLot", "Снять", l.id, "dn-red")}</article>`;
     })
     .join("") || "<p>Добавь предмет из компендиума или каталога мира.</p>"
 }`;
  if (page === "posts")
    return `${rowTitle("Тёмный эфир", primary("post", icon("plus") + " В эфир"))}
 ${m.posts.map((p) => `<article class="dn-record"><div class="dn-by">${badge(p.group)} <b>@${e(p.alias)}</b>${btn("removePost", "Снять", p.id, "dn-red")}</div><strong>${e(p.name)}</strong><p>${e(p.body)}</p></article>`).join("") || "<p>Добавь слух, заказ или наводку на лот.</p>"}`;
  if (page === "log")
    return (
      rowTitle("История обращений") +
      (all
        .filter((r) => r.status)
        .map((r) => requestCard(r, list))
        .join("") || "<p>Закрытых заявок пока нет.</p>")
    );
  return `${rowTitle("Входящие", `<small>${queue.length} в очереди</small>`)}
 ${locked.map((lock) => `<div class="dn-warning">Расчёт прерван · ${e(lock.sale ? all.find((x) => x.id === lock.id)?.name || "Скупка" : m.lots.find((l) => l.id === lock.lot)?.name)}<p>Проверь инвентарь и журнал денег. Код сделки ${e(lock.id)}. При подтверждении фиксер напишет игроку.</p><div class="dn-acts">${btn("reverse", lock.sale ? "Вещь у игрока" : "Вернуть в продажу", lock.id)}${btn("finish", lock.sale ? "Уже оплачено" : "Уже выдано", lock.id)}</div></div>`).join("")}
 ${queue.map((r) => requestCard(r, list)).join("") || `<div class="dn-empty">${mask}<b>Нет новых заявок</b><p>Здесь появятся предложения покупателей, объявления и отклики на наводки.</p>${btn("tab", "Перейти к товарам", "goods")}</div>`}`;
}
export function refreshBroker() {
  if (!panel || confirmation || !game.user.isGM) return;
  if (editing) {
    const pick = panel.querySelector('select[name="fixerId"]');
    if (pick) {
      const list = contacts(),
        id = pick.value;
      pick.innerHTML =
        (!list.has(id) ? '<option value="">Выбери контакт</option>' : "") + fixerOptions(list, id);
      panel.querySelector(".dn-fixer-preview").innerHTML = fixerPreview(list.get(id));
    }
    return;
  }
  const m = current(),
    all = inbox(m),
    count = all.filter((r) => !r.status).length;
  const main = panel.querySelector(".dn-work");
  const offset = main.dataset.page === page ? main.scrollTop : 0;
  const sideEl = panel.querySelector(".dn-layout>aside");
  sideEl.outerHTML = side(m, count);
  main.dataset.page = page;
  main.innerHTML =
    (!allowedTrade()
      ? '<div class="dn-warning">В настройках Агента отключены переводы. Продажи недоступны.</div>'
      : "") + content(m, all);
  main.scrollTop = offset;
}
onStateChange(refreshBroker);
Hooks.on("updateActor",withFeature("cpr-agent-net", refreshBroker));
Hooks.on("updateUser",withFeature("cpr-agent-net", refreshBroker));

function priceEditor(lot) {
  const npc = sellerFor(lot, contacts());
  // Only an authenticated private sale receipt supplies the GM's acquisition cost.
  const receipt =
    lot.secondhand && rows().find((x) => x.receipt?.sale && x.receipt.lotId === lot.id)?.receipt;
  const cost = receipt ? receipt.price / receipt.quantity : 0;
  const num = (n) => cash(Math.round(n * 100) / 100);
  return `${rowTitle(lot.secondhand ? "Цена перепродажи" : "Цена на витрине")}
    <div class="dn-pricing" data-pricing data-cost="${cost}">
    <div class="dn-preview-line">${thumb(lot)}<span><b>${e(lot.name)}</b><small>${e(npc?.name || "Фиксер недоступен")} · Остаток ${lot.stock} шт.</small></span></div>
    <div class="dn-pair"><div><small>${cost ? "Выкуп за штуку" : "Категория"}</small><b>${cost ? num(cost) : e(lot.group)}</b></div><div><small>Сейчас на витрине</small><b>${cash(lot.price)}</b></div></div>
    ${input("price", "Новая цена за штуку (€$)", 'type="number" step="1" min="1" max="1000000"', lot.price)}
    <div class="dn-preset">${[-10, 10, 25, 50].map((n) => btn("adjust", (n > 0 ? "+" : "") + n + "%", Math.max(1, Math.min(1000000, Math.round((lot.price * (100 + n)) / 100))))).join("")}</div>
    <div class="dn-price-summary"><small>${cost ? "Разница за штуку" : "Стоимость остатка"}</small><b data-price-total></b></div>
    </div><small>Цена изменится на витрине и в чате фиксера. Уже оплаченные сделки сохранят прежнюю цену.</small>`;
}

function updatePrice() {
  const form = panel.querySelector("[data-pricing]");
  if (!form || editing?.kind !== "price") return;
  const input = form.querySelector("[name=price]"),
    total = form.querySelector("[data-price-total]");
  const price = input.valueAsNumber,
    cost = Number(form.dataset.cost);
  const delta = cost ? Math.round((price - cost) * 100) / 100 : price * editing.r.stock;
  total.textContent = input.validity.valid ? (cost && delta > 0 ? "+" : "") + cash(delta) : "—";
  total.classList.toggle("dn-loss", delta < 0);
}

function edit(kind, r) {
  const m = current();
  const main = panel.querySelector(".dn-work");
  editing = { kind, r };
  const world = (game.items?.contents || []).filter((i) =>
    [
      "gear",
      "drug",
      "weapon",
      "ammo",
      "armor",
      "cyberdeck",
      "cyberware",
      "program",
      "itemUpgrade",
      "vehicle",
    ].includes(i.type),
  );
  let fields = "";
  if (kind === "reputation") {
    fields = repEditor(r, contacts().get(r.fixerId));
  } else if (kind === "specialty") {
    fields = specialtyEditor(r, contacts().get(r.id));
  } else if (kind === "wallet") {
    fields = walletEditor(r, contacts().get(r.id));
  } else if (kind === "price") {
    fields = priceEditor(r);
  } else if (kind === "fixer") {
    fields = `${rowTitle("Сменить фиксера")}<div class="dn-preview-line">${thumb(r)}<b>${e(r.name)}</b><strong>${cash(r.price)}</strong></div>${fixerPicker(r)}`;
  } else if (kind === "post") {
    fields = `${rowTitle("Новое объявление")}
 <div class="dn-pair">${field("group", "Раздел", choice(channels))}${input("alias", "Псевдоним", 'maxlength="28"', "Посредник")}</div>
 ${input("name", "Заголовок", 'maxlength="75"')}${textArea("Сообщение")}
 ${field("link", "Связанный товар", '<option value="">Без товара</option>' + options(m.lots))}
 ${field("pin", "Публичная точка на карте", '<option value="">Без метки</option>' + options(pins()))}`;
  } else if (kind === "lot") {
    fields = `${rowTitle("Новый лот")}
 <div class="dn-drop" data-drop>${icon("box-open")} Перетащи предмет из компендиума или каталога мира</div>
 ${field("uuid", "Или выбери из списка", '<option value="">Выбрать предмет</option><optgroup label="Базовый набор">' + options(seed().lots.map((l) => ({ id: l.uuid, name: l.name }))) + '</optgroup><optgroup label="Предметы мира">' + options(world.map((w) => ({ id: w.uuid, name: w.name }))) + "</optgroup>")}
 <div class="dn-pair">${input("name", "Название на витрине", 'maxlength="75"')}${field("group", "Категория", choice(sections))}</div>
 ${fixerPicker()}
 <div class="dn-pair">${input("price", "Цена за штуку", 'type="number" min="1" max="1000000"')}${input("stock", "Количество", 'type="number" min="1" max="999"', 1)}</div>
 <label>Описание<textarea name="body" rows="2" maxlength="500"></textarea></label>`;
  } else {
    fields = `${rowTitle(kind === "reject" ? "Отказ" : "Личный ответ")}<b>${e(getName(r))}　/　${e(r.name)}</b><p>${e(r.text)}</p>
 <label>Сообщение от ${e(r.offer?.alias || "посредника")}<textarea name="reply" rows="5" maxlength="500" ${kind === "answer" ? "required" : ""}></textarea></label><small>Шёпот игроку. Заявка закроется.</small>`;
  }
  const submitLabel =
    {
      price: "Сохранить цену",
      wallet: "Сохранить настройки",
      specialty: "Сохранить специализацию",
      reputation: "Сохранить репутацию",
      fixer: "Сохранить",
      post: "Опубликовать",
      lot: "Выставить",
      reject: "Отклонить",
    }[kind] || "Ответить";
  main.innerHTML = `<form>${fields}<div class="dn-acts">${btn("back", "Отмена")}<button class="dn-primary" type="submit">${submitLabel}</button></div></form>`;
  if (kind === "wallet") updateWallet(panel);
  if (kind === "specialty") updateRates(panel);
  if (kind === "reputation") renderScore(panel, r.score);
  if (kind === "price") {
    updatePrice();
    main.querySelector("[name=price]").select();
  }
  main.scrollTop = 0;
}
async function selectItem(uuid) {
  const form = panel.querySelector("form");
  if (!form || !uuid) return;
  const pick = form.elements.namedItem("uuid");
  try {
    const item = await itemSource(uuid);
    if (!form.isConnected) return;
    if (![...pick.options].some((o) => o.value === uuid)) pick.add(new Option(item.name, uuid));
    pick.value = uuid;
    form.querySelector("[data-drop]").innerHTML = thumb({ image: item.img }) + e(item.name);
    form.elements.namedItem("name").value = String(item.name).slice(0, 75);
    form.elements.namedItem("price").value = Math.max(1, Math.trunc(item.system.price?.market || 1));
    form.elements.namedItem("group").value =
      { cyberware: "Хром", cyberdeck: "Техника", program: "Техника", drug: "Медицина" }[item.type] ||
      "Снаряжение";
  } catch (err) {
    pick.value = "";
    warn(err.message);
  }
}

function ask(command, label, caption) {
  confirmation = command;
  const box = panel.querySelector(".dn-ask");
  box.hidden = false;
  panel.querySelector(".dn-layout").inert = true;
  box.innerHTML = `<p>${e(label)}</p><div class="dn-acts">${btn("back", "Отмена")}${primary("yes", caption)}</div>`;
  box.querySelector("button").focus();
}
function reset() {
  confirmation = editing = null;
  panel.querySelector(".dn-ask").hidden = true;
  panel.querySelector(".dn-layout").inert = false;
  refreshBroker();
}
async function run(command) {
  if (busy) return;
  busy = true;
  try {
    const result = await dispatchAction("market", command);
    if (!result?.ok) throw new Error("Нет прав на управление рынком.");
    if (["start", "lot"].includes(command.op)) page = "goods";
    if (command.op === "post") page = "posts";
    if (panel) reset();
  } catch (err) {
    warn(err.message);
    if (
      panel &&
      (!editing || confirmation || ["price", "wallet", "specialty", "reputation"].includes(editing.kind))
    )
      reset();
  } finally {
    busy = false;
  }
}

async function act(op, id) {
  const m = current();
  if (busy || !game.user.isGM) return;
  if (op === "close") {
    panel.remove();
    panel = editing = confirmation = null;
    return;
  }
  if (op === "back" && confirmation && ["specialty", "reputation"].includes(editing?.kind)) {
    confirmation = null;
    panel.querySelector(".dn-ask").hidden = true;
    panel.querySelector(".dn-layout").inert = false;
    panel.querySelector("form [type=submit]").focus();
    return;
  }
  if (op === "back") return reset();
  if (op === "yes" && confirmation) return run(confirmation);
  if (confirmation) return;
  if (op === "phone") {
    app.open("darknet", { page: page === "goods" ? "shop" : "feed" });
    app.rootEl.style.zIndex = String(+panel.style.zIndex + 1);
    return;
  }
  if (op === "tab") {
    editing = null;
    page = id;
    refreshBroker();
    return;
  }
  if (op === "mode" && m.mode !== id) return run({ op, mode: id });
  if (op === "mode") return;
  if (op === "repEdit") {
    repFixer = panel.querySelector("[name=repFixer]").value;
    if (contacts().has(repFixer) && game.users.get(id) && !locked(m, repFixer))
      return edit("reputation", standing(m, repFixer, id));
    return refreshBroker();
  }
  if (op === "repStep" && editing?.kind === "reputation") return renderScore(panel, Number(id));
  if (op === "specialty") {
    if (contacts().has(id) && !locked(m, id)) return edit(op, specialty(m, id));
    return refreshBroker();
  }
  if ((op === "rate" || op === "rates") && editing?.kind === "specialty") return updateRates(panel, id);
  if (op === "wallet" || op === "walletBid") {
    const bid = op === "walletBid" ? rows().find((x) => x.id === id && !x.status) : null;
    const fixerId = op === "walletBid" ? bid?.fixerId : id;
    if (contacts().has(fixerId) && !locked(m, fixerId))
      return edit("wallet", { ...wallet(m, fixerId), bid: bid?.kind === "sell" ? bid : null });
    return refreshBroker();
  }
  if (op === "markup" && editing?.kind === "wallet") {
    panel.querySelector("[name=markup]").value = id;
    return updateWallet(panel);
  }
  if (op === "adjust" && editing?.kind === "price") {
    panel.querySelector("[data-pricing] [name=price]").value = id;
    return updatePrice();
  }
  if (op === "fixer" || op === "price") {
    const lot = m.lots.find((l) => l.id === id);
    if (lot) return edit(op, lot);
    return refreshBroker();
  }
  if (op === "advertise") {
    const lot = m.lots.find((l) => l.id === id);
    if (!lot) return;
    edit("post");
    const fields = panel.querySelector("form").elements;
    for (const key of ["name", "body"]) fields.namedItem(key).value = lot[key];
    fields.namedItem("alias").value = sellerFor(lot, contacts())?.handle.replace(/^@/, "") || lot.alias;
    fields.namedItem("link").value = id;
    return;
  }
  if (op === "lot" || op === "post") return edit(op);
  if (op === "start")
    return ask(
      { op },
      "Всем игрокам станут доступны пять лотов и две наводки. Переводов пока не будет.",
      "Открыть рынок",
    );
  if (op === "removeLot" || op === "removePost")
    return ask(
      { op, id },
      "Снять с публикации? Все открытые заявки по этой позиции закроются без оплаты.",
      "Снять",
    );
  if (op === "restock") return run({ op, id });
  if (op === "finish" || op === "reverse")
    return ask(
      { op: "reconcile", id, returnStock: op === "reverse" },
      "Проверь инвентарь и баланс. Повторного перевода не будет.",
      "Подтвердить",
    );
  const r = rows().find((x) => x.id === id && !x.status);
  if (!r) return refreshBroker();
  if (op === "bargain") {
    try {
      await openDeal(app, r);
      if (panel) app.rootEl.style.zIndex = String(+panel.style.zIndex + 1);
    } catch (error) {
      warn(error.message);
    }
    return;
  }
  if (op === "reject" || op === "answer") return edit(op, r);
  if (op === "accept")
    return ask(
      pack(op, r),
      r.kind === "sell"
        ? `${getName(r)} отдаст «${r.name}» × ${r.quantity}. Перечислить игроку ${cash(r.price)}? У фиксера останется ${cash(wallet(m, r.fixerId).balance - r.price)}.`
        : `${getName(r)} получит «${r.name}» × 1. Фиксер ${contacts().get(r.fixerId)?.name} напишет в личку. Списать ${cash(r.price)} с листа персонажа?`,
      r.kind === "sell" ? "Купить" : "Продать",
    );
  if (op === "publish")
    return ask(pack(op, r), `Весь город увидит объявление «${r.name}» от @${r.alias}.`, "Опубликовать");
}
function bind(el) {
  el.addEventListener("input", (ev) => {
    if (ev.target.closest("[data-pricing]")) updatePrice();
    if (ev.target.name === "markup") updateWallet(panel);
  });
  el.addEventListener("pointerdown", () => {
    if (+app.rootEl?.style.zIndex > +el.style.zIndex) el.style.zIndex = String(+app.rootEl.style.zIndex + 1);
  });
  el.addEventListener("click", (ev) => {
    const b = ev.target.closest("[data-dn]");
    if (b) void act(b.dataset.dn, b.dataset.key);
  });
  el.addEventListener("submit", (ev) => {
    ev.preventDefault();
    if (!editing || busy) return;
    const { r, kind } = editing;
    const data = Object.fromEntries(new FormData(ev.target));
    if (kind === "reputation") {
      const score = Number(data.score);
      if (score === r.score) return reset();
      const bids = reputationBids(rows(), r.fixerId, r.userId);
      const cmd = {
        op: kind,
        id: r.fixerId,
        userId: r.userId,
        revision: r.revision,
        score,
        closeBids: bids.map((x) => x.id),
      };
      if (bids.length)
        return ask(
          cmd,
          `Открытых заявок между игроком и фиксером · ${bids.length}. При смене репутации они закроются без оплаты. Остальные сделки продолжатся.`,
          "Изменить и закрыть заявки",
        );
      return void run(cmd);
    }
    if (kind === "specialty") {
      const rates = Object.fromEntries(
        types
          .filter((type) => Object.hasOwn(data, "rate-" + type))
          .map((type) => [type, Number(data["rate-" + type])]),
      );
      const bids = affectedBids(rows(), r.id, rates);
      const cmd = {
        op: kind,
        id: r.id,
        revision: r.revision,
        name: data.specialtyName,
        rates,
        closeBids: bids.map((x) => x.id),
      };
      if (bids.length)
        return ask(
          cmd,
          `Изменение условий закроет заявки в затронутых категориях (${bids.length}). Вещи и деньги останутся у владельцев.`,
          "Изменить и закрыть заявки",
        );
      return void run(cmd);
    }
    if (kind === "wallet")
      return void run({
        op: kind,
        id: r.id,
        revision: r.revision,
        balance: Number(data.balance),
        markup: Number(data.markup),
      });
    if (kind === "fixer" || kind === "price") {
      const pricing = kind === "price";
      if (pricing ? Number(data.price) === r.price : sellerId(r) === data.fixerId) return reset();
      const bids = rows().filter((x) => !x.status && x.kind === "buy" && x.ref === r.id);
      const cmd = {
        op: kind,
        id: r.id,
        ...(pricing ? { price: Number(data.price), revision: r.revision ?? 0 } : { fixerId: data.fixerId }),
        closeBids: bids.map((x) => x.id),
      };
      if (bids.length)
        return ask(
          cmd,
          `Открытых заявок на этот лот · ${bids.length}. При смене ${pricing ? "цены" : "фиксера"} они закроются без списания. Покупатели смогут подать новые.`,
          "Сменить и закрыть заявки",
        );
      return void run(cmd);
    }
    void run({ ...data, ...(r ? pack(kind, r) : { op: kind }) });
  });
  el.addEventListener("change", (ev) => {
    if (ev.target.name === "repFixer") {
      repFixer = ev.target.value;
      return refreshBroker();
    }
    if (ev.target.name === "fixerId")
      panel.querySelector(".dn-fixer-preview").innerHTML = fixerPreview(contacts().get(ev.target.value));
    if (ev.target.name === "uuid") void selectItem(ev.target.value);
  });
  el.addEventListener("dragover", (ev) => {
    if (editing?.kind === "lot") {
      ev.preventDefault();
      ev.stopPropagation();
    }
  });
  el.addEventListener("drop", (ev) => {
    if (editing?.kind !== "lot") return;
    ev.preventDefault();
    ev.stopPropagation();
    try {
      const data = JSON.parse(ev.dataTransfer.getData("text/plain"));
      if (data.type !== "Item" || !data.uuid) throw new Error();
      void selectItem(data.uuid);
    } catch {
      warn("Перетащи предмет из каталога или компендиума.");
    }
  });
  el.addEventListener("keydown", (ev) => {
    ev.stopPropagation();
    if (ev.key === "Escape") {
      ev.preventDefault();
      void act(editing || confirmation ? "back" : "close");
    }
  });
  const header = el.querySelector("header");
  header.onpointerdown = (ev) => {
    if (ev.target.closest("button") || ev.button !== 0) return;
    const dx = ev.clientX - el.offsetLeft,
      dy = ev.clientY - el.offsetTop;
    header.setPointerCapture(ev.pointerId);
    header.onpointermove = (p) => {
      el.style.left = Math.max(0, Math.min(innerWidth - el.offsetWidth, p.clientX - dx)) + "px";
      el.style.top = Math.max(0, Math.min(innerHeight - el.offsetHeight, p.clientY - dy)) + "px";
    };
    header.onlostpointercapture = () => {
      header.onpointermove = null;
    };
  };
}
export function openBroker(phone) {
  if (!game.user.isGM) return;
  app = phone;
  if (!panel) {
    page = rows().some((r) => !r.status)
      ? "queue"
      : !current().seeded && !current().lots.length
        ? "launch"
        : "goods";
    panel = document.createElement("aside");
    panel.className = "cpr-dn dn-broker";
    panel.tabIndex = -1;
    panel.setAttribute("role", "dialog");
    panel.setAttribute("aria-label", "Даркнет · Пульт ГМ");
    panel.innerHTML = `<header>${mask}<b>NETWATCH</b><strong>Чёрный рынок</strong><button type="button" aria-label="Закрыть" data-dn="close">${icon("xmark")}</button></header>
 <div class="dn-layout"><aside></aside><div class="dn-work"></div></div><div class="dn-ask" hidden></div>`;
    document.body.append(panel);
    bind(panel);
  }
  panel.style.zIndex = String(
    Math.max(
      115,
      ...[...document.querySelectorAll(".application,.cpr-agent-phone,.nw-director")].map(
        (el) => parseInt(getComputedStyle(el).zIndex) || 0,
      ),
    ) + 1,
  );
  refreshBroker();
  panel.focus({ preventScroll: true });
  fit();
}
function fit() {
  if (!panel) return;
  if (panel.offsetLeft + panel.offsetWidth > innerWidth)
    panel.style.left = Math.max(0, innerWidth - panel.offsetWidth - 8) + "px";
  if (panel.offsetTop + panel.offsetHeight > innerHeight)
    panel.style.top = Math.max(0, innerHeight - panel.offsetHeight - 8) + "px";
}
window.addEventListener("resize", fit);
