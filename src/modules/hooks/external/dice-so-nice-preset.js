import { registerDsnPresets } from "./dsn/dsn-preset-builder.js";

const InitializeDSNPreset = () => {
  /**
   * Hook to create Q-Workshop's Cyberpunk RED branded dice sets into Dice So Nice.
   * See CREDITS.md for attribution.
   * https://foundryvtt.com/packages/dice-so-nice/
   *
   * @public
   * @memberof hookEvents
   */
  Hooks.once("diceSoNiceReady", (dice3d) => {
    registerDsnPresets(dice3d);
  });
};

export default InitializeDSNPreset;
