import { registerTrade } from "./trade.js";
import {
  registerCity,
  watchMap,
  recoverOrders,
  refreshMapStock,
} from "./city.js";
import { registerEffects } from "./panel.js";
import { t, sys } from "./core.js";
import { registerBattle } from "./battle.js";
import { resume } from "./reward.js";
export function registerOperations() {
  for (const key of ["Reports", "Work", "City", "Net", "Alert"])
    game.settings.register(sys, "ops" + key, {
      scope: "world",
      config: true,
      name: t(key),
      type: Boolean,
      default: true,
      ...(key === "City" ? { onChange: () => refreshMapStock() } : {}),
    });
  game.settings.register(sys, "pendingReward", {
    scope: "world",
    config: false,
    type: Object,
    default: null,
  });
  registerBattle();
  registerCity();
  registerTrade();
  registerEffects();
  Hooks.on("cprNetCheckFailed", async (sceneId, name, count) => {
    if (!game.users.activeGM?.isSelf) return;
    const { raise } = await import("./alert.js");
    await raise(game.scenes.get(sceneId), name, count);
  });
}
export function readyOperations() {
  watchMap();
  recoverOrders()?.catch(console.warn);
  resume()?.catch((e) => ui.notifications.error(e.message));
}
