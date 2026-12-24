import { compareRu, esc as e } from "../core/util.js";
import {
  canSpeakAs,
  facts,
  filterSheetRelations,
  kinds,
  personalChoices,
  sheetLinkType,
  sheetRelations,
} from "./model.js";
import { confirmAction, options, portrait } from "./forms.js";
import { getView, onRelationsChange, writePersonal } from "./store.js";
import { t } from "./labels.js";
import { kindIcon } from "./graph.js";
import { RelationMap } from "./map.js";
import { mapSelector } from "./boards.js";
import { characterMap } from "./map-layout.js";

const caption = (link) => (link.kind === "custom" ? link.label : t(link.kind));
const button = (action, icon, key, cls = "") =>
  `<button type="button" class="${cls}" data-rel="${action}"><i class="fa-solid fa-${icon}"></i> ${t(key)}</button>`;
const choices = (keys) => keys.map((k) => [k, t(k)]);
function scopeTag(scope) {
  const [icon, key] =
    scope === "personal"
      ? ["lock", "personalTag"]
      : scope === "public"
        ? ["globe", "publicTag"]
        : ["users", "sharedTag"];
  return `<small class="cr-scope ${scope === "personal" ? "cr-personal" : ""}"><i class="fa-solid fa-${icon}"></i> ${t(key)}</small>`;
}

function filterBar(links, filters) {
  const types = new Map(links.map((l) => [sheetLinkType(l), caption(l)]));
  const select = (name, label, all, rows) =>
    `<select data-filter="${name}" aria-label="${t(label)}" title="${t(label)}" class="${filters[name] ? "cr-active" : ""}">
      ${options([["", t(all)], ...rows], filters[name])}</select>`;
  const scopes = [
    ["personal", t("personalOnly")],
    ["public", t("publicOnly")],
    ["shared", t("sharedOnly")],
  ];
  return `<div class="cr-filters">
    ${select(
      "kind",
      "kind",
      "allKinds",
      [...types].sort((a, b) => compareRu(a[1], b[1])),
    )}
    ${select("visibility", "visibility", "anyVisibility", scopes)}
    <button type="button" data-rel="reset" title="${t("resetFilters")}" aria-label="${t("resetFilters")}" ${filters.kind || filters.visibility ? "" : "disabled"}>
      <i class="fa-solid fa-filter-circle-xmark"></i>
    </button>
  </div>`;
}

function fields(draft, targets) {
  const select = (name, label, list, value) =>
    `<label>${t(label)}<select data-field="${name}">${options(list, value)}</select></label>`;
  // Unnamed controls belong to the board, never to the actor's submit data.
  return `<div class="cr-fields">
    ${select("to", "to", targets, draft.to)}
    ${select("kind", "kind", choices(Object.keys(kinds)), draft.kind)}
    <label class="cr-label">${t("name")}<input type="text" data-field="label" maxlength="48" autocomplete="off" value="${e(draft.label)}"></label>
    ${select("direction", "direction", choices(["one", "both"]), draft.directed ? "one" : "both")}
    ${select("fact", "status", choices(facts), draft.fact)}
    <label class="cr-notes">${t("note")}<textarea data-field="note" rows="4" maxlength="2000" autocomplete="off">${e(draft.note)}</textarea></label>
  </div>
  <div class="cr-actions">${button("cancel", "xmark", "cancel")}${button("save", "check", "save", "cr-primary")}</div>`;
}

