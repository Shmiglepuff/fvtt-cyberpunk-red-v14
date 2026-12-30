import registerSix from "../automation/main.js";
import registerInterfaceBook from "../kr45/main.js";
import registerWindowTools from "../hooks/foundry/ui/window-tools.js";
import checkEmpAndLuck from "../hooks/actor/check-emp-and-luck.js";
import openCharacterWizard from "../hooks/actor/open-character-wizard.js";
import setActorDefaultImage from "../hooks/actor/set-default-image.js";
import updateTrackedArmor from "../hooks/actor/sheet/update-tracked-armor.js";
import syncBlackIceWithProgram from "../hooks/actor/sync-black-ice-with-program.js";
import syncTrackedArmor from "../hooks/actor/sync-tracked-armor.js";
import updateRoleFromItem from "../hooks/actor/update-role-from-item.js";
import updateRoleOnItemDelete from "../hooks/actor/update-role-on-item-delete.js";
import addDamageApplication from "../hooks/chat/add-damage-application.js";
import addChatGlyphs from "../hooks/chat/add-glyphs.js";
import enforceRedDmgExclusive from "../hooks/chat/enforce-red-dmg-exclusive.js";
import hideBlindRolls from "../hooks/chat/hide-blind-rolls.js";
import initializeBabele from "../hooks/external/babele.js";
import diceSoNicePreset from "../hooks/external/dice-so-nice-preset.js";
import initializeDragRuler from "../hooks/external/drag-ruler.js";
import nightCityMapSupport from "../hooks/external/night-city-map.js";
import popoutSupport from "../hooks/external/popout.js";
import preDeleteFolder from "../hooks/foundry/delete-folder.js";
import compendiumSourceLabel from "../hooks/foundry/ui/compendium-source-label.js";
import directoryBrowserButtons from "../hooks/foundry/ui/directory-browser-buttons.js";
import itemFolderUpgradedDisplay from "../hooks/foundry/ui/item-folder-upgraded-display.js";
import pauseAnimation from "../hooks/foundry/ui/pause-animation.js";
import scrollToEditNumbers from "../hooks/foundry/ui/scroll-to-edit-numbers.js";
import registerInterfaceSounds from "../hooks/foundry/ui/interface-sounds.js";
import uiTheme from "../hooks/foundry/ui/theme.js";
import generateItemMacro from "../hooks/hotbar/generate-item-macro.js";
import updateSubRoles from "../hooks/item/role/update-sub-roles.js";
import sanitizeItemDamage from "../hooks/item/sanitize-item-damage.js";
import setItemDefaultImage from "../hooks/item/set-default-image.js";
import createBlackIceActor from "../hooks/setup/create-black-ice-actor.js";
import registerDeck from "../hooks/hotbar/deck.js";
import registerConfigLabels from "../hooks/token/config-labels.js";
import addDvTokenHud from "../hooks/token/add-dv-token-hud.js";
import closeUnlinkedSheetOnDelete from "../hooks/token/close-unlinked-sheet-on-delete.js";
import warnOnMovingLockedContainer from "../hooks/token/warn-on-moving-locked-container.js";
import registerNetrunning2070Hooks from "../hooks/netrunning/netrunning-hooks.js";
import LOGGER from "../utils/cpr-logger.js";

const HOOK_REGISTRARS = [
  registerSix,
  registerInterfaceBook,
  registerWindowTools,
  checkEmpAndLuck,
  openCharacterWizard,
  setActorDefaultImage,
  updateTrackedArmor,
  syncBlackIceWithProgram,
  syncTrackedArmor,
  updateRoleFromItem,
  updateRoleOnItemDelete,
  addDamageApplication,
  addChatGlyphs,
  enforceRedDmgExclusive,
  hideBlindRolls,
  initializeBabele,
  diceSoNicePreset,
  initializeDragRuler,
  nightCityMapSupport,
  popoutSupport,
  preDeleteFolder,
  compendiumSourceLabel,
  directoryBrowserButtons,
  itemFolderUpgradedDisplay,
  pauseAnimation,
  scrollToEditNumbers,
  uiTheme,
  registerInterfaceSounds,
  generateItemMacro,
  updateSubRoles,
  sanitizeItemDamage,
  setItemDefaultImage,
  createBlackIceActor,
  addDvTokenHud,
  registerConfigLabels,
  registerDeck,
  closeUnlinkedSheetOnDelete,
  warnOnMovingLockedContainer,
  registerNetrunning2070Hooks,
];

/**
 * Register all system hooks synchronously at module evaluation time so every
 * `"init"`, `"setup"`, `"ready"`, and external-module hook is guaranteed to be
 * attached before Foundry begins firing lifecycle events.
 */
export default function registerHooks() {
  for (const register of HOOK_REGISTRARS) {
    try {
      register();
    } catch (error) {
      LOGGER.error(
        `Error registering hook "${register?.name ?? "anonymous"}":`,
        error,
      );
    }
  }
}
