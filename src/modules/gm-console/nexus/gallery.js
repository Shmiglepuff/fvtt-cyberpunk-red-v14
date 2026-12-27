import { feature } from "../../night-city/registry.js";
import { SYSTEM_ID as ID, compareRu } from "../core/util.js";
import { t, route, art, title, image } from "./store.js";
import { e, btn, icon, ask, field, select } from "./forms.js";
import { districts, permitted, accepts, routes } from "./routing.js";
import { portrait } from "../../hooks/hotbar/pilot.js";

export function face(a, token) {
  const pic = portrait(a, token);
  return pic.src
    ? `<img class="nx-face" src="${image(pic.src)}" alt="">`
    : `<span class="nx-face"><i style="background-position:${(pic.tile % 5) * 25}% ${pic.tile >= 5 ? 100 : 0}%"></i></span>`;
}

function roster(s) {
  const people = [];
  for (const tok of s.tokens) {
    if (tok.hidden && !game.user.isGM) continue;
    const actor = tok.actor;
    if (!actor || (!actor.hasPlayerOwner && !actor.isOwner)) continue;
    if (!game.user.isGM && !actor.testUserPermission(game.user, "LIMITED"))
      continue;
    people.push(`<span title="${e(tok.name)}">${face(actor, tok)}</span>`);
  }
  return people.length
    ? `<div class="nx-faces">${people.slice(0, 5).join("")}${people.length > 5 ? "+" + (people.length - 5) : ""}</div>`
    : "";
}

const starters = [
  ["afterlife", "watson", "posts/post-afterlife.webp"],
  ["market", "dogtown", "posts/post-dogtown-market.webp"],
  ["cordon", "santo-domingo", "posts/post-ncpd-raid.webp"],
];
export function catalog() {
  return starters.map(([id, district, file]) => ({
    id,
    district,
    art: feature("cpr-agent-net")?.active
      ? "systems/cyberpunk-red-core/night-city/cpr-agent-net/assets/" + file
      : "systems/" + ID + "/images/wizard/nc-map.jpg",
  }));
}
export async function makeScene(id) {
  const kit = catalog().find((k) => k.id === id);
  if (!game.user.isGM || !kit) return;
  const data = await ask(
    "create",
    field("name", t(id), "text", 'required maxlength="95"') +
      select(
        "district",
        districts.map((k) => [k, t(k)]),
        kit.district,
        false,
      ) +
      '<p class="nx-whole">' +
      e(t("newSceneHint")) +
      "</p>",
    "create",
  );
  if (!data) return;
  const level = "defaultLevel0000";
  return Scene.create(
    {
      name: data.get("name"),
      active: false,
      navigation: false,
      width: 2400,
      height: 1350,
      initialLevel: level,
      levels: [
        {
          _id: level,
          name: t("street"),
          elevation: { bottom: 0, top: 20, base: 0 },
          background: { src: kit.art },
        },
      ],
      flags: {
        [ID]: {
          nightNexus: {
            districts: [data.get("district")],
            art: kit.art,
            open: false,
          },
        },
      },
    },
    { renderSheet: false },
  );
}
export function selectedTokens() {
  return (canvas?.tokens?.controlled ?? [])
    .map((t) => t.document)
    .filter((t) => accepts(game.user, t));
}

export function visible() {
  return game.scenes
    .filter((s) => permitted(game.user, s, route(s)))
    .sort(
      (a, b) =>
        Number(!!route(b).pin) - Number(!!route(a).pin) ||
        compareRu(title(a), title(b)),
    );
}

