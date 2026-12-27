import { citySettings } from "../../../../modules/night-city/registry.js";
import { MODULE_ID, SETTINGS_KEYS } from "../data/constants.js";
import { marketTotal, setSpecialty } from "./specialties.js";
import { quotedLot, standing, setReputation } from "./reputation.js";
import { wallet, locked, configureWallet, checkPayment, stagePayment, finishPayment } from "./fixer-funds.js";
import { makeId, escapeHtml, safeMediaUrl } from "./utils.js";
import { isPersonaJammed } from "./gm-tools-store.js";
import { appendNotification } from "./notification-store.js";
import { marketContacts, sellerId, sellerFor, postPurchase, receiptThread } from "./market-fixers.js";
import { buysGear, saleOffer, saleInfo, paySeller, resaleUnit, publishBatch, shelfSpace } from "./resale.js";
import { rollTrade, validContest, needsRoll, canAccept } from "./trade-roll.js";

export const channels = ["Наводка", "Работа", "Слух", "Ищу"];
export const sections = ["Хром", "Техника", "Медицина", "Снаряжение"];
export const modes = { closed: "Закрыто", open: "Идёт торговля", raid: "Облава" };
export const transitions = {
  done: "Получено",
  passed: "Опубликовано",
  reply: "Есть ответ",
  refused: "Отклонено",
  cancel: "Отозвано",
  locking: "Проверка сделки",
  refund: "Отменено",
  stale: "Снято",
  lost: "Ушло другому",
};
export const emptyMarket = () => ({ mode: "closed", lots: [], posts: [], results: [] });
export const marketOf = (state) => state?.darknet ?? emptyMarket();
export const cash = (n) => Number(n).toLocaleString("ru-RU") + " €$";
const txt = (s, n) =>
  String(s ?? "")
    .trim()
    .slice(0, n);
const requireThat = (ok, message) => {
  if (!ok) throw new Error(message);
};
const whole = (v, max = 1000000) => Number.isSafeInteger(v) && v > 0 && v <= max;
export const flagOf = (m) => m?.flags?.[MODULE_ID]?.darknet;
export function privateReceipts(personaId) {
  const receipts = new Map();
  const user = globalThis.game?.user;
  for (const msg of globalThis.game?.messages?.contents || []) {
    const flag = flagOf(msg);
    const receipt = flag?.receipt;
    if (
      !receipt?.messageId ||
      flag.kind !== "answer" ||
      flag.channel ||
      !msg.author?.isGM ||
      !msg.isContentVisible ||
      !msg.whisper?.includes(user?.id)
    )
      continue;
    if (!user.isGM && "actor-" + receipt.actorId !== personaId) continue;
    receipts.set(receipt.messageId, receipt);
  }
  return (chat, m) => {
    const r = receipts.get(m?.id);
    return r && chat.kind === "dm" && m.senderId === r.fixerId && chat.id === receiptThread(r) ? r : null;
  };
}
const byId = (list, id) => list.find((x) => x.id === id);
const characterId = (u) => u?.character?.id ?? u?.character;
const actorOf = (u) => game.actors.get(characterId(u));
const gms = () => game.users.contents.filter((u) => u.isGM).map((u) => u.id);
export const allowedTrade = () => citySettings.get(MODULE_ID, SETTINGS_KEYS.ALLOW_EB_TRANSFERS) !== false;
export function seed() {
  const offers = [
    [
      "Киберглаз",
      "Хром",
      "cyberware",
      "aC234RUXPPUb08cO",
      "cybereye",
      90,
      2,
      "Глаз из резервной партии. Установку у риппера оплачиваешь отдельно.",
    ],
    [
      "Дека отличного качества",
      "Техника",
      "gear",
      "AUMkHYqfODTjgtMD",
      "cyberdeck_excellent",
      850,
      1,
      "Корпус со следами огня. Разъёмы целы. Программы в комплект не входят.",
    ],
    [
      "Стим",
      "Медицина",
      "drugs",
      "r21n9rFplUOtnjHM",
      "stim",
      75,
      4,
      "Ампула из сумки полевого медика. Заводская пломба на месте.",
    ],
    [
      "Плеер брейнданса",
      "Техника",
      "gear",
      "Ed0JaqTO1JyAUa47",
      "braindance_viewer",
      750,
      1,
      "Со съёмочной площадки в Уэстбруке. На дужке выцарапано имя «Касс».",
    ],
    [
      "Медсканер",
      "Снаряжение",
      "gear",
      "xW4PlIcWJ82QSfSh",
      "medscanner",
      900,
      1,
      "Вмятина на крышке, датчики откалиброваны. Из списанного фургона Trauma Team.",
    ],
  ];
  const lots = offers.map(([name, group, pack, id, img, price, stock, body], i) => ({
    id: makeId("lot"),
    name,
    group,
    price,
    stock,
    body,
    alias: ["Линза", "Ноль", "Док", "Ноль", "Док"][i],
    uuid: `Compendium.cyberpunk-red-core.core_${pack}.Item.${id}`,
    image: `systems/cyberpunk-red-core/icons/compendium/${pack}/${img}.svg`,
  }));
  const posts = [
    {
      alias: "Кассета",
      group: "Работа",
      name: "Чужие воспоминания",
      body: "Ищу команду. Из студии в Уэстбруке пропал мастер брейнданса. Последний сигнал его плеера пришёл с рынка в Догтауне. За наводку плачу.",
      link: lots[3].id,
    },
    {
      alias: "Слепое пятно",
      group: "Наводка",
      name: "Купе у «Посмертия»",
      body: "Ищите авто с разбитой левой фарой. Камера над служебным входом записала, кто оставил кейс. Знаю, у кого запись.",
      pin: "nc-afterlife",
    },
  ].map((p) => ({ ...p, id: makeId("air"), at: Date.now() }));
  for (const lot of lots) lot.fixerId = sellerId(lot);
  return { lots, posts };
}

