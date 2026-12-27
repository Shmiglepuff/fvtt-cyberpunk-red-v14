import { APP_ROUTES } from "../data/constants.js";
import { dispatchAction, getWorldState, getActivePersona, pulsePersona, setActivePersona } from "../state/socket-sync.js";
import { ensureDmChat } from "../state/chat-store.js";
import { sellerId, receiptThread, marketContacts } from "../state/market-fixers.js";
import {
  allowedTrade,
  inbox,
  marketOf,
  cash,
  marketCommand,
  sendRequest,
  transitions,
} from "../state/darknet.js";
import { escapeHtml as e, formatShortTime } from "../state/utils.js";
import { icon, photo } from "./story.js";
import { mask } from "./darknet.js";
import { buysGear, inventory } from "../state/resale.js";
import { kinds, types, specialty, buysType, takesItems, buyback, marketTotal } from "../state/specialties.js";
import { wallet, locked, resalePrice } from "../state/fixer-funds.js";
import { personalRate, quotedLot, standing, STEP } from "../state/reputation.js";
import { repNote, signed } from "./rep-view.js";
import { needsRoll, canAccept, playerWon } from "../state/trade-roll.js";

const warn = (error) => globalThis.ui?.notifications?.warn(error.message);
const check = (ok, message = "Условия изменились. Открой предложение заново.") => {
  if (!ok) throw new Error(message);
};
const button = (cmd, label, id = "", style = "", disabled = false) =>
  `<button type="button" class="${style}" data-trade="${cmd}" data-id="${e(id)}" ${disabled ? "disabled" : ""}>${label}</button>`;

export async function openDeal(phone, row, draft = null) {
  const gm = game.user.isGM;
  check(row?.fixerId && marketContacts(getWorldState()).has(row.fixerId), "Фиксер недоступен.");
  const buyerId = "actor-" + row.actorId;
  if (gm) await setActivePersona(row.fixerId);
  const me = getActivePersona().id;
  check(me === (gm ? row.fixerId : buyerId), "Проверь выбранного персонажа.");
  const chatId = receiptThread(row);
  const peer = gm ? buyerId : row.fixerId;
  if (!getWorldState().chats?.some((c) => c.id === chatId)) {
    const result = await dispatchAction("ensureDm", { targetId: peer });
    check(result?.ok, "Нет связи с ведущим.");
  }
  // The player receives the persisted DM on the next world-state update.
  phone.tradeRoom = { chatId, me, peer };
  phone.foldedDeals.delete(row.turn);
  phone.tradeDraft = draft ? { ...draft, chatId, me } : null;
  phone.open(APP_ROUTES.CHAT_THREAD, { chatId });
}

export function previewRoom(ctx) {
  const room = ctx.tradeRoom;
  if (room?.chatId !== ctx.activeChatId || room?.me !== ctx.activePersona.id) return;
  return ensureDmChat(ctx.worldState, room.me, room.peer).chat;
}

function item(lot) {
  return `<div class="deal-item"><span>${photo(lot.image) || icon("box")}</span>
    <div><b>${e(lot.name)}</b><small>${lot.fromBag ? "В наличии" : lot.secondhand ? "Скупка" : e(lot.group)} · ${Number(lot.quantity ?? 1)} шт.</small></div>
    <div><small>${lot.fromBag ? "Рынок за шт." : lot.resale ? "На рынке" : "На витрине"}</small><strong>${lot.fromBag ? (lot.unit ? cash(lot.unit) : "—") : lot.resale ? (lot.market ? cash(lot.market) : "—") : cash(lot.price)}</strong></div></div>`;
}

const dieIcon = `<svg class="deal-die" viewBox="0 0 30 26" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><path d="M15 1 29 10 26 19 15 25 4 19 1 10Z M1 10 6 16 15 25 24 16 29 10 M6 16 15 1 24 16 15 20Z"/><text x="15" y="15.5" text-anchor="middle" fill="currentColor" stroke="none" font-size="8" font-weight="800">10</text></svg>`;

