import { escapeHtml as e, formatRelativeTime } from "../../state/utils.js";
import { cash, inbox, marketOf } from "../../state/darknet.js";
import { receiptThread } from "../../state/market-fixers.js";
import { face, starred } from "./messenger.js";
import { icon } from "../story.js";

// Fine engraved contours stay sharp at every phone scale.
const engraving = `<svg viewBox="0 0 360 184" aria-hidden="true" fill="none" stroke="currentColor" stroke-width=".8">
${Array.from({ length: 36 }, (_, i) => `<path d="M${114 + 5 * i} -20 C${272 + i * 8} 12 ${186 - i * 6} 164 ${420 - i * 7} 212"/>`).join("")}</svg>`;
export function renderWalletView(ctx) {
  const { lang, worldState, activePersona: me, contacts, contactsById, isGM, hideBalance: hide } = ctx;
  const tr = (a, b) => (lang === "ru" ? a : b);
  const fav = starred(me.id, "people");
  const rows = [],
    monitor = [];
  for (const tx of worldState.transfers ?? []) {
    const plus = tx.toId === me.id;
    if (!plus && tx.fromId !== me.id) {
      if (isGM)
        monitor.push({
          name: tx.fromName + " → " + tx.toName,
          detail: tx.reason,
          amount: tx.amount,
          at: tx.timestamp,
        });
      continue;
    }
    const peer = plus ? tx.fromId : tx.toId;
    rows.push({
      peer,
      name: plus ? tx.fromName : tx.toName,
      detail: tx.reason || tr("Перевод", "Transfer"),
      plus,
      amount: tx.amount,
      at: tx.timestamp,
    });
  }
  for (const r of inbox(marketOf(worldState))) {
    if (r.status !== "done" || !me.actorId || me.actorId !== r.actorId || !r.fixerId) continue;
    const thread = receiptThread(r);
    rows.push({
      peer: r.fixerId,
      name: r.name,
      detail: contactsById.get(r.fixerId)?.name || tr("Рынок", "Market"),
      amount: r.price,
      plus: r.kind === "sell",
      at: r.resolvedAt || r.at,
      thread: worldState.chats.some((c) => c.id === thread && c.memberIds.includes(me.id)) ? thread : "",
    });
  }
  rows.sort((a, b) => b.at - a.at);
  const recent = new Set(rows.map((r) => r.peer));
  const people = [...new Set([...fav, ...recent, ...contacts.map((c) => c.id)])]
    .map((id) => contactsById.get(id))
    .filter((c) => c && c.id !== me.id);
  const amount = (n) => (hide ? "•••• €$" : cash(n));
  const render = ({ peer, name, detail, amount: n, at, plus, thread }) => {
    const tag = thread ? "button" : "div";
    const contact = contactsById.get(peer);
    return `<${tag} class="pay-line" ${thread ? `type="button" data-open-chat="${e(thread)}"` : ""}>
 ${contact ? face(contact) : icon("money-bill-transfer")}<span><strong>${e(name)}</strong><small>${e([detail, formatRelativeTime(at, Date.now(), lang)].filter(Boolean).join(" · "))}</small></span><b class="${plus ? "credit" : ""}">${plus === undefined ? "" : plus ? "+" : "−"}${amount(n)}</b>${thread ? icon("chevron-right") : ""}</${tag}>`;
  };
  const title = hide ? tr("Показать суммы", "Show amounts") : tr("Скрыть суммы", "Hide amounts");
  return `<section class="cpr-app-view cpr-wallet-view ncpay"><header>
 <h2><i></i>NC<span>Pay</span></h2>
 <button type="button" data-pay-hide aria-label="${title}" title="${title}" aria-pressed="${hide}">${icon(hide ? "eye-slash" : "eye")}</button></header>
 <div class="cpr-scroll-body"><section class="pay-card">${engraving}
 <div><small>${me.actorId ? tr("Доступно", "Available") : tr("Служебный счёт", "Business account")}</small>${icon("wifi")}</div>
 <strong>${me.actorId ? amount(me.eurobucks || 0) : "NC BANK"}</strong>
 <div><span>${e(me.name)}<small>${e(me.handle)}</small></span><b>€$</b></div></section>
 <div class="pay-ops"><button type="button" data-action="open-transfer-modal">${icon("arrow-up")}${tr("Перевести", "Send")}</button><button type="button" data-nav-route="darknet" data-nav-params='{"page":"orders"}'>${icon("receipt")}${tr("Мои заказы", "My orders")}</button></div>
 ${
   people.length
     ? `<h4>${tr("Быстрый перевод", "Quick transfer")}</h4>
 <div class="pay-rail">${people.map((c) => `<button type="button" title="${e(c.name)}" data-action="open-transfer-modal" data-transfer-target="${e(c.id)}">${face(c)}<span>${e(c.name.split(" ")[0])}</span></button>`).join("")}</div>`
     : ""
 }
 <h4>${tr("Операции", "Activity")}</h4>
 ${rows.length ? rows.map(render).join("") : `<div class="pay-empty">${icon("receipt")}<span>${tr("Пока нет операций", "No activity yet")}<small>${tr("Здесь появятся переводы и расчёты с фиксерами.", "Transfers and fixer deals will appear here.")}</small></span></div>`}
 ${monitor.length ? `<details><summary>${tr("Все переводы мира", "World transfers")}</summary>${monitor.map(render).join("")}</details>` : ""}</div></section>`;
}