// A reply is valid only on the current turn of this exact buyer, seller and lot.
// In particular, an agreement cannot set its own price or reuse another quote.
function applyTurn(row, message) {
  const f = flagOf(message);
  if (
    !row?.rounds ||
    !message.author ||
    row.agreed ||
    f.previous !== row.turn ||
    f.actorId !== row.actorId ||
    f.fixerId !== row.fixerId ||
    f.lot !== row.ref ||
    f.buyer !== row.author ||
    !whole(f.price, row.status ? 1000000 : row.offer?.price)
  )
    return;
  const counter = f.kind === "counter";
  if (counter) {
    if (!message.author.isGM || row.side !== "buyer") return;
  } else {
    if (
      !["bid", "agree"].includes(f.kind) ||
      message.author.isGM ||
      message.author.id !== row.author ||
      row.side !== "fixer"
    )
      return;
    if (f.kind === "agree" && f.price !== row.price) return;
  }
  row.agreed = f.kind === "agree";
  row.turn = message.id;
  row.at = message.timestamp;
  row.side = counter ? "fixer" : "buyer";
  row.price = f.price;
  row.text = txt(f.text, 500);
  row.rounds.push({ side: row.side, price: row.price, text: row.text, at: row.at, agreed: row.agreed });
}

// The shared market stores listings, fixer accounts and settlement markers. Requests
// and private responses live in the participants' Foundry whispers.
export function inbox(market) {
  const user = game.user;
  const messages = (game.messages?.contents ?? []).filter(
    (m) =>
      flagOf(m) && flagOf(m).channel === market.channel && m.isContentVisible && m.whisper?.includes(user.id),
  );
  const cancelled = new Map(),
    answers = new Map();
  for (const m of messages) {
    const f = flagOf(m);
    if (f.kind === "cancel") cancelled.set(m.author?.id + "/" + f.ref, m.timestamp);
    if (f.kind === "answer" && m.author?.isGM) answers.set(f.ref, m);
  }
  const results = new Map(market.results.map((r) => [r.id, r.status]));
  const rows = [],
    byRequest = new Map();
  for (const m of messages) {
    const f = flagOf(m);
    if (!market.channel && f.kind === "contest") {
      const row = byRequest.get(f.ref);
      if (validContest(row, m, f)) row.contest = f.contest;
      continue;
    }
    if (!market.channel && ["counter", "bid", "agree"].includes(f.kind)) {
      applyTurn(byRequest.get(f.ref), m);
      continue;
    }
    if (
      (!["buy", "tip", "contact"].includes(f.kind) && (market.channel || f.kind !== "sell" || !f.fixerId)) ||
      !m.author ||
      m.author.isGM ||
      (!user.isGM && m.author.id !== user.id)
    )
      continue;
    const resale = f.kind === "sell";
    const offer = resale
      ? saleOffer(f, market, m.author.id)
      : f.kind === "buy"
        ? quotedLot(market, byId(market.lots, f.ref), m.author.id)
        : byId(market.posts, f.ref);
    let status = results.get(m.id);
    if (!status && cancelled.has(m.author.id + "/" + m.id)) status = "cancel";
    if (!status && f.kind !== "tip" && !offer) status = "stale";
    if (!status && resale && offer.outdated) status = "stale";
    const answer = flagOf(answers.get(m.id));
    const receipt = answer?.receipt;
    const fixerId = !market.channel && (f.kind === "buy" || resale) ? f.fixerId || sellerId(offer) : "";
    if (!status && fixerId && fixerId !== sellerId(offer)) status = "stale";
    if (!status && fixerId && (f.repRevision ?? 0) !== offer.repRevision) status = "stale";
    if (!status && !market.channel && f.kind === "buy" && (f.revision ?? 0) !== (offer?.revision ?? 0))
      status = "stale";
    const row = {
      id: m.id,
      author: m.author.id,
      actorId: f.actorId,
      kind: f.kind,
      quantity: resale ? f.quantity : 1,
      snapshot: resale ? f.snapshot : "",
      alias: txt(f.alias, 28),
      group: txt(f.group, 24),
      store: txt(f.store, 48),
      name: offer?.name || txt(f.name, 75),
      text: txt(f.text, 500),
      price: f.price,
      ref: f.ref,
      offer,
      status,
      fixerId,
      answer: txt(answer?.text, 650),
      resolvedAt: answers.get(m.id)?.timestamp || cancelled.get(m.author.id + "/" + m.id),
      receipt: status === "done" && receipt?.actorId === f.actorId && receipt?.messageId ? receipt : null,
      at: m.timestamp,
    };
    if (fixerId) {
      row.turn = m.id;
      row.side = "buyer";
      row.rounds = [{ side: row.side, price: row.price, text: row.text, at: row.at }];
      byRequest.set(m.id, row);
    }
    rows.push(row);
  }
  return rows.reverse().sort((a, b) => (b.resolvedAt || b.at || 0) - (a.resolvedAt || a.at || 0));
}

