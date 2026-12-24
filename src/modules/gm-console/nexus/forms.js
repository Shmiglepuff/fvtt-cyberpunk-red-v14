import { SYSTEM_ID as ID, setting, esc } from "../core/util.js";
import SystemAdapter from "../system-adapter.js";
import { t, agents, route, record, writeRecord, title } from "./store.js";
import { districts } from "./routing.js";
import { themes, lineups, validateCue } from "./director.js";

export const e = (value) => esc(String(value ?? ""));
export const icon = (name) =>
  `<i class="nx-ico nx-i-${name}" aria-hidden="true"></i>`;
export const btn = (act, label, img = "", cls = "", extra = "") =>
  `<button type="button" class="nx-btn ${cls}" data-nx="${act}" ${extra}>${img ? icon(img) : ""}<span>${e(t(label))}</span></button>`;
export const field = (key, value = "", type = "text", extra = "") =>
  `<label class="nx-field"><span>${e(t(key))}</span><input type="${type}" name="${key}" value="${e(value)}" ${extra}></label>`;
export const options = (rows, value) =>
  rows
    .map(
      ([id, text]) =>
        `<option value="${e(id)}" ${String(id) === String(value) ? "selected" : ""}>${e(text)}</option>`,
    )
    .join("");
export const select = (key, values, value = "", blank = true) =>
  `<label class="nx-field"><span>${e(t(key))}</span><select name="${key}">${options(blank ? [["", t("unchanged")], ...values] : values, value)}</select></label>`;
const area = (key, value) =>
  `<label class="nx-field nx-whole"><span>${e(t(key))}</span><textarea rows="3" maxlength="4000" name="${key}">${e(value)}</textarea></label>`;
const check = (key, on, id = key, value = "1") =>
  `<label class="nx-option"><input name="${id}" type="checkbox" value="${e(value)}" ${on ? "checked" : ""}>${e(t(key))}</label>`;
const group = (key) => `<h3 class="nx-whole">${e(t(key))}</h3>`;
export const weatherOptions = () =>
  SystemAdapter.getWeatherOptions().map((v) => [v.key, v.label]);
export const alertLevels = () =>
  [0, 1, 2, 3, 4, 5].map((i) => [i, i + " · " + t("threat" + i)]);
export const signals = () =>
  SystemAdapter.getSfxGroups().flatMap((g) =>
    g.items.map((v) => [v.key, v.label]),
  );

export async function ask(
  label,
  html,
  ok = "save",
  width = 540,
  publicAction = false,
) {
  const wrap = document.createElement("div");
  wrap.innerHTML = '<div class="nx-fields">' + html + "</div>";
  const result = await foundry.applications.api.DialogV2.wait({
    classes: ["cpr", "nx-form"],
    window: { title: t(label) },
    position: { width },
    content: wrap,
    render: (_ev, dlg) => {
      const file = dlg.element.querySelector("[data-nx-file]");
      if (file)
        file.onclick = () => {
          const input = dlg.element.querySelector('[name="art"]');
          const Picker = foundry.applications.apps.FilePicker.implementation;
          new Picker({
            type: "image",
            current: input.value,
            callback: (p) => {
              input.value = p;
            },
          }).render({ force: true });
        };
    },
    buttons: [
      {
        action: "apply",
        default: !publicAction,
        label: t(ok),
        callback: (_ev, b) => new FormData(b.form),
      },
      {
        action: "cancel",
        default: publicAction,
        label: t("cancel"),
        callback: () => false,
      },
    ],
    rejectClose: false,
  });
  // DialogV2 substitutes the action name for null callback results. Only a
  // successful submit with form data constitutes an explicit confirmation.
  return result instanceof FormData ? result : null;
}

export function confirm(key, detail, go = key) {
  return ask(key, `<p class="nx-whole">${e(detail)}</p>`, go, 440, true);
}

const look = (cfg) =>
  select("weather", weatherOptions(), cfg.weather) +
  select("music", themes(), cfg.music) +
  field("dark", cfg.dark ?? "", "number", 'min="0" max="100" step="1"') +
  select("alert", alertLevels(), cfg.alert ?? "") +
  check("red", cfg.red);

