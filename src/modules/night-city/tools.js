import { openSix } from "../automation/main.js";
import { openBook } from "../kr45/main.js";
import { openNexus } from "../gm-console/nexus/index.js";
import { openRelations } from "../gm-console/relations/index.js";
import { corgoAvailable } from "../apps/browser/pack-visibility.js";
import { ownedActors, actorLabel } from "./owners.js";
import style from "./tools-style.js";

import { Localize } from "../utils/system/i18n-text-utils.js";
const t = (key) => Localize("CPR.cityTools." + key);
const id = "cpr-city-tools";
const esc = (s) => foundry.utils.escapeHTML(String(s ?? ""));
const icon = "fa-solid fa-grip";

const activeToken = () => globalThis.canvas?.tokens?.controlled?.[0]?.actor;
function shortcut(name) {
  const key =
    name && game.keybindings.bindings.get(game.system.id + "." + name)?.[0];
  return key
    ? [...(key.modifiers ?? []), key.key.replace(/^Key/, "")].join("+")
    : "";
}
function groups() {
  const nc = game.cpr.nightCity;
  const persona = nc.phone?.getActivePersona?.();
  return [
    [
      t("character"),
      [
        {
          id: "actions",
          icon: "bolt",
          label: t("actions"),
          detail: t("actionsHint"),
          key: "sixOpen",
          owner: true,
          run: (a) => openSix(a, 0),
        },
        {
          id: "corgo",
          icon: "box-open",
          label: t("corgo"),
          detail: corgoAvailable() ? t("corgoHint") : t("disabledRules"),
          owner: true,
          run: (a) => openSix(a, 5),
        },
        {
          id: "chrome",
          icon: "microchip",
          label: t("chrome"),
          detail: t("chromeHint"),
          owner: true,
          run: nc.chrome?.panel,
        },
        {
          id: "book",
          icon: "book-open",
          label: t("book"),
          detail: t("bookHint"),
          key: "krOpen",
          run: (a) => openBook(a),
        },
      ],
    ],
    [
      t("nightCity"),
      [
        {
          id: "phone",
          icon: "mobile-screen-button",
          label: t("phone"),
          detail: persona ? t("identity") + persona.name : t("phoneHint"),
          key: "toggleAgentPhone",
          run: nc.phone?.open && (() => nc.phone.open()),
        },
        {
          id: "city",
          icon: "cube",
          label: t("city"),
          detail: t("cityHint"),
          key: "toggleNightCityMap",
          run: nc.city?.open && (() => nc.city.open()),
        },
        {
          id: "relations",
          icon: "diagram-project",
          label: t("relations"),
          detail: t("relationsHint"),
          key: "relationshipBoard",
          run: () => openRelations(),
        },
        {
          id: "nexus",
          icon: "route",
          label: t("nexus"),
          detail: t("nexusHint"),
          key: "nightNexus",
          run: () => openNexus(),
        },
      ],
    ],
    ...(game.user.isGM
      ? [
          [
            t("gm"),
            [
              {
                id: "forge",
                icon: "hammer",
                label: t("forge"),
                detail: t("forgeHint"),
                key: "toggleNpcForge",
                gm: true,
                run: nc.forge?.open && (() => nc.forge.open()),
              },
              {
                id: "volt",
                icon: "layer-group",
                label: t("volt"),
                detail: t("voltHint"),
                key: "openVoltMaps",
                gm: true,
                run: nc.volt?.open && (() => nc.volt.open()),
              },
            ],
          ],
        ]
      : []),
  ];
}

