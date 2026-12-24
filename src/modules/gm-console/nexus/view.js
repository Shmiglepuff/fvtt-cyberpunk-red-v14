import { SYSTEM_ID as ID, setting } from "../core/util.js";
import { callAppAction } from "../core/app-registry.js";
import SystemAdapter from "../system-adapter.js";
import {
  t,
  route,
  art,
  title,
  image,
  record,
  writeRecord,
  agents,
  showError,
} from "./store.js";
import { travel } from "./travel.js";
import { arrange, permitted } from "./routing.js";
import {
  gallery,
  filterGallery,
  face,
  selectedTokens,
  makeScene,
} from "./gallery.js";
import {
  btn,
  icon,
  e,
  select,
  ask,
  confirm,
  editRoute,
  editPreset,
  editCrew,
  notes,
  wave,
  alertLevels,
  weatherOptions,
  signals,
} from "./forms.js";
import {
  themes,
  lineups,
  applyLook,
  applyWorld,
  livePresets,
  runCue,
  resetCue,
  currentScene,
} from "./director.js";

function summary(c) {
  const name = (list, k) => list.find(([id]) => String(k) === String(id))?.[1];
  const api = agents();
  const contact = (id) => api?.getContacts().find((v) => v.id === id)?.name;
  const chat = api?.getWorldState()?.chats?.find((v) => v.id === c.chat);
  return [
    [
      "weather",
      [
        name(weatherOptions(), c.weather),
        c.red ? t("red") : "",
        c.dark !== "" && c.dark != null ? t("shade") + " " + c.dark + "%" : "",
      ]
        .filter(Boolean)
        .join(" · "),
    ],
    [
      "music",
      [name(themes(), c.music), name(signals(), c.sound)]
        .filter(Boolean)
        .join(" / "),
    ],
    [
      "radar",
      c.alert !== "" && c.alert != null
        ? "NCPD · " + name(alertLevels(), c.alert)
        : "",
    ],
    [
      "guard",
      c.team
        ? (name(lineups(), c.team) || t("missing")) +
          (c.team.startsWith("wave.") ? "" : " × " + c.number)
        : "",
    ],
    [
      "phone",
      c.message ? (chat?.title || t("chooseChat")) + " — " + c.message : "",
    ],
    ["news", c.headline ? "N54 · " + c.headline + " — " + c.text : ""],
    ["phone", c.caller ? contact(c.caller) + " → " + contact(c.target) : ""],
  ]
    .filter(([, v]) => v)
    .map(
      ([k, v]) =>
        '<div class="nx-line">' + icon(k) + "<span>" + e(v) + "</span></div>",
    )
    .join("");
}

function team() {
  const party = SystemAdapter.getPartyActors();
  return (
    '<div class="nx-people">' +
    (party
      .map((a) => {
        const { bars, facts, pills } = SystemAdapter.getHeroSummary(a);
        const elements = bars
          .slice(0, 2)
          .map(
            (b) =>
              `<span>${e(b.label)} <b>${e(b.value)}/${e(b.max)}</b></span>`,
          )
          .join(" ");
        const info = [
          ...facts.slice(0, 2).map((f) => f.label + " " + f.value),
          ...pills.map((p) => p.text ?? p.label),
        ].join(" · ");
        return `<button type="button" class="nx-person" data-nx="sheet" data-id="${a.id}">${face(a)}<span><strong>${e(a.name)}</strong><small>${elements}</small><small>${e(info)}</small></span></button>`;
      })
      .join("") || "<p>" + e(t("noCrew")) + "</p>") +
    "</div>"
  );
}