export function gallery(state) {
  const gm = game.user.isGM;
  const all = visible();
  const inDistrict = all.filter(
    (s) =>
      state.district === "all" ||
      (state.district === "pin"
        ? route(s).pin
        : routes(route(s)).includes(state.district)),
  );
  const chosen =
    inDistrict.find((s) => s.id === state.id) ??
    inDistrict.find((s) => s.isView) ??
    inDistrict[0];
  state.id = chosen?.id;
  const picked = selectedTokens();
  const group = (id, rows) =>
    `<button type="button" class="nx-district" data-nx="district" data-id="${id}" aria-pressed="${state.district === id}">${icon(id === "pin" ? "pin" : "point")}<span>${e(t(id))}</span><b>${rows.length}</b></button>`;
  let rail =
    group("all", all) +
    group(
      "pin",
      all.filter((s) => route(s).pin),
    );
  for (const k of [...districts, "other"]) {
    const rows = all.filter((s) => routes(route(s)).includes(k));
    if (rows.length || gm) rail += group(k, rows);
  }
  const grouped = new Map();
  for (const s of all) {
    const c = route(s);
    if (
      state.district === "pin"
        ? !c.pin
        : state.district !== "all" && !routes(c).includes(state.district)
    )
      continue;
    const label =
      routes(c)
        .filter(
          (k) =>
            state.district === "all" ||
            state.district === "pin" ||
            state.district === k,
        )
        .map(t)
        .join(" / ") + (c.sub ? " · " + c.sub : "");
    const section = ["all", "pin"].includes(state.district)
      ? t(state.district)
      : label;
    if (!grouped.has(section)) grouped.set(section, []);
    const tags = [
      s.active ? t("active") : "",
      s.isView ? t("here") : "",
      c.entry ? t("entry") : "",
    ].filter(Boolean);
    const others = game.users
      .filter((u) => u.active && !u.isGM && u.viewedScene === s.id)
      .map((u) => u.name);
    grouped.get(section)
      .push(`<button type="button" title="${e(title(s) + " · " + label)}" class="nx-card" data-nx="pick" data-id="${s.id}" data-key="${e((title(s) + " " + label).toLowerCase())}" aria-pressed="${s.id === state.id}">
     <img src="${image(art(s))}" alt="" loading="lazy">
     <span class="nx-tag">${icon(c.open ? "unlock" : "lock")}${e(tags.join(" · ") || t(c.open ? "opened" : "closed"))}</span>
     ${roster(s)}
     <span class="nx-caption"><strong>${e(title(s))}</strong><small>${e(others.join(", ") || label)}</small></span></button>`);
  }
  const cards = Array.from(
    grouped,
    ([name, list]) =>
      `<details class="nx-group" open><summary>${e(name)} <b>${list.length}</b></summary><div class="nx-grid">${list.join("")}</div></details>`,
  ).join("");
  const choices = gm
    ? catalog()
        .filter((k) => ["all", k.district].includes(state.district))
        .map(
          (k) =>
            `<button type="button" data-id="${k.id}" data-nx="new" class="nx-kit"><img src="${image(k.art)}" alt=""><span>${icon("plus")}${e(t(k.id))}</span><small>${e(t(k.district))}</small></button>`,
        )
        .join("")
    : "";
  const cfg = route(chosen);
  const same = chosen?.id === canvas.scene?.id;
  const blocked = !picked.length || same ? "disabled" : "";
  const dest = chosen
    ? `<img class="nx-banner" alt="" src="${image(art(chosen))}"><div class="nx-pad">
  <small>${e(routes(cfg).map(t).join(" · "))}</small><h2>${e(title(chosen))}</h2>
  <div class="nx-caption-row">${icon(cfg.open ? "unlock" : "lock")}${e(t(cfg.open ? "opened" : "closed"))}</div>
  <div class="nx-caption-row">${icon("point")}${e(cfg.entry ? t("entry") + " · " + cfg.entry.x + " / " + cfg.entry.y : t("center"))}</div>
  ${cfg.auto ? `<div class="nx-caption-row">${icon("weather")}${e(t("auto"))}</div>` : ""}
  <div class="nx-pair">${btn("peek", "peek", "eye")}${btn("view", "view", "map", "", same ? "disabled" : "")}</div>
  ${btn("move", "move", "route", "nx-primary", blocked)}
  ${gm ? btn("activate", "activate", "team", "", same && chosen.active ? "disabled" : "") + btn("all", "transfer", "route", "", same ? "disabled" : "") : ""}
  ${gm ? `<hr>${btn("edit", "edit", "edit")}<div class="nx-pair">${btn("setEntry", "setEntry", "point", "", same && picked.length === 1 ? "" : "disabled")}${btn("removeEntry", "reset", "reset", "", cfg.entry ? "" : "disabled")}</div><small>${e(t("entryHint"))}</small>` : ""}
 </div>`
    : "";
  return `<div class="nx-gallery"><aside class="nx-rail nx-scroll"><h3>${e(t("districts"))}</h3>${rail}</aside>
 <section class="nx-mid"><div class="nx-search">${icon("search")}<input type="search" data-find value="${e(state.q)}" placeholder="${e(t("search"))}">${btn("list", state.list ? "grid" : "list", state.list ? "tiles" : "list")}</div>
 <div class="nx-scroll nx-cards ${state.list ? "is-list" : ""}">${cards}
 <p class="nx-nohits" hidden>${e(t("nohits"))}</p>
 ${choices ? `<div class="nx-starters"><h3>${e(t("createFrom"))}</h3><div class="nx-grid">${choices}</div></div>` : ""}
 </div><div class="nx-choice">${icon("team")}<b>${e(t("selected"))} · ${picked.length}</b><span>${e(picked.map((t) => t.name).join(", ") || t("chooseTokens"))}</span></div></section>
 <aside class="nx-info nx-scroll">${dest || `<p>${e(t("noAccess"))}</p>`}</aside></div>`;
}

export function filterGallery(root, q) {
  const key = q.trim().toLowerCase();
  let count = 0;
  for (const el of root.querySelectorAll(".nx-card,.nx-kit")) {
    el.hidden = !(el.dataset.key || el.textContent.toLowerCase()).includes(key);
    if (!el.hidden) count++;
  }
  for (const el of root.querySelectorAll(".nx-group,.nx-starters")) {
    el.hidden = !el.querySelector(
      ".nx-card:not([hidden]),.nx-kit:not([hidden])",
    );
    if (key && el.localName === "details") el.open = true;
  }
  const status = root.querySelector(".nx-nohits");
  if (status) status.hidden = count > 0;
}
