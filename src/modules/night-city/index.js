import { registerTools } from "./tools.js";
import { registerLegacyAssets } from "./legacy.js";
import { installFeature, exposeFeatures } from "./registry.js";
import { register as phone } from "../../night-city/cpr-agent-net/scripts/main.js";
import { register as city } from "../../night-city/cpr-night-city-map/scripts/main.js";
import { register as forge } from "../../night-city/cpr-npc-forge/scripts/main.js";
import { register as volt } from "../../night-city/cpr-battlemaps/scripts/main.mjs";
import { register as chrome } from "../../night-city/cpr-night-city-2077/main.mjs";

export function registerNightCity() {
  game.settings.register(game.system.id, "nightCityCorgoRuntime", {
    name: "CPR.nightCity.runtime.name",
    hint: "CPR.nightCity.runtime.hint",
    type: Boolean,
    scope: "world",
    default: false,
    config: true,
    requiresReload: true,
  });
  exposeFeatures();
  registerLegacyAssets();
  installFeature("cpr-agent-net", phone);
  installFeature("cpr-night-city-map", city);
  installFeature("cpr-npc-forge", forge);
  installFeature("cpr-battlemaps", volt);
  installFeature("cpr-night-city-2077", chrome);
  registerTools();
}
