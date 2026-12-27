import { citySettings } from "../../../../modules/night-city/registry.js";
/**
 * Minimal top-bar HUD dock inside Foundry v14 `#ui-top`:
 * One sleek cyberpunk button toggling the full-screen 3D Night City Map.
 */

import { MODULE_ID, SETTINGS_KEYS } from "../data/constants.js";
import nightCityOverlay from "./map-loader.js";

const TOP_BAR_SELECTOR = "[data-cpr-ncm-topbar]";

export function syncTopBarDock() {
  const uiTop = document.getElementById("ui-top");
  if (!uiTop) return;

  const showTopBar = Boolean(citySettings.get(MODULE_ID, SETTINGS_KEYS.SHOW_TOP_BAR_BUTTON));
  const existing = uiTop.querySelector(TOP_BAR_SELECTOR);
  if (!showTopBar) {
    existing?.remove();
    return;
  }

  let dock = existing;
  if (!dock || dock.dataset.cprNcmOwner !== MODULE_ID) {
    existing?.remove();
    dock = document.createElement("div");
    dock.className = "cpr-ncm-topbar-dock";
    dock.dataset.cprNcmTopbar = "true";
    dock.dataset.cprNcmOwner = MODULE_ID;

    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "cpr-ncm-topbar-btn";
    btn.title = game.i18n.localize("CPR_NCM.controls.topBarTooltip");

    const icon = document.createElement("i");
    icon.className = "fa-solid fa-cube";
    icon.setAttribute("aria-hidden", "true");

    const label = document.createElement("span");
    label.textContent = game.i18n.localize("CPR_NCM.controls.openMap");

    btn.append(icon, label);
    btn.addEventListener("click", () => {
      nightCityOverlay.toggle();
    });

    dock.append(btn);
    uiTop.prepend(dock);
  }

  const btn = dock.querySelector(".cpr-ncm-topbar-btn");
  if (btn) {
    btn.classList.toggle("is-active", nightCityOverlay.isOpen);
    btn.setAttribute("aria-pressed", nightCityOverlay.isOpen ? "true" : "false");
  }
}
