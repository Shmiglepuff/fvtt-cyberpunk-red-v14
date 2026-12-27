// Calendar times are campaign wall-clock minutes, independent of the browser's time zone.
export const kinds = ["event", "meeting", "deadline"];
export const leads = [-1, 0, 5, 15, 30, 60, 180, 360, 720, 1440, 2880, 10080];
export const keyDay = (date) => date.toISOString().slice(0, 10);
export const minuteAt = (date) => Math.floor(date.getTime() / 60000);
export const atMinute = (event) => Date.parse(event.at + ":00Z") / 60000;
export const slot = (date) => date.toISOString().slice(0, 16);
const field = (value, size) => (typeof value === "string" ? value.trim().slice(0, size) : "");

export function cleanEvent(entry) {
  if (
    !entry ||
    !/^[a-zA-Z0-9]{16}$/.test(entry.id ?? "") ||
    typeof entry.id !== "string" ||
    !kinds.includes(entry.kind) ||
    !leads.includes(entry.lead) ||
    typeof entry.at !== "string" ||
    !/^[1-9]\d{3}-\d\d-\d\dT\d\d:\d\d$/.test(entry.at)
  )
    return null;
  const time = atMinute(entry);
  if (!Number.isFinite(time) || slot(new Date(time * 60000)) !== entry.at) return null;
  const title = field(entry.title, 80);
  if (!title) return null;
  return {
    id: entry.id,
    kind: entry.kind,
    title,
    at: entry.at,
    lead: entry.lead,
    location: field(entry.location, 110),
    pin: field(entry.pin, 120),
    gig: field(entry.gig, 120),
    quest: field(entry.quest, 100),
    notes: field(entry.notes, 800),
    shared: entry.shared === true,
    done: entry.done === true,
  };
}
export function normalizeList(list) {
  const events = new Map();
  if (Array.isArray(list))
    for (const value of list) {
      const event = cleanEvent(value);
      if (event) events.set(event.id, event);
    }
  return [...events.values()].sort((a, b) => a.at.localeCompare(b.at) || a.title.localeCompare(b.title));
}
export const publicEvents = (list) => normalizeList(list).filter((x) => x.shared);
export const overdue = (e, now) => e.kind === "deadline" && !e.done && atMinute(e) < now;
export function filterEvents(events, view, day, now) {
  return events.filter((e) =>
    view === "late"
      ? overdue(e, now)
      : view === "next"
        ? !e.done && atMinute(e) >= now
        : e.at.startsWith(day + "T"),
  );
}
export function reminderKey(e) {
  return e.id + "-" + e.at;
}
// Catch a time jump in one pass. If both thresholds were crossed, only notify about the event itself.
export function reminders(events, previous, now, seen) {
  if (now < previous) return [];
  const output = [];
  for (const event of events) {
    if (event.done || event.lead < 0) continue;
    const at = atMinute(event),
      key = reminderKey(event),
      old = seen[key];
    if (old === "due") continue;
    if (at === now || (at < now && at > previous)) output.push({ event, stage: "due" });
    else if (event.lead > 0 && now < at && at - event.lead <= now && old !== event.lead)
      output.push({ event, stage: event.lead });
  }
  return output;
}