function turnData(req, kind, price, text) {
  return {
    kind,
    ref: req.id,
    previous: req.turn,
    buyer: req.author,
    actorId: req.actorId,
    fixerId: req.fixerId,
    lot: req.ref,
    price,
    text: txt(text, 500),
  };
}

export function marketCommand(op, r) {
  const { id, author, actorId, price, ref, kind, alias, name, text, turn, fixerId, quantity, snapshot } = r;
  return { op, id, author, actorId, price, ref, kind, alias, name, text, turn, fixerId, quantity, snapshot };
}

async function whisper(to, alias, f, summary, rolls) {
  const Chat = globalThis.foundry?.documents?.ChatMessage ?? globalThis.ChatMessage;
  const msg = await Chat.create({
    whisper: [...new Set([game.user.id, ...to])],
    speaker: { alias },
    ...(rolls ? { rolls } : {}),
    content: `<div style="background:#080f18;color:#edffff;border-left:3px solid #ff5168;padding:9px"><strong style="color:#58f6ed">${f.channel === "nightnet" ? "NIGHTNET" : "DARKNET"}　/　${escapeHtml(alias)}</strong><br>${escapeHtml(summary)}</div>`,
    flags: { [MODULE_ID]: { darknet: f } },
  });
  requireThat(msg, "Не удалось отправить шёпот.");
}

const mapOnly = "Одежду можно купить только на карте Найт-Сити (Shift + M → Одежда).";

function listingType(listing) {
  if (listing.secondhand) return listing.goods?.type;
  try {
    return globalThis.foundry?.utils?.fromUuidSync?.(listing.uuid)?.type;
  } catch {
    // The GM resolves private documents before any payment.
    return undefined;
  }
}

