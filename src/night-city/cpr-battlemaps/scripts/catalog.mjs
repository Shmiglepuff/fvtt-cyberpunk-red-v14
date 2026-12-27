import { blank, CELL, item, ID, prop } from "./plan.mjs";
import { exportLibrary, restoreLibrary } from "./backup.mjs";
import { folder, importPack } from "./archive.mjs";
import { residence } from "./residential.mjs";
import { apartment } from "./apartments.mjs";
import { libraryData, importedRow, addBuiltins } from "./rooms.mjs";
import { chooseSuite } from "./suites.mjs";

const category = {
  suites: "Готовые квартиры",
  maps: "Дома и промзона · 2MT",
  tc: "Жильё · TC Modern",
  homeAll: "Квартира · все предметы",
  homeDesign: "Квартира · авторские вещи",
  homeFurniture: "Квартира · мебель",
  homeTech: "Квартира · техника",
  homeKitchen: "Квартира · кухня",
  homeDecor: "Квартира · декор",
  homeNeon: "Квартира · неон и свет",
  homeWire: "Квартира · электрика",
  homeStorage: "Квартира · контейнеры",
  homeBath: "Квартира · санузел",
  homeDetails: "Квартира · быт и хлам",
  homeGym: "Квартира · спортзал",
  interiors: "Интерьеры · PeaPu",
  street: "Улицы · 2MT",
  vehicles: "Транспорт · PeaPu",
  city: "Город · PeaPu",
  sol: "Сцены · SolutionMaps",
  system: "Карты · Cyberpunk RED",
  dd: "Материалы · Dungeon Draw",
  net: "NET · Cyberpunk RED",
  world: "Сцены мира",
  tiles: "Объекты со сцен",
  custom: "Мои предметы",
  custommap: "Мои фоны",
};
function belongs(a, cat) {
  return cat === "homeAll" ? a.cat.startsWith("home") : a.cat === cat;
}
const normalize = (s) => s.toLowerCase().replaceAll("ё", "е").trim();
const translations = {
  Apartment: "Квартира",
  "Residential Block Foyer": "Вестибюль жилого дома",
  "Discreet Hotel Lobby": "Холл отеля",
};
const local = (s) =>
  typeof s === "string" &&
  /^(worlds|modules|systems|assets|icons|tiles|maps|uploads)\//i.test(s) &&
  !s.includes("..") &&
  /\.(webp|jpe?g|png|avif|svg)$/i.test(s);
