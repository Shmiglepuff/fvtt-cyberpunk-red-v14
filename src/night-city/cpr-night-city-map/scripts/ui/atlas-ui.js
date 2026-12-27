import { citySettings } from "../../../../modules/night-city/registry.js";
import { CalendarView } from "./calendar-view.js";
import { agendaHook } from "../calendar.js";
import { MODULE_ID as ID } from "../data/constants.js";
import { getVisiblePins } from "../state/pin-store.js";
import {
  colors,
  defaults,
  districts,
  settings,
  travel,
  cleanZones,
  validRing,
  stamp,
  dateAt,
} from "../state/atlas.js";
import { withAccessRoads } from "../engine/access-roads.js";
import { roadGraph } from "../engine/road-graph.js";
import { syncButtons } from "./guide.js";

const get = (k) => citySettings.get(ID, k);
const esc = (s) => foundry.utils.escapeHTML(String(s ?? ""));
const now = () => Number(game.time.worldTime) || 0;
const btn = (key, text, active = false, title = "") =>
  '<button type="button" data-at="' +
  key +
  '" class="' +
  (active ? "chosen" : "") +
  '"' +
  (title ? ' title="' + esc(title) + '" aria-label="' + esc(title) + '"' : "") +
  ">" +
  text +
  "</button>";
const swatch = (color) => '<i style="background:' + color + '"></i>';
const select = (key, val, options) =>
  '<select data-key="' +
  key +
  '">' +
  options
    .map(
      ([k, label]) =>
        '<option value="' + esc(k) + '" ' + (k === val ? "selected" : "") + ">" + esc(label) + "</option>",
    )
    .join("") +
  "</select>";