function consoleView(state) {
  const s = canvas?.scene;
  if (!s) return "<p>" + e(t("none")) + "</p>";
  const c = record(s);
  const cues = livePresets(s);
  const selected = cues.find((c) => c.id === state.cue) ?? cues[0];
  state.cue = selected.id;
  const level = Math.clamp(
    Number(s.getFlag(ID, "chaseStealth")?.alert) || 0,
    0,
    5,
  );
  const name = weatherOptions().find(
    ([key]) => key === setting("nightCityWeather", "clear"),
  )?.[1];
  const lineup = cues
    .map(
      (v) =>
        `<button type="button" class="nx-script" aria-pressed="${v === selected}" data-nx="chooseCue" data-id="${e(v.id)}">${icon(v.id === "ambush" ? "guard" : "play")}<span>${e(v.name)}</span></button>`,
    )
    .join("");
  return `<div class="nx-console">
  <aside class="nx-scroll nx-stack"><h3>${e(t("crew"))}</h3>
   ${btn("crew", "compose", "team")} ${team()}
   <div class="nx-pair">${btn("check", "check", "dice")}${btn("loot", "loot", "loot")}</div>
   ${btn("desk", "desk", "activity")}
   <h3>${e(t("secrets"))}</h3>
   <div class="nx-note">${e(c.notes ?? s.getFlag(ID, "sceneNotes") ?? t("private"))}</div>${btn("notes", "notes", "edit")}
  </aside>
  <section class="nx-scroll nx-stack nx-center">
    <div class="nx-hero"><img alt="" src="${image(art(s))}"><div><small>${e(SystemAdapter.getDateLabel())} · ${e(name)}</small><h2>${e(title(s))}</h2></div></div>
    <div class="nx-head"><h3>${e(t("scripts"))}</h3>${btn("createCue", "new", "plus")}</div>
    <div class="nx-scripts">${lineup}</div>
    <div class="nx-scenario"><h2>${e(selected.name)}</h2>${summary(selected)}
    <div class="nx-pair">${btn("editCue", selected.id === "ambush" ? "copy" : "change", "edit")}${selected.id === "ambush" ? "" : btn("deleteCue", "delete", "delete")}</div>
    </div>
    ${c.running ? btn("stop", "stop", "stop", "nx-warn") + "<small>" + e(c.running.name) + " · " + e(t("stopHint")) + "</small>" : btn("start", "run", "play", "nx-primary")}
  </section>
  <aside class="nx-scroll nx-stack">
   <h3>${e(t("ambience"))}</h3><div class="nx-threat">NCPD <strong>${"★".repeat(level)}</strong>${"☆".repeat(5)}<b>${e(t("threat" + level))}</b></div>
   ${btn("tune", "tune", "weather")}${btn("audio", "audio", "music")}
   <h3>${e(t("reinforcements"))}</h3>
   ${btn("wave", "spawn", "guard")}${btn("builder", "builder", "team")}
   <h3>${e(t("comms"))}</h3>
   ${btn("net", "net", "phone", "", agents() ? "" : "disabled")}${btn("darknet", "darknet", "news", "", agents() ? "" : "disabled")}
   <small>${e(t(agents() ? "address" : "offline"))}</small>
  </aside></div>`;
}

async function tune(s) {
  const hours = Array.from({ length: 24 }, (_, i) => [
    i,
    String(i).padStart(2, "0") + ":00",
  ]);
  const f = await ask(
    "tune",
    select("hour", hours) +
      select("weather", weatherOptions()) +
      select(
        "dark",
        Array.from({ length: 11 }, (_, i) => [i * 10, i * 10 + "%"]),
      ) +
      select("alert", alertLevels()) +
      select("music", themes()) +
      '<small class="nx-whole">' +
      e(t("timeHint")) +
      "</small>",
    "apply",
    540,
    true,
  );
  if (f) await applyWorld(s, Object.fromEntries(f));
}

async function moveParty(s, dest) {
  let party = SystemAdapter.getPartyActors();
  if (!party.length) {
    await editCrew();
    party = SystemAdapter.getPartyActors();
  }
  if (!party.length) return;
  const existing = new Set(dest.tokens.map((tok) => tok.actorId));
  const moving = [],
    create = [];
  for (const a of party) {
    if (existing.has(a.id)) continue;
    const tok = s.tokens.find((tok) => tok.actorId === a.id);
    if (tok) moving.push(tok);
    else create.push(a);
  }
  if (
    !(await confirm(
      "transfer",
      title(dest) +
        " · " +
        t("moveCount") +
        " " +
        moving.length +
        " · " +
        t("deploy") +
        " " +
        create.length +
        " · " +
        t("activate"),
    ))
  )
    return;
  currentScene(s);
  const docs = await Promise.all(
    create.map((a) => a.getTokenDocument({}, { parent: dest })),
  );
  const batch = arrange(
    dest,
    route(dest).entry,
    docs.map((d) => d.toObject()),
  );
  if (!batch) throw Error(t("full"));
  const made = batch.length
    ? await dest.createEmbeddedDocuments("Token", batch)
    : [];
  if (moving.length) {
    let ok = false;
    try {
      ok = Boolean((await travel(s, dest, moving, true))?.count);
    } finally {
      if (!ok && made.length)
        await dest.deleteEmbeddedDocuments(
          "Token",
          made.map((tok) => tok.id),
        );
    }
    if (!ok) return;
  } else await dest.activate({ pullUsers: true });
  if (route(dest).auto) await applyLook(dest, route(dest).profile);
}

