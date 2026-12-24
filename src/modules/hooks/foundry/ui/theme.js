import { attachThemeButton } from "../../../utils/system/theme-menu.js";
import SystemUtils from "../../../utils/cpr-systemUtils.js";

/** Map and Agent can replace their shared dock when the player toggles them. */
function mountThemeShortcut() {
  const top = document.getElementById("ui-top");
  if (!top) return;
  const sync = () => {
    const dock =
      top.querySelector("[data-cpr-ncm-topbar]") ??
      top.querySelector(".cpr-agent-topbar-dock, .cpr-forge-topbar-dock");
    const previous = top.querySelector(".cpr-theme-launch");
    if (dock && previous && previous.parentElement !== dock) previous.remove();
    let fallback = top.querySelector(".cpr-theme-dock");
    if (dock) {
      fallback?.remove();
      attachThemeButton(dock);
    } else {
      if (!fallback) {
        fallback = document.createElement("div");
        fallback.className = "cpr-theme-dock";
        top.prepend(fallback);
      }
      attachThemeButton(fallback);
    }
  };
  sync();
  new MutationObserver(sync).observe(top, { childList: true });
}

const SetTheme = () => {
  Hooks.on("renderCPRCharacterActorSheet", (app, element) => {
    const header = (app.element ?? element)?.querySelector(".window-header");
    attachThemeButton(
      header,
      header?.querySelector(".window-title")?.nextElementSibling,
    );
  });

  Hooks.on("renderSettings", (_app, element) => {
    const configure = element?.querySelector('[data-app="configure"]');
    attachThemeButton(configure?.parentElement, configure);
  });

  /**
   * Set the CSS theme on ready
   *
   * @public
   * @memberof hookEvents
   */
  Hooks.once("ready", () => {
    SystemUtils.SetTheme();
    mountThemeShortcut();
  });

  /**
   * Update theme when Foundry's color scheme setting changes
   *
   * @public
   * @memberof hookEvents
   */
  Hooks.on("clientSettingChanged", (key) => {
    if (key === "core.uiConfig") {
      SystemUtils.SetTheme();
    }
  });
};

export default SetTheme;
