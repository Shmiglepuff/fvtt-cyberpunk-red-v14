import { wallet, locked, resalePrice, MAX_MARKUP, MAX_BALANCE } from "../state/fixer-funds.js";
import { buysGear } from "../state/resale.js";
import { cash } from "../state/darknet.js";
import { escapeHtml as e } from "../state/utils.js";
import { icon, photo } from "./story.js";
import { action } from "./darknet.js";
import { specialty, types, kinds, MAX_RATE } from "../state/specialties.js";

function identity(npc, subtitle = npc.handle) {
  return `<span class="dn-wallet-id"><span>${photo(npc.avatar) || icon("user")}</span><span><b>${e(npc.name)}</b><small>${e(subtitle)}</small></span></span>`;
}

export function walletList(m, list) {
  const fixers = [...list.values()].filter((c) => buysGear(c, m) || m.wallets?.some((w) => w.id === c.id));
  const rows = fixers.map((npc) => {
    const w = wallet(m, npc.id),
      busy = locked(m, npc.id);
    const profile = specialty(m, npc.id);
    const title = Object.keys(profile.rates).length ? profile.name : "Скупка отключена";
    return `<article class="dn-fixer-row">${action("specialty", identity(npc, title) + icon("sliders"), npc.id, "dn-specialty", busy)}${action(
      "wallet",
      `<strong class="${w.balance === 0 ? "dn-broke" : ""}">${busy ? "На проверке" : cash(w.balance)}</strong>
      <span class="dn-markup">+${w.markup}%</span>${icon(busy ? "lock" : "pen")}`,
      npc.id,
      "dn-wallet-row",
      busy,
    )}</article>`;
  });
  return `<div class="dn-tools"><h3>Фиксеры</h3></div>
    <p class="dn-wallet-intro">Нажми на имя, чтобы выбрать категории и цены скупки. Справа можно изменить бюджет и наценку при перепродаже.</p>
    <div class="dn-wallet-list"><div class="dn-wallet-head"><span>Фиксер и специализация</span><span>Бюджет</span><span>Наценка</span></div>
    ${rows.join("") || "<p>Создай контакт с ролью «Фиксер» или назначь продавца в разделе «Товары».</p>"}</div>`;
}

export function specialtyEditor(profile, npc) {
  return `<div class="dn-tools"><h3>Специализация</h3><span data-rate-count></span></div>
   <div class="dn-profile-head">${identity(npc)}<label>Название для игроков<input name="specialtyName" maxlength="36" value="${e(profile.name)}" required></label></div>
   <div class="dn-rate-tools"><b>Выкуп от рыночной цены</b>${action("rates", "Все", "all")}${action("rates", "Снять все", "none")}</div>
   <div class="dn-rate-grid">${types
     .map((type) => {
       const value = profile.rates[type];
       return `<div class="dn-rate-row">
       <button type="button" data-dn="rate" data-key="${type}" aria-pressed="${!!value}"><span>${icon("check")}</span>${kinds[type]}</button>
       <input aria-label="${kinds[type]} · процент выкупа" name="rate-${type}" type="number" step="1" min="1" max="${MAX_RATE}" value="${value ?? 50}" required ${value ? "" : "disabled"}><span>%</span>
     </div>`;
     })
     .join("")}</div>
   <small>Выбери категории и укажи от 1 до ${MAX_RATE}% для каждой. Игрок увидит стартовую цену и сможет торговаться. Без категорий скупка отключена.</small>`;
}

export function updateRates(panel, key) {
  const rows = panel.querySelectorAll(".dn-rate-row");
  let count = 0;
  for (const row of rows) {
    const button = row.querySelector("button"),
      input = row.querySelector("input");
    if (key === button.dataset.key) input.disabled = !input.disabled;
    if (key === "all" || key === "none") input.disabled = key === "none";
    button.setAttribute("aria-pressed", String(!input.disabled));
    if (!input.disabled) count++;
  }
  panel.querySelector("[data-rate-count]").textContent = count
    ? "Выбрано · " + count + " / " + rows.length
    : "Скупка отключена";
}

export function walletEditor(w, npc) {
  const bid = w.bid;
  const quantity = bid?.quantity ?? 1,
    total = bid?.price ?? 100;
  return `<div class="dn-tools"><h3>Бюджет фиксера</h3></div>
  <div class="dn-pricing dn-wallet-edit">
    <div class="dn-wallet-top">${identity(npc)}<span><small>Сейчас в кассе</small><b>${cash(w.balance)}</b></span></div>
    <div class="dn-pair">
      <label>Бюджет (€$)<input type="number" name="balance" required value="${w.balance}" min="0" max="${MAX_BALANCE}" step="1"></label>
      <label>Наценка при продаже (%)<input type="number" name="markup" required value="${w.markup}" min="0" max="${MAX_MARKUP}" step="1"></label>
    </div>
    <div class="dn-preset">${[0, 10, 25, 50, 100].map((n) => action("markup", n === 0 ? "0%" : "+" + n + "%", n)).join("")}</div>
    <div class="dn-sample" data-total="${total}" data-qty="${quantity}">
    ${bid ? `<small>${e(bid.name)} · ${quantity} шт. за ${cash(total)}</small>` : ""}
    <span><small>${bid ? "Выкуп за штуку" : "Пример выкупа"}</small><b>${cash(Math.round((total * 100) / quantity) / 100)}</b></span>${icon("arrow-right")}<span><small>На витрине за штуку</small><b data-sample></b></span></div>
    <small>Наценка применяется к цене после торга. Уже выставленные товары сохранят свои цены.</small>
  </div>
  <small>Бюджет задаёт текущий остаток. При нулевом балансе фиксер сможет продавать товары и пополнить кассу.</small>`;
}

export function updateWallet(panel) {
  const box = panel.querySelector(".dn-wallet-edit");
  const input = box.querySelector("[name=markup]");
  const n = input.valueAsNumber;
  const sample = box.querySelector(".dn-sample").dataset;
  box.querySelector("[data-sample]").textContent = input.validity.valid
    ? cash(resalePrice(Number(sample.total), Number(sample.qty), n))
    : "—";
  for (const button of box.querySelectorAll("[data-dn=markup]"))
    button.setAttribute("aria-pressed", String(Number(button.dataset.key) === n));
}

export function budgetSummary(m, r) {
  const w = wallet(m, r.fixerId),
    sale = r.kind === "sell",
    busy = locked(m, w.id);
  const rest = w.balance + (sale ? -r.price : r.price);
  const note = busy
    ? "Сначала проверь расчёт"
    : rest < 0
      ? "Не хватает " + cash(-rest)
      : sale
        ? "На витрине " + cash(resalePrice(r.price, r.quantity, w.markup)) + " / шт."
        : "После продажи " + cash(rest);
  return action(
    "walletBid",
    `${icon("wallet")} Бюджет · ${cash(w.balance)}<span>${note}</span>${icon("pen")}`,
    r.id,
    "dn-cash-line" + (rest < 0 ? " dn-short" : ""),
    busy,
  );
}