function rollCard(r) {
  if (!r.contest)
    return needsRoll(r) && !r.status ? `<div class="deal-check">Ожидается бросок Торговли</div>` : "";
  const win = playerWon(r);
  const side = (label, s, won) =>
    `<div class="${won ? "won" : ""}"><small>${label}</small><strong>${s.total}</strong><span>${s.base} + ${s.die}${s.bonus ? (s.bonus > 0 ? " + " : " − ") + Math.abs(s.bonus) : ""}</span></div>`;
  return `<div class="deal-check">
  <div>${side("Игрок", r.contest.player, win)}<b>${dieIcon} Торговля</b>${side("Фиксер", r.contest.fixer, !win)}</div>
  <small>${win ? "Преимущество игрока" : (r.contest.player.total === r.contest.fixer.total ? "Ничья · " : "") + "Цену называет фиксер"}</small></div>`;
}

function quoteText(d, quantity) {
  if (!d.unit) return "Рыночная цена не указана. Предложи свою сумму.";
  if (!Number.isSafeInteger(quantity) || quantity < 1) return "Укажи количество";
  return `Рынок ${cash(marketTotal(d.unit, quantity))} × ${d.rate}% · ${cash(buyback(d.unit, quantity, d.rate))}`;
}

export function updateSaleQuantity(d, el) {
  d.quantity = el.value;
  const qty = el.valueAsNumber;
  el.form.querySelector("[data-sell-base]").textContent = quoteText(d, qty);
  if (!d.custom) el.form.elements.dealPrice.value = d.price = buyback(d.unit, qty, d.rate) || "";
}

function sellPanel(ctx, draft, rows, profile, rep) {
  const actor = game.actors.get(ctx.activePersona.actorId);
  const stock = inventory(actor).filter(
    (i) =>
      buysType(profile, i.itemType) &&
      !rows.some(
        (r) =>
          r.kind === "sell" &&
          r.ref === i.id &&
          r.actorId === actor?.id &&
          (!r.status || r.status === "locking"),
      ),
  );
  const selected =
    draft.cmd === "sell" &&
    stock.find(
      (i) =>
        i.id === draft.id &&
        i.snapshot === draft.snapshot &&
        draft.version === (profile.versions[i.itemType] ?? 0) &&
        draft.repRevision === rep.revision,
    );
  if (!selected) {
    const rates = types.filter((type) => buysType(profile, type));
    const offers = stock.map((i) => {
      const rate = personalRate(profile.rates[i.itemType], rep.score),
        price = buyback(i.unit, 1, rate);
      return button(
        "sell",
        `${photo(i.image) || icon("box")}<span><b>${e(i.name)}</b><small>${i.group} · ${i.stock} шт. · ${rate}%</small></span><strong>${price ? cash(price) : "Договорная"}</strong>${icon("chevron-right")}`,
        i.id,
      );
    });
    return `<section class="dn-deal"><div class="deal-top">${mask} Продажа <span>Инвентарь · ${stock.length}</span></div>
    <div class="deal-stock">
    ${draft.cmd === "sell" ? "<small>Вещь или условия скупки изменились. Проверь ставки и выбери вещь заново.</small>" : ""}
    <details class="deal-rates" ${!stock.length ? "open" : ""}><summary>${e(profile.name)} · Ставки ${icon("chevron-down")}</summary>
  <div>${rates.map((t) => `<span>${kinds[t]} <b>${personalRate(profile.rates[t], rep.score)}%</b></span>`).join("")}</div></details>
    ${stock.length ? `<input type="search" data-deal-search placeholder="Найти вещь" aria-label="Поиск по инвентарю"><div>${offers.join("")}</div>` : ""}
    <small>${stock.length ? "Выкуп за штуку до торга." : "Нет подходящих вещей для этого фиксера."} Сними экипировку, разгрузи оружие и отсоедини модули перед продажей.</small>${button("back", "Закрыть")}</div></section>`;
  }
  return `<section class="dn-deal"><div class="deal-top">${mask} Продажа <span>Из инвентаря</span></div>
    ${item({ ...selected, resale: true, quantity: selected.stock, fromBag: true })}
    <form class="deal-editor" data-deal-form>
      <small data-sell-base>${quoteText(draft, Number(draft.quantity))}</small>
      <div class="deal-entry"><b>Количество</b><label><input name="dealQty" aria-label="Количество" type="number" step="1" min="1" max="${selected.stock}" value="${e(draft.quantity)}" required> шт.</label></div>
      <div class="deal-entry"><b>Цена за всё</b><label><input name="dealPrice" aria-label="Цена партии" type="number" step="1" min="1" max="1000000" value="${e(draft.price)}" required> €$</label></div>
      <textarea name="dealNote" maxlength="500" rows="2" placeholder="Что скажешь фиксеру?">${e(draft.note)}</textarea>
      <small>Можешь предложить свою цену. Бросок COOL + Торговля + 1d10 против фиксера. Расчёт после согласия обеих сторон.</small>
      <div class="deal-actions">${button("bag", "Назад")}<button class="deal-pay" type="submit">${dieIcon} Бросить и предложить</button></div>
    </form></section>`;
}