async function action(state, button, app) {
  const { nx: k, id } = button.dataset;
  const s = canvas?.scene;
  const dest = game.scenes.get(state.id);
  if (
    ["edit", "removeEntry", "setEntry", "activate", "all"].includes(k) &&
    !dest
  )
    return;
  if (k === "district") {
    state.district = id;
    state.q = "";
    return;
  }
  if (k === "list") {
    state.list = !state.list;
    return;
  }
  if (k === "pick") {
    state.id = id;
    return;
  }
  if (k === "map" || (k === "director" && game.user.isGM)) {
    state.mode = k;
    return;
  }
  if (k === "peek" || k === "view" || k === "move") {
    if (!permitted(game.user, dest, route(dest))) return;
    if (k === "peek")
      return ask(
        "peek",
        '<img class="nx-whole nx-preview" alt="" src="' +
          image(art(dest)) +
          '"><h3 class="nx-whole">' +
          e(title(dest)) +
          "</h3>",
        "close",
        810,
      );
    if (k === "view") return dest.view();
    const selected = selectedTokens();
    if (
      selected.length &&
      (await confirm(
        "move",
        selected.map((t) => t.name).join(", ") + " → " + title(dest),
      ))
    )
      return travel(s, dest, selected);
    return;
  }
  if (!game.user.isGM) return;
  if (k === "new") {
    const created = await makeScene(id);
    if (created) {
      state.id = created.id;
      state.q = "";
      state.district = "all";
    }
    return;
  }
  if (k === "activate") {
    if (
      !(await confirm(
        "activate",
        title(dest) + (route(dest).auto ? " · " + t("auto") : ""),
      ))
    )
      return;
    await dest.activate({ pullUsers: true });
    if (route(dest).auto) await applyLook(dest, route(dest).profile);
    return;
  }
  if (k === "all") return moveParty(s, dest);
  if (k === "edit") return editRoute(dest);
  if (k === "setEntry") {
    const token = selectedTokens()[0];
    if (token && dest === s)
      return dest.setFlag(ID, "nightNexus.entry", {
        x: token.x,
        y: token.y,
        elevation: token.elevation,
        level: token.level?.id ?? token._source.level,
      });
    return;
  }
  if (k === "removeEntry") return dest.unsetFlag(ID, "nightNexus.entry");
  if (k === "crew") {
    await editCrew();
    if (app.element.classList.contains("cpr-gmc-screen"))
      await app.render({ parts: ["head", "party"] });
    return;
  }
  if (k === "sheet") return game.actors.get(id)?.sheet.render({ force: true });
  if (k === "desk") return game.cpr.gmConsole.openGmScreen("desk");
  if (k === "check") return callAppAction("openQuickCheckPrompt");
  if (k === "loot") return callAppAction("openShareLootDialog");
  if (k === "audio") return callAppAction("openSoundboard");
  if (k === "builder") return callAppAction("openEncounterBuilder");
  if (k === "wave") return wave(s);
  if (k === "net") return agents()?.openNetwatch();
  if (k === "darknet") return agents()?.openDarknet();
  if (k === "notes") return notes(s);
  if (k === "tune") return tune(s);
  if (k === "chooseCue") {
    state.cue = id;
    return;
  }
  const cfg = livePresets(s).find((c) => c.id === state.cue);
  if (k === "createCue" || k === "editCue") {
    const result = await editPreset(s, k === "editCue" ? cfg : undefined);
    if (result) state.cue = result.id;
    return;
  }
  if (
    k === "deleteCue" &&
    cfg &&
    cfg.id !== "ambush" &&
    (await confirm("delete", cfg.name))
  )
    return writeRecord(s, {
      presets: record(s).presets.filter((c) => c.id !== cfg.id),
    });
  if (
    k === "start" &&
    cfg &&
    (await ask(
      "run",
      '<div class="nx-whole"><h3>' +
        e(title(s) + " / " + cfg.name) +
        "</h3>" +
        summary(cfg) +
        "<p>" +
        e(t("runHint")) +
        "</p></div>",
      "run",
      520,
      true,
    ))
  )
    return runCue(s, cfg);
  if (k === "stop" && (await confirm("stop", t("stopHint"))))
    return resetCue(s);
}

