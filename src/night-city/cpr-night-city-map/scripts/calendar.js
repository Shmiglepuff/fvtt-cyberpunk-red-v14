import { citySettings } from "../../../modules/night-city/registry.js";
import { MODULE_ID as ID } from "./data/constants.js";
import { cleanEvent, normalizeList, publicEvents, reminders, reminderKey, atMinute } from "./state/agenda.js";
import nightCityOverlay from "./ui/map-loader.js";

const KEY = "agenda",
  PACK = "world.ncm-agenda",
  FLAG = "privateAgenda",
  change = "cprNcmAgendaChanged";
const t = (ru, en) => (game.i18n.lang?.startsWith("ru") ? ru : en);
const get = () => citySettings.get(ID, KEY);
const current = () => Math.floor((Math.floor(game.time.worldTime) + citySettings.get(ID, "cityEpoch")) / 60);
let hidden = [],
  ready = false,
  saving = false,
  revision,
  loaded = false,
  seq = 0,
  lastMinute,
  seen = {},
  alerts = [];
export const agendaHook = change;
export const calendarEvents = () =>
  normalizeList([...publicEvents(get()?.events), ...(game.user.isGM ? hidden : [])]);
const cacheKey = () => [ID, "reminders", game.world.id, game.user.id].join(".");
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const requireGM = () => {
  if (!game.user.isGM) throw Error(t("Только для ГМ", "GM only"));
};
const stale = () =>
  new Error(t("Запись изменилась. Откройте её заново.", "This entry changed. Reopen it before editing."));
const restricted = () =>
  new Error(
    t(
      "Проверьте доступ к компендиуму Night City. Записи ГМ недоступны.",
      "Check Night City compendium permissions. GM entries unavailable.",
    ),
  );