export async function sendRequest(state, data, market = marketOf(state)) {
  const user = game.user;
  const city = market.channel === "nightnet";
  const { kind, ref } = data;
  requireThat(!user.isGM && game.users.activeGM, "Для связи нужен ведущий онлайн.");
  const actor = actorOf(user);
  requireThat(actor?.type === "character" && actor.isOwner, "Назначь себе игрового персонажа в Foundry.");
  requireThat(!isPersonaJammed(state, "actor-" + actor.id), "Сигнал заглушён.");
  const history = inbox(market);
  const meta = {
    ...(city ? { channel: market.channel } : {}),
    kind,
    ref,
    alias: txt(data.alias, 28) || "Без имени",
    text: txt(data.text, 500),
    actorId: actor.id,
  };
  function checkReputation(id) {
    const rep = standing(market, id, user.id);
    requireThat(
      data.repRevision === undefined || data.repRevision === rep.revision,
      "Репутация изменилась. Проверь новые цены.",
    );
    meta.repRevision = rep.revision;
  }
  if (!city && kind === "sell") {
    const fixer = marketContacts(state).get(data.fixerId);
    requireThat(buysGear(fixer, market), "Этот контакт не скупает вещи.");
    checkReputation(fixer.id);
    requireThat(market.mode === "open" && allowedTrade(), "Продажи недоступны.");
    requireThat(
      !history.some(
        (r) =>
          r.kind === "sell" &&
          r.ref === ref &&
          r.actorId === actor.id &&
          (!r.status || r.status === "locking"),
      ),
      "Вещь уже предложена фиксеру.",
    );
    const item = saleInfo(actor, data, market);
    const price = Number(data.price);
    requireThat(whole(price), "Укажи цену за всю партию от 1 до 1 000 000 €$.");
    Object.assign(meta, {
      fixerId: fixer.id,
      price,
      name: item.name,
      image: item.image,
      group: item.group,
      itemType: item.itemType,
      quantity: data.quantity,
      market: marketTotal(item.unit, data.quantity),
      version: item.version,
      snapshot: item.snapshot,
    });
    return whisper(
      gms(),
      meta.alias,
      meta,
      ["Продажа · " + item.name + " × " + data.quantity, cash(price), meta.text].filter(Boolean).join(" · "),
    );
  }
  if (!city && ["bid", "agree"].includes(kind)) {
    const req = byId(history, ref);
    requireThat(
      req?.rounds &&
        !req.status &&
        req.author === user.id &&
        req.actorId === actor.id &&
        req.turn === data.previous &&
        req.side === "fixer",
      "Предложение уже изменилось.",
    );
    requireThat(sellerFor(req.offer, marketContacts(state)), "Фиксер недоступен.");
    const price = Number(data.price);
    requireThat(kind !== "agree" || price === req.price, "Цена не совпадает с предложением фиксера.");
    requireThat(whole(price, req.offer.price), "Проверь сумму предложения.");
    requireThat(market.mode === "open" && req.offer.stock > 0 && allowedTrade(), "Продажи недоступны.");
    if (req.kind === "sell") {
      saleInfo(actor, req, market);
      if (kind === "agree")
        requireThat(
          !locked(market, req.fixerId) && wallet(market, req.fixerId).balance >= price,
          "Фиксер пока не может оплатить эту сумму. Предложи другую цену или свяжись с ГМ.",
        );
    } else requireThat(Number(actor.system.wealth.value) >= price, "На счету недостаточно средств.");
    const move = turnData(req, kind, price, meta.text);
    return whisper(
      gms(),
      req.alias,
      move,
      [
        req.name,
        kind === "agree"
          ? (req.kind === "sell" ? "Отдаю за " : "Беру за ") + cash(price)
          : "Предлагаю " + cash(price),
        move.text,
      ]
        .filter(Boolean)
        .join(" · "),
    );
  }
  if (kind === "cancel") {
    const req = byId(history, ref);
    requireThat(req && !req.status && req.author === user.id, "Заявка уже закрыта.");
    return whisper(gms(), req.alias, meta, "Отзыв заявки · " + req.name);
  }
  requireThat(["buy", "contact", "tip"].includes(kind), "Неверный канал.");
  const listing =
    kind === "buy" ? quotedLot(market, byId(market.lots, ref), user.id) : byId(market.posts, ref);
  requireThat(kind === "tip" || listing, "Объявление снято.");
  requireThat(kind === "tip" || !history.some((r) => r.ref === ref && !r.status), "Заявка уже у ведущего.");
  meta.name = listing?.name || txt(data.name, 75);
  if (city) {
    requireThat(listing && kind !== "tip", "Страница недоступна.");
    meta.store = listing.alias;
    meta.alias = txt(actor.name, 28) || user.name;
  }
  meta.group = channels.includes(data.group) ? data.group : channels[0];
  requireThat(meta.name, "Введи заголовок.");
  if (kind === "buy") {
    requireThat(listingType(listing) !== "clothing", mapOnly);
    if (!city) {
      const fixer = sellerFor(listing, marketContacts(state));
      requireThat(fixer, "Фиксер недоступен. ГМ может выбрать другого в разделе «Товары».");
      requireThat(!data.fixerId || data.fixerId === fixer.id, "Фиксер сменился. Открой товар заново.");
      requireThat(
        data.revision === undefined || data.revision === (listing.revision ?? 0),
        "Цена изменилась. Открой товар заново.",
      );
      meta.revision = listing.revision ?? 0;
      checkReputation(fixer.id);
      meta.fixerId = fixer.id;
    }
    meta.price = Number(data.price);
    if (city) requireThat(meta.price === listing.price, "Цена изменилась. Открой товар заново.");
    requireThat(market.mode === "open" && listing.stock > 0 && allowedTrade(), "Продажи недоступны.");
    requireThat(whole(meta.price, listing.price), "Проверь сумму предложения.");
    requireThat(Number(actor.system.wealth.value) >= meta.price, "На счету недостаточно средств.");
  } else requireThat(meta.text, "Добавь текст сообщения.");
  const title =
    kind === "buy"
      ? (city ? "Покупка · " : "Предложение · ") + cash(meta.price)
      : kind === "tip"
        ? "На модерацию"
        : "Отклик";
  await whisper(
    gms(),
    meta.alias,
    meta,
    [meta.store, title, meta.name, meta.text].filter(Boolean).join("　/　"),
  );
}

