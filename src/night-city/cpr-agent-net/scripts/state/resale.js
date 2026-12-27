import { sellerId, postPurchase } from "./market-fixers.js";
import { standing, personalRate } from "./reputation.js";
import { makeId, safeMediaUrl } from "./utils.js";
import { portraitPath } from "./contacts-store.js";
import { wallet, resalePrice, stagePayment, finishPayment } from "./fixer-funds.js";

import { kinds, types, specialty, buysType, marketTotal, buyback } from "./specialties.js";
export function buysGear(npc, market) {
  return (
    npc?.kind === "npc" && (/фиксер|fixer/i.test(npc.role) || market.lots.some((l) => sellerId(l) === npc.id))
  );
}
function gear(actor) {
  return Array.from(actor?.items?.values?.() ?? []);
}
const count = (item) => (item ? Number(item.system.amount ?? 1) : 0);
const held = (actor, id) => actor?.items?.get?.(id) ?? gear(actor).find((i) => i.id === id);

export function inventory(actor) {
  const items = gear(actor),
    used = new Set();
  for (const i of items) {
    for (const id of i.system?.installedItems?.list ?? []) used.add(id);
  }
  for (const key of ["currentArmorHead", "currentArmorBody", "currentArmorShield"])
    used.add(actor?.system?.externalData?.[key]?.id);
  const out = [];
  for (const item of items) {
    const s = item.system;
    if (
      !item.id ||
      !s ||
      !Object.hasOwn(kinds, item.type) ||
      used.has(item.id) ||
      s.core ||
      s.isInstalled ||
      s.installedIn?.length ||
      s.hasInstalled ||
      s.installedItems?.list?.length ||
      s.equipped === "equipped" ||
      s.isTracked ||
      s.hasAmmoLoaded ||
      Number(s.magazine?.value) > 0 ||
      s.isActive ||
      !Number.isSafeInteger(count(item)) ||
      count(item) < 1
    )
      continue;
    const pack = item.type === "ammo" && !["grenade", "rocket"].includes(s.variety) ? 10 : 1;
    const unit = Number.isFinite(Number(s.price?.market)) ? Math.max(0, Number(s.price.market)) / pack : 0;
    const snapshot = JSON.stringify([
      item.name,
      item.type,
      item.img,
      count(item),
      unit,
      item._stats?.modifiedTime ?? null,
      s.quality,
      s.isUpgraded,
    ]);
    out.push({
      id: item.id,
      name: item.name,
      group: kinds[item.type],
      itemType: item.type,
      image: safeMediaUrl(item.img),
      stock: count(item),
      unit,
      snapshot,
    });
  }
  return out.sort((a, b) => a.name.localeCompare(b.name, "ru"));
}
export function saleInfo(actor, req, market) {
  const current = inventory(actor).find((i) => i.id === req.ref);
  if (
    !current ||
    current.snapshot !== req.snapshot ||
    current.name !== req.name ||
    (req.offer &&
      (current.image !== req.offer.image ||
        current.group !== req.offer.group ||
        current.itemType !== req.offer.itemType ||
        (req.offer.legacy
          ? Math.round(current.unit * req.quantity)
          : marketTotal(current.unit, req.quantity)) !== req.offer.market)) ||
    !Number.isSafeInteger(req.quantity) ||
    req.quantity < 1 ||
    req.quantity > current.stock
  )
    throw new Error("Предмет изменился или занят. Отзови заявку и выбери вещь заново.");
  const profile = specialty(market, req.fixerId);
  if (!buysType(profile, current.itemType))
    throw new Error("Этот фиксер не скупает такую категорию товаров.");
  const version = profile.versions[current.itemType] ?? 0;
  if ((req.offer?.version ?? req.version ?? version) !== version)
    throw new Error("Условия скупки изменились. Выбери вещь заново.");
  return { ...current, version };
}

