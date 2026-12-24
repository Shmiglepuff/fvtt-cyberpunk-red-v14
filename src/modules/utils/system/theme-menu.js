import CPR from "../../system/config.js";
import SystemUtils from "../cpr-systemUtils.js";
import { SIGNATURE_THEMES } from "./theme-list.js";

const icons = new Map(
  Object.entries({
    ...SIGNATURE_THEMES,
    auto: "circle-half-stroke",
    nightcity: "city",
    arasaka: "building",
    militech: "shield-halved",
    kiroshi: "eye",
    street: "spray-can",
    dark: "moon",
    light: "sun",
  }),
);

function append(parent, tag, className, label) {
  const node = parent.ownerDocument.createElement(tag);
  node.className = className;
  if (tag === "button") node.type = "button";
  if (label) node.textContent = label;
  parent.append(node);
  return node;
}

function icon(parent, name) {
  append(parent, "i", `fa-solid fa-${name}`).setAttribute(
    "aria-hidden",
    "true",
  );
}

/** Use the system's client setting so module palettes and Foundry sync also work here. */
function openThemeMenu(trigger) {
  const doc = trigger.ownerDocument;
  if (doc.querySelector("dialog.cpr-theme-menu")) return;
  const title = SystemUtils.Localize("CPR.characterSheet.hud.themeCycle");
  const themes = SystemUtils.GetThemes(CPR.themes);
  const current = game.settings.get(game.system.id, "theme") || "nightcity";
  const active = current === "default" ? "light" : current;
  const menu = append(doc.body, "dialog", "cpr-theme-menu");
  menu.setAttribute("aria-label", title);
  const heading = append(menu, "div", "cpr-theme-heading");
  icon(heading, "palette");
  append(heading, "strong", "cpr-theme-title", title);
  const close = append(heading, "button", "cpr-theme-close");
  close.setAttribute(
    "aria-label",
    SystemUtils.Localize("CPR.dialog.common.close"),
  );
  icon(close, "xmark");
  const list = append(menu, "div", "cpr-theme-list");
  let pending = false;
  for (const [id, label] of Object.entries(themes)) {
    const card = append(list, "button", "cpr-theme-card");
    card.dataset.preview = id;
    card.setAttribute("aria-pressed", String(id === active));
    icon(card, icons.get(id) ?? "palette");
    append(card, "span", "cpr-theme-name", game.i18n.localize(label));
    if (id === active) icon(card, "check");
    append(card, "span", "cpr-theme-sample").setAttribute(
      "aria-hidden",
      "true",
    );
    card.addEventListener("click", async () => {
      if (pending) return;
      pending = true;
      try {
        if (id !== active) await game.settings.set(game.system.id, "theme", id);
        if (doc !== document) SystemUtils.SetTheme(trigger);
        menu.close();
      } catch (error) {
        pending = false;
        ui.notifications.error(error.message);
      }
    });
  }
  // Keep the host's shortcuts (especially Escape and Space) out of the modal.
  menu.addEventListener("keydown", (event) => {
    event.stopPropagation();
    if (event.key === "Escape") {
      event.preventDefault();
      menu.close();
    }
  });
  menu.addEventListener("keyup", (event) => event.stopPropagation());
  close.addEventListener("click", () => menu.close());
  menu.addEventListener("click", (event) => {
    if (event.target !== menu) return;
    const rect = menu.getBoundingClientRect();
    if (
      event.clientX < rect.left ||
      event.clientX > rect.right ||
      event.clientY < rect.top ||
      event.clientY > rect.bottom
    )
      menu.close();
  });
  menu.addEventListener(
    "close",
    () => {
      menu.remove();
      trigger.setAttribute("aria-expanded", "false");
      trigger.focus({ preventScroll: true });
    },
    { once: true },
  );
  trigger.setAttribute("aria-expanded", "true");
  menu.showModal();
  list.querySelector('[aria-pressed="true"]')?.focus();
}

/** Install once per header, including after partial ApplicationV2 renders. */
export function attachThemeButton(container, before) {
  if (!container || container.querySelector(".cpr-theme-launch")) return;
  const trigger = append(container, "button", "cpr-theme-launch");
  if (before?.parentElement === container) before.before(trigger);
  trigger.setAttribute(
    "aria-label",
    SystemUtils.Localize("CPR.characterSheet.hud.themeCycle"),
  );
  trigger.setAttribute("aria-haspopup", "dialog");
  trigger.setAttribute("aria-expanded", "false");
  icon(trigger, "palette");
  append(
    trigger,
    "span",
    "cpr-theme-label",
    SystemUtils.Localize("CPR.characterSheet.hud.themeCycle"),
  );
  append(
    trigger,
    "span",
    "cpr-theme-short",
    SystemUtils.Localize("CPR.settings.theme.title"),
  );
  icon(trigger, "chevron-down");
  trigger.addEventListener("pointerdown", (event) => event.stopPropagation());
  trigger.addEventListener("dblclick", (event) => event.stopPropagation());
  trigger.addEventListener("click", (event) => {
    event.stopPropagation();
    openThemeMenu(trigger);
  });
}
