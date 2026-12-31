import { ownedActors, actorLabel } from "../night-city/owners.js";
import data from "./data.js";
import css from "./style.js";
import { ensure, matchScore } from "./rules.js";
import { chapter } from "./view.js";
const SYS = "cyberpunk-red-core";
const esc = (s) => foundry.utils.escapeHTML(String(s ?? ""));
const id = "cpr-kr45";
const gm = () => game.user.isGM;
const actorKey = (a) => (a?.isToken ? a.uuid : a?.id);
// Do not put GM notes in world flags. Foundry may replicate them to players.
const archiveKey = () => ["kr45-v1", game.world.id, game.user.id].join("/");
const readGM = () => (gm() ? localStorage.getItem(archiveKey()) || "{}" : "{}");
function unpack(text) {
  ensure(text.length <= 1500000, "Файл слишком большой");
  const data = JSON.parse(text);
  ensure(
    data.version === 1 && data.world === game.world.id,
    "Нужна резервная копия этого мира",
  );
  const obj = data.notes;
  const valid = (v, depth = 0) => {
    ensure(depth < 10, "Слишком глубокая вложенность");
    if (
      v === null ||
      typeof v === "boolean" ||
      typeof v === "string" ||
      Number.isSafeInteger(v)
    )
      return;
    ensure(typeof v === "object", "Проверьте значения");
    for (const [k, child] of Object.entries(v)) {
      ensure(
        /^[a-zA-Z0-9]+$/.test(k) &&
          !["constructor", "prototype", "toString", "valueOf"].includes(k),
        "Неизвестный ключ",
      );
      valid(child, depth + 1);
    }
  };
  valid(obj);
  ensure(
    obj && Object.getPrototypeOf(obj) === Object.prototype,
    "Пустая копия",
  );
  if (obj.home)
    ensure(
      Array.isArray(obj.home.levels) &&
        obj.home.levels.every((t) => t === null || Number.isInteger(t)) &&
        Number.isInteger(obj.home.beds) &&
        Number.isInteger(obj.home.ip),
      "Проверьте штаб",
    );
  if (obj.case)
    ensure(
      Array.isArray(obj.case.history) &&
        obj.case.history.every((t) => t && Number.isInteger(t.day)) &&
        Number.isInteger(obj.case.hp) &&
        Number.isInteger(obj.case.max),
      "Проверьте дело",
    );
  if (obj.chase)
    ensure(
      Array.isArray(obj.chase.cars) &&
        obj.chase.cars.every(
          (t) =>
            t &&
            Number.isInteger(t.x) &&
            Number.isInteger(t.speed) &&
            Number.isInteger(t.base),
        ) &&
        Number.isInteger(obj.chase.round),
      "Проверьте погоню",
    );
  if (obj.derby)
    ensure(
      ["points", "wins", "fouls"].every(
        (k) =>
          Array.isArray(obj.derby[k]) &&
          obj.derby[k].length === 2 &&
          obj.derby[k].every(Number.isInteger),
      ) && Number.isInteger(obj.derby.round),
      "Проверьте джем",
    );
  if (obj.day !== undefined)
    ensure(Number.isInteger(obj.day), "Проверьте день");
  if (obj.train)
    ensure(
      Number.isInteger(obj.train.stage) && Number.isInteger(obj.train.count),
      "Проверьте груз",
    );
  if (obj.focus)
    ensure(
      Object.values(obj.focus).every(Number.isInteger),
      "Проверьте сосредоточенность",
    );
  return JSON.stringify(obj);
}
async function archiveDialog() {
  ensure(gm(), "Только для ГМа");
  const prior = readGM();
  const yes = await foundry.applications.api.DialogV2.wait({
    window: { title: "Записи ГМа" },
    content:
      '<p>Записи этого мира хранятся в текущем браузере на этом компьютере. Скачайте копию перед очисткой данных или сменой браузера. Настройки листов остаются в мире.</p><input type="file" accept=".json" name="archive">',
    buttons: [
      {
        action: "save",
        label: "Скачать",
        default: true,
        callback: () => "save",
      },
      {
        action: "load",
        label: "Восстановить",
        callback: (_, button) => button.form.elements.archive.files[0],
      },
    ],
    rejectClose: false,
  });
  if (!yes) return;
  if (yes === "save") {
    const blob = new Blob(
      [
        JSON.stringify(
          { version: 1, world: game.world.id, notes: JSON.parse(prior) },
          null,
          2,
        ),
      ],
      { type: "application/json" },
    );
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = "Kr45-" + game.world.id + ".json";
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 30000);
    return;
  }
  ensure(yes.size < 4000000, "Превышен размер файла");
  const next = unpack(await yes.text());
  if (
    await dialog(
      "Восстановить записи",
      "Заменить текущие записи ГМа этого мира данными из файла?",
    )
  ) {
    ensure(readGM() === prior, "Записи изменились. Повторите операцию");
    localStorage.setItem(archiveKey(), next);
    return "Записи восстановлены";
  }
}