export function bindSheetRelations(actor, panel, state) {
  const root = panel.querySelector(".cp-relations");
  panel.querySelector(".cp-rel-label").replaceWith(t("links"));
  root.setAttribute("aria-label", t("links"));
  const gm = game.user.isGM;
  const id = actor.id;
  const filters = (state.filters ??= {});
  let map;
  function unmount() {
    map?.destroy();
    map = undefined;
  }
  function resetFilters() {
    delete filters.kind;
    delete filters.visibility;
  }
  let revision = 0,
    maps = [],
    timer,
    snapshot,
    stop,
    links = [],
    people,
    targets = [];
  const owns = () => canSpeakAs(game.actors.get(id), game.user);
  const person = (key) => people.get(key) ?? {};
  const other = (link) => person(link.to === id ? link.from : link.to);
  const editable = (link) =>
    link?.scope === "personal" &&
    link.from === id &&
    (!link.author || link.author === game.user.id) &&
    owns();
  const direction = (link) =>
    !link.directed ? "both" : link.to === id ? "incoming" : "outgoing";
  function arrow(link) {
    const key = direction(link);
    const icon = {
      both: "arrows-left-right",
      incoming: "arrow-left-long",
      outgoing: "arrow-right-long",
    }[key];
    return `<i class="fa-solid fa-${icon}" title="${t(key)}"></i>`;
  }
  const author = (link) =>
    game.users.get(link.author)?.name || t("unknownPlayer");
  const selected = () => links.find((link) => link.id === state.selected);
  const status = (msg) => {
    unmount();
    snapshot = undefined;
    links = [];
    targets = [];
    people = undefined;
    root.innerHTML = `<div class="cr-status" role="status"><i class="fa-solid fa-lock"></i>${e(msg)}${button("retry", "rotate", "retry")}</div>`;
  };

  function pair(link) {
    const target = other(link);
    return `<div class="cr-person">${portrait(actor)}<b>${e(actor.name)}</b></div>
      ${arrow(link)}
      <div class="cr-person">${portrait(target)}<b>${e(target.name)}</b></div>`;
  }

  function detail(link) {
    const audience =
      link.scope === "personal"
        ? gm
          ? e(author(link)) + " · " + t("privateBy")
          : t("privateAudience")
        : t(link.scope) + " · " + t("readOnly");
    return `<div class="cr-pair">${pair(link)}</div>
      <h3>${e(caption(link))}</h3>
      <div class="cr-meta">${t(direction(link))} · ${t(link.fact)} · ${audience}</div>
      ${link.note ? `<p class="cr-note">${e(link.note)}</p>` : ""}
      ${editable(link) ? `<div class="cr-actions">${button("del", "trash-can", "del")}${button("edit", "pen", "edit", "cr-primary")}</div>` : ""}`;
  }
  function summary(link) {
    const source = person(link.from),
      dest = person(link.to);
    return `<span class="cr-symbol rb-${kinds[link.kind]}">${kindIcon(link.kind)}</span><div><b>${e(caption(link))}</b> · ${t(link.scope === "personal" ? "personalTag" : link.scope)}
      <small>${e(source.name)} ${link.directed ? "→" : "↔"} ${e(dest.name)} · ${t(link.fact)}</small></div>
      ${editable(link) ? button("edit", "pen", "edit") : ""}
      ${button("mode", "list", "note")}`;
  }
  function mount(visible, link) {
    map = new RelationMap(
      root.querySelector(".rb-stage"),
      (state.layout ??= {}),
      {
        canLink: (key) => key === id && owns(),
        connect: (_from, to) => {
          if (state.busy || !owns() || !targets.length) return;
          if (state.gmId !== game.users.activeGM?.id) return refresh();
          if (to && !targets.some(([key]) => key === to)) return;
          newLink(to);
        },
        select: (ids, active) => {
          const next =
            visible.find((l) => l.id === active) ??
            visible.find(
              (l) =>
                ids.length === 1 &&
                ids[0] !== id &&
                (l.from === ids[0] || l.to === ids[0]),
            );
          if (!next) return;
          state.selected = next.id;
          root.querySelector("aside p").textContent = t(
            gm
              ? "byPlayer"
              : next.scope === "personal"
                ? "privateHint"
                : "sharedHint",
          );
          for (const row of root.querySelectorAll("[data-link-id]")) {
            const hit = row.dataset.linkId === next.id;
            row.setAttribute("aria-pressed", hit);
            if (hit) row.scrollIntoView({ block: "nearest" });
          }
          root.querySelector(".cr-summary").innerHTML = summary(next);
        },
      },
    );
    map.update(characterMap(id, people, visible), [id], link.id, id);
  }
  function newLink(to = targets[0][0]) {
    state.draft = {
      to,
      kind: "friend",
      directed: true,
      fact: "fact",
      label: "",
      note: "",
    };
    draw();
  }
  function draw() {
    unmount();
    const draft = state.draft;
    const visible = filterSheetRelations(links, filters);
    const link =
      visible.find((entry) => entry.id === state.selected) ?? visible[0];
    state.selected = link?.id;
    const rows = visible
      .map((entry) => {
        const target = other(entry);
        return `<button type="button" class="rb-${kinds[entry.kind]}" data-link-id="${e(entry.id)}" ${draft ? "disabled" : ""} aria-pressed="${draft ? draft.id === entry.id : entry === link}">
        ${portrait(target)}<span><b>${e(target.name)}</b><small class="cr-type">${kindIcon(entry.kind)} ${e(caption(entry))}${gm && entry.scope === "personal" ? " · " + e(author(entry)) : ""}</small>${scopeTag(entry.scope)}</span>
        ${arrow(entry)}
      </button>`;
      })
      .join("");
    const start = !gm && targets.length > 0;
    const empty = !draft && !link;
    const noMatches = empty && links.length > 0;
    const showMap = link && !draft && !state.list;
    const picker =
      maps.length > 1 ? mapSelector(maps, state.mapId, !!draft) : "";
    const count =
      filters.kind || filters.visibility
        ? `${visible.length}/${links.length}`
        : links.length;
    const personal = draft || link?.scope === "personal";
    const hint = gm ? "byPlayer" : personal ? "privateHint" : "sharedHint";
    root.classList.toggle("cr-intro", empty);
    root.innerHTML = `<header>
      <h2 aria-live="polite"><i class="fa-solid fa-people-arrows"></i> ${t("links")} <b>${count}</b></h2>
      ${empty ? picker : ""}
      ${draft ? `<span><i class="fa-solid fa-lock"></i> ${t("privateAudience")}</span>` : links.length ? filterBar(links, filters) : ""}
      ${!draft && link ? button("mode", showMap ? "list" : "share-nodes", showMap ? "list" : "map") : ""}
      <button type="button" data-rel="board" aria-label="${t("title")}" data-tooltip="${t("title")}"><i class="fa-solid fa-up-right-and-down-left-from-center"></i> <span>${t("title")}</span></button>
      ${button("retry", "rotate", "retry")}
    </header>
    <aside ${empty ? "hidden" : ""}>${empty ? "" : picker}${start && !empty && !draft ? button("new", "plus", "personal", "cr-primary") : ""}
      ${draft ? `<strong><i class="fa-solid fa-pen"></i> ${t(draft.id ? "edit" : "personal")}</strong>` : ""}
      <div class="cr-list">${rows}</div>
      <p>${t(hint)}</p>
    </aside>
    <div class="cr-main">${
      draft
        ? `<div class="cr-pair">${pair(draft)}</div>${fields(draft, targets)}`
        : showMap
          ? `<div class="rb-stage"></div><div class="cr-summary">${summary(link)}</div>`
          : link
            ? detail(link)
            : noMatches
              ? `<div class="cr-empty"><i class="fa-solid fa-filter"></i><b>${t("noMatches")}</b>
              ${button("reset", "filter-circle-xmark", "resetFilters", "cr-primary")}</div>`
              : `<div class="cr-empty">${portrait(actor)}<h3>${e(actor.name)}</h3>
       <b>${t(gm ? "nothing" : start ? "none" : "noContact")}</b>
       <p>${t(gm ? "byPlayer" : "privateHint")}</p>
       ${start ? button("new", "plus", "personal", "cr-primary") : ""}</div>`
    }</div>`;
    root
      .querySelector("[aria-pressed=true]")
      ?.scrollIntoView({ block: "nearest" });
    if (showMap) mount(visible, link);
    if (draft) update();
  }

  function update() {
    const d = state.draft;
    const custom = d.kind === "custom";
    root.querySelector(".cr-label").hidden = !custom;
    root.querySelector('[data-rel="save"]').disabled =
      !!state.busy || !d.to || (custom && !d.label.trim());
  }

  async function refresh(passive = false) {
    clearTimeout(timer);
    const token = ++revision;
    const gmId = gm ? game.user.id : game.users.activeGM?.id;
    if (gmId && state.gmId && gmId !== state.gmId) {
      delete state.mapId;
      delete state.layout;
      resetFilters();
      delete state.draft;
      delete state.selected;
    }
    if (gmId) state.gmId = gmId;
    let view;
    try {
      view = await getView(undefined, state.mapId);
    } catch (error) {
      if (token === revision) status(gm ? error.message : t("offline"));
      return;
    } finally {
      if (!gm && stop && token === revision) timer = setTimeout(poll, 5000);
    }
    if (!stop || token !== revision) return;
    if (!view) return status(t("offline"));
    if (!gm && !owns()) return status(t("permission"));
    const next = JSON.stringify(view);
    if (passive && (state.busy || next === snapshot)) return;
    if (
      passive &&
      state.draft &&
      state.mapId === view.mapId &&
      personalChoices(view, game.actors, game.user).targets.some(
        ([key]) => key === state.draft.to,
      )
    )
      return;
    snapshot = next;
    if (state.mapId !== view.mapId) {
      delete state.layout;
      delete state.selected;
      delete state.draft;
      resetFilters();
    }
    state.mapId = view.mapId;
    maps = view.maps ?? [];
    if (!state.mapId) return status(t("noMaps"));
    links = sheetRelations(view, id);
    people = new Map(view.nodes.map((node) => [node.id, node]));
    if (!gm) {
      targets = personalChoices(view, game.actors, game.user)
        .targets.filter(([key]) => key !== id)
        .sort((a, b) => compareRu(a[1], b[1]));
      for (const [key, name] of targets) {
        if (people.has(key)) continue;
        const contact = game.actors.get(key);
        people.set(key, {
          name,
          img: contact?.testUserPermission(game.user, "LIMITED")
            ? contact.img
            : undefined,
        });
      }
    }
    if (!links.length) resetFilters();
    else if (
      filters.kind &&
      !links.some((l) => sheetLinkType(l) === filters.kind)
    )
      delete filters.kind;
    const draft = state.draft;
    if (
      draft &&
      ((draft.id && !links.some((l) => l.id === draft.id && editable(l))) ||
        !targets.some(([key]) => key === draft.to))
    ) {
      delete state.draft;
      ui.notifications.warn(t("permission"));
    }
    draw();
  }

  function poll() {
    if (!stop) return;
    if (state.busy) timer = setTimeout(poll, 5000);
    else refresh(true);
  }

  root.onchange = (event) => {
    if (event.target.matches(".rb-maps")) {
      event.stopPropagation();
      if (state.draft || state.busy) return;
      state.mapId = event.target.value;
      delete state.selected;
      delete state.layout;
      resetFilters();
      unmount();
      root.replaceChildren();
      return refresh();
    }
    const key = event.target.dataset.filter;
    if (key !== "kind" && key !== "visibility") return;
    event.stopPropagation();
    filters[key] = event.target.value;
    draw();
    root
      .querySelector(`[data-filter="${key}"]`)
      ?.focus({ preventScroll: true });
  };
  root.oninput = (event) => {
    const field = event.target.dataset.field;
    if (!field || !state.draft) return;
    const value = event.target.value;
    if (field === "direction") state.draft.directed = value === "one";
    else state.draft[field] = value;
    if (field === "direction" || field === "to")
      root.querySelector(".cr-pair").innerHTML = pair(state.draft);
    update();
  };
  root.onkeydown = (event) => {
    if (event.key === "Enter" && event.target.matches("input"))
      event.preventDefault();
  };
  root.onclick = async (event) => {
    const b = event.target.closest("button");
    if (!b || state.busy) return;
    const action = b.dataset.rel;
    try {
      if (action === "board")
        return await (await import("./view.js")).openBoard(id, state.mapId);
      if (action === "retry") return await refresh();
      if (action === "mode") {
        state.list = !state.list;
        return draw();
      }
      if (action === "reset") {
        resetFilters();
        draw();
        root
          .querySelector('[data-filter="kind"]')
          ?.focus({ preventScroll: true });
        return;
      }
      if (b.dataset.linkId || action === "cancel") {
        if (b.dataset.linkId) state.selected = b.dataset.linkId;
        delete state.draft;
        return draw();
      }
      if (gm || !owns()) return;
      if (state.gmId !== game.users.activeGM?.id) return await refresh();
      const link = selected();
      if ((action === "edit" || action === "del") && !editable(link)) return;
      if (action === "new" && targets.length) return newLink();
      if (action === "edit") {
        state.draft = { ...link };
        draw();
        return;
      }
      if (action !== "del" && action !== "save") return;
      if (action === "del" && !(await confirmAction("del", t("confirm"))))
        return;
      const d = state.draft;
      if (
        action === "save" &&
        (!d || (d.id && !links.some((l) => l.id === d.id && editable(l))))
      )
        return;
      const request =
        action === "del"
          ? { action: "delete", id: link.id }
          : {
              action: d.id ? "edit" : "create",
              id: d.id,
              from: id,
              to: d.to,
              kind: d.kind,
              directed: d.directed,
              fact: d.fact,
              label: d.kind === "custom" ? d.label.trim() : "",
              note: d.note.trim(),
            };
      state.busy = true;
      root.inert = true;
      const result = await writePersonal({ ...request, mapId: state.mapId });
      // Keep the saved link in view without clearing compatible filters.
      if (action === "save") {
        if (filters.kind !== sheetLinkType(request)) delete filters.kind;
        if (filters.visibility !== "personal") delete filters.visibility;
      }
      state.selected = result.id;
      delete state.draft;
    } catch (error) {
      ui.notifications.error(e(error.message));
    } finally {
      if (state.busy) {
        state.busy = false;
        try {
          await state.refresh?.();
        } finally {
          root.inert = false;
        }
      }
    }
  };

  return (active) => {
    if (!active) {
      if (!stop) return;
      revision++;
      unmount();
      clearTimeout(timer);
      snapshot = undefined;
      stop?.();
      stop = undefined;
      if (state.refresh === refresh) delete state.refresh;
      links = [];
      targets = [];
      people = undefined;
      root.replaceChildren();
      return;
    }
    if (stop) return;
    state.refresh = refresh;
    stop = onRelationsChange(() => {
      if (!state.busy) refresh();
    });
    root.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i>';
    refresh();
  };
}