function turns(r, ctx) {
  const { contactsById, isGM } = ctx;
  const lines = r.rounds.map((turn) => {
    const seller = turn.side === "fixer",
      mine = seller === isGM;
    const person = contactsById.get(seller ? r.fixerId : "actor-" + r.actorId);
    const label = seller ? person?.name || "Фиксер" : person?.name || r.alias;
    return `<div class="deal-line ${mine ? "mine" : ""}">${photo(person?.avatar)}
      <div><div class="deal-from"><b>${e(label)}</b><time>${formatShortTime(turn.at || Date.now(), "ru")}</time></div>
      ${turn.text ? `<p>${e(turn.text)}</p>` : ""}<strong>${turn.agreed ? (r.kind === "sell" ? "Отдаю за " : "Беру за ") : ""}${cash(turn.price)}</strong></div></div>`;
  });
  return (
    (lines.length > 2
      ? `<details><summary>Предыдущие предложения · ${lines.length - 2}</summary>${lines.slice(0, -2).join("")}</details>`
      : "") + lines.slice(-2).join("")
  );
}

function editor(d, lot, isGM) {
  const resale = lot.resale,
    selling = resale ? !isGM : isGM;
  const amount = ["new", "bid", "counter"].includes(d.cmd);
  const reject = d.cmd === "reject";
  const accept = ["accept", "agree"].includes(d.cmd);
  const title = reject
    ? "Отклонить предложение"
    : accept
      ? (selling ? "Продать за " : "Купить за ") + cash(d.price) + "?"
      : d.cmd === "cancel"
        ? "Закрыть торг без оплаты?"
        : isGM
          ? "Встречная цена"
          : "Твоя цена";
  const send = reject
    ? "Отклонить"
    : accept
      ? (selling ? "Продать" : resale ? "Купить" : "Оплатить") + " · " + cash(d.price)
      : d.cmd === "cancel"
        ? "Закрыть торг"
        : icon("paper-plane") + " Предложить";
  return `<form class="deal-editor" data-deal-form>
    <div class="deal-entry"><b>${e(title)}</b>
    ${amount ? `<label><input name="dealPrice" type="number" step="1" min="1" max="${lot.price}" value="${e(d.price)}" aria-label="Цена в евробаксах" required> €$</label>` : ""}</div>
    ${amount || reject ? `<textarea name="dealNote" rows="2" maxlength="500" placeholder="${reject ? "Причина отказа" : "Реплика"} · по желанию" aria-label="Реплика">${e(d.note)}</textarea>` : ""}
    ${accept || d.cmd === "new" ? `<small>${accept ? (resale ? "Из инвентаря уйдёт " + Number(lot.quantity) + " шт. На счёт игрока поступит " + cash(d.price) + "." : "С баланса покупателя спишется " + cash(d.price) + ". Предмет попадёт в инвентарь.") : "При скидке бросаем Торговлю. Если фиксер согласится, оплата пройдёт сразу."}</small>` : resale && amount ? "<small>Укажи цену за всю партию.</small>" : ""}
    <div class="deal-actions">${button("back", "Назад")}<button class="${amount || accept ? "deal-pay" : "deal-no"}" type="submit">${send}</button></div>
  </form>`;
}