const initPrefs = { mode: 2, blocks: true, labels: true, icons: true, zones: 2 };
export class Atlas {
  constructor(map, clear) {
    this.map = map;
    map.engine.atlasActive = true;
    this.h = map.hud;
    this.h.atlas = this;
    this.clear = clear;
    const ru = this.h.lang === "ru";
    this.t = (r, en) => (ru ? r : en);
    this.ru = ru;
    this.schedule = new CalendarView(this);
    this.panel = document.createElement("section");
    this.panel.className = "nca";
    this.prefs = { ...initPrefs, ...get("atlasView") };
    this.root = map.rootEl;
    this.root.append(this.panel);
    this.choice = "car";
    this.tab = "";
    this.draft = null;
    this.panel.addEventListener("click", async (e) => {
      const el = e.target.closest("[data-at]");
      if (!el) return;
      e.stopPropagation();
      e.preventDefault();
      const key = el.dataset.at;
      const step = /^advance:-?\d+$/.test(key);
      // Foundry reads the current time before each async write. Serialize quick taps
      // so they add up, while keeping purchases, trips and other actions single-shot.
      if (this.busy) {
        if (step) this.steps?.push(key);
        return;
      }
      this.busy = true;
      if (step) this.steps = [];
      try {
        await this.action(key);
        while (this.steps?.length) await this.action(this.steps.shift());
      } catch (error) {
        console.error(error);
        ui.notifications.warn(
          key.startsWith("cal-")
            ? esc(error.message)
            : this.t("Не удалось сохранить изменения", "Could not save changes"),
        );
      } finally {
        this.steps = null;
        this.busy = false;
      }
    });
    this.panel.addEventListener("change", (e) =>
      this.change(e.target).catch((err) => ui.notifications.warn(err.message)),
    );
    this.panel.addEventListener("input", (e) => {
      this.schedule.read(e.target);
      const { value, dataset } = e.target;
      if (dataset.key === "name" && this.draft) this.draft.name = value;
      if (dataset.key === "color" && this.draft) {
        this.draft.color = value;
        map.engine?.wake();
      }
    });
    for (const name of ["wheel", "pointerdown", "dblclick"])
      this.panel.addEventListener(name, (e) => e.stopPropagation());
    this.surface = map.engine.renderer.domElement;
    this.onHover = (event) => {
      if (this.tab !== "layers" || !this.prefs.mode || event.buttons || event.pointerType === "touch")
        return this.highlight();
      const bounds = this.surface.getBoundingClientRect();
      const c = this.h.ctx;
      const x = ((event.clientX - bounds.left) * c.canvas.width) / bounds.width;
      const y = ((event.clientY - bounds.top) * c.canvas.height) / bounds.height;
      this.highlight(this.shapes?.find((s) => c.isPointInPath(s.rim, x, y))?.d.id);
    };
    this.onLeave = () => this.highlight();
    this.surface.addEventListener("pointermove", this.onHover);
    this.surface.addEventListener("pointerleave", this.onLeave);
    const preview = (e) => this.highlight(e.target.closest("[data-area]")?.dataset.area);
    this.panel.addEventListener("pointerover", preview);
    this.panel.addEventListener("pointerleave", this.onLeave);
    this.panel.addEventListener("focusin", preview);
    this.panel.addEventListener("focusout", this.onLeave);
    this.agendaHook = Hooks.on(agendaHook, () => {
      if (this.tab === "date" && !this.schedule.editor && !this.panel.querySelector("[data-set]:focus"))
        this.render();
    });
    this.hook = Hooks.on("updateWorldTime", () => this.clock());
    this.combatHooks = ["updateCombat", "deleteCombat", "createCombat"].map((key) => [
      key,
      Hooks.on(key, () => {
        if (this.tab === "trip") this.render();
      }),
    ]);
    this.refresh();
  }
  highlight(id) {
    if (!this.prefs.mode) id = undefined;
    if (this.focusId === id) return;
    this.focusId = id;
    for (const row of this.panel.querySelectorAll("[data-area]"))
      row.classList.toggle("nca-focus", row.dataset.area === id);
    this.map.engine?.wake();
  }
  dispose() {
    this.surface?.removeEventListener("pointermove", this.onHover);
    this.surface?.removeEventListener("pointerleave", this.onLeave);
    for (const [k, f] of this.combatHooks) Hooks.off(k, f);
    Hooks.off("updateWorldTime", this.hook);
    Hooks.off(agendaHook, this.agendaHook);
    this.h.atlas = null;
    this.panel.remove();
  }
  coverage() {
    const r = this.panel.getBoundingClientRect();
    return [r.left + r.width / 2, r.top + r.height / 2, r.width, r.height];
  }
  get gm() {
    return !!game.user.isGM;
  }
  get date() {
    return dateAt(now(), get("cityEpoch"));
  }
  clock() {
    const field = this.panel.querySelector("[data-now]");
    const display = this.panel.querySelector(".cal-clock");
    if (display) display.textContent = stamp(this.date).slice(11);
    if (field) field.textContent = stamp(this.date).slice(11);
    const a = this.panel.querySelector("[data-arrival]");
    if (a && this.selected && !this.h.trip?.advanced)
      a.textContent = stamp(dateAt(now() + 60 * this.selected.minutes, get("cityEpoch")));
    if (
      this.tab === "date" &&
      !this.schedule.editor &&
      !this.panel.querySelector("[data-set]:focus") &&
      this.lastDate !== stamp(this.date)
    )
      this.render();
  }
  refresh() {
    this.zones = cleanZones(get("cityZones"));
    this.palette = { ...colors };
    for (const [id, v] of Object.entries(get("atlasColors") ?? {}))
      if (Object.hasOwn(colors, id) && /^#[0-9a-f]{6}$/i.test(v)) this.palette[id] = v;
    if (this.h.trip?.end) this.calculate();
    this.render();
  }
  cancel() {
    this.draft = null;
    if (["trip", "fare", "draw"].includes(this.tab)) this.tab = "";
    this.render();
  }
  escape() {
    if (!this.tab || !this.panel.offsetWidth) return false;
    if (this.tab === "date" && this.schedule.closeEditor()) {
      this.render();
      return true;
    }
    if (this.draft) {
      this.draft = null;
      this.map.engine.setPlaceMode(false);
      this.tab = "zones";
    } else if (this.tab === "trip") this.clear();
    else if (this.tab === "fare") {
      this.tab = "trip";
      this.map.engine.setPlaceMode(!this.h.trip.end);
    } else this.tab = "";
    this.render();
    return true;
  }
  openTrip() {
    this.clear();
    this.tab = "trip";
    this.h.trip = {};
    this.choice = "car";
    this.map.engine.prepareStreets?.();
    this.map.engine.setPlaceMode(true);
    syncButtons(this.map);
    this.render();
  }
  place(p) {
    if (this.draft) {
      if (this.draft.ring.length >= 120) return true;
      this.draft.ring.push([Math.round(p.x), Math.round(p.y)]);
      this.render();
      return true;
    }
    if (this.tab !== "trip") return false;
    const trip = this.h.trip;
    if (!trip || trip.end) return false;
    if (!trip.start) trip.start = p;
    else {
      trip.end = p;
      const r = this.map.engine._roads;
      try {
        trip.roads = [];
        if (r?.routes?.length) {
          // Follow the same visible bridges and ramps as the drive tool.
          // Resort to the atlas-only access lanes for outlying premises.
          trip.roads = (r.graph ??= roadGraph(r.routes)).route(trip.start, p, true);
          if (!trip.roads.length)
            trip.roads = (r.atlasGraph ??= roadGraph(withAccessRoads(r.routes, this.map.engine._terrain?.heightAt))).route(
              trip.start, p, true,
            );
        }
      } catch {
        trip.roads = [];
      }
      this.calculate();
      this.map.engine.setPlaceMode(false);
    }
    this.tab = "trip";
    this.render();
    return true;
  }
  calculate() {
    const tr = this.h.trip;
    tr.result = travel(tr.start, tr.end, tr.roads, get("travelRules"));
    this.selected = tr.result.modes.find((x) => x.id === this.choice);
    tr.path = this.choice === "av" ? tr.result.air : tr.result.line;
  }
  async world(key, value) {
    if (!this.gm) throw Error(this.t("Только для ГМ", "GM only"));
    await citySettings.set(ID, key, value);
  }
  async change(el) {
    if (el.dataset.cal === "quest") this.schedule.job(el);
    const k = el.dataset.key;
    if (k === "mode" || k === "zones") {
      this.prefs[k] = Number(el.value);
      this.render();
      await citySettings.set(ID, "atlasView", this.prefs);
    }
    if (k === "stop" && el.value) {
      const pin = getVisiblePins().find((p) => p.id === el.value);
      if (pin) this.place({ ...pin, elevation: pin.elevation ?? 0 });
    }
    if (k === "mapcolor" && this.gm) {
      const palette = { ...this.palette, [el.dataset.city]: el.value };
      await this.world("atlasColors", palette);
    }
  }
  async confirm(title, description) {
    return foundry.applications.api.DialogV2.confirm({
      window: { title },
      content: "<p>" + esc(description) + "</p>",
      rejectClose: false,
    });
  }
  async action(key) {
    const [cmd, arg] = key.split(":"),
      t = this.t;
    if (cmd.startsWith("cal-") || cmd === "month" || cmd === "today") return this.schedule.action(cmd, arg);
    if (cmd === "close") {
      this.escape();
      return;
    }
    if (cmd === "tab") {
      if (this.tab === arg) {
        this.escape();
        return;
      }
      if (arg === "trip" && !this.h.trip) {
        this.openTrip();
        return;
      }
      if (this.draft) {
        this.draft = null;
        this.map.engine.setPlaceMode(false);
      }
      this.tab = arg;
      this.schedule.reset();
      if (arg !== "trip" && this.h.trip && !this.h.trip.end) this.map.engine.setPlaceMode(false);
      if (arg === "trip" && this.h.trip && !this.h.trip.end) this.map.engine.setPlaceMode(true);
    } else if (cmd === "switch") {
      this.prefs[arg] = !this.prefs[arg];
      await citySettings.set(ID, "atlasView", this.prefs);
    } else if (cmd === "view") {
      this.map.engine.frameDistrict(arg);
      this.tab = "";
    } else if (cmd === "fresh") {
      this.openTrip();
      return;
    } else if (cmd === "reverse") {
      const trip = this.h.trip;
      [trip.start, trip.end] = [trip.end, trip.start];
      trip.roads.reverse();
      this.calculate();
    } else if (cmd === "pick") {
      this.choice = arg;
      this.calculate();
    } else if (cmd === "reset-stop") {
      this.h.trip = { start: this.h.trip.start };
      this.map.engine.setPlaceMode(true);
    } else if (cmd === "external") {
      await globalThis.SimpleCalendar?.api?.showCalendar?.();
      return;
    } else if (this.gm) {
      const list = cleanZones(get("cityZones"));
      const z = list.find((x) => x.id === arg);
      if (cmd === "reset-palette") await this.world("atlasColors", {});
      if (cmd === "new" || cmd === "edit") {
        if (!z && list.length >= 100) return ui.notifications.warn(t("Уже 100 зон", "Zone limit reached"));
        this.clear();
        this.draft = z
          ? { ...z, ring: z.ring.map((v) => [...v]) }
          : { id: foundry.utils.randomID(), ring: [], name: "", color: "#ff668d" };
        this.tab = "draw";
        this.map.engine.setPlaceMode(true);
      }
      if (cmd === "undo") this.draft.ring.pop();
      if (cmd === "redraw") this.draft.ring = [];
      if (cmd === "save") {
        if (!this.draft.name.trim() || !validRing(this.draft.ring))
          return ui.notifications.warn(
            t(
              "Нужны имя и минимум три точки без пересечений",
              "Name and at least three non-intersecting points required",
            ),
          );
        await this.world(
          "cityZones",
          cleanZones([...list.filter((x) => x.id !== this.draft.id), this.draft]),
        );
        this.draft = null;
        this.map.engine.setPlaceMode(false);
        this.tab = "zones";
        this.prefs.zones = 2;
        await citySettings.set(ID, "atlasView", this.prefs);
      }
      if (cmd === "hide" && z) {
        z.hidden = !z.hidden;
        await this.world("cityZones", list);
      }
      if (cmd === "remove" && z && (await this.confirm(t("Удалить зону?", "Delete zone?"), z.name)))
        await this.world(
          "cityZones",
          list.filter((x) => x.id !== arg),
        );
      if (cmd === "fare") {
        this.tab = "fare";
        this.map.engine.setPlaceMode(false);
      }
      if (cmd === "default-fare") {
        this.render(true);
        return;
      }
      if (cmd === "store") {
        const cfg = {};
        for (const i of this.panel.querySelectorAll("input[data-rule]")) {
          if (!i.reportValidity()) return;
          cfg[i.dataset.rule] = i.valueAsNumber;
        }
        await this.world("travelRules", settings(cfg));
        this.tab = "trip";
        this.map.engine.setPlaceMode(!this.h.trip.end);
      }
      if (cmd === "set-date") {
        const field = this.panel.querySelector("[data-set]");
        if (!field?.reportValidity() || !field.value) return;
        const value = field.value;
        if (!/^[1-9]\d{3}-\d\d-\d\dT\d\d:\d\d$/.test(value)) return;
        await this.world("cityEpoch", Date.parse(value + "Z") / 1000 - Math.floor(now()));
        this.schedule.reset();
      }
      if (cmd === "advance") {
        const trip = arg === "trip";
        const minutes = trip ? this.selected?.minutes : Number(arg);
        if (!Number.isSafeInteger(minutes) || !minutes) return;
        if (trip && (minutes < 0 || !this.h.trip || this.h.trip.advanced)) return;
        if (game.combat?.started)
          return ui.notifications.warn(t("Сначала завершите бой", "Finish combat first"));
        const year = dateAt(now() + minutes * 60, get("cityEpoch")).getUTCFullYear();
        if (!(year >= 1000 && year <= 9999))
          return ui.notifications.warn(t("Допустимы годы с 1000 по 9999", "Year must be between 1000 and 9999"));
        await game.time.advance(minutes * 60);
        if (trip && this.h.trip) {
          this.h.trip.advanced = true;
          this.h.trip.arrival = stamp(this.date);
        }
        if (this.tab === "date") this.schedule.focus(stamp(this.date).slice(0, 10));
      }
    }
    this.render();
  }
  layers() {
    const t = this.t,
      p = this.prefs,
      values = [
        [2, t("Заливка и контур", "Fill and border")],
        [1, t("Только контур", "Border only")],
        [0, t("Скрыть", "Hidden")],
      ];
    const options = (k, name) => "<label>" + name + select(k, p[k], values) + "</label>";
    let html =
      options("mode", t("Районы", "Districts")) +
      '<div class="nca-opts">' +
      [
        ["blocks", t("Кварталы", "Blocks")],
        ["labels", t("Подписи", "Names")],
        ["icons", t("Значки", "Badges")],
      ]
        .map(([k, label]) => btn("switch:" + k, (p[k] ? "✓ " : "") + label, p[k]))
        .join("") +
      "</div>";
    if (this.tab === "zones" || this.tab === "draw") {
      html = options("zones", t("Мои зоны", "Zones"));
      if (this.draft) {
        const d = this.draft;
        return (
          html +
          '<div class="nca-row"><input data-key="name" maxlength="50" placeholder="' +
          t("Название зоны", "Zone name") +
          '" value="' +
          esc(d.name) +
          '"><input aria-label="' +
          t("Цвет", "Color") +
          '" type="color" data-key="color" value="' +
          d.color +
          '"></div><p>' +
          t(
            "Щёлкайте по карте. Последняя точка замкнётся с первой автоматически.",
            "Click vertices on the map. The last point joins the first automatically.",
          ) +
          '</p><div class="nca-row">' +
          btn("undo", "↶ " + t("Точка", "Undo") + " · " + d.ring.length) +
          btn("redraw", t("Заново", "Redraw")) +
          "</div>" +
          btn("save", t("Сохранить для группы", "Save for group"), true)
        );
      }
      if (this.gm) html += btn("new", t("＋ Нарисовать зону", "＋ Draw zone"), true);
      for (const z of this.zones) {
        if (z.hidden && !this.gm) continue;
        html +=
          '<div class="nca-row">' +
          swatch(z.color) +
          "<span>" +
          esc(z.name) +
          "</span>" +
          (this.gm
            ? btn("hide:" + z.id, z.hidden ? "○" : "●", false, t("Показ для всех", "Visibility")) +
              btn("edit:" + z.id, "✎", false, t("Изменить", "Edit")) +
              btn("remove:" + z.id, "×", false, t("Удалить", "Delete"))
            : "") +
          "</div>";
      }
      return (
        html +
        "<p>" +
        t(
          "Скрытие отключает отрисовку. Используйте зоны только для общедоступных данных.",
          "Visibility only controls rendering. Use zones for public information.",
        ) +
        "</p>"
      );
    }
    html += '<div class="nca-list">';
    for (const d of districts) {
      const color = this.palette[d.id];
      html +=
        '<div class="nca-row" data-area="' +
        d.id +
        '" style="--area:' +
        color +
        '">' +
        (this.gm
          ? '<input type="color" data-city="' +
            d.id +
            '" data-key="mapcolor" aria-label="' +
            t(d.ru, d.en) +
            '" value="' +
            color +
            '">'
          : swatch(color)) +
        btn(
          "view:" + d.id,
          (p.icons
            ? '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"><path d="' +
              d.icon +
              '"/></svg>'
            : "") + t(d.ru, d.en),
        ) +
        "<small>" +
        String(d.blocks.length).padStart(2, "0") +
        "</small></div>";
    }
    return (
      html +
      "</div><p>" +
      t(
        "Наведите на район, чтобы выделить границы. Нажмите на название в списке, чтобы приблизить карту.",
        "Hover to highlight a district. Click its name in the list to zoom in.",
      ) +
      "</p>" +
      (this.gm ? btn("reset-palette", t("Сбросить цвета", "Reset colors")) : "")
    );
  }
  trip() {
    const tr = this.h.trip,
      t = this.t;
    if (!tr) return "";
    const stop = (p) => (p?.name ? esc(p.name) : p ? Math.round(p.x) + " / " + Math.round(p.y) : "…");
    const names = {
      foot: t("Пешком", "Walk"),
      car: t("Автомобиль", "Car"),
      av: t("АВИ", "AV"),
      transit: t("Общ. транспорт", "Public transit"),
      taxi: t("Такси", "Taxi"),
    };
    let html =
      '<div class="nca-stops"><div><b>A</b>' +
      stop(tr.start) +
      "</div><div><b>B</b>" +
      stop(tr.end) +
      "</div></div>";
    if (!tr.end) {
      const list = getVisiblePins().sort((a, b) => a.name.localeCompare(b.name));
      html +=
        "<p>" +
        t(
          "Укажите " + (tr.start ? "финиш" : "старт") + " на карте или выберите место из списка.",
          "Pick " + (tr.start ? "destination" : "origin") + " on the map or select a place.",
        ) +
        "</p>" +
        select("stop", "", [["", t("Выбрать место", "Select location")], ...list.map((p) => [p.id, p.name])]);
    } else {
      const fmt = (v) => v.toLocaleString(this.ru ? "ru" : "en", { maximumFractionDigits: 2 });
      const duration = (m) =>
        (m >= 60 ? Math.floor(m / 60) + t(" ч ", "h ") : "") + (m % 60) + t(" мин", " min");
      html +=
        '<div class="nca-row">' +
        btn("reverse", "⇄ " + t("Обратно", "Reverse")) +
        btn("reset-stop", t("Изменить B", "Change B")) +
        '</div><div class="nca-ways">';
      for (const v of tr.result.modes)
        html += btn(
          "pick:" + v.id,
          "<span>" +
            names[v.id] +
            "</span><b>" +
            duration(v.minutes) +
            "</b><small>" +
            (v.fare == null ? "—" : fmt(v.fare) + " €$") +
            "</small>",
          v.id === this.choice,
        );
      html +=
        '</div><div class="nca-distance">' +
        fmt(this.selected.distance) +
        t(" км", " km") +
        " · " +
        (this.choice === "av"
          ? t("напрямую", "direct")
          : tr.result.connected
            ? t("по дорогам", "via roads")
            : t("оценка с объездом", "detour estimate")) +
        "</div>";
      html +=
        "<p>" +
        t("Прибытие", "ETA") +
        " <strong data-arrival>" +
        (tr.arrival ?? stamp(dateAt(now() + this.selected.minutes * 60, get("cityEpoch")))) +
        "</strong></p>";
      if (!tr.result.connected)
        html +=
          "<p>" +
          t(
            "Нет связной дороги. Для наземного пути применён коэффициент объезда.",
            "No connected road. A detour factor was used.",
          ) +
          "</p>";
      if (this.choice === "transit")
        html +=
          "<p>" +
          t(
            "Оценка по длине пути и ожиданию, без расписания. Цена за пассажира.",
            "Estimated with waiting time, not a timetable. Price per passenger.",
          ) +
          "</p>";
      if (this.gm && game.combat?.started && !tr.advanced)
        html += "<p>" + t("Перевод времени доступен после боя.", "Advance time after combat.") + "</p>";
      if (this.gm && !game.combat?.started && this.selected.minutes && !tr.advanced)
        html += btn(
          "advance:trip",
          t("Продвинуть время", "Advance time") + " · " + duration(this.selected.minutes),
          true,
        );
      if (tr.advanced)
        html += "<p>" + t("Время поездки уже добавлено.", "Travel time already applied.") + "</p>";
    }
    return (
      html +
      '<div class="nca-row">' +
      btn("fresh", t("Новый путь", "New route")) +
      (this.gm ? btn("fare", t("Тарифы и скорость", "Fares & speed")) : "") +
      "</div>"
    );
  }
  rules(reset) {
    const t = this.t,
      cfg = reset ? defaults : settings(get("travelRules"));
    const field = (k, label) =>
      "<label>" +
      label +
      '<input data-rule="' +
      k +
      '" type="number" step="any" min="' +
      (k === "detour" ? 1 : /(Base|Km|Wait)$/.test(k) ? 0 : 0.1) +
      '" max="' +
      (k === "detour" ? 5 : 10000) +
      '" required value="' +
      cfg[k] +
      '"></label>';
    let html =
      "<p>" +
      t(
        "Цена = посадка + километры × тариф. Списание вручную.",
        "Fare = base + km × rate. Deduct manually.",
      ) +
      "</p>";
    for (const [k, r, e] of [
      ["transit", "Общественный транспорт", "Public transport"],
      ["taxi", "Такси", "Taxi"],
      ["av", "АВИ", "AV"],
      ["car", "Автомобиль", "Car"],
      ["foot", "Пешком", "Walk"],
    ]) {
      html += "<h4>" + t(r, e) + "</h4>";
      if (k + "Base" in cfg)
        html +=
          field(k + "Base", t("Посадка, €$", "Base, €$")) + field(k + "Km", t("За км, €$", "Per km, €$"));
      if (k + "Wait" in cfg) html += field(k + "Wait", t("Ожидание, мин", "Wait, min"));
      html += field(k, t("Скорость, км/ч", "Speed, km/h"));
    }
    return (
      html +
      "<h4>" +
      t("Масштаб", "Scale") +
      "</h4>" +
      field("meter", t("Метров на пиксель", "Meters per pixel")) +
      field("detour", t("Объезд без дорог", "Detour factor")) +
      '<div class="nca-row">' +
      btn("default-fare", t("Сброс", "Reset")) +
      btn("store", t("Сохранить", "Save"), true) +
      "</div>"
    );
  }
  render(reset = false) {
    const t = this.t,
      tab = this.tab,
      target = tab === "draw" ? "zones" : tab === "fare" ? "trip" : tab;
    const tabs = [
      ["layers", t("Районы", "Districts")],
      ["zones", t("Зоны", "Zones")],
      ["trip", t("Путь", "Travel")],
      ["date", t("Календарь", "Calendar")],
    ];
    const head =
      "<nav>" +
      tabs
        .map(([k, label]) =>
          btn(
            "tab:" + k,
            k === "date"
              ? '<svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="#ffdc76" stroke-width="1.5" aria-hidden="true"><rect x="1" y="3" width="14" height="12" rx="1"/><path d="M1 7h14M5 1v4m6-4v4M5 10h2m2 0h2m-6 2h2"/></svg><span data-now>' +
                  stamp(this.date).slice(11) +
                  "</span>"
              : label,
            target === k,
            label,
          ),
        )
        .join("") +
      "</nav>";
    const content =
      tab === "trip"
        ? this.trip()
        : tab === "fare"
          ? this.rules(reset)
          : tab === "date"
            ? this.schedule.html()
            : tab
              ? this.layers()
              : "";
    const title =
      tab === "fare" ? t("Тарифы и скорость", "Fares & speeds") : tabs.find(([k]) => k === target)?.[1];
    const y = this.panel.querySelector("article")?.scrollTop ?? 0;
    this.highlight();
    this.panel.classList.toggle("cal-open", tab === "date");
    if (tab === "date") this.lastDate = stamp(this.date);
    const focusedStep = this.panel.querySelector(".cal-step button:focus")?.dataset.at;
    const oldList = this.panel.querySelector(".cal-right");
    const scroll = oldList?.scrollTop ?? 0;
    const mode = this.schedule.editor ? "edit" : this.schedule.view + this.schedule.day;
    this.panel.innerHTML =
      head +
      (content
        ? "<article><header>" +
          (tab === "date" ? this.schedule.banner() : title) +
          btn("close", "×", false, t("Закрыть", "Close")) +
          "</header>" +
          content +
          "</article>"
        : "");
    if (this.previous === tab && this.panel.querySelector("article"))
      this.panel.querySelector("article").scrollTop = y;
    const right = this.panel.querySelector(".cal-right");
    if (right && mode === this.listMode) right.scrollTop = scroll;
    if (focusedStep)
      this.panel.querySelector('[data-at="' + focusedStep + '"]')?.focus({ preventScroll: true });
    this.listMode = mode;
    this.previous = tab;
    this.map.engine?.wake();
  }
}