class CityTools extends foundry.applications.api.ApplicationV2 {
  static DEFAULT_OPTIONS = {
    id,
    classes: ["cpr"],
    position: { width: 640, height: "auto" },
    window: { title: "CPR.cityTools.title", icon },
  };
  async _renderHTML() {
    return this.options.window.title;
  }
  _replaceHTML(_, content) {
    const list = ownedActors(this.seed);
    const selected = [
      this.seed,
      activeToken(),
      game.user.character,
      list.find((a) => a.type === "character"),
      list[0],
    ]
      .map((a) => list.find((other) => other.uuid === a?.uuid))
      .find(Boolean);
    this.seed = selected;
    const buttons = new Map();
    const renderButton = (tool) => {
      buttons.set(tool.id, tool);
      const key = shortcut(tool.key);
      const disabled = !tool.run || (tool.owner && !selected);
      const detail = !tool.run
        ? t("missing")
        : disabled
          ? t("needOwner")
          : tool.detail;
      return `<button type="button" data-tool="${tool.id}" ${disabled ? "disabled" : ""}>
       <i aria-hidden="true" class="fa-solid fa-${tool.icon}"></i>
       <span><b>${esc(tool.label)}</b><small>${esc(detail)}</small></span>
       ${key ? `<kbd>${esc(key)}</kbd>` : ""}
     </button>`;
    };
    const rows = groups()
      .map(
        ([name, tools]) =>
          `<section aria-label="${esc(name)}"><h3>${esc(name)}</h3><div>${tools.map(renderButton).join("")}</div></section>`,
      )
      .join("");
    content.innerHTML = `<style>${style}</style><div class="nc-tools">
     <header><img alt=""><label>${esc(t("selected"))}<select aria-label="${esc(t("selected"))}" ${selected ? "" : "disabled"}></select></label>
       <button type="button" data-sheet ${selected ? "" : "disabled"}><i class="fa-solid fa-address-card"></i> ${esc(t("sheet"))}</button></header>
     ${rows}</div>`;
    const root = content.querySelector(".nc-tools");
    const select = root.querySelector("select");
    if (!selected) select.add(new Option(t("empty"), ""));
    for (const a of list)
      select.add(new Option(actorLabel(a), a.uuid, false, a === selected));
    const portrait = root.querySelector("img");
    const current = () =>
      ownedActors(this.seed).find((a) => a.uuid === select.value);
    select.onchange = () => {
      this.seed = current();
      portrait.src = this.seed?.img || "icons/svg/mystery-man.svg";
    };
    select.onchange();
    root.addEventListener("click", async (e) => {
      const button = e.target.closest("button");
      if (!button || button.disabled || root.inert) return;
      const tool = button.hasAttribute("data-sheet")
        ? { owner: true, run: (a) => a.sheet.render({ force: true }) }
        : buttons.get(button.dataset.tool);
      if (!tool?.run || (tool.gm && !game.user.isGM)) return;
      const actor = current();
      if (select.value && !actor) {
        ui.notifications.warn(t("lost"));
        this.seed = null;
        void this.render();
        return;
      }
      if (tool.owner && !actor) return;
      root.inert = true;
      try {
        const result = tool.run(actor);
        // Some Foundry dialogs resolve when they close.
        await this.close({ animate: false });
        await result;
      } catch (error) {
        ui.notifications.error(esc(error.message));
      } finally {
        root.inert = false;
      }
    });
  }
}

function openTools(actor) {
  game.tooltip?.deactivate();
  const app = foundry.applications.instances.get(id) ?? new CityTools();
  app.seed = actor;
  if (app.rendered) app.bringToFront();
  void app.render({
    force: true,
    position: { width: Math.min(innerWidth - 24, 640), height: "auto" },
  });
}
function button(actor) {
  const b = document.createElement("button");
  b.type = "button";
  b.className = "cpr-tools-open";
  b.title = t("title");
  b.setAttribute("aria-label", b.title);
  b.innerHTML =
    '<i class="' + icon + '" aria-hidden="true"></i> ' + esc(t("button"));
  b.onclick = () => openTools(actor);
  return b;
}
function dock() {
  const row = document.querySelector(
    "#ui-top [data-cpr-ncm-topbar],#ui-top [data-cpr-agent-topbar-dock],#ui-top .cpr-forge-topbar-dock",
  );
  if (!row) return;
  const existing = document.querySelector("#ui-top .cpr-tools-open");
  if (existing?.parentElement === row) return;
  const b = existing ?? button();
  b.classList.add("cpr-ncm-topbar-btn");
  b.style.marginInlineEnd = "3px";
  row.prepend(b);
}
export function registerTools() {
  game.settings.registerMenu(game.system.id, "cityTools", {
    name: t("title"),
    label: t("open"),
    hint: t("hint"),
    icon,
    type: CityTools,
    restricted: false,
  });
  Hooks.once("ready", dock);
  for (const hook of [
    "cprNcmSyncTopBar",
    "cprAgentSyncTopBar",
    "cprForgeSyncTopBar",
  ])
    Hooks.on(hook, () => queueMicrotask(dock));
  Hooks.on("renderApplicationV2", (app) => {
    const a = app.document;
    if (
      a?.documentName !== "Actor" ||
      !a.isOwner ||
      a.compendium ||
      !["character", "mook"].includes(a.type)
    )
      return;
    const header = app.element.querySelector(":scope > .window-header");
    if (!header || header.querySelector(".cpr-tools-open")) return;
    const b = button(a);
    b.classList.add("header-control");
    b.style.cssText =
      "width:auto;padding:0 6px;font-size:12px;font-weight:700;color:#75efff";
    header.querySelector(".window-title")?.after(b);
  });
}