function offerCard(ctx, r, draft, open) {
  const gm = ctx.isGM,
    myTurn = (r.side === "buyer") === gm;
  const buyer = game.actors.get(r.actorId);
  const sale = r.kind === "sell",
    ready = !needsRoll(r) || !!r.contest;
  const market = marketOf(ctx.worldState),
    account = wallet(market, r.fixerId);
  const funds = sale ? account.balance >= r.price : Number(buyer?.system?.wealth?.value) >= r.price;
  const blocked = !open || !r.offer?.stock || locked(market, r.fixerId);
  const status = r.agreed ? "Расчёт" : myTurn ? "Твой ход" : gm ? "Ждём игрока" : "Ждём фиксера";
  const reject = gm ? "reject" : "cancel";
  const buttons = [];
  if (myTurn && !blocked) {
    if (!ready && gm) buttons.push(button("contest", dieIcon + " Бросить", r.id, "deal-pay"));
    if (ready && (!gm || canAccept(r)))
      buttons.push(button(gm ? "accept" : "agree", "Принять · " + cash(r.price), r.id, "deal-pay", !funds));
    if (ready && !r.agreed) buttons.push(button(gm ? "counter" : "bid", "Своя цена", r.id, "deal-own"));
  }
  buttons.push(button(reject, myTurn && !r.agreed ? "Отклонить" : "Отозвать", r.id, "deal-no"));
  const editing =
    draft?.id === r.id &&
    draft.turn === r.turn &&
    draft.original === r.price &&
    (!blocked || draft.cmd === reject);
  const folded = ctx.foldedDeals?.has(r.turn);
  const title = folded
    ? e(r.name) + " · " + cash(r.price)
    : gm
      ? (sale ? "Скупка · " : "Торг · ") + e(ctx.activePersona.name)
      : sale
        ? "Продажа"
        : "Торг";
  const head = `<button type="button" class="deal-top" data-trade="fold" data-id="${e(r.id)}" aria-expanded="${!folded}">
    ${mask}<b>${title}</b><span class="${myTurn ? "ready" : ""}">${status}</span>${icon(folded ? "chevron-down" : "chevron-up")}</button>`;
  const start = `<section class="dn-deal" data-deal="${e(r.id)}" data-turn="${e(r.turn)}" data-amount="${e(r.price)}">${head}`;
  if (folded) return start + "</section>";
  return `${start}
    ${r.offer ? item(r.offer) : ""}
    ${sale ? `<small class="deal-rate-base">Ставка ${r.offer.adjustedRate}% · ${r.offer.base ? cash(r.offer.base) + " за партию" : "По договорённости"}</small>` : ""}
    ${rollCard(r)}
    ${turns(r, ctx)}
    ${gm && sale ? `<small class="deal-wallet">${icon("wallet")} Бюджет ${cash(account.balance)} · +${account.markup}% · ${cash(resalePrice(r.price, r.quantity, account.markup))} / шт.</small>` : ""}
    ${blocked ? "<small>Торговля приостановлена</small>" : myTurn && !funds ? `<small>${sale ? "У фиксера не хватает денег" : gm ? "У покупателя недостаточно денег" : "Недостаточно денег"}</small>` : ""}
    ${editing ? editor(draft, r.offer, gm) : `<div class="deal-actions">${buttons.join("")}</div>`}
    </section>`;
}

