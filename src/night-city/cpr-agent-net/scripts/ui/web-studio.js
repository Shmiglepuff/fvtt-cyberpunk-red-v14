import { getLiveDirectory, getWorldState, dispatchAction } from "../state/socket-sync.js";
import { makeId, escapeHtml as e, cloneData } from "../state/utils.js";
import { sitesOf, pageUrl, siteImage } from "../state/nightnet.js";
import { itemSource } from "../state/darknet.js";
import { parts, sectors, themes } from "../data/city-sites.js";
import { NIGHT_CITY_DISTRICTS } from "../data/constants.js";
import { pins } from "./director-drafts.js";
import { icon, photo } from "./story.js";
import { renderSite, webOrders } from "./web-sites.js";

let dialog,
  phone,
  current,
  pageIndex = 0,
  drafts = [],
  busy = false,
  announce = false;
const online = () => sitesOf(getWorldState());
const page = () => current.pages[pageIndex];
const key = () => ["cpr-agent-net", "web-studio", game.world.id, game.user.id].join("/");
const warn = (msg) => ui.notifications.warn(msg);
const btn = (a, html, id = "", cls = "", title = "") =>
  `<button type="button" class="${cls}" data-ws="${a}" data-id="${e(id)}" ${title ? `aria-label="${e(title)}" title="${e(title)}"` : ""}>${html}</button>`;
function persist() {
  try {
    localStorage.setItem(key(), JSON.stringify(drafts));
    return true;
  } catch {
    warn("Черновик только в памяти. Хранилище клиента недоступно.");
    return false;
  }
}
function save() {
  drafts = [cloneData(current), ...drafts.filter((d) => d.id !== current.id)];
  const written = persist();
  const stamp = dialog.querySelector(".ws-stamp");
  if (stamp) stamp.textContent = written ? "Черновик сохранён" : "Только в памяти";
  list();
}
function select(site) {
  current = site ? cloneData(site) : null;
  pageIndex = 0;
  announce = false;
  draw();
}
function fresh(n = 0) {
  return {
    label: n ? "Страница " + (n + 1) : "Главная",
    slug: n ? "page-" + (n + 1) : "",
    title: n ? "Новая страница" : "Добро пожаловать",
    lead: "",
    blocks: [],
  };
}
function create(copy) {
  const id = makeId("draft");
  const s = copy
    ? cloneData(current)
    : { theme: "tower", sector: sectors[0], tag: "", cover: "", pages: [fresh()] };
  const old = s.domain;
  Object.assign(s, {
    id,
    rev: 0,
    name: copy ? ("Копия · " + s.name).slice(0, 42) : "Новый сайт",
    domain: (copy ? "copy" : "site") + "-" + id.slice(6, 11) + ".nc",
  });
  if (copy)
    for (const p of s.pages)
      for (const b of p.blocks)
        if (b.type === "link" && b.target.split("/")[0] === old)
          b.target = s.domain + b.target.slice(old.length);
  select(s);
  save();
}
function list() {
  const line = (s, action) =>
    btn(
      action,
      `<strong>${e(s.name || "Без названия")}</strong><small>${e(s.domain)}</small>`,
      s.id,
      s.id === current?.id ? "ws-active" : "",
    );
  dialog.querySelector(".ws-library").innerHTML = `${btn("new", icon("plus") + " Создать сайт", "", "ws-hot")}
 <em>Черновики · ${drafts.length}</em>${drafts.map((s) => line(s, "draft")).join("") || "<small>Сохраняются на этом устройстве</small>"}
 <em>В сети · ${online().length}</em>${online()
   .map((s) => line(s, "live"))
   .join("")}`;
}
const opts = (arr, v) =>
  arr
    .map(([k, label]) => `<option value="${e(k)}" ${k === v ? "selected" : ""}>${e(label)}</option>`)
    .join("");
const field = (key, label, value, kind = 80, hint = "") =>
  `<label>${e(label)}${
    Array.isArray(kind)
      ? `<select name="${key}">${opts(kind, value)}</select>`
      : kind === "text"
        ? `<textarea name="${key}" rows="3" maxlength="1500">${e(value)}</textarea>`
        : `<input name="${key}" value="${e(value)}" placeholder="${e(hint)}" ${kind === "num" ? 'type="number" min="0" step="1"' : `maxlength="${kind}"`}>`
  }</label>`;
