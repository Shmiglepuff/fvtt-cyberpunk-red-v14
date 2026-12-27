import { feature } from "../../../../modules/night-city/registry.js";
import { getVisiblePins } from "../state/pin-store.js";
import { calendarEvents, saveEvent } from "../calendar.js";
import { atMinute, minuteAt, slot, keyDay, filterEvents, kinds, leads, overdue } from "../state/agenda.js";

const esc = (v) => foundry.utils.escapeHTML(String(v ?? ""));
const icon = (name) => '<i aria-hidden="true" class="fa-solid fa-' + name + '"></i>';
const control = (key, caption, cls = "", title = "") =>
  '<button type="button" class="' +
  cls +
  '" data-at="' +
  key +
  '"' +
  (title ? ' title="' + esc(title) + '" aria-label="' + esc(title) + '"' : "") +
  ">" +
  caption +
  "</button>";
const action = (cmd, e, glyph, label) => control("cal-" + cmd + ":" + e.id, icon(glyph), "cal-icon", label);
const symbols = { event: "calendar-day", meeting: "user-group", deadline: "flag" };
const short = (at) => at.slice(8, 10) + "." + at.slice(5, 7) + "." + at.slice(0, 4);
const dateObj = (day) => new Date(day + "T00:00:00Z");
export class CalendarView {
  constructor(atlas) {
    this.host = atlas;
    this.t = atlas.t;
    this.reset();
  }
  reset() {
    this.selected = null;
    this.view = "next";
    this.editor = null;
    this.original = null;
    this.month = null;
    this.settings = false;
  }
  get today() {
    return keyDay(this.host.date);
  }
  get day() {
    return this.selected ?? this.today;
  }
  get page() {
    return this.month ?? dateObj(this.day);
  }
  kind(k) {
    return this.t(
      { event: "Событие", meeting: "Встреча", deadline: "Дедлайн" }[k],
      { event: "Event", meeting: "Meeting", deadline: "Deadline" }[k],
    );
  }
  lead(n) {
    const t = this.t;
    if (n < 0) return t("Без напоминания", "Off");
    if (n === 0) return t("Только в срок", "At the time");
    const q =
      n >= 1440 ? n / 1440 + t(" дн.", " d") : n >= 60 ? n / 60 + t(" ч", " h") : n + t(" мин", " min");
    return t("За ", "") + q + t(" и в срок", " before and at the time");
  }
  focus(day) {
    this.selected = day;
    this.view = "day";
    this.month = null;
    if (this.editor) this.editor.at = day + this.editor.at.slice(10);
  }
  read(field) {
    const key = field.dataset.cal;
    if (!key || !this.editor) return;
    if (key === "date") this.editor.at = field.value + "T" + this.editor.at.split("T")[1];
    else if (key === "time") this.editor.at = this.editor.at.split("T")[0] + "T" + field.value;
    else if (["title", "location", "quest", "notes"].includes(key)) this.editor[key] = field.value;
    else if (key === "lead") this.editor.lead = Number(field.value);
  }
  closeEditor() {
    if (!this.editor) return false;
    this.editor = null;
    this.original = null;
    return true;
  }
  async action(cmd, arg) {
    const h = this.host,
      t = this.t;
    if (cmd === "cal-pin") {
      const e = calendarEvents().find((v) => v.id === arg);
      const pin = e?.pin && getVisiblePins().find((p) => p.id === e.pin);
      if (pin) {
        h.tab = "";
        h.map.focusPin(pin.id);
      } else ui.notifications.warn(t("Метка недоступна", "Pin unavailable"));
    } else if (cmd === "cal-day") this.focus(arg);
    else if (cmd === "today") {
      this.selected = null;
      this.month = null;
      this.view = "day";
      if (this.editor) this.focus(this.today);
    } else if (cmd === "month") {
      const page = this.page;
      const m = new Date(Date.UTC(page.getUTCFullYear(), page.getUTCMonth() + Number(arg), 1));
      if (m.getUTCFullYear() < 1000 || m.getUTCFullYear() > 9999) return;
      this.month = m;
      if (!this.editor) this.focus(keyDay(m));
    } else if (cmd === "cal-view") this.view = arg;
    else if (h.gm) {
      const old = calendarEvents().find((e) => e.id === arg);
      if (cmd === "cal-cancel") this.closeEditor();
      if (cmd === "cal-settings") this.settings = !this.settings;
      if (cmd === "cal-add" || cmd === "cal-edit") {
        if (cmd === "cal-edit" && !old) return;
        const next = slot(new Date(h.date.getTime() + 3600000));
        this.original = old ?? null;
        this.editor = old
          ? { ...old }
          : {
              id: foundry.utils.randomID(),
              title: "",
              kind: "event",
              at: this.day === this.today ? next : this.day + "T12:00",
              lead: 60,
              location: "",
              quest: "",
              notes: "",
              shared: false,
              done: false,
            };
        this.month = null;
        this.selected = this.editor.at.slice(0, 10);
        this.settings = false;
      }
      if (cmd === "cal-kind" && this.editor) this.editor.kind = arg;
      if (cmd === "cal-share" && this.editor) this.editor.shared = arg === "all";
      if (cmd === "cal-save" && this.editor) {
        const fields = [...h.panel.querySelectorAll("[data-cal]")];
        for (const field of fields) {
          if (!field.reportValidity()) return;
          this.read(field);
        }
        if (!this.editor.title.trim()) return ui.notifications.warn(t("Введите название", "Enter a title"));
        const place = this.editor.location.trim();
        const matches = place ? getVisiblePins().filter((p) => p.name === place) : [];
        this.editor.pin =
          matches.length === 1 ? matches[0].id : this.original?.location === place ? this.original.pin : "";
        const gig = this.orders().find((g) => g.title === this.editor.quest.trim());
        this.editor.gig =
          gig?.id ?? (this.original?.quest === this.editor.quest.trim() ? this.original.gig : "");
        await saveEvent(this.original, this.editor);
        this.focus(this.editor.at.slice(0, 10));
        this.closeEditor();
      }
      if (cmd === "cal-remove" && this.original) {
        if (!(await h.confirm(t("Удалить запись?", "Delete entry?"), this.original.title))) return;
        await saveEvent(this.original, null);
        this.closeEditor();
      }
      if (cmd === "cal-done" && old) await saveEvent(old, { ...old, done: !old.done });
      if (cmd === "cal-visibility" && old) {
        if (
          !old.shared &&
          !(await h.confirm(
            t("Открыть запись всей группе?", "Share with all players?"),
            old.title +
              t(
                " · Будут видны все поля, включая заметки.",
                " · All fields including notes will be visible.",
              ),
          ))
        )
          return;
        await saveEvent(old, { ...old, shared: !old.shared });
      }
    }
    h.render();
    if (cmd === "cal-add" || cmd === "cal-edit") h.panel.querySelector('[data-cal="title"]')?.focus();
  }
  banner() {
    return (
      '<div class="cal-brand">' +
      icon("calendar-days") +
      "<span>NC CELL</span><strong>" +
      this.t("Календарь", "Calendar") +
      "</strong><em>" +
      icon(this.host.gm ? "shield-halved" : "user") +
      " " +
      esc(this.host.gm ? this.t("Мастер", "GM") : game.user.name) +
      "</em></div>"
    );
  }
  // The phone is optional. Only the GM editor reads order titles. Never copy briefs or payouts.
  orders() {
    if (!this.host.gm) return [];
    const orders = feature("cpr-agent-net")?.api?.getWorldState?.()?.gigs;
    return Array.isArray(orders)
      ? orders.filter((g) => g?.title && g.id && ["active", "open"].includes(g.status))
      : [];
  }
  job(field) {
    if (!this.editor) return;
    const gig = this.orders().find((g) => g.title === field.value);
    this.editor.gig = gig?.id ?? "";
    if (!gig) return;
    const pin = getVisiblePins().find((p) => p.id === gig.mapPin?.id);
    const location = this.host.panel.querySelector('[data-cal="location"]');
    if (!location.value)
      this.editor.location = location.value = String(pin?.name ?? gig.mapPin?.name ?? "").slice(0, 110);
  }
  timeControls() {
    const t = this.t;
    const units = [
      [1, t("Минуты", "Minutes"), t("мин", "min")],
      [60, t("Часы", "Hours"), t("ч", "h")],
      [1440, t("Дни", "Days"), t("дн.", "d")],
    ];
    return units
      .map(([unit, label, suffix]) => {
        const step = (n) => {
          const caption = (n < 0 ? "−" : "+") + Math.abs(n);
          return control("advance:" + n * unit, caption, n < 0 ? "cal-back" : "cal-forward", caption + " " + suffix);
        };
        return (
          '<div class="cal-step" role="group" aria-label="' + label + '">' +
          [-10, -5, -1].map(step).join("") +
          "<span>" + label + "</span>" +
          [1, 5, 10].map(step).join("") +
          "</div>"
        );
      })
      .join("");
  }
  grid(events) {
    const h = this.host,
      t = this.t,
      month = this.page;
    const d = new Date(Date.UTC(month.getUTCFullYear(), month.getUTCMonth(), 1));
    const days = new Map();
    for (const e of events) {
      const key = e.at.slice(0, 10);
      if (!days.has(key)) days.set(key, new Set());
      days.get(key).add(e.done ? "done" : e.kind);
    }
    const caption = d.toLocaleDateString(h.ru ? "ru" : "en", {
      timeZone: "UTC",
      month: "long",
      year: "numeric",
    });
    const label = h.date.toLocaleDateString(h.ru ? "ru" : "en", {
      timeZone: "UTC",
      weekday: "short",
      day: "numeric",
      month: "short",
      year: "numeric",
    });
    let html =
      control(
        "today",
        '<span class="cal-clock">' +
          slot(h.date).slice(11) +
          '</span><span class="cal-weekday">' +
          esc(label) +
          '</span><span class="cal-return">' +
          icon("crosshairs") +
          " " +
          t("Сегодня", "Today") +
          "</span>",
        "cal-today",
        t("Перейти к сегодняшней дате", "Go to today") + " · " + slot(h.date).replace("T", " "),
      ) +
      (h.gm && !this.editor ? this.timeControls() : "") +
      '<div class="nca-row cal-monthbar">' +
      control("month:-1", "‹", "cal-icon", t("Предыдущий месяц", "Previous month")) +
      "<strong>" +
      caption +
      "</strong>" +
      control("month:1", "›", "cal-icon", t("Следующий месяц", "Next month")) +
      '</div><div class="nca-month">';
    for (const dow of t("Пн Вт Ср Чт Пт Сб Вс", "Mo Tu We Th Fr Sa Su").split(" "))
      html += "<small>" + dow + "</small>";
    html += "<span></span>".repeat((d.getUTCDay() + 6) % 7);
    while (d.getUTCMonth() === month.getUTCMonth()) {
      const key = keyDay(d),
        dots = [...(days.get(key) ?? [])].map((k) => '<i class="cal-dot ' + k + '"></i>').join("");
      html += control(
        "cal-day:" + key,
        d.getUTCDate() + "<span>" + dots + "</span>",
        "cal-cell" + (key === this.today ? " cal-now" : "") + (key === this.day ? " cal-selected" : ""),
        short(key),
      );
      d.setUTCDate(d.getUTCDate() + 1);
    }
    html +=
      '</div><div class="cal-key">' +
      kinds.map((k) => '<span><i class="cal-dot ' + k + '"></i>' + this.kind(k) + "</span>").join("") +
      "</div>";
    if (h.gm && !this.editor) {
      html += control(
        "cal-settings",
        icon("clock") +
          " " +
          t("Дата кампании", "Campaign date") +
          " " +
          icon(this.settings ? "angle-up" : "angle-down"),
        "cal-subtle",
      );
      if (this.settings)
        html +=
          '<div class="nca-row"><input type="datetime-local" data-set value="' +
          slot(h.date) +
          '" min="1000-01-01T00:00" max="9999-12-31T23:59">' +
          control("set-date", "✓", "cal-icon", t("Задать дату", "Set date")) +
          "</div><p>" +
          t(
            "Перенос даты сохраняет сроки эффектов. События остаются на своих датах.",
            "Changing the date keeps effect timers and scheduled dates intact.",
          ) +
          "</p>";
    }
    if (globalThis.SimpleCalendar?.api?.showCalendar)
      html += control("external", "Simple Calendar ↗", "cal-subtle");
    return html;
  }
  form() {
    const e = this.editor,
      t = this.t;
    const field = (k, title, val, limit, extra = "") =>
      '<label class="cal-field">' +
      title +
      '<input autocomplete="off" data-cal="' +
      k +
      '" maxlength="' +
      limit +
      '" ' +
      extra +
      ' value="' +
      esc(val) +
      '"></label>';
    let html =
      '<div class="cal-heading">' +
      t(this.original ? "Изменить запись" : "Новая запись", this.original ? "Edit entry" : "New entry") +
      '</div><div class="cal-options">';
    for (const k of kinds)
      html += control("cal-kind:" + k, this.kind(k), k + (k === e.kind ? " active" : ""));
    html += "</div>" + field("title", t("Название", "Title"), e.title, 80, "required");
    html +=
      '<div class="cal-when">' +
      field(
        "date",
        t("Дата", "Date"),
        e.at.split("T")[0],
        10,
        'required type="date" min="1000-01-01" max="9999-12-31"',
      ) +
      field("time", t("Время", "Time"), e.at.split("T")[1], 5, 'required type="time"') +
      "</div>";
    const suggestions = (id, list) =>
      '<datalist id="' +
      id +
      '">' +
      [...new Set(list)].map((name) => '<option value="' + esc(name) + '"></option>').join("") +
      "</datalist>";
    const pins = getVisiblePins();
    if (e.kind === "deadline" || e.quest) {
      const orders = this.orders().map((g) => g.title);
      html += field(
        "quest",
        orders.length ? t("Задание · заказы Агента", "Job · Agent contracts") : t("Задание", "Job"),
        e.quest,
        100,
        'list="ncm-cal-jobs" placeholder="' +
          t("Выберите или введите название", "Choose or type a name") +
          '"',
      );
      html += suggestions("ncm-cal-jobs", [
        ...orders,
        ...pins.filter((p) => p.category === "gig").map((p) => p.name),
      ]);
    }
    html += field(
      "location",
      t("Место", "Location"),
      e.location,
      110,
      'list="ncm-cal-locations" placeholder="' + t("Адрес или метка на карте", "Address or map pin") + '"',
    );
    html += suggestions(
      "ncm-cal-locations",
      pins.map((p) => p.name).sort((a, b) => a.localeCompare(b)),
    );
    html +=
      '<label class="cal-field">' +
      t("Напоминание", "Reminder") +
      '<select data-cal="lead">' +
      leads
        .map(
          (n) =>
            '<option value="' +
            n +
            '" ' +
            (n === e.lead ? "selected" : "") +
            ">" +
            this.lead(n) +
            "</option>",
        )
        .join("") +
      "</select></label>";
    html +=
      '<label class="cal-field">' +
      t("Заметки", "Notes") +
      '<textarea data-cal="notes" rows="2" maxlength="800">' +
      esc(e.notes) +
      "</textarea></label>";
    html +=
      '<div class="cal-options">' +
      control("cal-share:gm", icon("lock") + " " + t("Только ГМ", "GM only"), e.shared ? "" : "chosen") +
      control(
        "cal-share:all",
        icon("users") + " " + t("Вся группа", "All players"),
        e.shared ? "chosen" : "",
      ) +
      "</div>";
    html +=
      '<p class="cal-hint">' +
      (e.shared
        ? t("Игрокам видны все поля, включая заметки.", "Players can see all fields, including notes.")
        : t("Запись и напоминания видны только ГМ.", "Only GMs see this entry and its reminders.")) +
      "</p>";
    return (
      html +
      '<div class="cal-options cal-actions">' +
      (this.original ? action("remove", e, "trash", t("Удалить", "Delete")) : "") +
      control("cal-cancel", t("Отмена", "Cancel")) +
      control("cal-save", t("Сохранить", "Save"), "chosen") +
      "</div>"
    );
  }
  card(e, now, pins) {
    const t = this.t,
      late = overdue(e, now);
    const at = atMinute(e),
      time = e.at.slice(11);
    const status = e.done
      ? t("Выполнено", "Done")
      : late
        ? t("Просрочено", "Overdue")
        : at < now
          ? t("Прошло", "Past")
          : at === now
            ? t("Сейчас", "Now")
            : "";
    const visibility = e.shared ? t("Видно группе", "Visible to players") : t("Только ГМ", "GM only");
    const link = e.shared
      ? t("Скрыть от игроков", "Hide from players")
      : t("Показать игрокам", "Share with players");
    let html =
      '<section class="cal-card ' +
      e.kind +
      (e.done ? " finished" : "") +
      '"><div class="cal-meta">' +
      icon(symbols[e.kind]) +
      this.kind(e.kind) +
      "<time>" +
      (this.view === "day" ? "" : short(e.at) + " · ") +
      time +
      "</time></div>";
    html += '<div class="cal-title">' + esc(e.title) + "</div>";
    if (e.quest) html += '<div class="cal-info">' + icon("briefcase") + esc(e.quest) + "</div>";
    if (e.location) {
      const pin = e.pin && pins.get(e.pin);
      html += pin
        ? control(
            "cal-pin:" + e.id,
            icon("location-dot") + esc(pin.name) + icon("arrow-up-right-from-square"),
            "cal-loc",
            t("Показать на карте", "Show on map"),
          )
        : '<div class="cal-info">' + icon("location-dot") + esc(e.location) + "</div>";
    }
    if (e.notes) html += '<div class="cal-notes">' + esc(e.notes) + "</div>";
    if (status) html += '<div class="cal-status' + (late ? " late" : "") + '">' + status + "</div>";
    if (!e.done && at > now && e.lead >= 0)
      html += '<div class="cal-info">' + icon("bell") + this.lead(e.lead) + "</div>";
    if (this.host.gm)
      html +=
        '<div class="cal-tools">' +
        control(
          "cal-visibility:" + e.id,
          icon(e.shared ? "eye" : "lock") + " " + visibility,
          "cal-access",
          link,
        ) +
        action(
          "done",
          e,
          e.done ? "rotate-left" : "check",
          e.done ? t("Вернуть в работу", "Reopen") : t("Выполнено", "Complete"),
        ) +
        action("edit", e, "pen", t("Изменить", "Edit")) +
        "</div>";
    return html + "</section>";
  }
  list(events) {
    const h = this.host,
      t = this.t,
      now = minuteAt(h.date);
    const list = filterEvents(events, this.view, this.day, now);
    const pins = new Map(getVisiblePins().map((p) => [p.id, p]));
    const late = events.filter((e) => overdue(e, now)).length;
    const filters = [
      ["next", t("Ближайшие", "Upcoming")],
      ["day", t("По дням", "Day")],
      ["late", t("Просрочено", "Overdue") + (late ? " · " + late : "")],
    ];
    let html =
      '<div class="cal-options cal-filter">' +
      filters
        .map(([cmd, label]) =>
          control(
            "cal-view:" + cmd,
            label,
            (this.view === cmd ? "chosen " : "") + (cmd === "late" && late ? "urgent" : ""),
          ),
        )
        .join("") +
      "</div>";
    html +=
      '<div class="cal-heading">' +
      (this.view === "day"
        ? short(this.day)
        : this.view === "next"
          ? t("Расписание", "Schedule")
          : t("Дедлайны", "Deadlines")) +
      " <small>/ " +
      String(list.length).padStart(2, "0") +
      "</small>";
    if (h.gm) html += control("cal-add", icon("plus") + " " + t("Добавить", "Add"), "chosen");
    html += "</div>";
    return (
      html +
      (list.length
        ? list.map((e) => this.card(e, now, pins)).join("")
        : '<div class="cal-empty">' +
          icon(this.view === "late" ? "circle-check" : "calendar-days") +
          (this.view === "late"
            ? t("Нет просроченных заданий", "No overdue jobs")
            : this.view === "next"
              ? t("Нет предстоящих событий", "Nothing scheduled")
              : t("На эту дату записей нет", "Nothing on this day")) +
          "</div>")
    );
  }
  html() {
    const events = calendarEvents();
    return (
      '<div class="cal-grid"><div class="cal-left">' +
      this.grid(events) +
      '</div><div class="cal-right">' +
      (this.editor && this.host.gm ? this.form() : this.list(events)) +
      "</div></div>"
    );
  }
}
