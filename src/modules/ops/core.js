import en from "./en.json" with { type: "json" };
import SystemUtils from "../utils/cpr-systemUtils.js";
import ru from "./ru.js";
export function t(key) {
  const path = "CPR.ops." + key;
  if (game.i18n.lang?.startsWith("ru") && Object.hasOwn(ru, path))
    return ru[path];
  return game.i18n.has?.(path)
    ? SystemUtils.Localize(path)
    : (en[path] ?? path);
}
export const esc = (x) =>
  foundry.utils.escapeHTML(String(x ?? "")).replaceAll('"', "&quot;");
export const id = () => foundry.utils.randomID();
export const sys = "cyberpunk-red-core";
export const active = () => game.user === game.users.activeGM;
export const read = (a, k) => a?.getFlag?.(sys, k);
export const field = (k) => "flags." + sys + "." + k;
export const on = (k) => game.settings.get(sys, "ops" + k);
export const warn = (k) => ui.notifications.warn(t(k));
const queues = new Map();
export async function serial(key, work) {
  const prior = queues.get(key) ?? Promise.resolve();
  const next = prior.catch(() => {}).then(work);
  queues.set(key, next);
  try {
    return await next;
  } finally {
    if (queues.get(key) === next) queues.delete(key);
  }
}
const running = new Map();
export async function once(key, work) {
  if (running.has(key)) return running.get(key);
  const p = Promise.resolve().then(work);
  running.set(key, p);
  try {
    return await p;
  } finally {
    running.delete(key);
  }
}
export const history = (a) => read(a, "opsHistory") ?? [];
export function record(a, event) {
  return {
    [field("opsHistory")]: [
      ...history(a).slice(-79),
      { ...event, at: game.time.worldTime },
    ],
  };
}
export function swap(a, event, patch) {
  return {
    [field("opsHistory")]: history(a).map((x) =>
      x.id === event.id ? { ...x, ...patch } : x,
    ),
  };
}
export async function update(a, patch) {
  const result = await a.update(patch);
  if (!result) throw new Error(t("failed"));
  return result;
}
export async function prompt(
  title,
  content,
  label = "apply",
  width = 540,
  render,
) {
  return foundry.applications.api.DialogV2.wait({
    window: { title },
    classes: ["cpr", "c77-prompt"],
    position: { width },
    rejectClose: false,
    content: '<div class="c77-fields cpr-ops">' + content + "</div>",
    render,
    buttons: [
      // DialogV2 substitutes the action name for nullish callback results.
      { action: "cancel", label: t("cancel"), callback: () => false },
      {
        action: "apply",
        label: t(label),
        callback: (_, b) => Object.fromEntries(new FormData(b.form)),
      },
    ],
  });
}
export const option = (v, s, sel = false) =>
  '<option value="' +
  esc(v) +
  '" ' +
  (sel ? "selected" : "") +
  ">" +
  esc(s) +
  "</option>";
export const select = (k, rows) =>
  "<label>" +
  t(k) +
  '<select name="' +
  k +
  '">' +
  rows
    .map((r) => (Array.isArray(r) ? option(...r) : option(r, t(r))))
    .join("") +
  "</select></label>";
export const input = (k, v = "", type = "text", min = 0, max = 999999) =>
  "<label>" +
  t(k) +
  '<input name="' +
  k +
  '" type="' +
  type +
  '" maxlength="140" min="' +
  min +
  '" max="' +
  max +
  '" value="' +
  esc(v) +
  '"></label>';
export const check = (k, checked = false, label = t(k)) =>
  '<label><input type="checkbox" name="' +
  esc(k) +
  '" ' +
  (checked ? "checked" : "") +
  ">" +
  esc(label) +
  "</label>";
export const line = (a, b) =>
  '<div class="ops-line"><b>' +
  esc(a) +
  "</b><span>" +
  esc(b) +
  "</span></div>";
export const button = (k, label = t(k)) =>
  '<button type="button" data-op="' + esc(k) + '">' + esc(label) + "</button>";
export function menu(title, content, actions, width = 600) {
  return foundry.applications.api.DialogV2.wait({
    window: { title },
    classes: ["cpr", "c77-prompt"],
    position: { width },
    rejectClose: false,
    content: '<div class="c77-fields cpr-ops">' + content + "</div>",
    render: (_, app) => {
      const search = app.element.querySelector('input[type="search"]');
      if (search)
        search.oninput = () => {
          const query = search.value.toLocaleLowerCase();
          for (const el of app.element.querySelectorAll("[data-op]"))
            el.hidden = !el.textContent.toLocaleLowerCase().includes(query);
        };
      app.element.querySelectorAll("[data-op]").forEach((b) => {
        b.onclick = async () => {
          if (b.disabled) return;
          b.disabled = true;
          try {
            const action = actions[b.dataset.op];
            if (action) {
              await app.close();
              await action();
            }
          } catch (e) {
            void import("../hooks/foundry/ui/interface-sounds.js").then((m) =>
              m.playInterfaceCue("disable"),
            );
            ui.notifications.error(e.message);
            console.error(e);
          } finally {
            b.disabled = false;
          }
        };
      });
    },
    buttons: [{ action: "close", label: t("close") }],
  });
}
export const gmQuery = async (key, q, handler) => {
  const gm = game.users.activeGM;
  if (!gm) throw new Error(t("needGM"));
  return active()
    ? handler(q, { user: game.user })
    : gm.query(sys + "." + key, q, { timeout: 30000 });
};