export async function itemSource(uuid) {
  requireThat(
    typeof uuid === "string" && /^(Compendium\.|Item\.)/.test(uuid),
    "Перетащи предмет из компендиума или каталога мира.",
  );
  const resolve = globalThis.foundry?.utils?.fromUuid ?? globalThis.fromUuid;
  const item = await resolve(uuid);
  requireThat(item?.type !== "clothing", mapOnly);
  requireThat(
    item?.documentName === "Item" &&
      !item.parent &&
      [
        "gear",
        "cyberware",
        "cyberdeck",
        "armor",
        "weapon",
        "ammo",
        "drug",
        "itemUpgrade",
        "program",
        "vehicle",
      ].includes(item.type),
    "Нужен отдельный предмет из мира или компендиума.",
  );
  requireThat(
    !item.system.core && !item.system.hasInstalled && !item.system.installedItems?.list?.length,
    "Выбери обычный предмет без установленных модификаций.",
  );
  return item;
}

export function asInventoryItem(item, requestId) {
  const raw = item.toObject ? item.toObject() : structuredClone(item);
  delete raw._id;
  delete raw.folder;
  delete raw.ownership;
  delete raw.sort;
  const s = raw.system;
  if ("amount" in s) s.amount = 1;
  if ("equipped" in s) s.equipped = "owned";
  if ("isInstalled" in s) s.isInstalled = false;
  if ("installedIn" in s) s.installedIn = [];
  raw.flags ??= {};
  raw.flags[MODULE_ID] = { ...raw.flags[MODULE_ID], deal: requestId };
  return raw;
}

function readPost(m, data) {
  const p = {
    id: makeId("air"),
    name: txt(data.name, 75),
    alias: txt(data.alias, 28) || "Без имени",
    group: channels.includes(data.group) ? data.group : channels[0],
    body: txt(data.body, 500),
    pin: txt(data.pin, 120),
    link: byId(m.lots, data.link)?.id || "",
    at: Date.now(),
  };
  requireThat(p.name && p.body, "Нужны заголовок и текст.");
  requireThat(m.posts.length < 60, "Сначала сними старые объявления.");
  return p;
}

function tradeActor(world, req, market) {
  const actor = game.actors.get(req.actorId),
    buyer = game.users.get(req.author);
  requireThat(
    buyer &&
      !buyer.isGM &&
      actor?.type === "character" &&
      characterId(buyer) === actor.id &&
      actor.testUserPermission(buyer, "OWNER"),
    "Проверь назначение персонажа и права игрока.",
  );
  requireThat(!isPersonaJammed(world, "actor-" + actor.id), "У персонажа заглушена связь.");
  requireThat(allowedTrade() && market.mode === "open", "Торговля приостановлена.");
  requireThat(req.offer?.stock > 0 && whole(req.price, req.offer.price), "Проверь цену и остаток.");
  return actor;
}

function checkSale(world, req, market) {
  const actor = tradeActor(world, req, market);
  requireThat(canAccept(req), "Сначала согласуй цену по результату Торговли.");
  if (market.channel === "nightnet") requireThat(req.price === req.offer.price, "Проверь цену на сайте.");
  requireThat(Number(actor.system.wealth.value) >= req.price, "У покупателя недостаточно денег.");
  requireThat(!actor.items?.some?.((i) => i.flags?.[MODULE_ID]?.deal === req.id), "Покупка уже выдана.");
  return actor;
}

function verifyRequest(market, data) {
  const req = byId(inbox(market), data.id);
  requireThat(req && !req.status, "Заявка уже закрыта или отозвана.");
  requireThat(
    req.actorId === data.actorId &&
      req.author === data.author &&
      req.ref === data.ref &&
      req.kind === data.kind &&
      req.price === data.price &&
      req.text === data.text &&
      req.alias === data.alias &&
      req.name === data.name &&
      (req.kind !== "sell" ||
        (req.quantity === data.quantity && req.snapshot === data.snapshot && req.fixerId === data.fixerId)) &&
      (!data.fixerId || req.fixerId === data.fixerId) &&
      (req.turn ?? req.id) === (data.turn ?? data.id),
    "Заявка изменилась. Открой её заново.",
  );
  return req;
}

