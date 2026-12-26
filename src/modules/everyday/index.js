import { sys, key, enabled, read } from "./rules.js";
import { indexJobs, settle, track } from "./engine.js";
import { registerVideo } from "./observer.js";
import { openPanel, updatePanel, redraw } from "./panel.js";
import { style } from "./style.js";
const title = "Повседневные вещи";
const element = (html) => (html instanceof HTMLElement ? html : html?.[0]);
function button(container, fn, label = title) {
  if (!container || container.querySelector(".ed-launch")) return;
  const btn = document.createElement("button");
  btn.type = "button";
  btn.className = "ed-launch";
  btn.innerHTML = '<i class="fa-solid fa-box-open"></i>';
  btn.append(" " + label);
  btn.addEventListener("click", fn);
  container.append(btn);
}
function directory(html) {
  const root = element(html);
  if (!root) return;
  root.querySelector(".ed-launch")?.remove();
  if (enabled() || game.user.isGM)
    button(
      root.querySelector(".directory-footer") ?? root,
      () => openPanel(),
      title + (enabled() ? "" : " · выкл."),
    );
}
function change() {
  if (!game.ready) return;
  redraw();
  indexJobs();
  directory(ui.items?.element);
  for (const app of foundry.applications.instances.values()) {
    if (
      app.document?.documentName === "Item" &&
      read(app.document).key &&
      app.rendered
    )
      app.render();
  }
}
Hooks.once("init", () => {
  game.settings.register(sys, key, {
    name: "Everyday Items · " + title,
    hint: "Открывает каталог, покупки и правила DLC v1.3 для всего мира. Выданные вещи сохраняются при отключении. Игровое время продолжает идти.",
    scope: "world",
    config: true,
    restricted: true,
    type: Boolean,
    default: false,
    onChange: change,
  });
  game.keybindings.register(sys, "everydayCatalog", {
    name: title,
    editable: [{ key: "KeyE", modifiers: ["Alt"] }],
    onDown: () => {
      if (!enabled() && !game.user.isGM) return false;
      openPanel();
      return true;
    },
  });
  registerVideo();
});
Hooks.on("renderItemDirectory", (_app, html) => directory(html));
Hooks.on("renderApplicationV2", (app, html) => {
  const quick = element(html)?.querySelector?.(".gs-head-quick");
  if (game.user.isGM && quick && !quick.querySelector(".ed-quick")) {
    const shortcut = document.createElement("button");
    shortcut.type = "button";
    shortcut.className = "gs-quick-pill ed-quick";
    shortcut.setAttribute("aria-label", title);
    shortcut.dataset.tooltip = title + " · Alt+E";
    shortcut.innerHTML =
      '<i class="fa-solid fa-box-open" aria-hidden="true"></i><span>Вещи</span>';
    shortcut.addEventListener("click", () => openPanel());
    quick.querySelector('[data-action="openShareLoot"]')?.after(shortcut);
  }
  const i = app.document;
  if (i?.documentName !== "Item" || !i.actor?.isOwner || !read(i).key) return;
  const root = element(html);
  root?.querySelector(".ed-launch")?.remove();
  if (enabled())
    button(
      root?.querySelector(".window-content"),
      () => openPanel(i.actor, i),
      "Открыть в каталоге",
    );
});
Hooks.once("ready", () => {
  style();
  directory(ui.items?.element);
  indexJobs();
});
Hooks.on("userConnected", () => setTimeout(indexJobs, 500));
for (const type of ["Item", "Wall"])
  for (const op of ["create", "update"])
    Hooks.on(op + type, (doc) => {
      if (!enabled()) return;
      if (game.users.activeGM === game.user) track(doc);
      if (read(doc).key || read(doc).repair || read(doc).fill) updatePanel();
    });
Hooks.on("updateWorldTime", async () => {
  if (enabled()) {
    await settle();
    updatePanel();
  }
});
Hooks.on("updateToken", () => {
  if (enabled()) updatePanel();
});
