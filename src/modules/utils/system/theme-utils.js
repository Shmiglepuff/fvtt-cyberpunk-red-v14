import { NIGHT_CITY_SCHEMES } from "./theme-list.js";

/**
 * Merge built-in CPR themes with any themes registered by active third-party modules.
 *
 * @param {Record<string, string>} themes - Default themes from CPR.themes
 * @returns {Record<string, string>}
 */
export function GetThemes(themes) {
  const moduleThemes = {};
  const themeModules = game.modules.filter(
    (module) => module?.active && module.cprcThemes,
  );
  for (const module of themeModules) {
    Object.assign(moduleThemes, module.cprcThemes);
  }
  return { ...themes, ...moduleThemes };
}

/**
 * Apply the selected theme to the target document root element and optionally
 * synchronize Foundry's core colorScheme setting.
 *
 * @param {HTMLElement|{ownerDocument: Document}} [node]
 */
export function SetTheme(node) {
  const rawSetting = game.settings.get(game.system.id, "theme") || "nightcity";
  const themeSetting = rawSetting === "default" ? "light" : rawSetting;
  const themeFoundry =
    game.settings.get(game.system.id, "themeFoundry") || false;
  const uiConfig = game.settings.get("core", "uiConfig") || {};
  const foundryColorScheme = uiConfig.colorScheme?.applications;
  const targetDocument = node ? node.ownerDocument : document;
  let theme;

  if (themeSetting === "auto") {
    if (foundryColorScheme === "light") {
      theme = "light";
    } else if (foundryColorScheme === "dark") {
      theme = "dark";
    } else {
      const targetWindow = targetDocument.defaultView || window;
      const prefersDark = targetWindow.matchMedia(
        "(prefers-color-scheme: dark)",
      ).matches;
      theme = prefersDark ? "dark" : "light";
    }
  } else {
    theme = themeSetting === "default" ? "light" : themeSetting;
  }

  targetDocument.documentElement.setAttribute("data-cpr-theme", theme);
  targetDocument.documentElement.toggleAttribute(
    "data-cpr-theme-foundry",
    themeFoundry,
  );

  const targetFoundryScheme =
    themeSetting === "auto"
      ? "auto"
      : NIGHT_CITY_SCHEMES.includes(theme)
        ? "dark"
        : theme;
  const isFoundryVariant =
    targetFoundryScheme === "light" || targetFoundryScheme === "dark";
  const foundryThemeMatches =
    uiConfig.colorScheme?.applications === targetFoundryScheme &&
    uiConfig.colorScheme?.interface === targetFoundryScheme;

  if (!node && themeFoundry && isFoundryVariant && !foundryThemeMatches) {
    return game.settings.set("core", "uiConfig", {
      ...uiConfig,
      colorScheme: {
        ...uiConfig.colorScheme,
        applications: targetFoundryScheme,
        interface: targetFoundryScheme,
      },
    });
  }

  return undefined;
}
