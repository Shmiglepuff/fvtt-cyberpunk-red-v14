import { feature } from "../../night-city/registry.js";
import SystemUtils from "../../utils/cpr-systemUtils.js";

const NIGHT_CITY_MAP_MODULE_ID = "cpr-night-city-map";
const TOP_BAR_SELECTOR = "[data-cpr-ncm-topbar]";

/**
 * Open or toggle the companion Night City Interactive Map scene when active,
 * or notify the user clearly how to enable it in Foundry Module Management.
 *
 * @returns {Promise<object|null>}
 */
export async function openNightCityMap() {
  const mod = feature(NIGHT_CITY_MAP_MODULE_ID);
  if (mod?.active && typeof mod.api?.toggle === "function") {
    return mod.api.toggle();
  }
  ui.notifications?.info(
    SystemUtils.Localize("CPR.module.nightCityMap.notActive"),
  );
  return null;
}

/**
 * Mount a single minimal top-bar Night City Map button inside `#ui-top` when
 * the companion module is not yet active.
 */
function injectTopBarButton() {
  const uiTop = document.getElementById("ui-top");
  if (!uiTop || uiTop.querySelector(TOP_BAR_SELECTOR)) return;

  const wrapper = document.createElement("div");
  wrapper.className = "cpr-ncm-topbar-dock";
  wrapper.dataset.cprNcmTopbar = "true";
  wrapper.dataset.cprNcmOwner = game.system.id;

  const button = document.createElement("button");
  button.type = "button";
  button.className = "cpr-ncm-topbar-btn";
  button.title = SystemUtils.Localize("CPR.module.nightCityMap.launch");

  const icon = document.createElement("i");
  icon.className = "fa-solid fa-map-location-dot";
  icon.setAttribute("aria-hidden", "true");

  const label = document.createElement("span");
  label.textContent = SystemUtils.Localize("CPR.module.nightCityMap.launch");

  button.append(icon, label);
  button.addEventListener("click", () => {
    openNightCityMap();
  });

  wrapper.append(button);
  uiTop.prepend(wrapper);
}

/**
 * Register system-level quick launch hooks & helper API for the companion
 * Night City Interactive Map module (`cpr-night-city-map`).
 *
 * @public
 * @memberof hookEvents
 */
const nightCityMapSupport = () => {
  Hooks.once("ready", () => {
    if (game.cpr) {
      game.cpr.openNightCityMap = openNightCityMap;
    }
    const mod = feature(NIGHT_CITY_MAP_MODULE_ID);
    if (!mod?.active) {
      injectTopBarButton();
    }
  });

  Hooks.on("getSceneControlButtons", (controls) => {
    if (!controls || typeof controls !== "object") return;
    if (controls.tokens?.tools && !controls.tokens.tools["night-city-map"]) {
      controls.tokens.tools["night-city-map"] = {
        name: "night-city-map",
        order: 99,
        title: "CPR.module.nightCityMap.launch",
        icon: "fa-solid fa-map-location-dot",
        button: true,
        visible: true,
        onChange: () => {
          openNightCityMap();
        },
      };
    }
  });
};

export default nightCityMapSupport;