const states = new WeakMap(),
  roots = new WeakMap();
let watching = false;
function watch() {
  if (watching) return;
  watching = true;
  let timer;
  const refresh = () => {
    clearTimeout(timer);
    timer = setTimeout(
      () =>
        document
          .querySelectorAll(".nx-root")
          .forEach((root) => roots.get(root)?.()),
      120,
    );
  };
  for (const name of [
    "controlToken",
    "canvasReady",
    "createToken",
    "deleteToken",
    "updateToken",
    "createScene",
    "deleteScene",
    "updateScene",
    "updateActor",
    "updateItem",
    "updateActiveEffect",
    "updateWorldTime",
    "updateUser",
    "updateSetting",
    "clientSettingChanged",
  ])
    Hooks.on(name, refresh);
}

export function mount(root, mode, app, standalone = false) {
  if (!root) return;
  watch();
  const state = states.get(app) ?? { district: "all", q: "", list: false };
  states.set(app, state);
  state.mode = mode === "director" && game.user.isGM ? "director" : "map";
  const draw = () => {
    if (!root.isConnected || state.busy) return;
    const search = root.querySelector("[data-find]");
    const pos =
      search && document.activeElement === search
        ? search.selectionStart
        : null;
    const scroll = Array.from(
      root.querySelectorAll(".nx-scroll"),
      (el) => el.scrollTop,
    );
    const closed = Array.from(
      root.querySelectorAll("details:not([open])"),
      (el) => el.querySelector("summary").textContent,
    );
    const head = standalone
      ? `<div class="nx-bar">${btn("map", "title", "map", state.mode === "map" ? "nx-on" : "")}${game.user.isGM ? btn("director", "director", "play", state.mode === "director" ? "nx-on" : "") : ""}<b>${e(title(canvas?.scene))}</b></div>`
      : "";
    root.innerHTML =
      head + (state.mode === "map" ? gallery(state) : consoleView(state));
    if (state.mode === "map") filterGallery(root, state.q);
    root.querySelectorAll("details").forEach((el) => {
      if (closed.includes(el.querySelector("summary").textContent))
        el.open = false;
    });
    root.querySelectorAll(".nx-scroll").forEach((el, i) => {
      el.scrollTop = scroll[i] ?? 0;
    });
    if (pos != null) {
      const input = root.querySelector("[data-find]");
      input?.focus();
      input?.setSelectionRange(pos, pos);
    }
  };
  roots.set(root, draw);
  root.oninput = (ev) => {
    if (ev.target.matches("[data-find]")) {
      state.q = ev.target.value;
      filterGallery(root, state.q);
    }
  };
  root.onclick = async (ev) => {
    const b = ev.target.closest("[data-nx]");
    if (!b || b.disabled || state.busy) return;
    state.busy = true;
    try {
      await action(state, b, app);
    } catch (err) {
      showError(err);
    } finally {
      state.busy = false;
      roots.get(app.element?.querySelector(".nx-root"))?.();
    }
  };
  draw();
}

class NightNexus extends foundry.applications.api.ApplicationV2 {
  static DEFAULT_OPTIONS = {
    id: "cpr-night-nexus",
    classes: ["cpr", "nx-window"],
    window: {
      title: "CPR.nexus.title",
      icon: "fa-solid fa-route",
      resizable: true,
    },
    position: { width: 1100, height: 698 },
  };
  mode = "map";
  async _renderHTML() {
    return this.mode;
  }
  _replaceHTML(mode, content) {
    this.mode = mode;
    content.innerHTML = '<div class="nx-root"></div>';
  }
  _onRender() {
    mount(this.element.querySelector(".nx-root"), this.mode, this, true);
  }
}
export async function openWindow(mode) {
  const app =
    foundry.applications.instances.get("cpr-night-nexus") ?? new NightNexus();
  app.mode = mode;
  await app.render({ force: true });
  app.bringToFront();
  return app;
}
