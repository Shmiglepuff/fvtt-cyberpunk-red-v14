import { feature } from "../night-city/registry.js";
import { catalog } from "./catalog.js";
import {
  sys,
  key,
  enabled,
  escape as e,
  requireThat as guard,
  owns,
  now,
  read,
  patchable,
  canFill,
  firearm,
  endurance,
  remaining,
} from "./rules.js";
import {
  act,
  acquire,
  nearby,
  lockState,
  coverOf,
  funds,
  quote,
} from "./engine.js";
import { linkFor, video } from "./observer.js";

const gm = () => game.user.isGM;
const button = (op, label, cls = "", off = false) =>
  '<button type="button" class="' +
  cls +
  '" data-op="' +
  op +
  '" ' +
  (off ? "disabled" : "") +
  ">" +
  label +
  "</button>";
const pick = (name, label, opts, sel) =>
  "<label>" +
  label +
  '<select name="' +
  name +
  '">' +
  opts
    .map(
      ([id, text]) =>
        '<option value="' +
        e(id) +
        '" ' +
        (sel === id ? "selected" : "") +
        ">" +
        e(text) +
        "</option>",
    )
    .join("") +
  "</select></label>";
const num = (name, label, value, min = 1, max = 99999999) =>
  "<label>" +
  label +
  '<input type="number" step="1" name="' +
  name +
  '" value="' +
  value +
  '" min="' +
  min +
  '" max="' +
  max +
  '"></label>';
const tick = (name, label) =>
  '<label class="ed-tick"><input type="checkbox" name="' +
  name +
  '">' +
  label +
  "</label>";
const rule = (text) =>
  '<div class="ed-rule">' + e(text).replaceAll("\n", "<br>") + "</div>";
const row = (...values) => '<div class="ed-row">' + values.join("") + "</div>";
// Printed books are optional, local table resources. A public install works
// with just the item art and the page reference. Never fetch the book itself.
const book = () =>
  foundry.utils.getRoute("everyday-items/Everyday-Items-RU-v1.3.pdf");
let resources;
function checkResources(panel) {
  resources ??= fetch(book(), { method: "HEAD" })
    .then(
      (response) =>
        response.ok &&
        response.headers.get("content-type")?.includes("application/pdf"),
    )
    .catch(() => false);
  resources.then((available) => {
    if (!available || !panel.isConnected) return;
    panel.classList.add("ed-has-book");
    const cover = new Image();
    cover.onload = () => panel.classList.add("ed-has-cover");
    cover.src = foundry.utils.getRoute("everyday-items/cover.png");
  });
}
const link = (page) =>
  '<small class="ed-page">С. ' +
  page +
  "</small>" +
  '<a class="ed-pdf" target="_blank" rel="noopener" href="' +
  e(book()) +
  "#page=" +
  page +
  '"><i class="fa-solid fa-book-open"></i> Книга · с. ' +
  page +
  "</a>";
const loaded = () =>
  Array.from(
    new Map(
      [
        ...(canvas.tokens?.controlled ?? []).map((t) => t.actor),
        game.user.character,
        ...game.actors.filter((a) => a.type === "character"),
        ...game.actors,
      ]
        .filter((a) => a?.isOwner && ["character", "mook"].includes(a.type))
        .map((a) => [a.uuid, a]),
    ).values(),
  );
let root,
  current,
  selected = "enduru",
  filter = "",
  mine = false,
  copy = "",
  gun = "",
  busy = false,
  watch = false,
  interval,
  reading = false;
const actor = () => loaded().find((a) => a.uuid === current);
const entry = () => catalog.find((x) => x.key === selected);
const item = () =>
  owns(actor(), selected).find((i) => i.id === copy) ??
  owns(actor(), selected)[0];
