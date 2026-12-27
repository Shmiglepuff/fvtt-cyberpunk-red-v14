import { refreshCompendia } from "../../apps/browser/refresh-compendia.js";
import { groups, keys, text, settings, companion } from "./rules.js";

const { ApplicationV2, HandlebarsApplicationMixin } = foundry.applications.api;
export class CorgoSettings extends HandlebarsApplicationMixin(ApplicationV2) {
  static DEFAULT_OPTIONS = {
    id: "cpr-corgo-settings",
    classes: ["cpr", "c77"],
    tag: "form",
    position: { width: 830, height: 690 },
    window: {
      title: "CPR.corgo.title",
      icon: "fa-solid fa-book-open",
      resizable: true,
    },
    form: { handler: CorgoSettings.#save, closeOnSubmit: true },
  };
  static PARTS = {
    form: {
      template: "systems/cyberpunk-red-core/templates/apps/corgo-settings.hbs",
    },
  };
  async _prepareContext(options) {
    const context = await super._prepareContext(options);
    const selected = settings();
    context.groups = groups.map(([group, icon, items]) => ({
      group,
      icon,
      title: text(group),
      rows: Object.entries(items).map(([key, page]) => ({
        key,
        page,
        active: selected[key] === true,
        name: text(key),
        hint: text(key + "Info"),
      })),
    }));
    context.count = keys.length;
    context.companion = companion();
    return context;
  }
  _onRender(context, options) {
    super._onRender(context, options);
    const root = this.element;
    const search = root.querySelector("[type=search]");
    const rows = Array.from(root.querySelectorAll(".c77-rule"));
    let group = "";
    const refresh = () => {
      const query = search.value.toLowerCase().trim().replaceAll("ё", "е");
      let count = 0,
        visible = 0;
      for (const row of rows) {
        const on = row.querySelector("input").checked;
        if (on) count += 1;
        row.hidden =
          Boolean(group && row.closest("section").dataset.group !== group) ||
          !row.textContent.toLowerCase().replaceAll("ё", "е").includes(query);
        if (!row.hidden) visible += 1;
      }
      for (const section of root.querySelectorAll("section[data-group]"))
        section.hidden = !section.querySelector(".c77-rule:not([hidden])");
      root.querySelector("[data-total]").textContent = count;
      root.querySelector("[data-empty]").hidden = visible > 0;
    };
    root.querySelector(".c77-wrap").oninput = refresh;
    search.onkeydown = (e) => {
      if (e.key === "Enter") e.preventDefault();
    };
    for (const b of root.querySelectorAll("button[data-group]"))
      b.onclick = () => {
        group = b.dataset.group;
        for (const tab of root.querySelectorAll("button[data-group]"))
          tab.setAttribute("aria-pressed", String(tab === b));
        root.querySelector(".c77-scroll").scrollTop = 0;
        refresh();
      };
    for (const b of root.querySelectorAll("[data-switch]"))
      b.onclick = () => {
        for (const r of rows)
          if (!r.hidden)
            r.querySelector("input").checked = b.dataset.switch === "on";
        refresh();
      };
    root.querySelector("[data-cancel]").onclick = () => this.close();
    refresh();
  }
  static async #save(event, form) {
    event.preventDefault();
    if (!game.user.isGM) return;
    const next = { ...settings() };
    for (const key of keys) next[key] = form.elements.namedItem(key).checked;
    await game.settings.set(game.system.id, "corgoRules", next);
    ui.notifications.info(text("saved"));
  }
}
export function registerCorgo() {
  const id = game.system.id;
  game.settings.register(id, "corgoRules", {
    scope: "world",
    config: false,
    type: Object,
    default: { therapy: true },
    onChange: () => {
      if (!game.ready) return;
      refreshCompendia({ rulesChanged: true });
      for (const app of foundry.applications.instances.values()) {
        if (
          app.rendered &&
          (app.document?.documentName === "Actor" ||
            app.document?.documentName === "Item" ||
            app.id?.includes("downtime"))
        ) {
          if (app.element?.querySelector(".cp-manual:not([hidden])")) continue;
          app.render({ force: false });
        }
      }
    },
  });
  game.settings.registerMenu(id, "corgoMenu", {
    name: "CPR.corgo.title",
    label: "CPR.corgo.configure",
    hint: "CPR.corgo.hint",
    icon: "fa-solid fa-book-open",
    type: CorgoSettings,
    restricted: true,
  });
}