function imageField(k, label, value) {
  return `<div class="ws-fields ws-asset">${field(k, label, value, 512, "Файл Foundry")}${btn("pick", icon("folder-open"), k, "", "Выбрать изображение")}</div>`;
}
function block(b, i) {
  let body = "";
  if (["article", "product", "request"].includes(b.type))
    body = field("body", b.type === "article" ? "Текст" : "Описание", b.body, "text");
  if (b.type === "article") body += imageField("image", "Фото", b.image);
  if (b.type === "product")
    body = `<div class="ws-drop">${photo(b.image)}<span>${e(b.uuid || "Перетащи предмет из мира или компендиума")}</span></div>
 <div class="ws-fields">${field("price", "Цена, €$", b.price, "num")}${field("stock", "Остаток", b.stock, "num")}</div>${body}`;
  if (b.type === "link") {
    const values = [
      ...current.pages.map((p) => pageUrl(current, p)),
      ...online()
        .filter((s) => s.id !== current.id)
        .flatMap((s) => s.pages.map((p) => pageUrl(s, p))),
      "nc.net",
      "citinet.nc",
      "n54.nc",
      "fixers.nc",
      "darknet.nc",
      "darknet.nc/market",
      webOrders,
    ];
    body =
      field("target", "Игровой адрес", b.target, 200, "kiroshi.nc/shop").replace(
        "<input",
        `<input list="ws-urls-${i}"`,
      ) +
      `<datalist id="ws-urls-${i}">${opts(
        values.map((v) => [v, v]),
        "",
      )}</datalist>`;
  }
  if (["pin", "contact"].includes(b.type)) {
    const values = (b.type === "pin" ? pins() : getLiveDirectory()).map((v) => [v.id, v.name]);
    if (b.target && !values.some((v) => v[0] === b.target))
      values.push([b.target, b.target + " · недоступно"]);
    body = field("target", b.type === "pin" ? "Публичная точка" : "Профиль", b.target, [
      ["", "Выбери из списка"],
      ...values,
    ]);
  }
  return `<section class="ws-block" data-block="${i}">
 <div class="ws-line"><b>${i + 1}　${parts[b.type]}</b>${i ? btn("up", icon("arrow-up"), i, "", "Выше") : ""}${i < page().blocks.length - 1 ? btn("down", icon("arrow-down"), i, "", "Ниже") : ""}${btn("remove", icon("trash"), i, "ws-danger", "Удалить блок")}</div>
 ${field("name", b.type === "request" ? "Текст кнопки" : "Заголовок", b.name, 75)}${body}</section>`;
}
function draw(keep = false) {
  const work = dialog.querySelector(".ws-work");
  const offset = keep ? work.scrollTop : 0;
  list();
  dialog.querySelector(".ws-foot").innerHTML = current
    ? `
 ${btn("copy", icon("copy") + " Копия")}
 ${current.rev ? btn("offline", "Снять с сети", "", "ws-danger") : ""}
 ${btn("discard", "Удалить черновик", "", "ws-danger")}
 <label><input type="checkbox" name="announce" ${announce ? "checked" : ""}> Оповестить игроков</label>
 ${btn("publish", icon("tower-broadcast") + " Опубликовать", "", "ws-hot")}`
    : "";
  if (!current) {
    work.innerHTML = "<p>Создай свой первый сайт</p>";
    dialog.querySelector(".ws-view").innerHTML = "";
    return;
  }
  const s = current,
    p = page();
  work.innerHTML = `<div class="ws-line"><b>Оформление</b><small class="ws-stamp">${drafts.some((d) => d.id === s.id) ? "Локальный черновик" : "В сети"}</small></div>
 <div class="ws-fields">${field("name", "Название", s.name, 42)}${field("domain", "Адрес .nc", s.domain, 35)}</div>
 <div class="ws-fields">${field(
   "sector",
   "Категория",
   s.sector,
   sectors.map((k) => [k, k]),
 )}${field(
   "theme",
   "Тема",
   s.theme,
   Object.entries(themes).map(([k, a]) => [k, a[0]]),
 )}</div>
 ${field("district", "Район сканера", s.district || "", [["", "По точке на карте"], ...NIGHT_CITY_DISTRICTS.map((d) => [d.id, d.ru])])}
 ${field("tag", "Подпись над заголовком", s.tag, 64)}
 ${imageField("cover", "Своя обложка", s.cover)}
 ${imageField("logo", "Логотип в сети и сканере", s.logo || "")}
 <div class="ws-line"><b>Страницы</b>${btn("add-page", icon("plus") + " Страница")}</div>
 <nav>${s.pages.map((v, i) => btn("page", e(v.label), i, pageIndex === i ? "ws-active" : "")).join("")}</nav>
 <div data-page>
 <div class="ws-fields">${field("label", "Вкладка", p.label, 24)}${pageIndex ? field("slug", "Путь", p.slug, 32) + btn("remove-page", icon("trash"), "", "ws-danger", "Удалить страницу") : ""}</div>
 ${field("title", "Заголовок", p.title, 85)}${field("lead", "Вводный текст", p.lead, "text").replace('maxlength="1500"', 'maxlength="320"')}
 ${p.blocks.map(block).join("")}</div>
 <div class="ws-add"><b>Добавить блок</b><div>${Object.entries(parts)
   .map(([k, label]) => btn("add", icon("plus") + label, k))
   .join("")}</div></div>`;
  work.scrollTop = offset;
  preview();
}
function preview(keep = false) {
  const pane = dialog.querySelector(".ws-view"),
    y = keep ? pane.querySelector(".web-site")?.scrollTop : 0;
  dialog.querySelector(".ws-address").textContent = pageUrl(current, page());
  const ctx = {
    isGM: false,
    worldState: getWorldState(),
    contactsById: new Map(getLiveDirectory().map((c) => [c.id, c])),
  };
  const copy = cloneData(current);
  copy.cover = siteImage(copy.cover);
  for (const b of copy.pages[pageIndex].blocks) if (b.type === "article") b.image = siteImage(b.image);
  pane.innerHTML = renderSite(ctx, copy, copy.pages[pageIndex], true);
  pane.querySelector(".web-site").scrollTop = y || 0;
}
function targetFor(el) {
  const frame = el.closest("[data-block]");
  if (frame) return page().blocks[+frame.dataset.block];
  return el.closest("[data-page]") ? page() : current;
}
function update(el) {
  if (!el.name) return;
  if (el.name === "announce") {
    announce = el.checked;
    return;
  }
  const obj = targetFor(el);
  if (!obj) return;
  if (el.name === "domain" || el.name === "slug") {
    const original = current.pages.map((p) => pageUrl(current, p));
    obj[el.name] = el.value.trim().toLowerCase();
    for (const p of current.pages)
      for (const b of p.blocks) {
        const index = original.indexOf(b.target);
        if (b.type === "link" && index >= 0) b.target = pageUrl(current, current.pages[index]);
      }
    for (const input of dialog.querySelectorAll("input[name=target]")) input.value = targetFor(input).target;
  } else obj[el.name] = el.value;
  if (el.name === "label") dialog.querySelectorAll(".ws-work nav button")[pageIndex].textContent = el.value;
  save();
  preview(true);
}
function confirmAction(cmd, id, title, body) {
  const box = dialog.querySelector(".ws-question");
  box.hidden = false;
  box.innerHTML = `<section><b>${e(title)}</b><p>${e(body)}</p><div>${btn("back", "Отмена")}${btn("yes", "Подтвердить", id, "ws-hot")}</div></section>`;
  box.dataset.cmd = cmd;
}
async function commit(action) {
  const data = cloneData(current);
  busy = true;
  dialog.classList.add("ws-busy");
  try {
    const result = await dispatchAction("nightnet", { op: action, site: data, announce });
    if (!result?.ok) throw new Error("Публикация недоступна.");
    drafts = drafts.filter((d) => d.id !== current.id);
    if (action === "offline") {
      current.rev = 0;
      drafts.unshift(cloneData(current));
    }
    persist();
    select(result.published || current);
    ui.notifications.info(
      result.published ? "Опубликовано · " + result.published.domain : "Сайт снят. Черновик сохранён.",
    );
  } catch (error) {
    warn(error.message);
  } finally {
    busy = false;
    dialog.classList.remove("ws-busy");
  }
}
async function act(button) {
  let { ws: cmd, id } = button.dataset;
  const box = dialog.querySelector(".ws-question");
  const approved = cmd === "yes";
  if (approved) cmd = box.dataset.cmd;
  box.hidden = true;
  if (cmd === "back") return;
  if (cmd === "close") {
    dialog.remove();
    dialog = null;
    return;
  }
  if (cmd === "orders") {
    phone.navigate("browser", { url: webOrders });
    dialog.remove();
    dialog = null;
    return;
  }
  if (cmd === "new" || cmd === "copy") return create(cmd === "copy");
  if (cmd === "live") {
    const draft = drafts.find((d) => d.id === id);
    if (draft && !approved)
      return confirmAction(
        cmd,
        id,
        "Загрузить из сети?",
        "Локальная версия этого сайта будет заменена опубликованной.",
      );
    if (draft) {
      drafts = drafts.filter((d) => d.id !== id);
      persist();
    }
    return select(online().find((s) => s.id === id));
  }
  if (cmd === "draft") return select(drafts.find((d) => d.id === id));
  if (!current) return;
  if (cmd === "discard") {
    if (!approved) return confirmAction(cmd, id, "Удалить черновик?", "Опубликованный сайт сохранится.");
    drafts = drafts.filter((d) => d.id !== current.id);
    persist();
    return select(online().find((s) => s.id === current.id) || drafts[0] || online()[0]);
  }
  if (cmd === "offline" || cmd === "publish") {
    if (!approved)
      return confirmAction(
        cmd,
        id,
        cmd === "publish" ? "Опубликовать " + current.domain + "?" : "Снять сайт с публикации?",
        cmd === "publish"
          ? "Все страницы будут доступны игрокам. Изменённые предложения заменят старые. " +
              (announce ? "Игроки получат уведомление." : "Без рассылки.")
          : "Сайт исчезнет из каталога, открытые заявки станут недоступны. Копия останется в черновиках.",
      );
    return commit(cmd);
  }
  if (cmd === "pick") {
    const FP = globalThis.foundry?.applications?.apps?.FilePicker?.implementation || globalThis.FilePicker;
    const field = button.parentElement.querySelector("input");
    if (!FP) return field.focus();
    new FP({
      type: "image",
      callback: (path) => {
        if (field.isConnected && !busy) {
          field.value = path;
          update(field);
        }
      },
    }).render(true);
    return;
  }
  if (cmd === "page") {
    pageIndex = +id;
    draw();
    return;
  }
  if (cmd === "add-page") {
    if (current.pages.length >= 10) return warn("Максимум 10 страниц.");
    const next = fresh(current.pages.length);
    let n = current.pages.length + 1;
    while (current.pages.some((p) => p.slug === next.slug)) next.slug = "page-" + ++n;
    current.pages.push(next);
    pageIndex = current.pages.length - 1;
  }
  if (cmd === "remove-page" && pageIndex > 0) {
    if (!approved)
      return confirmAction(cmd, id, "Удалить страницу?", "Проверь ссылки на эту страницу перед публикацией.");
    current.pages.splice(pageIndex, 1);
    pageIndex--;
  }
  const blocks = page().blocks;
  if (cmd === "add") {
    if (blocks.length >= 16) return warn("Максимум 16 блоков на странице.");
    blocks.push({ id: makeId("new"), type: id, name: parts[id], target: "", body: "", price: 100, stock: 1 });
  }
  if (cmd === "remove") {
    if (!approved)
      return confirmAction(cmd, id, "Убрать блок?", "Изменения попадут в сеть только после публикации.");
    blocks.splice(+id, 1);
  }
  if (cmd === "up" || cmd === "down") {
    const i = +id;
    blocks.splice(i + (cmd === "up" ? -1 : 1), 0, ...blocks.splice(i, 1));
  }
  save();
  draw(true);
  if (cmd === "add" || cmd === "add-page") {
    const work = dialog.querySelector(".ws-work");
    work.scrollTop = work.scrollHeight;
    const site = dialog.querySelector(".web-site");
    site.scrollTop = site.scrollHeight;
  }
}
async function drop(ev) {
  const slot = ev.target.closest("[data-block]");
  if (!slot || busy) return;
  const b = targetFor(slot);
  if (b.type !== "product") return;
  ev.preventDefault();
  ev.stopPropagation();
  try {
    const data = JSON.parse(ev.dataTransfer.getData("text/plain"));
    if (data.type !== "Item" || !data.uuid) throw new Error("Перетащи предмет.");
    const item = await itemSource(data.uuid);
    if (!slot.isConnected || busy) return;
    Object.assign(b, {
      uuid: item.uuid,
      image: item.img,
      name: item.name.slice(0, 75),
      price: Math.max(1, Math.trunc(item.system.price?.market || 1)),
    });
    save();
    draw(true);
  } catch (err) {
    warn(err.message);
  }
}
export function openStudio(app, id = "") {
  if (!game.user.isGM) return;
  phone = app;
  if (dialog) {
    dialog.focus();
    return;
  }
  try {
    drafts = JSON.parse(localStorage.getItem(key()) || "[]");
    if (!Array.isArray(drafts)) drafts = [];
  } catch {
    drafts = [];
  }
  dialog = document.createElement("aside");
  dialog.className = "ws-studio";
  dialog.tabIndex = -1;
  dialog.setAttribute("role", "dialog");
  dialog.setAttribute("aria-label", "Студия NIGHTNET");
  dialog.style.zIndex = String(
    Math.max(
      120,
      ...[...document.querySelectorAll(".application,.cpr-agent-phone,.nw-director,.dn-broker")].map(
        (el) => parseInt(getComputedStyle(el).zIndex) || 0,
      ),
    ) + 1,
  );
  dialog.innerHTML = `<header><b>${icon("globe")} NIGHT<span>NET</span></b><strong>Студия сайтов</strong>${btn("orders", icon("inbox") + " Заявки")}${btn("close", icon("xmark"), "", "", "Закрыть")}</header>
 <div class="ws-columns"><aside class="ws-library"></aside><div class="ws-work"></div><aside class="ws-preview"><div class="ws-address"></div><div class="ws-view"></div></aside></div>
 <footer class="ws-foot"></footer><div class="ws-question" hidden></div>`;
  document.body.append(dialog);
  dialog.addEventListener("click", (ev) => {
    if (busy) return;
    const hit = ev.target.closest("[data-edit-block]");
    if (hit) {
      const block = dialog.querySelector(`[data-block="${hit.dataset.editBlock}"]`);
      block?.scrollIntoView({ block: "center" });
      block?.querySelector("input,textarea,select")?.focus({ preventScroll: true });
      return;
    }
    const b = ev.target.closest("button");
    if (!b) return;
    if (b.dataset.ws) return void act(b).catch((error) => warn(error.message));
    if (b.closest(".ws-view")) {
      const i = current.pages.findIndex((p) => pageUrl(current, p) === b.dataset.url);
      if (i >= 0) {
        pageIndex = i;
        draw();
      } else ui.notifications.info("Предпросмотр. Игровые действия доступны на опубликованном сайте.");
    }
  });
  dialog.addEventListener("input", (ev) => {
    if (!busy) update(ev.target);
  });
  dialog.addEventListener("dragover", (ev) => {
    if (ev.target.closest("[data-block]")) {
      ev.preventDefault();
      ev.stopPropagation();
    }
  });
  dialog.addEventListener("drop", drop);
  dialog.addEventListener("keydown", (ev) => {
    ev.stopPropagation();
    if (ev.key === "Escape" && !busy) {
      ev.preventDefault();
      const q = dialog.querySelector(".ws-question");
      if (!q.hidden) q.hidden = true;
      else dialog.querySelector("[data-ws=close]").click();
    }
  });
  const head = dialog.querySelector("header");
  head.onpointerdown = (ev) => {
    if (ev.target.closest("button") || ev.button !== 0) return;
    const dx = ev.clientX - dialog.offsetLeft,
      dy = ev.clientY - dialog.offsetTop;
    head.setPointerCapture(ev.pointerId);
    head.onpointermove = (p) => {
      dialog.style.left = Math.max(0, Math.min(innerWidth - dialog.offsetWidth, p.clientX - dx)) + "px";
      dialog.style.top = Math.max(0, Math.min(innerHeight - dialog.offsetHeight, p.clientY - dy)) + "px";
    };
    head.onlostpointercapture = () => (head.onpointermove = null);
  };
  select(
    (id ? drafts.find((d) => d.id === id) || online().find((s) => s.id === id) : null) ||
      drafts[0] ||
      online()[0],
  );
  dialog.focus({ preventScroll: true });
}
