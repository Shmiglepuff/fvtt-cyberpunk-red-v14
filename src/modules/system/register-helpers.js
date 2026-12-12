import LOGGER from "../utils/cpr-logger.js";
import registerLogicCollectionHelpers from "./helpers/logic-collection.js";
import registerConfigSystemHelpers from "./helpers/config-system.js";
import registerLocalizationSkillHelpers from "./helpers/localization-skills.js";
import registerActorItemHelpers from "./helpers/actor-items.js";
import registerCombatWeaponHelpers from "./helpers/combat-weapons.js";
import registerEffectModifierHelpers from "./helpers/effects-modifiers.js";
import registerTextEditorHelpers from "./helpers/text-editors.js";

/**
 * Register all Cyberpunk RED Handlebars helpers via modular domain blocks
 * under `system/helpers/`.
 */
export default function registerHandlebarsHelpers() {
  LOGGER.log("Calling Register Handlebars Helpers");
  registerLogicCollectionHelpers();
  registerConfigSystemHelpers();
  registerLocalizationSkillHelpers();
  registerActorItemHelpers();
  registerCombatWeaponHelpers();
  registerEffectModifierHelpers();
  registerTextEditorHelpers();
}