// A sell request is private. Keep a display snapshot for the receipt even after the
// last copy leaves the inventory. No field here authorizes changing a character.
export function saleOffer(f, market, userId) {
  const profile = specialty(market, f.fixerId);
  const itemType = f.itemType ?? types.find((type) => kinds[type] === f.group);
  const rate = buysType(profile, itemType) ? profile.rates[itemType] : 0;
  const version = f.version ?? 0;
  const rep = standing(market, f.fixerId, userId);
  const adjustedRate = personalRate(rate, rep.score);
  return {
    id: f.ref,
    rep: rep.score,
    repRevision: rep.revision,
    adjustedRate,
    itemType,
    rate,
    version,
    legacy: f.version === undefined,
    base: buyback(Number(f.market), 1, adjustedRate),
    outdated: !rate || version !== (profile.versions[itemType] ?? 0),
    fixerId: f.fixerId,
    name: String(f.name || "").slice(0, 180),
    group: String(f.group || "").slice(0, 32),
    image: safeMediaUrl(f.image),
    stock: 1,
    quantity: f.quantity,
    market: Number(f.market) || 0,
    price: 1000000,
    resale: true,
  };
}

function publicText(html) {
  if (typeof html !== "string" || !/<[^>]*\bsecret\b/i.test(html)) return html;
  if (!globalThis.DOMParser) return "";
  const doc = new DOMParser().parseFromString(html, "text/html");
  for (const node of doc.querySelectorAll(".secret")) node.remove();
  return doc.body.innerHTML;
}

// Keep a transferable unit, independent of the source actor and of the whisper log.
// Ownership, document history, private notes and previous transaction flags stay behind.
function stockCopy(raw) {
  const system = structuredClone(raw.system);
  for (const key of ["notes", "gmNotes", "gmnotes", "privateNotes", "ownerId", "actorId", "userId"])
    delete system[key];
  if (system.description?.value) system.description.value = publicText(system.description.value);
  if ("amount" in system) system.amount = 1;
  if ("equipped" in system) system.equipped = "owned";
  if ("favorite" in system) system.favorite = false;
  if ("isInstalled" in system) system.isInstalled = false;
  if ("installedIn" in system) system.installedIn = [];
  if (system.concealable?.isConcealed) system.concealable.isConcealed = false;
  const effects = (raw.effects ?? []).map((effect) => {
    const { _id, _key, _stats, origin, flags, ownership, folder, sort, ...rest } = effect;
    if (rest.description) rest.description = publicText(rest.description);
    const changes = flags?.["cyberpunk-red-core"]?.changes;
    if (changes) rest.flags = { "cyberpunk-red-core": { changes } };
    return structuredClone(rest);
  });
  return { type: raw.type, system, effects };
}

export function shelfSpace(market) {
  // Keep the 60-position limit, reclaiming only completed second-hand batches.
  const holds = market.results.filter((r) => r.status === "locking" && r.pendingLot).length;
  if (market.lots.length + holds >= 60) {
    const index = market.lots.findLastIndex((l) => l.secondhand && !l.stock && !l.goods);
    if (index < 0) throw new Error("На витрине нет свободных мест. Сними один из лотов.");
    market.lots.splice(index, 1);
  }
}

function lotDescription(type, system) {
  const parts = [kinds[type] + " из скупки"];
  const quality = { poor: "Низкое", standard: "Стандартное", excellent: "Отличное" }[system.quality];
  if (quality) parts.push(quality + " качество");
  if (type === "weapon" && system.damage) parts.push("Урон " + String(system.damage).slice(0, 30));
  if (type === "armor") {
    const armor = (name, loc) => parts.push(name + " " + Math.max(0, loc.sp - loc.ablation) + "/" + loc.sp);
    if (system.isBodyLocation && system.bodyLocation) armor("Торс", system.bodyLocation);
    if (system.isHeadLocation && system.headLocation) armor("Голова", system.headLocation);
    if (system.isShield && system.shieldHitPoints)
      parts.push("Щит " + system.shieldHitPoints.value + "/" + system.shieldHitPoints.max);
  }
  return parts.join(" · ") + ". Цена за штуку.";
}