export function negotiations(ctx, chat) {
  const { activePersona: me, contactsById, isGM, tradeDraft, worldState } = ctx;
  if (chat.kind !== "dm" || ctx.chatSearchOpen || !chat.memberIds.includes(me.id))
    return { past: "", active: "" };
  const fixerId = isGM ? me.id : chat.memberIds.find((id) => id !== me.id);
  if (contactsById.get(fixerId)?.kind !== "npc") return { past: "", active: "" };
  const m = marketOf(worldState);
  const rows = inbox(m).filter((r) => r.fixerId === fixerId && receiptThread(r) === chat.id);
  const open = m.mode === "open" && allowedTrade();
  const draft = tradeDraft?.chatId === chat.id && tradeDraft.me === me.id ? tradeDraft : null;
  const pending = rows.filter((r) => !r.status);
  const closed = rows.filter((r) => r.status);
  const past = closed.length
    ? `<div class="deal-log"><details><summary>${icon("clock-rotate-left")} История торга · ${closed.length}</summary>
    ${closed.map((r) => `<details><summary>${e(r.name)} · ${cash(r.price)} · ${r.kind === "sell" && r.status === "done" ? "Продано" : e(transitions[r.status])}</summary>${rollCard(r)}${turns(r, ctx)}${r.answer ? `<p>${e(r.answer)}</p>` : ""}</details>`).join("")}
  </details></div>`
    : "";
  let active = "";
  if (!isGM && open) {
    const purchaser = buysGear(contactsById.get(fixerId), m) && takesItems(m, fixerId);
    const rep = standing(m, fixerId, game.user.id);
    const lots = m.lots
      .filter((l) => l.stock > 0 && sellerId(l) === fixerId && !pending.some((r) => r.ref === l.id))
      .map((l) => quotedLot(m, l, game.user.id));
    const lot = draft?.cmd === "new" && lots.find((l) => l.id === draft.id);
    const repriced = lot && (draft.revision !== (lot.revision ?? 0) || draft.repRevision !== rep.revision);
    if (purchaser && ["bag", "sell"].includes(draft?.cmd))
      active = sellPanel(ctx, draft, inbox(m), specialty(m, fixerId), rep);
    else if (repriced)
      active = `<div class="deal-shop"><small>Цена изменилась. Проверь новые условия.</small>${button("new", e(lot.name) + " · " + cash(lot.price), lot.id)}</div>`;
    else if (lot)
      active = `<section class="dn-deal"><div class="deal-top">${mask} Торг <span>Чёрный рынок</span></div>${item(lot)}${editor(draft, lot, false)}</section>`;
    else if (lots.length)
      active = `<div class="deal-shop">${
        draft?.cmd === "pick"
          ? lots
              .map((l) =>
                button(
                  "new",
                  photo(l.image) + e(l.name) + (l.secondhand ? " · Скупка" : "") + " · " + cash(l.price),
                  l.id,
                ),
              )
              .join("") + button("back", "Назад")
          : button(
              lots.length === 1 ? "new" : "pick",
              icon("tags") + " Торговаться · " + (lots.length === 1 ? e(lots[0].name) : "Товары фиксера"),
              lots[0].id,
            )
      }</div>`;
    if (purchaser && !["bag", "sell", "new", "pick"].includes(draft?.cmd))
      active += `<div class="deal-shop deal-sell">${button("bag", icon("box-open") + " Продать из инвентаря")}</div>`;
    if (active || pending.length)
      active =
        `<div class="rep-status">${repNote(rep.score)}${rep.score ? `<span>Покупка ${signed(-rep.score * STEP)}% · Выкуп ${signed(rep.score * STEP)}%</span>` : ""}</div>` +
        active;
  }
  const last = rows[0];
  if (
    last?.status &&
    last.status !== "done" &&
    (last.resolvedAt || last.at) >= (chat.messages?.at(-1)?.timestamp || 0)
  ) {
    active =
      `<div class="deal-end"><b>${e(last.name)} · ${e(transitions[last.status])}</b>${last.answer ? `<span>${e(last.answer)}</span>` : ""}</div>` +
      active;
  }
  active =
    pending
      .reverse()
      .map((r) => offerCard(ctx, r, draft, open))
      .join("") + active;
  return { past, active };
}

