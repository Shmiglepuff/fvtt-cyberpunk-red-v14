import { localizeSystemPacks } from "../../system/russian-packs.js";
const InitializeBabeleIntegration = () => {
  /**
   * Babele Module Integration (supports Babele v3 `babele.init` and v2 `init`).
   * https://foundryvtt.com/packages/babele
   *
   * @public
   * @memberof hookEvents
   */
  Hooks.once("setup", localizeSystemPacks);
  let configured = false;
  const applyTranslationsDir = (babeleInstance) => {
    if (game.i18n?.lang?.startsWith("ru")) return;
    if (configured || !babeleInstance?.setSystemTranslationsDir) return;
    babeleInstance.setSystemTranslationsDir("babele");
    configured = true;
  };

  Hooks.once("babele.init", (babele) => {
    applyTranslationsDir(babele);
  });

  Hooks.once("init", () => {
    if (
      !configured &&
      game.modules.get("babele")?.active &&
      typeof globalThis.Babele?.get === "function"
    ) {
      applyTranslationsDir(globalThis.Babele.get());
    }
  });
};

export default InitializeBabeleIntegration;