function prepareLot(actor, req, fixer, market) {
  const info = saleInfo(actor, req, market);
  const raw = held(actor, req.ref).toObject();
  const group =
    { cyberware: "Хром", cyberdeck: "Техника", program: "Техника", drug: "Медицина" }[raw.type] ||
    "Снаряжение";
  const price = resalePrice(req.price, req.quantity, wallet(market, fixer.id).markup);
  return {
    id: makeId("lot"),
    name: info.name,
    group,
    price,
    stock: req.quantity,
    fixerId: fixer.id,
    alias: fixer.handle.replace(/^@/, ""),
    image: portraitPath(raw.img) || info.image,
    body: lotDescription(raw.type, raw.system),
    secondhand: true,
    goods: stockCopy(raw),
  };
}

export function resaleUnit(lot) {
  const data = lot.goods;
  if (
    !lot.secondhand ||
    !lot.stock ||
    !Object.hasOwn(kinds, data?.type) ||
    !data?.system ||
    data.system.core ||
    data.system.isInstalled ||
    data.system.installedItems?.list?.length
  )
    throw new Error("Товар из скупки недоступен. Проверь лот в пульте ГМ.");
  return { name: lot.name, img: lot.image, ...structuredClone(data) };
}

// Move the staged batch to the shelf in the same world-state write as settlement.
// Reconciliation uses this path too, without touching either participant's ledger.
export function publishBatch(market, marker) {
  const lot = marker.pendingLot;
  if (!lot) return;
  market.lots.unshift(lot);
  delete marker.pendingLot;
  return lot.id;
}

export async function paySeller(world, market, req, actor, fixer, save, validate) {
  const pendingLot = prepareLot(actor, req, fixer, market);
  const marker = { id: req.id, status: "locking", sale: true, pendingLot };
  stagePayment(market, marker, fixer.id, -req.price);
  shelfSpace(market);
  market.results.push(marker);
  await save(world);
  const before = Number(actor.system.wealth.value);
  const original = held(actor, req.ref);
  const amount = count(original),
    left = amount - req.quantity;
  let backup,
    attempted = false,
    credit = false;
  const setCount = (n) => actor.updateEmbeddedDocuments("Item", [{ _id: req.ref, "system.amount": n }]);
  try {
    validate();
    saleInfo(actor, req, market);
    if (!Number.isSafeInteger(before + req.price)) throw new Error("Проверь баланс.");
    backup = original.toObject();
    attempted = true;
    if (left > 0) await setCount(left);
    else await actor.deleteEmbeddedDocuments("Item", [req.ref]);
    if (count(held(actor, req.ref)) !== left || Number(actor.system.wealth.value) !== before)
      throw new Error("Состояние листа изменилось.");
    credit = true;
    await actor.deltaLedgerProperty(
      "wealth",
      req.price,
      "Продажа · " + req.name + " × " + req.quantity + " · " + req.id,
    );
    if (Number(actor.system.wealth.value) !== before + req.price) throw new Error("Проверь зачисление.");
  } catch (error) {
    const after = Number(actor.system.wealth.value);
    const remaining = count(held(actor, req.ref));
    if (!credit || after !== before + req.price || remaining !== left) {
      if (after === before) {
        if (attempted && remaining === left) {
          if (left) await setCount(amount);
          else
            await actor.createEmbeddedDocuments("Item", [backup], {
              keepId: true,
              CPRsplitStack: true,
              createInstalled: false,
            });
        }
        if (!attempted || count(held(actor, req.ref)) === amount) {
          marker.status = "refund";
          finishPayment(market, marker, false);
          delete marker.pendingLot;
          await save(world);
          throw new Error("Продажа отменена. " + error.message);
        }
      }
      throw new Error("Расчёт прерван. Проверь инвентарь и журнал денег в пульте ГМ.");
    }
  }
  marker.status = "done";
  finishPayment(market, marker, true);
  const receipt = postPurchase(world, req, fixer);
  receipt.lotId = publishBatch(market, marker);
  await save(world);
  return receipt;
}
