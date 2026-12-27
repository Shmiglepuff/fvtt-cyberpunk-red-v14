import { feature } from "../night-city/registry.js";
import {
  t,
  read,
  prompt,
  select,
  field,
  update,
  line,
  id,
  serial,
  sys,
  warn,
  input,
  record,
  active,
  check,
  button,
  menu,
  on,
  gmQuery,
} from "./core.js";
import { charge, issue, notify, requestJob } from "./work.js";
import { playInterfaceCue } from "../hooks/foundry/ui/interface-sounds.js";
const api = () => feature("cpr-night-city-map")?.api;
const pins = () => api()?.getPins?.() ?? [];
const book = () => game.settings.get(sys, "opsVendors");
const save = (state) => game.settings.set(sys, "opsVendors", state);
const time = () => game.time.worldTime;
const types = new Set([
  "gear",
  "weapon",
  "armor",
  "drug",
  "ammo",
  "program",
  "itemUpgrade",
  "cyberware",
]);
// Only publish stock which issue() can actually copy into an actor.
const sellable = (i) =>
  types.has(i?.type) &&
  !i.system?.core &&
  !i.system?.isInstalled &&
  !i.system?.installedItems?.list?.length;
function validOffer(r) {
  return [
    [r.days, 1, 365],
    [r.price, 1, 999999],
    [r.count, 1, 500],
    [r.hours, 0, 720],
    [r.min, -5, 5],
  ].every(([n, min, max]) => Number.isSafeInteger(n) && n >= min && n <= max);
}
const rep = (a, r) =>
  Number(
    (read(a, "districts") ?? []).find(
      (x) => x.district === r.district && x.faction === r.faction,
    )?.value,
  ) || 0;