const pack = (k) => game.packs.get(SYS + "." + k);
const btn = (key, text, go = false) =>
  `<button type="button" data-do="${esc(key)}" class="${go ? "go" : ""}">${esc(text)}</button>`;
const options = (rows, value) =>
  rows
    .map((entry, i) => {
      const [key, label] = Array.isArray(entry) ? entry : [i, entry];
      return `<option value="${esc(key)}" ${String(key) === String(value) ? "selected" : ""}>${esc(label)}</option>`;
    })
    .join("");
const dialog = (title, body) =>
  foundry.applications.api.DialogV2.confirm({
    window: { title },
    content: "<p>" + esc(body) + "</p>",
    rejectClose: false,
  });
const roll = async (formula) => await new foundry.dice.Roll(formula).evaluate();
const die = async (n = 1) => (await roll(n + "d6")).total;
const doc = async (k, key) => {
  const d = await pack(k)?.getDocument(key);
  ensure(
    d,
    "Включите соответствующий компендиум в каталоге и перезагрузите мир",
  );
  return d;
};
async function copy(actor, d, edit = () => {}) {
  ensure(
    actor?.isOwner && d.documentName === "Item",
    "Нужен свой персонаж и предмет",
  );
  const raw = d.toObject();
  delete raw._id;
  raw.folder = null;
  raw.flags ??= {};
  raw.flags[SYS] ??= {};
  raw.flags[SYS].krSource = d.id;
  if (data.books[3].dlc_gear.includes(d.id)) {
    raw.name = data.chairs[d.id];
    for (const e of raw.effects ?? [])
      for (const c of e.changes ?? [])
        if (c.key === "system.stats.move.value") c.priority = 1;
  }
  edit(raw);
  const made = await actor.createEmbeddedDocuments("Item", [raw]);
  return made[0];
}
function skill(actor, name) {
  const sid = data.skillIds[name];
  const title = pack("internal_skills")?.index.get(sid)?.name;
  return actor?.items.find(
    (i) =>
      (i.type === "skill" && [name, title].includes(i.name)) ||
      (i.type === "skill" &&
        sid &&
        [i.id, i._stats?.compendiumSource?.split(".").at(-1)].includes(sid)),
  );
}
export class InterfaceBook extends foundry.applications.api.ApplicationV2 {
  static DEFAULT_OPTIONS = {
    id,
    classes: ["cpr"],
    position: { width: 1000, height: 707 },
    window: {
      title: "Интерфейс Kr45n1y",
      icon: "fa-solid fa-book-open",
      resizable: true,
    },
  };
  num = 1;
  forms = {};
  result = "";
  async _renderHTML() {
    return this.options.window.title;
  }
  _replaceHTML(_, content) {
    const list = ownedActors(this.seed);
    this.actorId =
      actorKey(list.find((t) => actorKey(t) === this.actorId)) ??
      list.find((t) => t.id === game.user.character?.id)?.id ??
      actorKey(list.find((t) => t.type === "character")) ??
      actorKey(list[0]);
    content.innerHTML = `<style>${css}</style><div class="kr"><aside><div class="sign">ИНТЕРФЕЙС<b>KR45N1Y &nbsp; / &nbsp; 23 ГЛАВЫ</b></div><input aria-label="Найти главу" data-find type="search" placeholder="Поиск по главам"><nav>${data.chapters.map(([title], i) => `<button type="button" data-page="${i + 1}"><span>${String(i + 1).padStart(2, "0")}</span>${esc(title)}</button>`).join("")}</nav></aside><main><div class="top"><b>Персонаж</b><select data-actor aria-label="Персонаж">${
      options(
        list.map((t) => [actorKey(t), actorLabel(t)]),
        this.actorId,
      ) || '<option value="">Нет доступных персонажей</option>'
    }</select>${btn("sheet", "Лист")}${btn("refresh", "Обновить")}${gm() ? btn("backup", "Архив ГМа") : ""}</div><div class="result" role="status"></div><div class="page"></div></main></div>`;
    this.root = content.querySelector(".kr");
  }
  _onRender() {
    this.root.addEventListener("input", (e) => {
      const t = e.target,
        field = t.dataset.field;
      if (t.hasAttribute("data-find"))
        this.root
          .querySelectorAll("[data-page]")
          .forEach(
            (b) =>
              (b.hidden = !b.textContent
                .toLowerCase()
                .includes(t.value.trim().toLowerCase())),
          );
      if (t.hasAttribute("data-items")) this.filter(t.value);
      if (field) this.draft[field] = t.value;
    });
    this.root.addEventListener("change", (e) => {
      const t = e.target;
      if (t.hasAttribute("data-actor")) {
        this.actorId = t.value;
        this.reset();
      }
      if (t.hasAttribute("data-redraw")) this.draw();
    });
    this.root.addEventListener("click", async (e) => {
      const b = e.target.closest("button");
      if (!b || this.busy) return;
      if (b.dataset.page) {
        this.num = Number(b.dataset.page);
        this.reset();
        return;
      }
      this.busy = true;
      const el = this.root;
      el.inert = true;
      try {
        const key = b.dataset.do;
        const run = this.actions[key];
        if (!run) return;
        const msg = await run();
        if (msg !== undefined) {
          this.result = msg;
          this.draw();
        }
      } catch (error) {
        this.draw();
        this.say(error.message, true);
      } finally {
        el.inert = false;
        this.busy = false;
      }
    });
    this.draw();
  }
  get draft() {
    return (this.forms[this.actorId + "_" + this.num] ??= {});
  }
  say(text, error = false) {
    const box = this.root.querySelector(".result");
    box.classList.toggle("error", error);
    box.textContent = text;
    box.scrollTop = 0;
  }
  reset() {
    this.result = "";
    this.draw(true);
  }
  filter(query) {
    const results = this.root.querySelectorAll("[data-index]");
    let count = 0;
    for (const row of results) {
      const ok = row.textContent
        .toLowerCase()
        .replaceAll("ё", "е")
        .includes(query.trim().toLowerCase().replaceAll("ё", "е"));
      if (ok) count++;
      row.hidden = !ok || count > 65;
    }
    const status = this.root.querySelector("[data-count]");
    if (status)
      status.textContent = `Найдено ${count}${count > 65 ? " · первые 65, уточните запрос" : ""}`;
  }
  draw(top = false) {
    const n = this.num,
      actor = ownedActors(this.seed).find((t) => actorKey(t) === this.actorId),
      f = this.draft;
    const page = this.root.querySelector(".page"),
      scroll = top ? 0 : page.scrollTop;
    const search = top ? "" : page.querySelector("[data-items]")?.value || "";
    this.root
      .querySelectorAll("[data-page]")
      .forEach((b) =>
        b.setAttribute("aria-current", String(Number(b.dataset.page) === n)),
      );
    this.actions = Object.create(null);
    const action = (key, title, func, go = false) => {
      this.actions[key] = func;
      return btn(key, title, go);
    };
    this.actions.backup = async () => {
      const result = await archiveDialog();
      if (result) {
        this.forms = {};
        return result;
      }
    };
    this.actions.sheet = async () => {
      ensure(actor, "Выберите персонажа");
      await actor.sheet.render({ force: true });
    };
    this.actions.refresh = () => {
      this.forms[this.actorId + "_" + this.num] = {};
      return "";
    };
    const get = (k, def) => f[k] ?? def;
    const field = (k, title, def, min = -100, max = 1000000) =>
      `<label><span>${esc(title)}</span><input data-field="${k}" type="${typeof def === "number" ? "number" : "text"}" min="${min}" max="${max}" maxlength="160" value="${esc(get(k, def))}"></label>`;
    const val = (k) => {
      const el = page.querySelector('[data-field="' + k + '"]');
      ensure(el, "Параметр недоступен");
      return el.value.trim();
    };
    const num = (k) => {
      const el = page.querySelector('[data-field="' + k + '"]');
      const v = Number(val(k));
      ensure(
        val(k) !== "" && Number.isSafeInteger(v) && el.checkValidity(),
        "Проверьте поле «" +
          (el.parentNode.querySelector("span")?.innerText ?? k) +
          "»",
      );
      return v;
    };
    const pick = (k, label, rows, def = 0, refresh = false) =>
      `<label><span>${esc(label)}</span><select data-field="${k}" ${refresh ? "data-redraw" : ""}>${options(rows, get(k, def))}</select></label>`;
    const stat = (k) => Number(actor?.system.stats?.[k]?.value ?? 0);
    const base = (name, key) => {
      const sk = skill(actor, name);
      return stat(sk?.system.stat || key) + Number(sk?.system.level ?? 0);
    };
    const check = async (baseValue, dv) => {
      const r = await roll("1d10red"),
        total = baseValue + r.total,
        ok = matchScore(total, dv);
      return {
        ok,
        total,
        one: r.dice[0].results[0].result === 1,
        text: `${baseValue} + (${r.total}) = ${total}${dv !== null ? " против " + dv + " · " + (ok ? "Успех" : "Провал") : ""}`,
      };
    };
    const need = () => {
      ensure(actor?.isOwner, "Сначала выберите своего персонажа");
      return actor;
    };
    const prior = readGM(),
      world = JSON.parse(prior);
    const save = async () => {
      ensure(gm(), "Только для ГМа");
      ensure(readGM() === prior, "Записи изменились. Нажмите «Обновить»");
      localStorage.setItem(archiveKey(), JSON.stringify(world));
    };
    const title = data.chapters[n - 1];
    let html = `<div class="kicker">Глава ${String(n).padStart(2, "0")} &nbsp; / &nbsp; PDF ${title[1]}</div><div class="heading">${esc(title[0])}</div>`;
    html += chapter({
      data,
      n,
      actor,
      gm: gm(),
      world,
      save,
      stat,
      base,
      field,
      pick,
      get,
      form: f,
      action,
      need,
      num,
      val,
      check,
      die,
      roll,
      dialog,
      esc,
      copy,
      doc,
      SYS,
    });
    const books =
      n === 7
        ? Object.fromEntries(data.market.map((k) => [k, null]))
        : data.books[n];
    if (n === 7 && Number(get("edition", 0)) === 1) {
      html +=
        '<div class="part"><strong>Указатель сборника</strong><input data-items type="search" aria-label="Поиск по указателю" placeholder="Название, книга или страница" value="' +
        esc(search) +
        '"><div class="note" data-count></div>';
      html +=
        data.guide
          .map(
            ([name, ref, pg]) =>
              '<div data-index class="row"><span>' +
              esc(name) +
              "</span><span>" +
              esc(ref) +
              "</span><small>PDF " +
              pg +
              "</small></div>",
          )
          .join("") + "</div>";
    } else if (books) {
      const rows = [],
        missing = [];
      for (const [k, ids] of Object.entries(books)) {
        const p = pack(k);
        if (!p || p.visible === false) {
          missing.push(k);
          continue;
        }
        const keys = ids ?? [...p.index.keys()];
        for (const key of keys) {
          const x = p.index.get(key);
          if (!x) continue;
          rows.push({
            k,
            key,
            name: data.chairs[key] ?? x.name,
            img: x.img,
            item: p.documentName === "Item",
            kind: p.documentName,
          });
        }
      }
      html += `<div class="part"><strong>${n === 7 ? "Витрина · базовая книга и дополнения" : "Материалы главы"}</strong><input type="search" aria-label="Поиск материалов" placeholder="Название или тип" data-items value="${esc(search)}"><div class="note" data-count></div>`;
      if (missing.length)
        html +=
          '<p class="note">Некоторые сборники скрыты или отключены. Проверьте каталог компендиумов.</p>';
      for (const [i, x] of rows
        .sort((a, b) => a.name.localeCompare(b.name, "ru"))
        .entries()) {
        const type =
          {
            RollTable: "Таблица",
            Scene: "Сцена",
            Macro: "Макрос",
            Actor: "Персонаж",
            Item: "Предмет",
          }[x.kind] || "Запись";
        html += `<div data-index class="row"><span>${esc(x.name)}<br><small>${type}</small></span>${action(
          "show" + i,
          "Открыть",
          async () => {
            const d = await doc(x.k, x.key);
            await d.sheet.render({ force: true });
          },
        )}${
          actor && x.item
            ? action("take" + i, "В лист", async () => {
                const d = await doc(x.k, x.key);
                if (
                  !(await dialog(
                    "Добавить в лист",
                    x.name +
                      " → " +
                      need().name +
                      ". Выдача без списания денег.",
                  ))
                )
                  return;
                await copy(need(), d);
                return "В лист добавлено · " + x.name;
              })
            : ""
        }</div>`;
      }
      html += "</div>";
    }
    page.innerHTML = html;
    this.filter(search);
    page.scrollTop = scroll;
    this.say(this.result);
  }
}
export function openBook(actor) {
  const app = foundry.applications.instances.get(id) ?? new InterfaceBook();
  if (app.rendered) app.bringToFront();
  if (app.busy) return;
  if (actor?.isOwner && !actor.compendium) {
    app.seed = actor;
    app.actorId = actorKey(actor);
    app.result = "";
  } else if (app.rendered) return;
  return app.render({ force: true });
}
export default function registerInterfaceBook() {
  const open = () => openBook();
  Hooks.once("init", () => {
    game.settings.registerMenu(SYS, "krMenu", {
      name: "Интерфейс Kr45n1y",
      label: "Открыть 23 главы",
      hint: "Дополнительные правила, материалы и инструменты ведущего.",
      icon: "fa-solid fa-book-open",
      type: InterfaceBook,
      restricted: false,
    });
    game.keybindings.register(SYS, "krOpen", {
      name: "Интерфейс Kr45n1y",
      editable: [{ key: "KeyK", modifiers: ["Shift"] }],
      onDown: () => {
        open();
        return true;
      },
    });
  });
  Hooks.on("updateWorldTime", (now, delta) => {
    if (delta <= 0 || !game.ready) return;
    for (const a of ownedActors()) {
      const timers = a.getFlag(SYS, "krDoses");
      if (!Array.isArray(timers)) continue;
      for (const t of timers) {
        if (!t.result && t.end > now - delta && t.end <= now)
          ui.notifications.info(
            esc(
              a.name +
                " · " +
                t.name +
                " · проверьте побочный эффект в главе 05",
            ),
          );
      }
    }
  });
  Hooks.on("renderCompendiumDirectory", (_, html) => {
    const root = html instanceof HTMLElement ? html : html?.[0];
    if (!root || root.querySelector("[data-kr45]")) return;
    const b = document.createElement("button");
    b.type = "button";
    b.dataset.kr45 = "";
    b.textContent = "Интерфейс · 23 главы";
    b.onclick = open;
    (root.querySelector(".directory-footer") ?? root).append(b);
  });
}
