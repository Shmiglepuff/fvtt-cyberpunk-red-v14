import CPRActiveEffect from "../cpr-active-effect.js";
import CPRActiveEffectSheet from "../cpr-active-effect-sheet.js";
import { actorConstructor, itemConstructor } from "../entity-factory.js";
import CPRBlackIceActorSheet from "../actor/sheet/cpr-black-ice-sheet.js";
import CPRCharacterActorSheet from "../actor/sheet/cpr-character-sheet.js";
import CPRContainerActorSheet from "../actor/sheet/cpr-container-sheet.js";
import CPRDemonActorSheet from "../actor/sheet/cpr-demon-sheet.js";
import CPRMookActorSheet from "../actor/sheet/cpr-mook-sheet.js";
import CPRCombat from "../combat/cpr-combat.js";
import CPRCombatant from "../combat/cpr-combatant.js";
import CPRItemSheet from "../item/sheet/cpr-item-sheet.js";
import CPRDocumentBrowser from "../apps/browser/cpr-document-browser.js";
import CPRMacro from "../utils/cpr-macros.js";
import initializeAPI from "../api/initialize.js";
import registerDataModelsAndRolls from "./register-datamodels.js";

const { DocumentSheetConfig } = foundry.applications.apps;
const { Actors, Items } = foundry.documents.collections;

const ITEM_SHEET_TYPES = [
  "ammo",
  "armor",
  "clothing",
  "criticalInjury",
  "cyberdeck",
  "cyberware",
  "drug",
  "gear",
  "itemUpgrade",
  "netarch",
  "program",
  "role",
  "skill",
  "vehicle",
  "weapon",
];

/**
 * Register Actor/Item/ActiveEffect sheets, document classes, and `game.cpr`
 * namespace. DataModels and Roll classes are registered via
 * `register-datamodels.js`.
 *
 * @param {string} systemId - Active Foundry system ID.
 */
export default function registerDocumentsAndSheets(systemId) {
  Actors.registerSheet(systemId, CPRCharacterActorSheet, {
    label: "CPR.sheets.characterSheet",
    types: ["character"],
    makeDefault: true,
  });
  Actors.registerSheet(systemId, CPRCharacterActorSheet, {
    label: "CPR.sheets.characterSheet",
    types: ["mook"],
  });
  Actors.registerSheet(systemId, CPRMookActorSheet, {
    label: "CPR.sheets.mookSheet",
    types: ["mook"],
    makeDefault: true,
  });
  Actors.registerSheet(systemId, CPRMookActorSheet, {
    label: "CPR.sheets.mookSheet",
    types: ["character"],
  });
  Actors.registerSheet(systemId, CPRBlackIceActorSheet, {
    label: "CPR.sheets.blackiceSheet",
    types: ["blackIce"],
    makeDefault: true,
  });
  Actors.registerSheet(systemId, CPRContainerActorSheet, {
    label: "CPR.sheets.containerSheet",
    types: ["container"],
    makeDefault: true,
  });
  Actors.registerSheet(systemId, CPRDemonActorSheet, {
    label: "CPR.sheets.demonSheet",
    types: ["demon"],
    makeDefault: true,
  });

  Items.registerSheet(systemId, CPRItemSheet, {
    label: "CPR.sheets.itemSheet",
    types: ITEM_SHEET_TYPES,
    makeDefault: true,
  });

  game.cpr = {
    apps: {
      CPRActiveEffectSheet,
      CPRBlackIceActorSheet,
      CPRCharacterActorSheet,
      CPRContainerActorSheet,
      CPRDemonActorSheet,
      CPRMookActorSheet,
      CPRItemSheet,
      CPRDocumentBrowser,
    },
    macro: CPRMacro,
    api: initializeAPI(),
  };

  CONFIG.ActiveEffect.documentClass = CPRActiveEffect;
  DocumentSheetConfig.registerSheet(
    CPRActiveEffect,
    systemId,
    CPRActiveEffectSheet,
    { makeDefault: true },
  );
  CONFIG.Actor.documentClass = actorConstructor;
  CONFIG.Actor.defaultType = "character";
  CONFIG.Combat.documentClass = CPRCombat;
  CONFIG.Item.documentClass = itemConstructor;
  CONFIG.Combatant.documentClass = CPRCombatant;

  registerDataModelsAndRolls();
}