function text(s) {
  return decodeURIComponent(s.split("/").pop())
    .replace(/(-[a-f0-9]{8})?\.[^.]+$/i, "")
    .replace(/[_+]/g, " ");
}
const groups = [
  "Ворота",
  "Брусчатка",
  "Кора",
  "Булыжники",
  "Ковёр",
  "Трава",
  "Грунт",
  "Мрамор",
  "Доски",
  "Плитка",
  "Бумага",
  "Шестиугольники",
  "Технопол 1",
  "Технопол 2",
  "Технопол 3",
  "Камень",
  "Вода",
];
const textures = [
  "3d_arena",
  "Arc_Pavement",
  "Bark",
  "Cobblestone",
  "Fabric_Rug",
  "Grass",
  "Ground_Dirt",
  "Marble",
  "Old_Wooden",
  "outdoor",
  "Paper",
  "Rocks",
  "sci_fi_texture_150",
  "sci_fi_texture_212",
  "Sci-fi_Floor",
  "Stylized",
  "Water",
];
export async function collect() {
  const entries = [],
    picker = foundry.applications.apps.FilePicker.implementation;
  const data = async (path) =>
    await picker.browse("data", path).catch(() => ({ files: [], dirs: [] }));
  const { builtin, names, packs } = await libraryData();
  const root = folder(),
    parent = await data("worlds/" + game.world.id);
  if (parent.dirs.includes(root)) {
    const content = await data(root);
    if (content.files.includes(root + "/catalog.json")) {
      try {
        const res = await fetch(root + "/catalog.json", { cache: "no-cache" });
        if (!res.ok) throw Error();
        const rows = await res.json();
        if (!Array.isArray(rows)) throw Error();
        const directories = new Set(
          rows
            .filter((a) => a && typeof a.src === "string" && names.has(a.src))
            .map((a) => a.src.split("/")[0]),
        );
        const available = new Set();
        await Promise.all(
          [...directories].map(async (d) => {
            const path = root + "/" + d;
            if (!content.dirs.includes(path)) return;
            for (const file of (await data(path)).files) available.add(file);
          }),
        );
        for (const a of rows) {
          if (
            !a ||
            !Object.hasOwn(category, a.cat) ||
            !local(root + "/" + a.src) ||
            !local(root + "/" + a.thumb) ||
            typeof a.label !== "string"
          )
            continue;
          if (
            a.src.startsWith("suites/") &&
            builtin.some((o) => o.src.endsWith("/" + a.src.split("/").at(-1)))
          )
            continue;
          const ref = names.get(a.src);
          if (ref && !available.has(root + "/" + a.src)) continue;
          entries.push({
            ...a,
            match: ref?.match,
            path: a.src,
            src: root + "/" + a.src,
            thumb: root + "/" + a.thumb,
          });
        }
      } catch {
        ui.notifications.warn(
          "Не удалось прочитать каталог мира. Встроенные квартиры доступны.",
        );
      }
    }
    const known = new Set(entries.map((a) => a.path));
    for (const name of ["props", "maps"]) {
      if (!content.dirs.includes(root + "/" + name)) continue;
      for (const src of (await data(root + "/" + name)).files.filter(local)) {
        const row = importedRow(src, packs);
        if (row && known.has(row.path)) continue;
        if (row) known.add(row.path);
        entries.push(
          row ?? {
            cat: name === "props" ? "custom" : "custommap",
            src,
            label: text(src),
          },
        );
      }
    }
    const empty = entries.find((a) => a.mega === 2);
    if (
      empty?.preset?.items?.length &&
      empty.preset.items.every(([file]) => known.has(file))
    ) {
      entries.splice(entries.indexOf(empty) + 1, 0, {
        ...empty,
        label: empty.preset.label,
        furnished: true,
        search:
          "квартира с мебелью готовая обстановка киберпанк мегабашня нетраннер",
      });
    }
    const house = entries.find((a) => a.apt === 7);
    if (
      house &&
      [1, 2, 3, 4, 5, 6].every((n) => entries.some((a) => a.apt === n))
    ) {
      for (const [label, units] of [
        ["Жилой дом Б", [4, 5, 6]],
        ["Жилой дом А", [1, 2, 3]],
      ]) {
        entries.unshift({
          ...house,
          units,
          label,
          thumb: entries.find((a) => a.apt === units[0]).thumb,
        });
      }
    }
  }
  addBuiltins(entries, builtin);
  const block = entries.find((a) => a.block === 3);
  if (block && entries.filter((a) => a.block).length === 5)
    entries.unshift({ ...block, label: "Жилой блок · 5 этажей", block: "all" });
  const base = "systems/cyberpunk-red-core/";
  if (game.system.id === "cyberpunk-red-core") {
    for (const [label, file, cols, rows] of [
      ["Развязка", "maps/S0L-DCJunction-NOGRID1080.jpg", 32, 18],
      ["Улицы", "maps/S0L-DCStreets-NOGRID1080.jpg", 32, 18],
      [
        "Корпоративная трасса",
        "assets/maps/S0L-Corp-Road-Quad-100px.webp",
        40,
        12,
      ],
    ])
      entries.push({ cat: "system", src: base + file, label, cols, rows });
    for (const src of (await data(base + "tiles/netarch/WebP")).files.filter(
      local,
    ))
      entries.push({ cat: "net", src, label: text(src), w: 64, h: 64 });
  }
  if (game.modules.get("dungeon-draw")?.active)
    for (const src of (
      await data("modules/dungeon-draw/assets/textures")
    ).files.filter(local)) {
      const name = text(src),
        n = textures.findIndex((v) => name.startsWith(v.replaceAll("_", " ")));
      entries.push({
        cat: "dd",
        src,
        label: groups[n] || name,
        search: name,
        w: 192,
        h: 192,
      });
    }
  const sol = game.packs.get("solutionmaps-freebies.sol-freemaps");
  if (sol) {
    const index = await sol.getIndex({ fields: ["thumb"] });
    for (const s of index) {
      let thumb = s.thumb;
      if (!local(thumb) || !thumb.startsWith("modules/solutionmaps-freebies/"))
        thumb = (await sol.getDocument(s._id))?.firstLevel?.background?.src;
      entries.push({
        cat: "sol",
        id: s._id,
        thumb: local(thumb) ? thumb : null,
        label: translations[s.name] || s.name,
        search: s.name,
      });
    }
  }
  const seen = new Set(entries.map((a) => a.src));
  for (const s of game.scenes) {
    if (!s?.flags?.[ID]?.["plan"] && local(s.firstLevel?.background?.src))
      entries.push({
        cat: "world",
        id: s.id,
        thumb: local(s.thumb) ? s.thumb : s.firstLevel.background.src,
        label: s.name,
      });
    for (const t of s.tiles) {
      const src = t.texture.src;
      if (
        t.hidden ||
        !local(src) ||
        seen.has(src) ||
        src.startsWith("systems/cyberpunk-red-core/night-city/" + ID + "/")
      )
        continue;
      entries.push({
        cat: "tiles",
        src,
        label: t.name || text(src),
        w: (t.width * CELL) / s.grid.size,
        h: (t.height * CELL) / s.grid.size,
      });
      seen.add(src);
    }
  }
  return entries;
}
// Copy only visible artwork and encounter geometry. Never inherit actors, notes, flags or behaviors.
export function fromScene(s) {
  if (!s?.levels?.size || s.levels.size > 8)
    throw Error("Поддерживаются сцены с 1–8 этажами.");
  const distance = s.grid.distance || 2,
    size = s.grid.size || 100;
  const cols = Math.max(2, Math.round(s.width / size)),
    rows = Math.max(2, Math.round(s.height / size));
  const { sceneX, sceneY } = s.dimensions,
    sx = (cols * CELL) / s.width,
    sy = (rows * CELL) / s.height;
  const x = (a) => Math.round((a - sceneX) * sx),
    y = (b) => Math.round((b - sceneY) * sy);
  const plan = blank(translations[s.name] || s.name, cols, rows);
  plan.levels = s.levels.contents
    .slice()
    .sort((a, b) => a.elevation.bottom - b.elevation.bottom)
    .map((lvl, i) => {
      const art = lvl.background.src;
      if (art && !local(art))
        throw Error("Нужен локальный фон сцены в формате изображения.");
      const items = [],
        on = (o) => !o.levels?.size || o.levels.has(lvl.id);
      for (const w of s.walls.filter(on)) {
        const [a, b, c, d] = w.c,
          dx = x(c) - x(a),
          dy = y(d) - y(b);
        if (!dx && !dy) continue;
        const wall = {
          move: w.move,
          sight: w.sight,
          sound: w.sound,
          light: w.light,
          dir: w.dir,
          door: w.door,
          ds: w.ds,
        };
        items.push(
          item(w.door ? "door" : "wall", x(a), y(b), dx, dy, {
            baked: true,
            wall,
            open: w.ds === 1,
          }),
        );
      }
      for (const l of s.lights.filter(on)) {
        if (l.hidden) continue;
        const c = l.toObject().config;
        const radius = Math.max(
          0.1,
          (Math.max(c.dim, c.bright) * 2) / distance,
        );
        items.push(
          item("light", x(l.x), y(l.y), 0, 0, {
            color: c.color || "#ffffff",
            radius,
            light: {
              alpha: c.alpha,
              bright: (c.bright * 2) / distance,
              dim: (c.dim * 2) / distance,
              angle: c.angle,
              walls: c.walls,
              attenuation: c.attenuation,
            },
            rotation: l.rotation,
          }),
        );
      }
      for (const t of s.tiles.filter(on)) {
        if (t.hidden || !local(t.texture.src)) continue;
        const w = Math.round(t.width * sx),
          h = Math.round(t.height * sy);
        items.push(
          item(
            "prop",
            Math.round(x(t.x) - w * (t.texture.anchorX ?? 0.5)),
            Math.round(y(t.y) - h * (t.texture.anchorY ?? 0.5)),
            w,
            h,
            {
              key: "custom",
              src: t.texture.src,
              hp: 0,
              rotation: t.rotation,
              name: text(t.texture.src),
            },
          ),
        );
      }
      return {
        name: translations[lvl.name] || lvl.name || "Этаж " + (i + 1),
        art,
        base: "carbon",
        bg: "",
        items,
      };
    });
  return plan;
}
const isScene = (a) =>
  ["sol", "tc", "suites", "world", "system", "maps", "custommap"].includes(
    a.cat,
  );
