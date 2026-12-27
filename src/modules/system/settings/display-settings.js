import CPR from "../config.js";
import LOGGER from "../../utils/cpr-logger.js";
import SystemUtils from "../../utils/cpr-systemUtils.js";
import { syncScrollToEditNumbers } from "../../hooks/foundry/ui/scroll-to-edit-numbers.js";

/**
 * Display, theme, pause overlay, turn marker, and input UX settings.
 */
export default function registerDisplaySettings() {
  game.settings.register(game.system.id, "theme", {
    name: "CPR.settings.theme.title",
    hint: "CPR.settings.theme.hint",
    scope: "client",
    config: true,
    type: new foundry.data.fields.StringField({
      required: true,
      choices: () => SystemUtils.GetThemes(CPR.themes),
      initial: "nightcity",
    }),
    default: "nightcity",
    onChange: () => {
      SystemUtils.SetTheme();
    },
  });

  game.settings.register(game.system.id, "themeFoundry", {
    name: "CPR.settings.themeFoundry.title",
    hint: "CPR.settings.themeFoundry.hint",
    scope: "client",
    config: true,
    type: Boolean,
    default: true,
    onChange: () => {
      SystemUtils.SetTheme();
    },
  });

  game.settings.register(game.system.id, "interfaceSoundVolume", {
    name: "AUDIO.CHANNELS.INTERFACE.label",
    hint: "AUDIO.CHANNELS.INTERFACE.tooltip",
    scope: "client",
    config: true,
    type: Number,
    range: { min: 0, max: 100, step: 5 },
    default: 55,
    onChange: (value) => Hooks.callAll("cprInterfaceVolume", value / 100),
  });

  game.settings.register(game.system.id, "tokenMarker", {
    name: "CPR.settings.tokenMarker.title",
    hint: "CPR.settings.tokenMarker.hint",
    scope: "world",
    config: true,
    type: String,
    choices: {
      default: "CPR.settings.tokenMarker.default",
      "no-graphic": "CPR.settings.tokenMarker.noGraphic",
      "no-shade": "CPR.settings.tokenMarker.noShade",
      "no-center": "CPR.settings.tokenMarker.noCenter",
    },
    default: "default",
    onChange: (value) => {
      LOGGER.log(`Changed system turn marker: ${value}`);
      CONFIG.Combat.fallbackTurnMarker = `systems/${game.system.id}/icons/hud/turn-marker_${value}.svg`;
      // Refresh active token turn markers without tearing down the entire WebGL canvas.
      if (canvas?.ready) {
        for (const token of canvas.tokens?.placeables ?? []) {
          token.renderFlags?.set?.({ refreshTurnMarker: true });
        }
      }
    },
  });

  game.settings.register(game.system.id, "enablePauseAnimation", {
    name: "CPR.settings.enablePauseAnimation.name",
    hint: "CPR.settings.enablePauseAnimation.hint",
    scope: "client",
    config: true,
    type: Boolean,
    default: true,
    onChange: (value) => {
      LOGGER.log(`Changed enablePauseAnimation to ${value}`);
      ui.pause?.render();
    },
  });

  game.settings.register(game.system.id, "invertRollCtrlFunction", {
    name: "CPR.settings.invertRollCtrlFunction.name",
    hint: "CPR.settings.invertRollCtrlFunction.hint",
    scope: "client",
    config: true,
    type: Boolean,
    default: false,
    onChange: (value) => {
      LOGGER.log(`Changed invertRollCtrlFunction to ${value}`);
    },
  });

  game.settings.register(game.system.id, "scrollToEditNumbers", {
    name: "CPR.settings.scrollToEditNumbers.name",
    hint: "CPR.settings.scrollToEditNumbers.hint",
    scope: "client",
    config: true,
    type: Boolean,
    default: false,
    onChange: (value) => {
      LOGGER.log(`Changed scrollToEditNumbers to ${value}`);
      syncScrollToEditNumbers(Boolean(value));
    },
  });
}