// Reserve before writing to the sheet. Uncertain writes remain locked until
// the GM inspects the ledger and inventory. No automatic retry of a debit.
async function settle(world, market, data, save) {
  let req = verifyRequest(market, data);
  const source =
    !market.channel && req.offer.secondhand ? resaleUnit(req.offer) : await itemSource(req.offer.uuid);
  requireThat(source.type !== "clothing", mapOnly);
  req = verifyRequest(market, data);
  const actor = checkSale(world, req, market);
  const fixer = market.channel ? null : sellerFor(req.offer, marketContacts(world));
  if (!market.channel) requireThat(fixer, "ГМ должен назначить действующего фиксера.");
  const item = asInventoryItem(source, req.id);
  const marker = { id: req.id, status: "locking", lot: req.ref };
  if (fixer) stagePayment(market, marker, fixer.id, req.price);
  market.results.push(marker);
  const sharedLot = byId(market.lots, req.ref);
  sharedLot.stock--;
  await save(world);
  const before = Number(actor.system.wealth.value);
  const reason =
    (market.channel === "nightnet" ? req.offer.alias : "Даркнет") + " · " + req.offer.name + " · " + req.id;
  try {
    requireThat(before >= req.price, "Баланс изменился.");
    requireThat(actorOf(game.users.get(req.author))?.id === actor.id, "Персонаж сменился.");
    await actor.deltaLedgerProperty("wealth", -req.price, reason);
    requireThat(Number(actor.system.wealth.value) === before - req.price, "Проверь баланс.");
    const created = await actor.createEmbeddedDocuments("Item", [item], {
      CPRsplitStack: true,
      createInstalled: false,
    });
    requireThat(created?.length === 1, "Предмет не выдан.");
    marker.status = "done";
  } catch (error) {
    const delivered = actor.items?.some?.((i) => i.flags?.[MODULE_ID]?.deal === req.id);
    const balance = Number(actor.system.wealth.value);
    if (delivered && balance === before - req.price) marker.status = "done";
    else if (!delivered) {
      if (balance === before - req.price)
        await actor.deltaLedgerProperty("wealth", req.price, "Возврат · " + reason);
      if (Number(actor.system.wealth.value) === before) {
        marker.status = "refund";
        finishPayment(market, marker, false);
        sharedLot.stock++;
        await save(world);
        throw new Error("Сделка отменена. Деньги и товар остались у владельцев. " + error.message);
      }
    }
    if (marker.status === "locking") throw new Error("Расчёт прерван. Сверь журнал денег и инвентарь.");
  }
  finishPayment(market, marker, true);
  if (!sharedLot.stock) {
    if (sharedLot.secondhand) delete sharedLot.goods;
    for (const other of inbox(market)) {
      if (other.kind === "buy" && other.ref === req.ref && !other.status)
        market.results.push({ id: other.id, status: "lost" });
    }
  }
  const receipt = fixer ? postPurchase(world, req, fixer) : null;
  await save(world);
  return receipt;
}

async function contest(world, m, row) {
  const actor = tradeActor(world, row, m);
  const npc = sellerFor(row.offer, marketContacts(world));
  requireThat(npc, "Фиксер недоступен.");
  if (row.kind === "sell") {
    requireThat(buysGear(npc, m), "Этот контакт не скупает вещи.");
    saleInfo(actor, row, m);
  }
  const { rolls, contest: score } = await rollTrade(actor, npc);
  verifyRequest(m, row);
  requireThat(game.users.activeGM?.id === game.user.id, "Сменился ведущий.");
  await whisper(
    [row.author, ...gms()],
    npc.name,
    {
      ...turnData(row, "contest", row.price, ""),
      name: row.name,
      quantity: row.quantity,
      snapshot: row.snapshot,
      start: row.rounds[0].price,
      contest: score,
    },
    `Торговля · ${actor.name} ${score.player.total} / ${npc.name} ${score.fixer.total} · ${score.player.total > score.fixer.total ? "Преимущество игрока" : "Цену называет фиксер"}`,
    rolls,
  );
}

