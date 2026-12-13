import SystemUtils from "../../utils/cpr-systemUtils.js";

const NIGHT_CITY_MAP_MODULE_ID = "cpr-night-city-map";
const LAUNCH_SELECTOR = "[data-cpr-ncm-launch]";
const TOP_BAR_SELECTOR = "[data-cpr-ncm-topbar]";

/**
 * Open the companion Night City Interactive Map module when active, or notify
 * the user clearly how to enable it in Foundry Module Management.
 *
 * @param {object} [options] - Optional view options forwarded to the module API
 * @returns {Promise<object|null>}
 */
export async function openNightCityMap(options = {}) {
  const mod = game.modules.get(NIGHT_CITY_MAP_MODULE_ID);
  if (mod?.active && typeof mod.api?.open === "function") {
    return mod.api.open(options);
  }
  ui.notifications?.info(
    SystemUtils.Localize("CPR.module.nightCityMap.notActive"),
  );
  return null;
}

/**
 * Mount a fallback top-bar Night City Map launcher inside `#ui-top` when the
 * companion module has not already mounted its own enhanced button.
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
 * Inject a deduplicated Night City Map quick-launch button into a Foundry
 * sidebar directory footer. Shares `[data-cpr-ncm-launch]` with the standalone
 * module so only a single button is ever rendered.
 *
 * @param {HTMLElement|jQuery} html
 */
function injectNightCityMapButton(html) {
  const root = html instanceof HTMLElement ? html : html?.[0];
  if (!root || root.querySelector(LAUNCH_SELECTOR)) return;

  const container = root.querySelector(".directory-footer") ?? root;
  const button = document.createElement("button");
  button.type = "button";
  button.className = "cpr-ncm-launch-btn";
  button.dataset.cprNcmLaunch = "true";

  const icon = document.createElement("i");
  icon.className = "fa-solid fa-map-location-dot";
  icon.setAttribute("aria-hidden", "true");

  const label = document.createElement("span");
  label.textContent = SystemUtils.Localize("CPR.module.nightCityMap.launch");

  button.append(icon, label);
  button.addEventListener("click", () => {
    openNightCityMap();
  });

  container.append(button);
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
    const mod = game.modules.get(NIGHT_CITY_MAP_MODULE_ID);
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

  Hooks.on("renderSceneDirectory", (_app, html) => {
    injectNightCityMapButton(html);
  });

  Hooks.on("renderJournalDirectory", (_app, html) => {
    injectNightCityMapButton(html);
  });
};

export default nightCityMapSupport;
