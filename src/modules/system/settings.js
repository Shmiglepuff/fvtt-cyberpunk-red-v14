import registerDisplaySettings from "./settings/display-settings.js";
import registerGameplaySettings from "./settings/gameplay-settings.js";
import registerSheetInventorySettings from "./settings/sheet-inventory-settings.js";
import registerDevInternalSettings from "./settings/dev-internal-settings.js";

/**
 * Register all system settings and settings menus via modular domain blocks
 * under `src/modules/system/settings/`.
 */
const registerSystemSettings = () => {
  registerDisplaySettings();
  registerGameplaySettings();
  registerSheetInventorySettings();
  registerDevInternalSettings();
};

export default registerSystemSettings;