export async function tradeClick(phone, { trade: cmd, id, seller }, card) {
  if (phone.tradeBusy) return;
  const world = getWorldState(),
    market = marketOf(world),
    me = pulsePersona(phone.activeChatId)?.id;
  const chatId = phone.activeChatId;
  try {
    if (cmd === "resume")
      return await openDeal(
        phone,
        inbox(market).find((x) => x.id === id),
      );
    const d = { cmd, id, chatId, me, note: "" };
    if (["vendor", "bag", "sell"].includes(cmd)) {
      const actorId = game.user.character?.id ?? game.user.character;
      const fixerId =
        cmd === "vendor"
          ? id
          : (getWorldState()
              .chats.find((c) => c.id === chatId)
              ?.memberIds.find((pid) => pid !== me) ?? phone.tradeRoom?.peer);
      check(
        !game.user.isGM &&
          me === "actor-" + actorId &&
          buysGear(marketContacts(world).get(fixerId), market) &&
          takesItems(market, fixerId),
      );
      if (cmd === "vendor") return await openDeal(phone, { actorId, fixerId }, { cmd: "bag" });
      check(chatId === receiptThread({ actorId, fixerId }));
      if (cmd === "sell") {
        const i = inventory(game.actors.get(actorId)).find((x) => x.id === id);
        const profile = specialty(market, fixerId);
        check(i && buysType(profile, i.itemType));
        const rep = standing(market, fixerId, game.user.id);
        const rate = personalRate(profile.rates[i.itemType], rep.score);
        Object.assign(d, {
          fixerId,
          quantity: 1,
          price: buyback(i.unit, 1, rate) || "",
          rate,
          version: profile.versions[i.itemType] ?? 0,
          repRevision: rep.revision,
          unit: i.unit,
          name: i.name,
          snapshot: i.snapshot,
        });
      }
    } else if (cmd === "start" || cmd === "new") {
      const lot = quotedLot(
          market,
          market.lots.find((x) => x.id === id),
          game.user.id,
        ),
        fixerId = sellerId(lot);
      check(lot && !game.user.isGM && (!seller || seller === fixerId));
      const actorId = game.user.character?.id ?? game.user.character;
      check(actorId && me === "actor-" + actorId, "Назначь себе персонажа.");
      const row = { actorId, fixerId };
      const draft = phone.route === APP_ROUTES.BROWSER ? phone.browser.current.form : phone.darknet.form;
      const copy = cmd === "start" && draft?.ref === id ? draft : {};
      Object.assign(d, {
        cmd: "new",
        fixerId,
        revision: lot.revision ?? 0,
        repRevision: lot.repRevision,
        price: copy.price ?? lot.price,
        note: copy.text || "",
        alias: copy.alias,
      });
      if (cmd === "start") return await openDeal(phone, row, d);
      check(chatId === receiptThread(row));
    } else if (!["pick", "back"].includes(cmd)) {
      const r = inbox(market).find((x) => x.id === id);
      check(
        r?.turn &&
          !r.status &&
          receiptThread(r) === chatId &&
          r.turn === card?.turn &&
          r.price === Number(card.amount),
      );
      if (cmd === "contest" && game.user.isGM) {
        await dispatchAction("market", { op: "contest", id });
        return phone.render();
      }
      if (cmd === "fold") {
        const folded = phone.foldedDeals;
        if (!folded.delete(r.turn)) folded.add(r.turn);
        if (folded.size > 60) folded.delete(folded.values().next().value);
        return phone.render();
      }
      Object.assign(d, { price: r.price, original: r.price, turn: r.turn, fixerId: r.fixerId });
      if (cmd === "counter" && r.kind === "sell" && r.offer.base) d.price = r.offer.base;
    }
    phone.tradeDraft = cmd === "back" ? null : d;
    phone.render();
    phone.rootEl.querySelector("[name=dealPrice]")?.select();
  } catch (error) {
    warn(error);
  }
}

export async function tradeSubmit(phone, form) {
  const d = phone.tradeDraft;
  if (!d || phone.tradeBusy) return;
  phone.tradeBusy = true;
  const world = getWorldState(),
    market = marketOf(world);
  const price = Number(form.elements.dealPrice?.value ?? d.price);
  const reply = form.elements.dealNote?.value || "";
  form.querySelector("[type=submit]").disabled = true;
  try {
    const persona = pulsePersona(phone.activeChatId);
    check(d.me === persona.id && d.chatId === phone.activeChatId);
    if (d.cmd === "sell") {
      await sendRequest(world, {
        kind: "sell",
        ref: d.id,
        fixerId: d.fixerId,
        quantity: Number(form.elements.dealQty.value),
        version: d.version,
        repRevision: d.repRevision,
        price,
        name: d.name,
        snapshot: d.snapshot,
        alias: persona.name,
        text: reply,
      });
    } else if (d.cmd === "new") {
      await sendRequest(world, {
        kind: "buy",
        ref: d.id,
        fixerId: d.fixerId,
        revision: d.revision,
        repRevision: d.repRevision,
        price,
        text: reply,
        alias: d.alias || persona.name,
      });
    } else {
      const r = inbox(market).find((x) => x.id === d.id);
      check(
        r?.turn &&
          !r.status &&
          r.turn === d.turn &&
          r.price === d.original &&
          r.fixerId === d.fixerId &&
          receiptThread(r) === d.chatId,
      );
      if (game.user.isGM) {
        check(d.me === r.fixerId && ["accept", "counter", "reject"].includes(d.cmd));
        const result = await dispatchAction("market", {
          ...marketCommand(d.cmd, r),
          fixerId: r.fixerId,
          quote: price,
          reply,
        });
        check(result?.ok, "Отвечать может активный ГМ.");
      } else {
        check(d.me === "actor-" + r.actorId && ["cancel", "agree", "bid"].includes(d.cmd));
        await sendRequest(world, { kind: d.cmd, ref: d.id, previous: d.turn, price, text: reply });
      }
    }
    if (phone.tradeDraft === d) phone.tradeDraft = null;
  } catch (error) {
    warn(error);
  } finally {
    phone.tradeBusy = false;
    phone.render();
  }
}