export async function manageMarket(world, data, save, storefront) {
  requireThat(
    game.user?.isGM && game.users.activeGM?.id === game.user.id,
    "Управление доступно активному ГМ.",
  );
  const m = storefront ?? (world.darknet ??= emptyMarket());
  let { op, id } = data;
  if (storefront)
    requireThat(["accept", "reject", "answer", "reconcile"].includes(op), "Неизвестное действие сайта.");
  if (op === "contest") {
    const row = byId(inbox(m), id);
    requireThat(row?.fixerId && !row.status, "Заявка уже закрыта.");
    if (row.contest || !needsRoll(row)) return { ok: true };
    await contest(world, m, row);
    return { ok: true };
  }
  if (op === "match") {
    // Called locally by the active GM on creation of a buyer's whisper.
    // Read every term back from the chain, never from the action payload.
    const agreed = inbox(m).find((r) => r.agreed && r.turn === data.messageId && !r.status);
    requireThat(agreed, "Предложение устарело или уже обработано.");
    data = marketCommand("accept", agreed);
    op = data.op;
    id = data.id;
  }
  let req, feedback, receipt;
  if (!storefront) for (const lot of m.lots) lot.fixerId ||= sellerId(lot);
  if (op === "start") {
    requireThat(!m.seeded, "Партия уже добавлена.");
    const pack = seed();
    m.lots.push(...pack.lots);
    m.posts.unshift(...pack.posts);
    m.mode = "open";
    m.seeded = true;
  } else if (["wallet", "specialty", "reputation"].includes(op)) {
    const npc = marketContacts(world).get(id);
    requireThat(npc && (buysGear(npc, m) || m.wallets?.some((w) => w.id === id)), "Фиксер недоступен.");
    if (op === "reputation") {
      requireThat(!locked(m, id), "Сначала проверь незавершённый расчёт фиксера.");
      setReputation(m, data, inbox(m));
    } else if (op === "specialty") {
      requireThat(!locked(m, id), "Сначала проверь незавершённый расчёт фиксера.");
      setSpecialty(m, data, inbox(m));
    } else configureWallet(m, data);
  } else if (op === "mode") {
    requireThat(Object.hasOwn(modes, data.mode), "Неизвестный режим.");
    m.mode = data.mode;
  } else if (op === "lot") {
    const item = await itemSource(data.uuid);
    const fixer = marketContacts(world).get(data.fixerId);
    requireThat(fixer, "Выбери фиксера из контактов НИП.");
    const lot = {
      id: makeId("lot"),
      uuid: item.uuid,
      group: sections.includes(data.group) ? data.group : sections[3],
      name: txt(data.name, 75),
      price: Number(data.price),
      stock: Number(data.stock),
      fixerId: fixer.id,
      alias: fixer.handle.replace(/^@/, ""),
      body: txt(data.body, 500),
      image: safeMediaUrl(item.img),
    };
    requireThat(lot.name && whole(lot.price) && whole(lot.stock, 999), "Проверь название, цену и остаток.");
    shelfSpace(m);
    m.lots.unshift(lot);
  } else if (op === "post") m.posts.unshift(readPost(m, data));
  else if (op === "removePost") m.posts = m.posts.filter((p) => p.id !== id);
  else if (["removeLot", "restock", "fixer", "price"].includes(op)) {
    const lot = byId(m.lots, id);
    requireThat(
      lot && !m.results.some((r) => r.lot === id && r.status === "locking"),
      "Лот недоступен до завершения расчёта.",
    );
    if (op === "fixer" || op === "price") {
      const fixer = op === "fixer" ? marketContacts(world).get(data.fixerId) : null;
      const price = Number(data.price);
      if (op === "price") {
        requireThat(whole(price), "Укажи целую цену от 1 до 1 000 000 €$.");
        requireThat(data.revision === (lot.revision ?? 0), "Условия уже изменились. Открой товар заново.");
        if (price === lot.price) return { ok: true };
      } else {
        requireThat(fixer, "Выбери фиксера из контактов НИП.");
        if (fixer.id === lot.fixerId) return { ok: true };
      }
      const pending = inbox(m).filter((r) => r.kind === "buy" && r.ref === id && !r.status);
      requireThat(
        pending.every((r) => Array.isArray(data.closeBids) && data.closeBids.includes(r.id)),
        "Появились новые заявки. Проверь их перед изменением лота.",
      );
      for (const row of pending) m.results.push({ id: row.id, status: "stale" });
      lot.revision = (lot.revision ?? 0) + 1;
      if (op === "price") lot.price = price;
      else {
        lot.fixerId = fixer.id;
        lot.alias = fixer.handle.replace(/^@/, "");
      }
    } else if (op === "restock") {
      requireThat(!lot.secondhand, "Остаток скупки пополняется только выкупом вещей.");
      requireThat(lot.stock < 999, "Максимум 999.");
      lot.stock++;
    } else m.lots = m.lots.filter((l) => l.id !== id);
  } else if (op === "reconcile") {
    const r = byId(m.results, id);
    requireThat(r?.status === "locking", "Расчёт уже закрыт.");
    if (r.sale) {
      req = byId(inbox(m), id);
      const fixer = marketContacts(world).get(req?.fixerId);
      const lotId = data.returnStock ? undefined : publishBatch(m, r);
      delete r.pendingLot;
      if (!data.returnStock && req?.kind === "sell" && fixer) {
        receipt = postPurchase(world, req, fixer);
        if (lotId) receipt.lotId = lotId;
        feedback = req.name + " · Продано за " + cash(req.price);
      }
    } else if (data.returnStock) byId(m.lots, r.lot).stock++;
    else if (!storefront) {
      const lot = byId(m.lots, r.lot);
      if (lot?.secondhand && !lot.stock) delete lot.goods;
      req = byId(inbox(m), id);
      const fixer = sellerFor(req?.offer, marketContacts(world));
      if (req?.kind === "buy" && fixer && req.offer.id === r.lot) {
        receipt = postPurchase(world, req, fixer);
        feedback = req.name + " · Выдано в инвентарь за " + cash(req.price);
      } else globalThis.ui?.notifications?.warn("Заявка или контакт не найдены. Проверь переписку вручную.");
    }
    finishPayment(m, r, !data.returnStock);
    r.status = data.returnStock ? "refund" : "done";
  } else {
    req = verifyRequest(m, data);
    if (op === "counter") {
      requireThat(req.side === "buyer" && !req.agreed && req.offer, "Сейчас очередь покупателя.");
      const fixer = sellerFor(req.offer, marketContacts(world));
      requireThat(fixer && fixer.id === data.fixerId, "Открой диалог от лица продавца.");
      requireThat(m.mode === "open" && allowedTrade() && req.offer.stock > 0, "Продажи недоступны.");
      requireThat(characterId(game.users.get(req.author)) === req.actorId, "Персонаж покупателя изменился.");
      const price = Number(data.quote);
      requireThat(whole(price, req.offer.price), "Проверь встречную цену.");
      if (req.kind === "sell") checkPayment(m, fixer.id, -price);
      if (!req.contest) await contest(world, m, req);
      req = verifyRequest(m, data);
      requireThat(req.contest, "Сначала сделай бросок Торговли.");
      if (req.kind === "sell") saleInfo(tradeActor(world, req, m), req, m);
      const move = turnData(req, "counter", price, data.reply);
      await whisper(
        [req.author, ...gms()],
        fixer.name,
        move,
        [req.name, "Встречная цена " + cash(price), move.text].filter(Boolean).join(" · "),
      );
      return { ok: true };
    }
    if (op === "accept") {
      requireThat(["buy", "sell"].includes(req.kind) && req.offer, "Неизвестный лот.");
      requireThat(req.side !== "fixer", "Игрок ещё не принял встречную цену.");
      requireThat(
        canAccept(req),
        req.contest ? "Фиксер выиграл торг. Предложи свою цену." : "Нужен бросок Торговли.",
      );
      if (req.kind === "sell") {
        const actor = tradeActor(world, req, m);
        const fixer = marketContacts(world).get(req.fixerId);
        requireThat(buysGear(fixer, m), "Фиксер больше не принимает вещи.");
        requireThat(
          !inbox(m).some(
            (r) => r.kind === "sell" && r.actorId === actor.id && r.ref === req.ref && r.status === "locking",
          ),
          "Проверь предыдущую сделку в пульте.",
        );
        receipt = await paySeller(world, m, req, actor, fixer, save, () => {
          const current = verifyRequest({ ...m, results: m.results.filter((r) => r.id !== req.id) }, data);
          requireThat(
            tradeActor(world, current, m) === actor && canAccept(current),
            "Условия сделки изменились.",
          );
        });
        feedback = req.name + " × " + req.quantity + " · Зачислено " + cash(req.price);
      } else {
        receipt = await settle(world, m, data, save);
        feedback = req.name + " · Выдано в инвентарь за " + cash(req.price);
      }
    } else {
      requireThat(["publish", "reject", "answer"].includes(op), "Неизвестное действие.");
      if (op === "publish") {
        requireThat(req.kind === "tip", "Публиковать можно только объявления.");
        m.posts.unshift(readPost(m, { ...req, body: req.text }));
      }
      if (op === "answer") requireThat(!req.fixerId && txt(data.reply, 500), "Добавь ответ.");
      const status = op === "publish" ? "passed" : op === "answer" ? "reply" : "refused";
      feedback = txt(data.reply, 500) || transitions[status] + " · " + req.name;
      m.results.push({ id, status });
    }
  }
  let notice;
  if (["start", "mode", "publish", "post"].includes(op)) {
    const air = op === "publish" || op === "post";
    notice = {
      type: "darknet",
      title: air ? "Даркнет · Новый сигнал" : "Даркнет · Чёрный рынок",
      body: air
        ? m.posts[0].name
        : op === "start"
          ? "Ночной завоз в Догтауне"
          : m.mode === "raid"
            ? "Облава в Догтауне. Рынок закрыт."
            : modes[m.mode],
      route: "darknet",
      routeParams: { page: air ? "feed" : "shop" },
      targetIds: ["*"],
    };
    world = appendNotification(world, notice).worldState;
    delete notice.type;
  }
  if (op !== "accept") await save(world);
  if (req && feedback) {
    try {
      await whisper(
        [req.author],
        receipt?.sellerName ||
          (req.fixerId && marketContacts(world).get(req.fixerId)?.name) ||
          req.offer?.alias ||
          "Посредник",
        {
          kind: "answer",
          ref: req.id,
          text: feedback,
          ...(receipt ? { receipt } : {}),
          ...(m.channel ? { channel: m.channel } : {}),
        },
        feedback,
      );
    } catch {
      globalThis.ui?.notifications?.warn("Статус сохранён, но шёпот не доставлен.");
    }
  }
  return { ok: true, notice };
}