export function quote(r, value, now, sold) {
  const cycle = Math.floor(now / (r.days * 86400));
  const n = Math.max(-5, Math.min(5, value));
  const left = Math.max(0, r.count - (sold[cycle + ":" + r.id] ?? 0));
  return {
    cycle,
    left: r.rare && cycle % 3 !== r.phase ? 0 : left,
    price: Math.ceil((r.price * (100 - n * 4)) / 100),
    locked: n < r.min,
  };
}
async function configure(a) {
  if (!active()) return;
  const places = pins().filter((pin) => !pin.gmOnly);
  if (!places.length) return warn("noPins");
  const items = game.items.filter(sellable);
  const chats =
    feature("cpr-agent-net")?.api?.getWorldState?.()?.chats ?? [];
  const f = await prompt(
    t("vendor"),
    "<p>" +
      t("published") +
      "</p>" +
      select(
        "place",
        places.map((p) => [p.id, p.name + " · " + p.district]),
      ) +
      select("result", [
        ["", t("clinic")],
        ...items.map((i) => [i.id, i.name]),
      ]) +
      input("faction") +
      input("specialty") +
      input("cost", 100, "number", 1) +
      input("count", 3, "number", 1, 500) +
      input("days", 7, "number", 1, 365) +
      input("min", -5, "number", -5, 5) +
      input("hours", 0, "number", 0, 720) +
      check("rare") +
      select("channel", [
        ["", "—"],
        ...chats.map((x) => [
          x.id,
          x.name || x.title || x.id,
          book().chat === x.id,
        ]),
      ]),
  );
  if (!f) return;
  const pin = places.find((x) => x.id === f.place);
  const item = items.find((i) => i.id === f.result);
  if (!pin || (f.result && !sellable(item))) return warn("stale");
  const offer = {
    id: id(),
    place: pin.id,
    shop: pin.name,
    district: pin.district,
    faction: f.faction.trim(),
    name: item?.name || f.specialty || t("clinic"),
    item: item?.id || "",
    days: Number(f.days),
    price: Number(f.cost),
    count: Number(f.count),
    hours: Number(f.hours),
    min: Number(f.min),
    rare: !!f.rare,
    phase: Math.floor(time() / (Number(f.days) * 86400)) % 3,
  };
  if (!validOffer(offer)) return warn("invalidOffer");
  await serial("market", () =>
    save({ ...book(), chat: f.channel, offers: [...book().offers, offer] }),
  );
  return city(a);
}
async function standing(a, r) {
  const f = await prompt(
    t("standing"),
    line(r.district, r.faction) +
      input("rating", rep(a, r), "number", -5, 5) +
      input("note"),
  );
  if (!f || !active()) return;
  await serial(a.uuid, async () => {
    const rows = read(a, "districts") ?? [];
    const next = {
      district: r.district,
      faction: r.faction,
      value: Number(f.rating),
      note: f.note,
    };
    await update(a, {
      [field("districts")]: [
        ...rows.filter(
          (x) => x.district !== r.district || x.faction !== r.faction,
        ),
        next,
      ],
      ...record(a, {
        id: id(),
        kind: "standing",
        title: r.district + " · " + r.faction + " " + f.rating + " · " + f.note,
      }),
    });
  });
}
function receipt(a, key) {
  return (read(a, "orders") ?? []).find((x) => x.id === key);
}
async function complete(a, order) {
  if (!active() || !order || order.done || time() < order.at) return false;
  const state = book();
  const reservation = state.pending?.find(
    (x) => x.actor === a.id && x.id === order.id,
  );
  if (
    !reservation ||
    reservation.item !== order.item ||
    reservation.at > time()
  )
    return false;
  const src = game.items.get(reservation.item);
  if (!src || !types.has(src.type)) throw Error(t("chooseItem"));
  await issue(a, order.id, src);
  await update(a, {
    [field("orders")]: read(a, "orders").map((x) =>
      x.id === order.id ? { ...x, done: true } : x,
    ),
  });
  await save({
    ...state,
    pending: state.pending.filter((x) => x.id !== order.id),
  });
  await notify(a, t("delivered") + " · " + order.title);
  return true;
}
export async function order(q, { user } = {}) {
  if (
    !active() ||
    !on("City") ||
    !user ||
    typeof q?.id !== "string" ||
    !/^\w{16}$/.test(q.id)
  )
    return false;
  const a = game.actors.get(q.actor);
  if (a?.type !== "character" || !a.testUserPermission(user, "OWNER"))
    return false;
  return serial("market", () =>
    serial(a.uuid, async () => {
      if (!active() || !on("City") || !a.testUserPermission(user, "OWNER"))
        return false;
      const existing = receipt(a, q.id);
      if (existing)
        return existing.done || existing.at > time() || complete(a, existing);
      const state = book(),
        r = state.offers.find((x) => x.id === q.offer);
      if (
        !r?.item ||
        !validOffer(r) ||
        !sellable(game.items.get(r.item)) ||
        !pins().some((p) => p.id === r.place && !p.gmOnly)
      )
        return false;
      const { price, left, locked, cycle } = quote(
        r,
        rep(a, r),
        time(),
        state.sold,
      );
      const cost = left ? price : Math.ceil(price * 1.2);
      if (cost !== q.cost || locked || (!left && !q.fixer) || cycle !== q.cycle)
        return false;
      const title =
        (pins().find((p) => p.id === r.place)?.name || r.shop) + " · " + r.name;
      const doc = {
        id: q.id,
        item: r.item,
        at: time() + 3600 * (r.hours + (left ? 0 : 24)),
        title,
        cost,
        done: false,
      };
      const patch = charge(a, cost, title);
      const orders = read(a, "orders") ?? [];
      const key = cycle + ":" + r.id;
      if (state.pending?.some((x) => x.id === q.id)) return false;
      const reservation = {
        id: q.id,
        actor: a.id,
        item: r.item,
        at: doc.at,
        key: left ? key : "",
      };
      const sold = { ...state.sold };
      if (left) sold[key] = (sold[key] ?? 0) + 1;
      await save({
        ...state,
        sold,
        pending: [...(state.pending ?? []), reservation],
      });
      try {
        await update(a, {
          ...patch,
          [field("orders")]: [
            ...orders.filter((x) => !x.done),
            ...orders.filter((x) => x.done).slice(-29),
            doc,
          ],
          ...record(a, {
            id: q.id,
            kind: "order",
            title: title + " · −" + cost + " €$",
          }),
        });
      } catch (e) {
        if (!receipt(a, q.id)) await save(state);
        throw e;
      }
      if (time() >= doc.at) await complete(a, doc);
      else await notify(a, t("order") + " · " + title);
      return true;
    }),
  );
}
async function purchase(a, r) {
  const { price, left, locked, cycle } = quote(
    r,
    rep(a, r),
    time(),
    book().sold,
  );
  if (locked) return warn("locked");
  if (!r.item && !on("Work")) return warn("workOff");
  if (!r.item)
    return requestJob(a, {
      name: r.name,
      kind: "treat",
      target: "clinic",
      cost: price,
      hours: r.hours || 1,
      note: r.shop,
    });
  const cost = left ? price : Math.ceil(price * 1.2);
  const hours = r.hours + (left ? 0 : 24);
  const f = await prompt(
    r.shop,
    line(r.name, cost + " €$") +
      line(
        left ? t("deliveryTime") : t("fixer"),
        hours ? hours + " " + t("hourUnit") : t("immediate"),
      ),
    "order",
  );
  if (!f) return;
  const ok = await gmQuery(
    "market",
    { actor: a.id, id: id(), offer: r.id, cost, fixer: !left, cycle },
    order,
  );
  if (!ok) return warn("stale");
  playInterfaceCue("theme");
}
export function city(a, place = null) {
  const actions = {},
    rows = [];
  const locations = new Map(pins().map((p) => [p.id, p]));
  if (active()) {
    actions.vendor = () => configure(a);
    rows.push(button("vendor"));
  }
  for (const r of book().offers) {
    if (place && r.place !== place) continue;
    const val = rep(a, r),
      q = quote(r, val, time(), book().sold);
    const pin = locations.get(r.place);
    const display = pin ? { ...r, shop: pin.name, district: pin.district } : r;
    if (!pin && !active()) continue;
    const contact =
      val <= -3 ? t("hostile") : val >= 3 ? t("friendly") : t("neutral");
    let html =
      line(
        display.shop,
        display.district + " · " + r.faction + " " + val + " · " + contact,
      ) +
      line(
        r.name,
        q.locked
          ? t("locked")
          : q.price +
              " €$ · " +
              (r.item ? "× " + q.left : r.hours + " " + t("hourUnit")),
      );
    if (pin) {
      actions[r.id] = () =>
        place ? purchase(a, display) : api().focusPin(r.place);
      if (!place || !q.locked)
        html += button(
          r.id,
          t(!place ? "map" : q.left || !r.item ? "order" : "fixer"),
        );
    }
    if (active()) {
      html +=
        button("rep" + r.id, t("standing")) + button("del" + r.id, t("remove"));
      actions["rep" + r.id] = () => standing(a, r);
      actions["del" + r.id] = async () => {
        if (await prompt(t("remove"), line(r.name, r.shop)))
          await serial("market", () =>
            save({
              ...book(),
              offers: book().offers.filter((x) => x.id !== r.id),
            }),
          );
      };
    }
    rows.push("<fieldset>" + html + "</fieldset>");
  }
  for (const o of (read(a, "orders") ?? []).slice().reverse()) {
    rows.push(
      line(
        o.title,
        o.done
          ? t("delivered")
          : Math.max(0, Math.ceil((o.at - time()) / 3600)) +
              " " +
              t("hourUnit"),
      ),
    );
    if (!o.done && time() >= o.at) {
      rows.push(button(o.id, t("collect")));
      actions[o.id] = () => gmQuery("market", { id: o.id, actor: a.id }, order);
    }
  }
  return menu(
    t("city") + " · " + a.name,
    rows.join("") || t("noPins"),
    actions,
  );
}
async function openAt(pin) {
  const actors = game.actors.filter((a) => a.isOwner && a.type === "character");
  let a = actors.length === 1 ? actors[0] : game.user.character;
  if (!actors.length) return warn("noCustomer");
  if (!actors.includes(a) || actors.length > 1) {
    const f = await prompt(
      pin.name,
      select(
        "customer",
        actors.map((x) => [x.id, x.name, x === a]),
      ),
    );
    a = actors.find((x) => x.id === f?.customer);
  }
  if (a) return city(a, pin.id);
}
export function cardPin(list, title, meta) {
  const matches = list.filter((x) => x.name === title);
  if (matches.length === 1) return matches[0];
  const local = matches.filter(
    (x) => x.district && meta?.endsWith(" · " + x.district),
  );
  return local.length === 1 ? local[0] : undefined;
}
export function refreshMapStock(
  card = document.querySelector("[data-ncm-card]"),
) {
  if (!card || !api()) return;
  const old = card.querySelector("[data-stock]");
  const title = card.querySelector(".ncm3d-card-title")?.textContent;
  const pin =
    title &&
    on("City") &&
    cardPin(pins(), title, card.querySelector(".ncm3d-card-meta")?.textContent);
  if (!pin || !book().offers.some((x) => x.place === pin.id)) {
    old?.remove();
    return;
  }
  if (old?.dataset.stock === pin.id) return;
  old?.remove();
  const b = document.createElement("button");
  b.type = "button";
  b.className = "ncm3d-mini";
  b.dataset.stock = pin.id;
  b.textContent = t("stock");
  b.onclick = () => openAt(pin);
  card.querySelector(".ncm3d-card-actions")?.prepend(b);
}
export function watchMap() {
  if (!feature("cpr-night-city-map")?.active) return;
  const attach = (card) => {
    if (!card || card.dataset.ops) return;
    card.dataset.ops = "1";
    const add = () => refreshMapStock(card);
    new MutationObserver(add).observe(card, { childList: true });
    add();
  };
  attach(document.querySelector("[data-ncm-card]"));
  new MutationObserver((records) => {
    for (const r of records)
      for (const n of r.addedNodes)
        if (n.classList?.contains("ncm3d-overlay"))
          attach(n.querySelector("[data-ncm-card]"));
  }).observe(document.body, { childList: true });
}
// Settle reservations with an acknowledged debit, or free stock if the
// server stopped before the actor write. Never replay a debit on reconnect.
export function recoverOrders() {
  if (!active() || !on("City")) return;
  return serial("market", async () => {
    for (const entry of book().pending ?? []) {
      const a = game.actors.get(entry.actor);
      if (!a) continue;
      const job = receipt(a, entry.id);
      if (!job || job.done) {
        const state = book(),
          sold = { ...state.sold };
        if (!job && entry.key && sold[entry.key] > 0) sold[entry.key]--;
        await save({
          ...state,
          sold,
          pending: state.pending.filter((x) => x.id !== entry.id),
        });
      } else if (job.at <= time())
        await serial(a.uuid, () => complete(a, job)).catch((error) =>
          ui.notifications.error(error.message),
        );
    }
  });
}
export function registerCity() {
  game.settings.register(sys, "opsVendors", {
    scope: "world",
    config: false,
    type: Object,
    default: { offers: [], sold: {}, pending: [] },
    onChange: () => refreshMapStock(),
  });
  CONFIG.queries[sys + ".market"] = order;
  Hooks.on("updateWorldTime", async (now, delta) => {
    if (!active() || !on("City") || delta <= 0) return;
    const newStock = book().offers.filter((r) => {
      const current = quote(r, 0, now, book().sold),
        before = quote(r, 0, now - delta, book().sold);
      return (
        current.cycle !== before.cycle &&
        current.left > 0 &&
        (r.rare || !before.left)
      );
    });
    if (newStock.length) {
      const summary = newStock.map((r) => r.shop + " · " + r.name).join(" / ");
      const channel = book().chat;
      const agent = feature("cpr-agent-net")?.api;
      if (channel && agent)
        await agent
          .dispatch("sendMessage", {
            chatId: channel,
            text: t("refresh") + " · " + summary,
          })
          .catch(console.warn);
      else
        ui.notifications.info(
          t("refresh") + " · " + foundry.utils.escapeHTML(summary),
        );
    }
    for (const a of game.actors) {
      if (a.type !== "character") continue;
      for (const job of read(a, "orders") ?? [])
        if (!job.done && job.at <= now)
          await serial("market", () =>
            serial(a.uuid, () => complete(a, receipt(a, job.id))),
          ).catch(console.warn);
    }
  });
}
