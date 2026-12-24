import { esc as e } from "../core/util.js";
import { pairKey, kinds, canSpeakAs } from "./model.js";
import { t } from "./labels.js";
import { portrait } from "./forms.js";

export const caption = (l) => l.label || t(l.kind);
const symbols = {
  friend: "handshake",
  crew: "user-group",
  family: "house",
  love: "heart",
  rival: "bolt",
  enemy: "crosshairs",
  betrayal: "heart-crack",
  distrust: "user-secret",
  job: "briefcase",
  patron: "shield-halved",
  debt: "coins",
  favor: "hand-holding",
  blackmail: "triangle-exclamation",
  watch: "eye",
  source: "satellite-dish",
  custom: "link",
};
export const kindIcon = (kind) =>
  `<i class="fa-solid fa-${symbols[kind]}" aria-hidden="true"></i>`;
export const btn = (act, icon, label, extra = "", cls = "", text = true) =>
  `<button type="button" class="${cls}" data-rb="${act}" aria-label="${e(t(label))}" data-tooltip="${e(t(label))}" ${extra}><i class="fa-solid fa-${icon}" aria-hidden="true"></i>${text ? `<span>${e(t(label))}</span>` : ""}</button>`;
export const icon = (act, ico, label, extra = "") =>
  btn(act, ico, label, extra, "rb-icon", false);

export function details({ nodes, links }, selected, canEdit, active, focus) {
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const name = (id) => e(byId.get(id)?.name);
  const one = selected.length === 1;
  const relevant = links.filter((l) =>
    selected.length > 1
      ? selected.includes(l.from) && selected.includes(l.to)
      : !one || selected.includes(l.from) || selected.includes(l.to),
  );
  if (active)
    relevant.sort((a, b) => Number(b.id === active) - Number(a.id === active));
  const top = selected.length
    ? `<div class="rb-row">${btn("back", "arrow-left", "all", "", "rb-back")}</div>`
    : "";
  const header = selected.length
    ? selected
        .map((id) => {
          const n = byId.get(id);
          return `<div class="rb-person">${portrait(n)}<strong>${name(id)}</strong>
 ${n.picture ? icon("showImage", "expand", "showImage", `data-id="${id}"`) : game.actors.get(id)?.testUserPermission(game.user, "OBSERVER") ? icon("sheet", "address-card", "show", `data-id="${id}"`) : ""}
 ${one && focus !== id ? icon("focus", "crosshairs", "focusLinks") : ""}
 ${one && canEdit ? icon("remove", "user-minus", "remove") : ""}</div>
 ${one && canEdit ? (n.picture ? `<small>${t("access")} · ${t(n.access)}</small>${btn("editImage", "pen", "editImage")}` : btn("listing", n.listed ? "user-minus" : "user-plus", n.listed ? "unlistContact" : "listContact")) : ""}`;
        })
        .join("")
    : `<h3><i class="fa-solid fa-share-nodes"></i>${t("all")} <span>${links.length}</span></h3>`;
  const entries = relevant
    .map((l) => {
      const key = pairKey(l.from, l.to);
      const dir = l.directed ? "arrow-right-long" : "arrows-left-right";
      const names = `<span>${name(l.from)}</span><i class="fa-solid fa-${dir}" aria-label="${t(l.directed ? "one" : "both")}"></i><span>${name(l.to)}</span>`;
      const personal = l.scope === "personal";
      const mine = personal && !game.user.isGM;
      const editable = personal
        ? mine && canSpeakAs(game.actors.get(l.from), game.user)
        : canEdit;
      const audience = personal
        ? canEdit
          ? e(game.users.get(l.author)?.name || t("unknownPlayer")) +
            " + " +
            t("master")
          : t("privateAudience")
        : l.scope === "chosen" && canEdit
          ? l.readers
              .map((id) => game.users.get(id)?.name)
              .filter(Boolean)
              .map(e)
              .join(", ") || t("chosen")
          : t(l.scope);
      return `<article data-link-id="${l.id}" class="rb-${kinds[l.kind]} ${l.id === active ? "rb-highlight" : ""}">
 <div class="rb-row"><button type="button" class="rb-title" data-pair="${key}" data-id="${l.id}">${kindIcon(l.kind)}${e(caption(l))}</button>
 ${editable ? icon("edit", "pen", "edit", `data-id="${l.id}"`) : ""}${canEdit || mine ? icon("del", "trash", "del", `data-id="${l.id}"`) : ""}</div>
 <div class="rb-names">${names}</div>
 ${l.note ? `<p>${e(l.note)}</p>` : ""}
 <small><i class="fa-solid fa-${personal || l.scope === "gm" ? "lock" : l.scope === "public" ? "earth-americas" : "user-group"}"></i> ${personal ? t("personal") + " · " : ""}${audience}<span>${t(l.fact)}</span></small></article>`;
    })
    .join("");
  return (
    top +
    header +
    (canEdit && selected.length && selected.length <= 2
      ? btn("new", "plus", "new", "", "rb-primary")
      : !game.user.isGM && selected.length && selected.length <= 2
        ? btn("personal", "lock", "personal", "", "rb-primary")
        : "") +
    (entries ||
      `<p>${t(canEdit && one && !byId.get(selected[0]).picture ? "solo" : "none")}</p>`)
  );
}
