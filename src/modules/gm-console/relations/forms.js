import { esc as e, safeImg, compareRu, normName } from "../core/util.js";
import { t } from "./labels.js";
import {
  kinds,
  audiences,
  facts,
  eligible,
  asMapStore,
  removeNode,
  personalChoices,
} from "./model.js";
import { readMaps, saveMaps, saveBoard, writePersonal } from "./store.js";

export const portrait = (a) =>
  `<img draggable="false" alt="" src="${e(safeImg(a.img, "icons/svg/mystery-man.svg"))}">`;
export const players = () =>
  game.users.filter((u) => !u.isGM).sort((a, b) => compareRu(a.name, b.name));
export const options = (rows, value) =>
  rows
    .map(
      ([id, text]) =>
        `<option value="${e(id)}" ${id === value ? "selected" : ""}>${e(text)}</option>`,
    )
    .join("");
const select = (key, choices, value) =>
  `<label>${t(key)}<select name="${key}">${options(
    choices.map((k) => [k, t(k)]),
    value,
  )}</select></label>`;
export async function ask(
  title,
  html,
  ok = "save",
  setup = () => {},
  danger = false,
) {
  const result = await foundry.applications.api.DialogV2.wait({
    classes: ["rb-dialog"],
    window: { title: t(title) },
    position: { width: 520 },
    content: `<div class="rb-fields">${html}</div>`,
    render: (_ev, dlg) => setup(dlg.element),
    buttons: [
      {
        action: "apply",
        default: !danger,
        label: t(ok),
        callback: (_ev, b) => new FormData(b.form),
      },
      {
        action: "cancel",
        default: danger,
        label: t("cancel"),
        callback: () => false,
      },
    ],
    rejectClose: false,
  });
  return result instanceof FormData ? result : null;
}
export async function confirmAction(key, text) {
  return !!(await ask(key, `<p>${e(text)}</p>`, key, undefined, true));
}
export async function pickActors(nodes) {
  const choices = game.actors
    .filter((a) => eligible(a) && !nodes.some((n) => n.id === a.id))
    .sort(
      (a, b) =>
        Number(b.hasPlayerOwner) - Number(a.hasPlayerOwner) ||
        compareRu(a.name, b.name),
    );
  const html = `<input type="search" name="search" aria-label="${t("search")}" placeholder="${t("search")}" autofocus>
 <div class="rb-picks">${choices.map((a) => `<label class="rb-choice" data-actor="${e(a.id)}"><input type="checkbox" name="actors" value="${e(a.id)}">${portrait(a)}<span>${e(a.name)}</span><small>${t(a.hasPlayerOwner ? "player" : "npc")}</small></label>`).join("")}
 <p ${choices.length ? "hidden" : ""}>${t("emptyPick")}</p></div>`;
  const f = await ask("add", html, "apply", (el) => {
    const search = el.querySelector('[name="search"]');
    search.oninput = () => {
      let count = 0;
      for (const row of el.querySelectorAll(".rb-choice")) {
        row.hidden = !normName(row.textContent).includes(
          normName(search.value),
        );
        if (!row.hidden) count++;
      }
      el.querySelector(".rb-picks p").hidden = !!count;
    };
  });
  return f?.getAll("actors") ?? [];
}
export async function editLink(view, from, to, old) {
  const personal = !game.user.isGM;
  if (old && (old.scope === "personal") !== personal) return;
  const choices = view.nodes.map((n) => [n.id, n.name]);
  const { sources, targets } = personal
    ? personalChoices(view, game.actors, game.user)
    : { sources: choices, targets: choices };
  if (personal) {
    if (!sources.length) return ui.notifications.warn(t("noPersona"));
    targets.sort((a, b) => compareRu(a[1], b[1]));
    sources.sort((a, b) => compareRu(a[1], b[1]));
  }
  if (targets.length < 2)
    return ui.notifications.warn(t(personal ? "noContact" : "addFirst"));
  const owned = (id) => sources.some(([key]) => key === id);
  const a =
    old?.from ||
    [from, to, game.user.character?.id].find(owned) ||
    sources[0][0];
  if (!owned(a)) return ui.notifications.warn(t("permission"));
  const b =
    old?.to ||
    [to, from].find((id) => id && id !== a) ||
    targets.find(([id]) => id !== a)[0];
  const person = (key, id, list) =>
    `<label>${t(key)}<select name="${key}">${options(list, id)}</select></label>`;
  const html = `<div class="rb-two">${person("from", a, sources)}${person("to", b, targets)}
 ${select("kind", Object.keys(kinds), old?.kind)}
 ${select("direction", ["both", "one"], (old?.directed ?? personal) ? "one" : "both")}</div>
 <label data-custom>${t("name")}<input type="text" name="label" maxlength="48" value="${e(old?.label)}"></label>
 <div class="rb-two">${select("status", facts, old?.fact)}${personal ? `<label>${t("access")}<strong><i class="fa-solid fa-lock"></i> ${t("privateAudience")}</strong></label>` : select("access", audiences, old?.scope)}</div>
 ${
   personal
     ? `<p>${t("privateHint")}</p>`
     : `<div class="rb-readers">${
         players()
           .map(
             (u) =>
               `<label><input type="checkbox" name="reader" value="${e(u.id)}" ${old?.readers.includes(u.id) ? "checked" : ""}>${e(u.name)}</label>`,
           )
           .join("") || t("choose")
       }</div>
 <p data-warning>${t("expose")}</p>`
 }
 <label>${t("note")}<textarea name="note" maxlength="2000" rows="3">${e(old?.note)}</textarea></label>`;
  const f = await ask(
    old ? "edit" : personal ? "personal" : "new",
    html,
    "save",
    (el) => {
      const get = (k) => el.querySelector('[name="' + k + '"]');
      const updateTarget = () => {
        if (!personal) return;
        const source = get("from").value;
        const target = get("to");
        const next =
          target.value === source
            ? targets.find(([id]) => id !== source)[0]
            : target.value;
        target.innerHTML = options(
          targets.filter(([id]) => id !== source),
          next,
        );
      };
      updateTarget();
      const update = () => {
        const custom = get("kind").value === "custom";
        el.querySelector("[data-custom]").hidden = !custom;
        get("label").required = custom;
        if (!personal) {
          el.querySelector(".rb-readers").hidden =
            get("access").value !== "chosen";
          el.querySelector("[data-warning]").hidden =
            get("access").value === "gm";
        }
        const invalid =
          get("to").value === get("from").value ||
          (!personal &&
            get("access").value === "chosen" &&
            !el.querySelector('[name="reader"]:checked')) ||
          (custom && !get("label").value.trim());
        const apply = el.querySelector('button[data-action="apply"]');
        if (apply) apply.disabled = invalid;
      };
      el.querySelector(".rb-fields").oninput = (ev) => {
        if (ev.target === get("from")) updateTarget();
        update();
      };
      update();
    },
  );
  if (!f) return;
  const item = {
    from: f.get("from"),
    to: f.get("to"),
    directed: f.get("direction") === "one",
    kind: f.get("kind"),
    fact: f.get("status"),
    label: f.get("kind") === "custom" ? f.get("label").trim() : "",
    note: f.get("note").trim(),
  };
  if (personal)
    return writePersonal({
      ...item,
      mapId: view.mapId,
      action: old ? "edit" : "create",
      id: old?.id,
    });
  item.id = old?.id ?? foundry.utils.randomID();
  item.scope = f.get("access");
  item.readers = item.scope === "chosen" ? f.getAll("reader") : [];
  await saveBoard(view.mapId, (data) => {
    const index = data.links.findIndex((l) => l.id === item.id);
    if (old && index < 0) throw Error(t("invalid"));
    if (index < 0) data.links.push(item);
    else data.links[index] = item;
  });
  return item;
}

export function backup() {
  const text = JSON.stringify(
    { world: game.world.id, board: readMaps() },
    null,
    2,
  );
  foundry.utils.saveDataToFile(
    text,
    "application/json",
    "relations-" + game.world.id + ".json",
  );
}
export async function restore() {
  const f = await ask(
    "restore",
    '<input type="file" name="file" accept=".json" required>',
    "restore",
  );
  if (!f) return;
  const file = f.get("file");
  if (!file?.size || file.size > 5242880) throw Error(t("badFile"));
  let parsed;
  try {
    parsed = JSON.parse(await file.text());
  } catch {
    throw Error(t("badFile"));
  }
  const store = asMapStore(parsed?.board, t("mainMap"));
  if (parsed?.world !== game.world.id || !store) throw Error(t("badFile"));
  for (const board of store.maps)
    for (const n of board.nodes)
      if (!n.picture && !eligible(game.actors.get(n.id)))
        removeNode(board, n.id);
  if (await confirmAction("restore", t("replace")))
    await saveMaps((data) => {
      data.maps = store.maps;
    });
}
