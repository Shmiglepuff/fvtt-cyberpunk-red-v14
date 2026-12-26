import { attachThemeButton } from "../../../utils/system/theme-menu.js";
import SystemUtils from "../../../utils/cpr-systemUtils.js";

const SetTheme = () => {
  Hooks.on("renderSettings", (_app, element) => {
    const configure = element?.querySelector('[data-app="configure"]');
    attachThemeButton(configure);
  });

  /**
   * Set the CSS theme on ready
   *
   * @public
   * @memberof hookEvents
   */
  Hooks.once("ready", () => {
    SystemUtils.SetTheme();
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