function effects(a) {
  const flags = read(a),
    buff = endurance(flags.enduru, now()),
    items = [];
  if (buff)
    items.push(
      "EndurU " +
        (buff > 0 ? "+1" : "-1") +
        " · " +
        remaining(flags.enduru + (buff > 0 ? 7200 : 10800)),
    );
  if (flags.tan > now()) items.push("Загар · " + remaining(flags.tan));
  for (const i of a?.items ?? []) {
    const j = read(i);
    if (j.repair) items.push(i.name + " · " + remaining(j.repair.until));
    if (j.key === "mask" && i.system.equipped === "equipped")
      items.push("Bodyfree · надета");
    if (j.key === "ring" && j.hot) items.push("☢ Высокая радиация");
    if (j.key === "gen" && j.until > now())
      items.push("Генератор · " + remaining(j.until));
  }
  return items.length
    ? '<div class="ed-effects">' + items.map(e).join("　 /　 ") + "</div>"
    : "";
}
function shop(a, x) {
  if (!a) return rule("Выберите принадлежащего вам персонажа или его токен.");
  const offer =
    x.price !== null
      ? button(
          "buy",
          "Купить · " + x.price + " эб" + (x.key === "chop" ? " + вклад" : ""),
          "ed-main",
          !Number.isFinite(funds(a)) || funds(a) < x.price,
        )
      : "";
  let fields = "";
  if (x.key === "chop") {
    fields = row(
      pick("model", "Тип", [
        ["WORM", "WORM"],
        ["R/WM", "R/WM"],
      ]),
      num("load", "Вклад, эб", 50),
      num("dv", "DV", 13, 1, 99),
      pick("protection", "Защита", [
        ["none", "Нет"],
        ["code", "Код"],
        ["bio", "Биометрия"],
      ]),
    );
    if (gm())
      fields += tick("locked", "При выдаче заблокировать защищённый чип");
  }
  return (
    fields +
    row(
      offer,
      gm() ? button("gift", "Выдать бесплатно") : "",
      x.price === null ? "Только у мастера" : "",
    )
  );
}
function tools(a, x, i) {
  const d = read(i),
    use = (text) => button("use", text, "ed-act");
  if (x.pack > 1)
    return row(
      "В пачке " + (d.left ?? x.pack) + " из " + x.pack,
      use("Использовать 1 шт."),
    );
  switch (x.key) {
    case "cigar":
      return use("Выкурить");
    case "enduru":
      return endurance(read(a).enduru, now())
        ? rule("Дождитесь окончания спада.")
        : use("Выпить банку");
    case "tan":
      return use("Применить");
    case "mask":
      return use(
        i.system.equipped === "equipped" ? "Снять маску" : "Надеть маску",
      );
    case "badge":
      return use("Подделать пропуск · +2");
    case "scope":
      return row(
        d.micro ? "Микроскоп ×400" : "Монокуляр ×3",
        use("Переключить"),
      );
    case "news":
      return feature("cpr-agent-net")?.api?.openNews
        ? use("Открыть новости")
        : "";
    case "chop": {
      const locked = lockState(d, a);
      return (
        rule(
          d.model +
            "  /  " +
            d.balance +
            " эб  /  " +
            (d.protection || "без защиты") +
            (locked ? " · закрыт" : ""),
        ) +
        (locked
          ? row(
              pick("reset", "После взлома", [
                ["code", "Новый код"],
                ["bio", "Новая биометрия"],
              ]),
              button("hack", "Взлом · DV " + d.dv),
              gm() ? button("unlock", "Владелец") : "",
            )
          : row(
              num("money", "Сумма, эб", 1),
              button("withdraw", "Снять", "", !d.balance),
              d.model === "R/WM" ? button("deposit", "Внести") : "",
              d.protection && gm() ? button("lock", "Блокировать") : "",
            ))
      );
    }
    case "watch": {
      const chips = a.items.filter(
        (v) =>
          v.type === "gear" &&
          v.id !== i.id &&
          /memory.chip|чип.*памят|карт.*памят/i.test(v.name + " " + v.img) &&
          !read(v).key &&
          !v.system.concealable.isConcealed,
      );
      if (d.chip)
        return row(
          e(a.items.get(d.chip)?.name ?? "Нет чипа"),
          use("Извлечь чип"),
        );
      return chips.length
        ? row(
            pick(
              "chip",
              "Чип",
              chips.map((c) => [c.id, c.name]),
            ),
            use("Спрятать"),
          )
        : "В инвентаре нет свободного чипа памяти.";
    }
    case "patch": {
      const options = [];
      for (const armor of a.itemTypes.armor ?? [])
        for (const [loc, part] of [
          ["headLocation", "голова"],
          ["bodyLocation", "тело"],
        ]) {
          if (!read(armor).repair && patchable(armor, loc))
            options.push([
              armor.id + ":" + loc,
              armor.name +
                " · " +
                part +
                " · -" +
                armor.system[loc].ablation +
                " SP",
            ]);
        }
      return options.length
        ? row(pick("armor", "Броня", options), use("Починить · 1 ч"))
        : "Нет брони с потерей 1–3 SP.";
    }
    case "clean": {
      const list = a.items.filter(firearm);
      if (!list.length) return "Нет огнестрельного оружия.";
      const weapon = list.find((w) => w.id === gun) ?? list[0],
        s = read(weapon),
        q = quote(weapon);
      const state =
        s.condition === "destroy"
          ? "уничтожено"
          : s.condition
            ? "повреждено"
            : "исправно";
      return (
        pick(
          "gun",
          "Оружие",
          list.map((w) => [w.id, w.name]),
          weapon.id,
        ) +
        rule(
          state +
            (s.maintained ? " · обслуживается" : "") +
            (s.repair ? " · в ремонте" : ""),
        ) +
        (s.repair
          ? ""
          : row(
              !s.condition && !s.maintained
                ? button("clean", "Обслуживать")
                : "",
              s.condition && q
                ? button(
                    "repair",
                    "Ремонт · " +
                      (s.maintained ? 1 : q.hours) +
                      " ч · DV " +
                      q.dv,
                    "ed-act",
                  )
                : "",
              gm()
                ? button("damage", "Повреждено") +
                    button("destroy", "Уничтожено")
                : "",
            ))
      );
    }
    case "fill": {
      if (!gm())
        return "Мастер выбирает секцию укрытия на сцене и применяет баллон из вашего инвентаря.";
      const walls = canvas.scene?.walls?.contents ?? [];
      const opts = walls
        .filter((w) => !w.door && canFill(coverOf(w), read(w)))
        .sort(
          (a, b) =>
            Number(!!b.object?.controlled) - Number(!!a.object?.controlled),
        )
        .map((w) => {
          const c = coverOf(w);
          return [
            w.id,
            (w.object?.controlled ? "✓ " : "") +
              c.hp +
              "/" +
              c.max +
              " HP · " +
              w.c.join(", "),
          ];
        });
      const jobs = walls
        .filter((w) => read(w).fill)
        .map(
          (w) =>
            "Секция " + w.c.join(", ") + " · " + remaining(read(w).fill.until),
        );
      return (
        jobs.map(rule).join("") +
        (opts.length
          ? pick("wall", "Секция укрытия · координаты", opts) +
            tick("glass", "Пуленепробиваемое стекло") +
            use("Нанести · 5 мин")
          : "Нет подходящих секций укрытия.")
      );
    }
    case "gen":
      return d.until > now()
        ? rule(
            "Работает · " + d.mode + " " + d.load + " · " + remaining(d.until),
          )
        : gm()
          ? row(
              pick("mode", "Нагрузка", [
                ["dev", "Приборы"],
                ["batt", "Аккумуляторы"],
              ]),
              num("load", "Количество", 6, 1, 6),
            ) +
            tick("fuel", "Списан 1 галлон CHOOH2 вручную") +
            use("Запустить · 4 ч")
          : "Запуск после подтверждения расхода топлива мастером.";
    case "ring":
      return row(
        d.hot ? "🔴 Нагрелось · высокая радиация" : "🟣 Фон безопасен",
        gm() ? use(d.hot ? "Нормальный фон" : "Высокая радиация") : "",
      );
    case "trodes": {
      const list = nearby(a);
      if (d.observer)
        return row(
          e(list.find((t) => t.uuid === d.observer)?.name ?? "Нет связи"),
          use("Отключить"),
        );
      return list.length
        ? row(
            pick(
              "observer",
              "Наблюдатель рядом",
              list.map((t) => [t.uuid, t.name]),
            ),
            use("Подключить"),
          )
        : "Разместите токены рядом на сцене. Подключает владелец деки.";
    }
    default:
      return "";
  }
}
function details() {
  const a = actor(),
    x = entry(),
    list = owns(a, selected),
    i = item();
  const panel = root.querySelector("article");
  if (watch) {
    panel.innerHTML =
      "<small>MICROTECH　 /　 ПАССИВНЫЙ КАНАЛ</small><h2>Глазами нетраннера</h2>" +
      button("back", "В каталог") +
      '<div class="ed-stream">Подключение…</div>';
    refreshFeed();
    return;
  }
  const copies =
    list.length > 1
      ? pick(
          "copy",
          "Экземпляр",
          list.map((v, k) => [
            v.id,
            "№ " +
              (k + 1) +
              (x.key === "chop"
                ? " · " + read(v).model + " · " + read(v).balance + " эб"
                : ""),
          ]),
          i.id,
        )
      : "";
  const specific =
    a && x.key === "watch"
      ? button("search", "Поиск тайника · DV 21")
      : a && x.key === "mask"
        ? button("readFace", "Прочесть мимику цели · -1")
        : "";
  panel.innerHTML =
    '<div class="ed-photo ' +
    (x.key === "enduru" ? "ed-drink" : "") +
    '">' +
    '<img src="' +
    e(foundry.utils.getRoute(x.img)) +
    '" alt="">' +
    "<span>NC　/　" +
    String(catalog.indexOf(x) + 1).padStart(2, "0") +
    "</span></div>" +
    '<div class="ed-meta"><small>' +
    e(x.en) +
    "</small>" +
    link(x.page) +
    "</div><h2>" +
    e(x.name) +
    "</h2><strong>" +
    e(x.cost) +
    "</strong>" +
    (i
      ? '<div class="ed-owned">' +
        row(
          "<b>В инвентаре · " +
            list.reduce((v, k) => v + (k.system.amount ?? 1), 0) +
            "</b>",
          button("sheet", "Лист предмета"),
        ) +
        copies +
        tools(a, x, i) +
        "</div>"
      : "") +
    (specific ? row(specific) : "") +
    "<p>" +
    e(x.body).replaceAll("\n", "</p><p>") +
    "</p>" +
    (x.rule ? rule(x.rule) : "") +
    '<div class="ed-shop">' +
    shop(a, x) +
    "</div>";
  panel.scrollTop = 0;
}
async function refreshFeed() {
  const panel = root?.querySelector(".ed-stream");
  if (!panel || reading || !enabled()) return;
  reading = true;
  try {
    panel.innerHTML = await video(actor());
  } catch (err) {
    panel.textContent = err.message;
  } finally {
    reading = false;
  }
}
function listItems() {
  const a = actor(),
    q = filter.trim().toLowerCase();
  const results = catalog.filter(
    (x) =>
      (!mine || owns(a, x.key).length) &&
      [x.name, x.en, x.body, x.rule].join(" ").toLowerCase().includes(q),
  );
  if (results.length && !results.some((x) => x.key === selected)) {
    selected = results[0].key;
    copy = "";
  }
  const list = root.querySelector("nav"),
    top = list.scrollTop;
  list.innerHTML =
    results
      .map(
        (x) =>
          '<button type="button" data-entry="' +
          x.key +
          '" class="' +
          (x.key === selected && !watch ? "ed-selected" : "") +
          '"><span>' +
          e(x.name) +
          "</span><b>" +
          (owns(a, x.key).length ? "◆ " : "") +
          (x.price ?? "—") +
          "</b></button>",
      )
      .join("") || "<p>Ничего не найдено</p>";
  list.scrollTop = top;
  if (results.length || watch) details();
  else
    root.querySelector("article").innerHTML = rule(
      mine
        ? "В инвентаре нет подходящих вещей. Откройте весь каталог."
        : "Измените запрос.",
    );
}
export function closePanel() {
  clearInterval(interval);
  root?.remove();
  root = null;
  watch = false;
}
export function redraw() {
  if (!root) return;
  const on = enabled();
  if (!on && !gm()) {
    closePanel();
    return;
  }
  const actors = loaded();
  if (!actors.some((a) => a.uuid === current)) current = actors[0]?.uuid ?? "";
  const a = actor();
  root.innerHTML =
    "<header><b>CP<span>R</span>　/　ПОВСЕДНЕВНЫЕ ВЕЩИ</b><div>" +
    (gm()
      ? button(
          "toggle",
          on ? "● Включено" : "○ Включить DLC",
          on ? "ed-act" : "ed-main",
        )
      : "") +
    button("close", "✕", "ed-close") +
    "</div></header>" +
    (!on
      ? '<section class="ed-off"><small>EVERYDAY ITEMS　 /　 V1.3</small><h2>Повседневные вещи</h2><p>28 предметов для Найт-Сити. Покупки, снаряжение и проверки навыков в одном окне.</p><p>При отключении предметы останутся у персонажей. Игровое время продолжит идти.</p>' +
        link(1) +
        "</section>"
      : '<form><div class="ed-bar">' +
        pick(
          "actor",
          "Персонаж",
          actors.map((r) => [r.uuid, r.name]),
          current,
        ) +
        "<b>" +
        e(funds(a) ?? "—") +
        " эб</b>" +
        (a && linkFor(a) ? button("video", "◉ НЕТРАННЕР", "ed-act") : "") +
        "</div>" +
        effects(a) +
        '<div class="ed-cols"><aside><input aria-label="Поиск" name="find" placeholder="Поиск по названию и правилам" value="' +
        e(filter) +
        '">' +
        row(
          button("all", "Каталог · 28", mine ? "" : "ed-active"),
          button("mine", "Мои вещи", mine ? "ed-active" : ""),
        ) +
        "<nav></nav></aside><article></article></div></form>") +
    '<footer role="status">EVERYDAY ITEMS　 /　 V1.3　 •　 ИГРОВОЕ ВРЕМЯ</footer>';
  if (on) listItems();
}
function message(text, error = false) {
  const f = root?.querySelector("footer");
  if (!text || !f) return;
  f.textContent = text;
  f.classList.toggle("ed-error", error);
}
async function handle(ev) {
  const btn = ev.target.closest("button");
  if (!btn || busy) return;
  const { op, entry: id } = btn.dataset;
  if (op === "close") {
    closePanel();
    return;
  }
  if (id) {
    root.querySelector("footer").textContent = "EVERYDAY ITEMS　 /　 V1.3";
    selected = id;
    copy = "";
    gun = "";
    watch = false;
    listItems();
    return;
  }
  if (["all", "mine", "video", "back"].includes(op)) {
    mine = op === "mine";
    watch = op === "video";
    filter = "";
    redraw();
    return;
  }
  busy = true;
  try {
    if (op === "toggle") {
      guard(gm(), "Только для мастера.");
      await game.settings.set(sys, key, !enabled());
      redraw();
      return;
    }
    const a = actor(),
      x = entry(),
      i = item(),
      f = Object.fromEntries(new FormData(root.querySelector("form")));
    let response;
    if (op === "sheet") {
      await act(a, x, i, op, f);
      closePanel();
      return;
    }
    if (op === "gift" || op === "buy") {
      const doc = await acquire(a, x, op === "gift", f);
      copy = doc.id;
      response = "Добавлено · " + doc.name;
    } else response = await act(a, x, i, op, f);
    redraw();
    message(response);
  } catch (err) {
    message(err.message, true);
    console.warn("Everyday Items", err);
  } finally {
    busy = false;
  }
}
export function openPanel(a, doc) {
  if (!enabled() && !gm()) return;
  current = a?.uuid ?? loaded()[0]?.uuid;
  selected = read(doc).key ?? "enduru";
  copy = doc?.id ?? "";
  filter = "";
  mine = false;
  watch = false;
  if (!root) {
    root = document.createElement("section");
    root.id = "cpr-everyday";
    root.setAttribute("role", "dialog");
    root.setAttribute("aria-label", "Повседневные вещи");
    root.tabIndex = -1;
    document.body.append(root);
    checkResources(root);
    root.addEventListener("click", handle);
    root.addEventListener("submit", (ev) => ev.preventDefault());
    root.addEventListener("keydown", (ev) => {
      ev.stopPropagation();
      if (ev.key === "Escape") closePanel();
    });
    root.addEventListener("input", (ev) => {
      if (ev.target.name === "find") {
        filter = ev.target.value;
        watch = false;
        listItems();
      }
    });
    root.addEventListener("change", (ev) => {
      const { name, value, form } = ev.target;
      if (name === "actor") {
        current = value;
        watch = false;
        copy = "";
        redraw();
      }
      if (name === "copy") {
        copy = value;
        details();
      }
      if (name === "gun") {
        gun = value;
        details();
      }
      if (name === "model") {
        form.elements.dv.value = value === "WORM" ? 13 : 21;
        form.elements.protection.value = value === "WORM" ? "none" : "code";
      }
    });
    let drag;
    root.addEventListener("pointerdown", (ev) => {
      if (!ev.target.closest("header") || ev.target.closest("button")) return;
      const r = root.getBoundingClientRect();
      drag = [ev.clientX - r.left, ev.clientY - r.top];
      root.setPointerCapture(ev.pointerId);
    });
    root.addEventListener("pointermove", (ev) => {
      if (!drag) return;
      root.style.left =
        Math.max(
          0,
          Math.min(innerWidth - root.offsetWidth, ev.clientX - drag[0]),
        ) + "px";
      root.style.top =
        Math.max(0, Math.min(innerHeight - 48, ev.clientY - drag[1])) + "px";
      root.style.transform = "none";
    });
    root.addEventListener("lostpointercapture", () => {
      drag = null;
    });
    interval = setInterval(refreshFeed, 3000);
  }
  redraw();
  const levels = Array.from(
    document.querySelectorAll(".application"),
    (node) => Number(getComputedStyle(node).zIndex) || 0,
  );
  root.style.zIndex = Math.max(101, ...levels) + 1;
  root?.focus();
}
export function updatePanel() {
  if (!root || busy || !enabled() || watch) return;
  if (
    root.contains(document.activeElement) &&
    ["INPUT", "SELECT"].includes(document.activeElement.tagName)
  )
    return;
  const scroll = [
    root.querySelector("nav")?.scrollTop,
    root.querySelector("article")?.scrollTop,
  ];
  redraw();
  ["nav", "article"].forEach((tag, i) => {
    const el = root?.querySelector(tag);
    if (el) el.scrollTop = scroll[i] ?? 0;
  });
}