async function blueprint(a, entries) {
  if (a.cat === "sol")
    return fromScene(
      await game.packs
        .get("solutionmaps-freebies.sol-freemaps")
        .getDocument(a.id),
    );
  if (a.cat === "world") return fromScene(game.scenes.get(a.id));
  if (a.cat === "tc") return residence(a, entries);
  if (a.apt) return apartment(a, entries);
  let { cols, rows } = a;
  if (!cols) {
    const img = new Image();
    img.src = a.src;
    await img.decode();
    const size = a.label.match(/(\d+)x(\d+)/i);
    cols = Number(size?.[1]) || 24;
    rows =
      Number(size?.[2]) ||
      Math.round((cols * img.naturalHeight) / img.naturalWidth);
    const answer = await foundry.applications.api.DialogV2.prompt({
      window: { title: "Сетка фона" },
      content: `<label>Ширина<input type="number" min="2" max="160" name="w" value="${cols}" required></label><label>Высота<input type="number" min="2" max="160" name="h" value="${rows}" required></label>`,
      ok: {
        label: "Продолжить",
        callback: (_, b) => [
          +b.form.elements.w.value,
          +b.form.elements.h.value,
        ],
      },
      rejectClose: false,
    });
    if (!answer) return;
    [cols, rows] = answer;
  }
  const plan = blank(a.label, cols, rows);
  plan.levels[0].art = a.src;
  return plan;
}
export class Library {
  constructor(ed) {
    this.ed = ed;
    this.box = ed.q("[data-catalog]");
    this.filter = ed.q("[data-category]");
    this.search = ed.q("[data-search]");
    this.filter.onchange = () => {
      this.page = 0;
      this.search.value = "";
      this.draw();
    };
    this.search.oninput = () => {
      this.page = 0;
      this.draw();
    };
    this.page = 0;
  }
  async toggle() {
    const open = this.box.hidden;
    if (!open && this.target) {
      this.stopReplace();
      this.ed.panel();
    }
    this.ed.q("[data-palette]").hidden = open;
    this.box.hidden = !open;
    this.ed.q(".vb-layout").classList.toggle("catalog", open);
    this.ed.q('[data-b="catalog"]').classList.toggle("on", open);
    if (open && !this.entries) await this.reload();
  }
  stopReplace() {
    this.target = null;
    this.ed.q("[data-swap]").hidden = true;
  }
  async replaceSelected() {
    const ed = this.ed,
      o = ed.selected;
    if (!o?.src || o.unit) return;
    if (this.target) {
      this.stopReplace();
      ed.panel();
      return;
    }
    if (this.box.hidden) await this.toggle();
    const src = this.entries.find((a) => a.src === o.src && !isScene(a));
    if (src) {
      this.filter.value = src.cat;
      this.filter.onchange();
    }
    this.target = o;
    const note = ed.q("[data-swap]");
    note.textContent = "Выберите замену для «" + o.name + "»";
    note.hidden = false;
    ed.panel();
    this.search.focus();
  }
  async reload(cat) {
    this.ed.q("[data-total]").textContent = "Загружаю библиотеку…";
    this.entries = await collect();
    this.filter.replaceChildren();
    for (const [k, v] of Object.entries(category)) {
      const n = this.entries.filter((a) => belongs(a, k)).length;
      if (n) this.filter.add(new Option(v + " (" + n + ")", k));
    }
    if (cat && this.entries.some((a) => belongs(a, cat)))
      this.filter.value = cat;
    this.page = 0;
    this.search.value = "";
    this.draw();
  }
  draw() {
    const ed = this.ed,
      q = normalize(this.search.value),
      words = q.split(/\s+/),
      cat = this.filter.value;
    const list = this.entries.filter((a) => {
      if (!q) return belongs(a, cat);
      const text = normalize(
        [a.label, a.search, a.author, category[a.cat]].join(" "),
      );
      return words.every((w) => text.includes(w));
    });
    const count = 12,
      max = Math.max(1, Math.ceil(list.length / count));
    this.page = Math.max(0, Math.min(max - 1, this.page));
    ed.q("[data-total]").textContent =
      (q ? "По всему каталогу · " : "") + list.length + " шт.";
    ed.q("[data-page]").textContent = this.page + 1 + " / " + max;
    ed.q('[data-b="prev"]').disabled = !this.page;
    ed.q('[data-b="next"]').disabled = this.page + 1 >= max;
    const body = ed.q("[data-results]");
    body.replaceChildren();
    body.classList.toggle(
      "vb-suites",
      !!list.length && list.every((v) => v.cat === "suites"),
    );
    body.scrollTop = 0;
    for (const a of list.slice(this.page * count, (this.page + 1) * count)) {
      const b = document.createElement("button"),
        img = document.createElement("img"),
        title = document.createElement("span");
      const scene = isScene(a);
      b.dataset.b = "pick-" + this.entries.indexOf(a);
      b.title =
        a.label +
        " · " +
        category[a.cat] +
        (a.author ? " · " + a.author : "") +
        (scene ? " · Открыть копию" : " · Перетащите на карту");
      title.textContent = a.label;
      img.alt = "";
      img.loading = "lazy";
      img.decoding = "async";
      img.draggable = false;
      if (a.thumb || a.src) img.src = a.thumb || a.src;
      b.classList.toggle("map", scene);
      b.classList.toggle("on", ed.tool === "prop" && a === ed.key);
      b.append(img, title);
      if (a.cat === "suites") {
        const info = document.createElement("small");
        info.textContent = a.grade + " · " + a.layout.furniture.length + " шт.";
        b.title = a.blurb;
        b.append(info);
      }
      if (!scene) {
        const resize = () => {
          if (!a.w && img.naturalWidth) {
            const f =
              (CELL * 1.35) / Math.max(img.naturalWidth, img.naturalHeight);
            a.w = Math.max(2, Math.round(f * img.naturalWidth));
            a.h = Math.max(2, Math.round(f * img.naturalHeight));
          }
        };
        img.onload = resize;
        resize();
        b.draggable = true;
        b.ondragstart = (e) => {
          resize();
          ed.board.key = a;
          e.dataTransfer.setData("text/plain", a.label);
          e.dataTransfer.effectAllowed = "copy";
        };
        b.ondragend = () => {
          ed.board.key = null;
        };
      }
      body.append(b);
    }
    ed.q("[data-hint]").textContent = q
      ? "Ищем во всех разделах"
      : list.length && isScene(list[0])
        ? "Выберите шаблон для нового черновика"
        : "Перетащите предмет или выберите и щёлкните на карте";
  }
  async pick(i) {
    const a = this.entries[i],
      ed = this.ed;
    if (!a) return;
    if (this.target) {
      if (isScene(a))
        return ui.notifications.info(
          "Для замены выберите предмет или отмените замену.",
        );
      const old = this.target,
        index = ed.floor.items.indexOf(old);
      if (index < 0 || ed.selected !== old) {
        this.stopReplace();
        ed.panel();
        return;
      }
      const obj = prop(a, old.x + old.w / 2, old.y + old.h / 2);
      obj.rotation = old.rotation || 0;
      ed.board.clamp(obj);
      this.stopReplace();
      ed.change(() => {
        ed.floor.items[index] = obj;
        ed.selected = obj;
        ed.tool = "select";
      });
      return;
    }
    if (a.cat === "suites") {
      const copy = await chooseSuite(a, this.entries);
      if (copy) {
        ed.load(copy);
        await this.toggle();
      }
      return;
    }
    if (isScene(a)) {
      const valid = await foundry.applications.api.DialogV2.confirm({
        window: { title: "Открыть шаблон?" },
        content:
          "<p>Текущий черновик будет заменён. Исходная сцена сохранится. Токены персонажей, записи и скрипты не копируются.</p>",
      });
      if (!valid) return;
      const p = await blueprint(a, this.entries);
      if (!p) return;
      ed.load(p);
      await this.toggle();
    } else {
      ed.board.cancel();
      ed.selected = null;
      ed.key = a;
      ed.tool = "prop";
      ed.panel();
      for (const node of ed.root.querySelectorAll("[data-results] button"))
        node.classList.toggle("on", node.dataset.b === "pick-" + i);
    }
  }
  progress(i, total, action = "Загрузка") {
    this.ed.q("[data-total]").textContent = action + " " + i + " / " + total;
  }
  async backup() {
    const ok = await foundry.applications.api.DialogV2.confirm({
      window: { title: "Сохранить библиотеку" },
      content:
        "<p>Скачать личную библиотеку мира одним ZIP? В копию войдут предметы, фоны, миниатюры, каталог и сведения об авторах из папки volt-maps.</p><p>Сцены и персонажи хранятся отдельно. Встроенные квартиры уже есть в модуле. Копию со сторонними материалами храните у себя.</p>",
      yes: { label: "Скачать ZIP" },
      no: { label: "Отмена" },
    });
    if (!ok) return;
    try {
      const data = await exportLibrary(this.progress.bind(this));
      const link = document.createElement("a");
      link.download =
        "VOLT-" +
        game.world.id +
        "-" +
        new Date().toISOString().slice(0, 10) +
        ".zip";
      link.href = URL.createObjectURL(data);
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 60000);
      ui.notifications.info(
        "Копия библиотеки готова. Размер " +
          (data.size / 1024 ** 2).toFixed(1) +
          " МБ.",
      );
    } finally {
      this.draw();
    }
  }
  async upload(restore = false) {
    const d = await foundry.applications.api.DialogV2.prompt({
      window: {
        title: restore ? "Восстановить библиотеку" : "Добавить наборы в мир",
      },
      render: (_, dialog) => {
        const input = dialog.element.querySelector('input[name="zip"]');
        input.multiple = !restore;
        input.accept = ".zip";
      },
      content: restore
        ? '<p>Выберите копию VOLT до 768 МБ. Совпадающие файлы будут пропущены. При конфликте имён восстановление остановится без перезаписи.</p><input name="zip" type="file" accept=".zip" required>'
        : '<p>Выберите один или несколько архивов ZIP с PNG, JPG или WebP. До 384 МБ на архив. Известные наборы подключатся к планировкам автоматически.</p><input name="zip" type="file" accept=".zip" multiple required><select name="usage"><option value="auto">Автоматически</option><option value="props">Все файлы как предметы</option><option value="maps">Все файлы как фоны карт</option></select>',
      ok: {
        label: restore ? "Восстановить" : "Добавить",
        callback: (_, b) => ({
          files: [...b.form.elements.zip.files],
          mode: b.form.elements.usage?.value,
        }),
      },
      rejectClose: false,
    });
    if (!d?.files?.length) return;
    const progress = this.progress.bind(this);
    try {
      if (restore) {
        const { saved, total } = await restoreLibrary(d.files[0], progress);
        ui.notifications.info(
          "Восстановлено файлов — " +
            saved +
            ". Уже было в мире — " +
            (total - saved) +
            ".",
        );
      } else {
        const known = new Set(this.entries.map((a) => a.path).filter(Boolean));
        let n = 0;
        for (const z of d.files)
          n += await importPack(z, d.mode, progress, known);
        ui.notifications.info(
          "Добавлено изображений — " + n + ". Совпадающие файлы пропущены.",
        );
      }
    } finally {
      if (this.box.isConnected)
        await this.reload(
          restore
            ? "suites"
            : d.mode === "maps"
              ? "custommap"
              : d.mode === "props"
                ? "custom"
                : "suites",
        );
    }
  }
}