export async function editRoute(scene) {
  const cfg = route(scene);
  const f = await ask(
    "edit",
    field("alias", cfg.alias ?? title(scene), "text", 'maxlength="80"') +
      field("sub", cfg.sub, "text", 'maxlength="42"') +
      '<div class="nx-file nx-whole">' +
      field("art", cfg.art) +
      "<button type='button' data-nx-file>" +
      icon("folder") +
      e(t("browse")) +
      "</button></div>" +
      group("districts") +
      '<div class="nx-tags nx-whole">' +
      districts
        .map((id) => check(id, cfg.districts?.includes(id), "district", id))
        .join("") +
      "</div>" +
      check("open", cfg.open) +
      check("pin", cfg.pin) +
      '<small class="nx-whole">' +
      e(t("permission")) +
      "</small>" +
      group("arrival") +
      look(cfg.profile ?? {}) +
      check("auto", cfg.auto),
    "save",
    590,
  );
  if (!f) return;
  const { alias, sub, art, weather, music, alert, dark } =
    Object.fromEntries(f);
  await scene.setFlag(ID, "nightNexus", {
    alias: alias.trim(),
    sub: sub.trim(),
    art: art.trim(),
    open: f.has("open"),
    pin: f.has("pin"),
    auto: f.has("auto"),
    districts: f.getAll("district"),
    profile: { weather, music, alert, dark, red: f.has("red") },
  });
}

export async function editCrew() {
  const actors = game.actors.filter((a) => a.type === "character");
  const selected = setting("nexusParty", []);
  const f = await ask(
    "crew",
    '<p class="nx-whole">' +
      e(t("crewHint")) +
      "</p>" +
      actors
        .map(
          (a) =>
            `<label class="nx-option"><input type="checkbox" name="crew" value="${a.id}" ${a.hasPlayerOwner ? "disabled checked" : selected.includes(a.id) ? "checked" : ""}>${e(a.name)}</label>`,
        )
        .join(""),
  );
  if (f) await game.settings.set(ID, "nexusParty", f.getAll("crew"));
}

export async function editPreset(scene, cfg = {}) {
  const api = agents();
  const contacts = api?.getContacts() ?? [];
  const chats = api?.getWorldState()?.chats ?? [];
  const list = (kind) =>
    contacts.filter((c) => c.kind === kind).map((c) => [c.id, c.name]);
  const values = await ask(
    "script",
    field("name", cfg.name, "text", 'required maxlength="65"') +
      select("sound", signals(), cfg.sound) +
      group("ambience") +
      look(cfg) +
      group("reinforcements") +
      select("team", lineups(), cfg.team) +
      field("number", cfg.number ?? 2, "number", 'min="1" max="12"') +
      group("comms") +
      '<small class="nx-whole">' +
      e(t(api ? "address" : "offline")) +
      "</small>" +
      select(
        "chat",
        chats.map((c) => [c.id, c.title || c.id]),
        cfg.chat,
      ) +
      field("message", cfg.message, "text", 'maxlength="1500"') +
      select("caller", list("npc"), cfg.caller) +
      select("target", list("player"), cfg.target) +
      field("headline", cfg.headline, "text", 'maxlength="110"') +
      field("text", cfg.text, "text", 'maxlength="1600"'),
    "save",
    658,
  );
  if (!values) return;
  const entry = {
    ...Object.fromEntries(values),
    red: values.has("red"),
    id: cfg.id && cfg.id !== "ambush" ? cfg.id : foundry.utils.randomID(),
  };
  validateCue(entry);
  const items = record(scene).presets ?? [];
  await writeRecord(scene, {
    presets: [...items.filter((c) => c.id !== entry.id), entry],
  });
  return entry;
}

export async function notes(scene) {
  const f = await ask(
    "secrets",
    '<p class="nx-whole">' +
      e(title(scene) + " · " + t("private")) +
      "</p>" +
      area("notes", record(scene).notes ?? scene.getFlag(ID, "sceneNotes")),
  );
  if (f) await writeRecord(scene, { notes: f.get("notes") });
}

export async function wave(scene) {
  const value = await ask(
    "reinforcements",
    select("team", lineups(), "", false) +
      field("number", 2, "number", 'min="1" max="12"') +
      '<small class="nx-whole">' +
      e(t("squadHint")) +
      "</small>",
    "spawn",
    500,
    true,
  );
  if (!value?.get("team")) return;
  const { spawn } = await import("./director.js");
  return spawn(scene, value.get("team"), Number(value.get("number")));
}