// User-scoped settings and normal journal flags can reach other clients in v14.
// Keep unrevealed data out of both. The pack index gets a neutral title only.
async function vault(create = false) {
  requireGM();
  let pack = game.packs.get(PACK);
  if (!pack && create) {
    pack = await foundry.documents.collections.CompendiumCollection.createCompendium({
      name: "ncm-agenda",
      label: t("Night City · Календарь ГМ", "Night City · GM calendar"),
      type: "JournalEntry",
      ownership: { GAMEMASTER: "OWNER", ASSISTANT: "OWNER", PLAYER: "NONE", TRUSTED: "NONE" },
    });
  }
  if (!pack) return { entries: [], doc: null };
  if (
    pack.collection !== PACK ||
    pack.documentName !== "JournalEntry" ||
    pack.ownership?.PLAYER !== "NONE" ||
    pack.ownership?.TRUSTED !== "NONE" ||
    (create && pack.locked)
  )
    throw restricted();
  const docs = await pack.getDocuments();
  const doc = docs.find((d) => Array.isArray(d?.flags?.[ID]?.[FLAG]));
  if (!doc && docs.length) throw restricted();
  const entries = doc?.flags?.[ID]?.[FLAG] ?? [];
  const valid = normalizeList(entries);
  if (valid.length !== entries.length || valid.some((e) => e.shared)) throw restricted();
  return { doc, entries: valid };
}
async function writeVault(doc, entries) {
  requireGM();
  const options = { broadcast: false, render: false, renderSheet: false };
  if (doc) return doc.update({ ["flags." + ID + "." + FLAG]: entries }, options);
  return JournalEntry.create(
    { name: "Night City · Calendar", flags: { [ID]: { [FLAG]: entries } } },
    { ...options, pack: PACK },
  );
}
export async function saveEvent(previous, value) {
  requireGM();
  if (saving || !loaded || revision !== get()?.rev) throw stale();
  const next = value ? cleanEvent(value) : null;
  if ((value && !next) || (!previous && !next) || (previous && next && previous.id !== next.id))
    throw Error(t("Проверьте название, дату и время.", "Check title, date and time."));
  const id = previous?.id ?? next.id;
  const old = calendarEvents().find((e) => e.id === id);
  if (!same(old, previous ?? undefined)) throw stale();
  saving = true;
  const rev = foundry.utils.randomID();
  let changedDoc, original;
  try {
    const shared = publicEvents(get()?.events).filter((e) => e.id !== id);
    if (next?.shared) shared.push(next);
    if ((previous && !previous.shared) || (next && !next.shared)) {
      const { doc, entries } = await vault(true);
      if (!same(entries, hidden) || revision !== get()?.rev) throw stale();
      const others = entries.filter((e) => e.id !== id);
      if (next && !next.shared) others.push(next);
      original = entries;
      changedDoc = await writeVault(doc, normalizeList(others));
      if (!changedDoc) throw restricted();
    }
    if (revision !== get()?.rev) throw stale();
    // Invalidate other GM caches without publishing any private entry fields.
    await citySettings.set(ID, KEY, { rev, events: publicEvents(shared) });
  } catch (err) {
    if (changedDoc && get()?.rev !== rev) await writeVault(changedDoc, original);
    throw err;
  } finally {
    saving = false;
    await sync();
  }
}
async function sync() {
  if (saving || !ready) return;
  const ticket = ++seq,
    rev = get()?.rev;
  let entries = [];
  try {
    if (game.user.isGM) entries = (await vault()).entries;
    if (ticket !== seq) return;
    hidden = entries;
    revision = rev;
    loaded = true;
  } catch (err) {
    if (ticket !== seq) return;
    loaded = false;
    hidden = [];
    console.warn(ID, "Calendar", err);
    ui.notifications.warn(restricted().message);
  }
  tick();
  Hooks.callAll(change);
}
function showAlerts() {
  document.getElementById("ncm-reminders")?.remove();
  if (!alerts.length) return;
  const el = document.createElement("section");
  el.id = "ncm-reminders";
  el.setAttribute("role", "status");
  const button = (text, handler, title = "") => {
    const b = document.createElement("button");
    b.type = "button";
    b.textContent = text;
    b.title = title || text;
    b.addEventListener("click", handler);
    el.append(b);
  };
  for (const { event: e, stage } of alerts.slice(0, 3)) {
    const at = e.at.slice(8, 10) + "." + e.at.slice(5, 7) + " · " + e.at.slice(11);
    const title =
      stage === "due"
        ? e.kind === "deadline"
          ? t("Дедлайн", "Deadline")
          : t("Время события", "Due")
        : t("Через ", "In ") + (atMinute(e) - current()) + t(" мин", " min");
    button(
      title + "  /  " + at + "\n" + e.title,
      async () => {
        alerts = alerts.filter((a) => a.event.id !== e.id);
        showAlerts();
        await nightCityOverlay.open();
        nightCityOverlay.openDay(e.at.slice(0, 10));
      },
      t("Открыть в календаре", "Open in calendar"),
    );
    button(
      "×",
      () => {
        alerts = alerts.filter((a) => a.event.id !== e.id);
        showAlerts();
      },
      t("Закрыть", "Dismiss"),
    );
  }
  if (alerts.length > 1)
    button(t("Закрыть все", "Dismiss all") + " · " + alerts.length, () => {
      alerts = [];
      showAlerts();
    });
  document.body.append(el);
}
function tick() {
  if (!ready || !loaded) return;
  const now = current(),
    events = calendarEvents();
  const previous = lastMinute ?? now - 1;
  const notices = reminders(events, previous, now, seen);
  const active = new Map(events.filter((e) => !e.done && e.lead >= 0).map((e) => [reminderKey(e), e]));
  let changed = false;
  for (const key of Object.keys(seen))
    if (!active.has(key)) {
      delete seen[key];
      changed = true;
    }
  const pending = alerts.length;
  alerts = alerts.filter((a) => same(active.get(reminderKey(a.event)), a.event) && now >= previous);
  for (const { event, stage } of notices) {
    seen[reminderKey(event)] = stage;
    alerts = alerts.filter((a) => a.event.id !== event.id);
    alerts.push({ event, stage });
  }
  if (notices.length || pending !== alerts.length || (alerts.length && now !== previous)) showAlerts();
  if (lastMinute !== now || changed || notices.length || pending !== alerts.length) {
    lastMinute = now;
    try {
      localStorage.setItem(cacheKey(), JSON.stringify({ seen, lastMinute }));
    } catch {
      /* memory fallback */
    }
  }
}
export function rebaseCalendar() {
  if (!ready) return;
  lastMinute = current() - 1;
  alerts = [];
  showAlerts();
  tick();
}
export function registerAgenda() {
  citySettings.register(ID, KEY, {
    scope: "world",
    config: false,
    type: Object,
    default: { rev: "", events: [] },
    onChange: sync,
  });
  Hooks.once("ready", async () => {
    ready = true;
    try {
      const cached = JSON.parse(localStorage.getItem(cacheKey()) || "{}");
      if (cached.seen && typeof cached.seen === "object") seen = cached.seen;
      if (Number.isSafeInteger(cached.lastMinute)) lastMinute = cached.lastMinute;
    } catch {
      /* fresh client */
    }
    Hooks.on("updateWorldTime", () => {
      if (current() !== lastMinute) tick();
    });
    await sync();
  });
}
