import { boutiqueAt, brandName, tagline } from "../data/boutiques.js";
import { getVisiblePins, resolveLang } from "../state/pin-store.js";
import { stockFor, garmentName } from "../state/boutique-stock.js";
import { canShop, loadWardrobe, previewState, purchase } from "../state/boutique-purchase.js";

const tr = (k) => game.i18n.localize("CPR_NCM.map." + k);
const esc = (v) => foundry.utils.escapeHTML(String(v ?? "")).replaceAll('"', "&quot;");
const slots = ["allWear", "outerTorso", "innerTorso", "legs", "feet", "face", "head", "special"];
const bounds = new Map();

// Wardrobe overlays share a full-body canvas. Measure the nonempty part
// once per silhouette so a pair of glasses fills its product thumbnail.
function fitImage(img) {
  const key = img.src;
  if (!bounds.has(key)) {
    const canvas = document.createElement("canvas");
    const w = (canvas.width = 112),
      h = (canvas.height = Math.round((112 * img.naturalHeight) / img.naturalWidth));
    const ctx = canvas.getContext("2d");
    ctx.drawImage(img, 0, 0, w, h);
    const px = ctx.getImageData(0, 0, w, h).data;
    let l = w,
      r = 0,
      t = h,
      b = 0;
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        if (px[4 * (y * w + x) + 3] < 48) continue;
        l = Math.min(l, x);
        r = Math.max(r, x);
        t = Math.min(t, y);
        b = Math.max(b, y);
      }
    const scale = 88 / Math.max(1, r - l + 1, b - t + 1);
    bounds.set(key, {
      width: w * scale + "%",
      left: 50 - ((l + r + 1) * scale) / 2 + "%",
      top: 50 - ((t + b + 1) * scale) / 2 + "%",
    });
  }
  Object.assign(img.style, bounds.get(key), { visibility: "visible" });
}
function customers() {
  const actors = game.actors?.contents ?? [];
  return actors.filter((a) => canShop(a, game.user));
}
function chooseUser(list) {
  const assigned = game.user?.character;
  return list.find((a) => a.id === assigned?.id) ?? (!game.user.isGM && list.length === 1 ? list[0] : null);
}
function src(api, path) {
  return api.assetURL ? api.assetURL(path) : path;
}
const eb = (n) => Number(n).toLocaleString(resolveLang() === "ru" ? "ru-RU" : "en-US") + " €$";
export async function openBoutique(root, shopId) {
  const pinNow = () => getVisiblePins().find((p) => p.id === shopId);
  const pin = pinNow(),
    shop = boutiqueAt(pin);
  if (!shop || root.querySelector("dialog.ncm-shop")) return;
  const brand = brandName(shop, resolveLang()), tone = shop[1];
  const dlg = document.createElement("dialog");
  dlg.className = "ncm-shop";
  dlg.dataset.shop = shopId;
  dlg.style.setProperty("--store", tone);
  dlg.setAttribute("aria-label", pin.name);
  const $ = (q) => dlg.querySelector(q);
  let busy = false;
  dlg.innerHTML = `<header class="ns-head">
   <div><small>${esc(pin.district)}</small><strong>${esc(brand)}</strong></div>
   <div class="ns-brand-line">${esc(tagline(shop, resolveLang()))}</div>
   <button type="button" class="ns-close" data-do="close" aria-label="${esc(game.i18n.localize("CPR_NCM.controls.close"))}">×</button></header>
   <div class="ns-body"><p role="status">${esc(tr("loading"))}</p></div>`;
  root.append(dlg);
  dlg.addEventListener("close", () => dlg.remove(), { once: true });
  dlg.addEventListener("cancel", (e) => {
    if (busy) e.preventDefault();
  });
  dlg.addEventListener("keydown", (e) => e.stopPropagation());
  dlg.addEventListener("click", (e) => {
    e.stopPropagation();
    if (!busy && (e.target === dlg || e.target.closest('[data-do="close"]'))) dlg.close();
  });
  dlg.showModal();
  try {
    const api = await loadWardrobe();
    if (!dlg.open) return;
    const items = stockFor(shopId, api.getAllWardrobeItems());
    const category = (it) => (resolveLang() === "ru" ? garmentName(it) || tr(it.slot) : tr(it.slot));
    const actors = customers();
    let actor = chooseUser(actors);
    const genderOf = () =>
      actor?.getFlag?.("cyberpunk-red-core", "ripperdocBody") === "male" ? "male" : "female";
    let gender = genderOf(),
      page = 0,
      slot = "allWear",
      selected = items[0],
      wear = true,
      confirm = false,
      status = "",
      quote = null;
    const pageSize = 9;
    const available = slots.filter((key) => key === "allWear" || items.some((x) => x.slot === key));
    const priceOf = api.getWardrobeItemPrice;
    const wallet = () => actor?.system?.wealth?.value;
    const getOwned = () => (actor ? api.getActorUnlockedWardrobeIds(actor) : new Set());
    const currentActor = () => customers().find((a) => a.id === actor?.id);
    const body = $(".ns-body");
    body.innerHTML = `<section class="ns-catalog">
   <div class="ns-tools">
   <input type="search" data-search placeholder="${esc(tr("findWear"))}" aria-label="${esc(tr("findWear"))}" autocomplete="off">
   <select data-slot aria-label="${esc(tr("fashion"))}">${available.map((key) => `<option value="${key}">${esc(tr(key))}</option>`).join("")}</select>
   </div>
   <div class="ns-grid"></div>
   <div class="ns-pages"><span data-total></span><button type="button" data-do="prev" aria-label="${esc(tr("prev"))}">←</button><span data-page></span><button type="button" data-do="next" aria-label="${esc(tr("next"))}">→</button></div>
   </section>
   <section class="ns-fit">
    <div class="ns-user">
    <select data-customer aria-label="${esc(tr("choose"))}">
     <option value="">${esc(tr(actors.length ? "choose" : "preview"))}</option>
     ${actors.map((a) => `<option value="${esc(a.id)}">${esc(a.name)}</option>`).join("")}
    </select>
    <strong data-wallet></strong></div>
    <div class="ns-window">
    <div class="ns-doll"></div>
    <small>${esc(api.demo ? tr("demo") + " / " + tr("try") : tr("try"))}</small>
    <button type="button" data-do="gender" aria-label="${esc(tr("fit"))}"></button>
    </div>
    <div class="ns-receipt" aria-live="polite"></div>
   </section>`;
    $("[data-customer]").value = actor?.id ?? "";
    $("[data-customer]").disabled = !actors.length;
    function fit() {
      const target = $(".ns-doll");
      target.replaceChildren();
      const button = $('[data-do="gender"]');
      button.textContent = gender === "female" ? "♀ / ♂" : "♂ / ♀";
      button.title = tr(gender === "female" ? "masc" : "femme");
      const state = api.readActorWardrobeState(actor);
      const preview = selected ? previewState(state, selected) : state;
      // A jacket would otherwise completely cover a top in the fitting room.
      if (selected?.slot === "innerTorso") preview.slots.outerTorso = "__NONE__";
      const model = api.buildHologramWardrobeData(actor, gender, preview);
      for (const layer of [{ asset: model.baseMannequinImg }, ...model.layers]) {
        const img = new Image();
        img.alt = "";
        img.src = src(api, layer.asset);
        if (layer.tintFilter) img.style.filter = layer.tintFilter;
        if (layer.transformCss) img.style.transform = layer.transformCss;
        target.append(img);
      }
    }
    function receipt() {
      $("[data-wallet]").textContent = Number.isFinite(wallet()) ? eb(wallet()) : "";
      const el = $(".ns-receipt");
      if (!selected) {
        el.textContent = tr("missing");
        return;
      }
      const cost = priceOf(selected),
        owned = getOwned().has(selected.id);
      const problem = !actor
        ? "noActor"
        : owned
          ? "inBag"
          : !Number.isFinite(wallet())
            ? "noWallet"
            : wallet() < cost
              ? "short"
              : "";
      const action = busy ? "busy" : problem || (confirm ? "yes" : "pay");
      el.innerHTML = `<small>${esc(category(selected))}</small><strong>${esc(selected.title)}</strong>
    <div class="ns-info">${
      status
        ? `<span class="${status === "success" ? "ok" : "issue"}">${esc(tr(status))}</span>`
        : confirm
          ? `<span>${esc(actor.name)} · ${esc(tr("after"))} ${eb(wallet() - cost)}</span>`
          : problem
            ? `<span>${esc(tr(problem))}</span>`
            : `<label><input type="checkbox" data-wear ${wear ? "checked" : ""}>${esc(tr("wear"))}</label>`
    }</div>
    <div class="ns-pay">
    ${confirm && !busy ? `<button type="button" data-do="cancel">${esc(tr("cancel"))}</button>` : ""}
    <button type="button" class="ns-buy" data-do="${confirm ? "confirm" : "buy"}" ${problem || busy || status === "review" ? "disabled" : ""}>
    ${esc(tr(problem && !owned ? "pay" : action))} ${owned ? "" : " · " + eb(cost)}</button>
    </div>`;
    }
    function select(item) {
      selected = item;
      for (const btn of dlg.querySelectorAll("[data-item]"))
        btn.setAttribute("aria-pressed", String(btn.dataset.item === item?.id));
      fit();
      receipt();
    }
    const fold = (text) => text.toLowerCase().replaceAll("ё", "е");
    const index = new Map(items.map((it) => [
      it.id, fold([it.title, it.searchText, tr(it.slot), garmentName(it)].join(" ")),
    ]));
    function grid() {
      const words = fold($("[data-search]").value).trim().split(/\s+/).filter(Boolean);
      const results = items.filter(
        (it) =>
          (slot === "allWear" || it.slot === slot) &&
          words.every((word) => index.get(it.id).includes(word)),
      );
      const pages = Math.max(1, Math.ceil(results.length / pageSize));
      page = Math.min(pages - 1, Math.max(0, page));
      const start = page * pageSize,
        shown = results.slice(start, start + pageSize);
      const holder = $(".ns-grid"),
        owned = getOwned();
      holder.replaceChildren();
      if (!results.length) holder.textContent = tr("missing");
      for (const item of shown) {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.dataset.item = item.id;
        btn.title = category(item) + " · " + item.title;
        btn.innerHTML = `<div class="ns-photo"><div></div></div>
      <span>${esc(item.title)}</span><b>${owned.has(item.id) ? "✓ " + esc(tr("inBag")) : eb(priceOf(item))}</b>`;
        const img = new Image();
        img.alt = "";
        img.onload = () => fitImage(img);
        img.style.filter = api.buildWardrobeTintFilter(item.color, item.bright);
        img.src = src(api, api.resolveEntryAssetPath(item, gender));
        btn.querySelector(".ns-photo div").append(img);
        holder.append(btn);
      }
      $("[data-total]").textContent = results.length
        ? `${start + 1}–${start + shown.length} / ${results.length}`
        : "0";
      $("[data-page]").textContent = `${page + 1} / ${pages}`;
      $('[data-do="prev"]').disabled = page === 0;
      $('[data-do="next"]').disabled = page === pages - 1;
      holder.scrollTop = 0;
      select(shown.includes(selected) ? selected : shown[0]);
    }
    function reset() {
      confirm = false;
      quote = null;
      status = "";
    }
    $("[data-search]").oninput = () => {
      reset();
      page = 0;
      grid();
    };
    $("[data-slot]").onchange = (e) => {
      reset();
      slot = e.target.value;
      page = 0;
      grid();
    };
    $("[data-customer]").onchange = (e) => {
      reset();
      actor = customers().find((a) => a.id === e.target.value) ?? null;
      gender = genderOf();
      grid();
    };
    body.onchange = (e) => {
      if (e.target.matches("[data-wear]")) wear = e.target.checked;
    };
    body.addEventListener("click", async (ev) => {
      const btn = ev.target.closest("button");
      if (!btn || btn.disabled || busy) return;
      const action = btn.dataset.do;
      if (action === "confirm" && confirm && quote && actor && selected) {
        busy = true;
        body.inert = true;
        receipt();
        const result = await purchase({
          api,
          lookup: () => ({ customer: currentActor(), user: game.user, pin: pinNow() }),
          actor,
          shopId,
          itemId: selected.id,
          price: quote.price,
          wear,
        });
        reset();
        busy = false;
        body.inert = false;
        if (!dlg.open) return;
        if (!currentActor()) {
          actor = null;
          $("[data-customer]").value = "";
        }
        status = result;
        grid();
        return;
      }
      reset();
      if (action === "buy" && actor && selected) {
        confirm = true;
        quote = { price: priceOf(selected) };
        receipt();
        $('[data-do="cancel"]')?.focus();
        return;
      }
      if (action === "cancel") {
        receipt();
        return;
      }
      if (btn.dataset.item) {
        const item = items.find((it) => it.id === btn.dataset.item);
        if (item) select(item);
        return;
      }
      if (action === "gender") gender = gender === "female" ? "male" : "female";
      if (action === "next" || action === "prev") page += action === "next" ? 1 : -1;
      grid();
    });
    grid();
  } catch (err) {
    console.error("[Night City] Cannot open wardrobe", err);
    $(".ns-body").textContent = tr("unavailable");
  }
}
