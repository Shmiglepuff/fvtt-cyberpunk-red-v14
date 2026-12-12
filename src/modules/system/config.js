import applyCoreConfig from "./config/core.js";
import applyItemsConfig from "./config/items.js";
import applyCombatNetrunningConfig from "./config/combat-netrunning.js";
import applyEffectsConfig from "./config/effects.js";
import applyBrowserConfig from "./config/browser.js";

/**
 * Modular system configuration assembled from cohesive domain blocks under
 * `system/config/`. Preserves the flat `CPR.*` export shape expected by the
 * codebase and Handlebars templates.
 */
const CPR = {};

applyCoreConfig(CPR);
applyItemsConfig(CPR);
applyCombatNetrunningConfig(CPR);
applyEffectsConfig(CPR);
applyBrowserConfig(CPR);

export default CPR;
