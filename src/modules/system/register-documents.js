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

// Actor Data Models
import BlackIceDataModel from "../datamodels/actor/blackIce-datamodel.js";
import CharacterDataModel from "../datamodels/actor/character-datamodel.js";
import ContainerDataModel from "../datamodels/actor/container-datamodel.js";
import DemonDataModel from "../datamodels/actor/demon-datamodel.js";
import MookDataModel from "../datamodels/actor/mook-datamodel.js";

// Item Data Models
import AmmoDataModel from "../datamodels/item/ammo-datamodel.js";
import ArmorDataModel from "../datamodels/item/armor-datamodel.js";
import ClothingDataModel from "../datamodels/item/clothing-datamodel.js";
import CriticalInjuryDataModel from "../datamodels/item/criticalInjury-datamodel.js";
import CyberdeckDataModel from "../datamodels/item/cyberdeck-datamodel.js";
import CyberwareDataModel from "../datamodels/item/cyberware-datamodel.js";
import DrugDataModel from "../datamodels/item/drug-datamodel.js";
import GearDataModel from "../datamodels/item/gear-datamodel.js";
import ItemUpgradeDataModel from "../datamodels/item/itemUpgrade-datamodel.js";
import NetArchDataModel from "../datamodels/item/netarch-datamodel.js";
import ProgramDataModel from "../datamodels/item/program-datamodel.js";
import RoleDataModel from "../datamodels/item/role-datamodel.js";
import SkillDataModel from "../datamodels/item/skill-datamodel.js";
import VehicleDataModel from "../datamodels/item/vehicle-datamodel.js";
import WeaponDataModel from "../datamodels/item/weapon-datamodel.js";

// Dice & Rolls
import CPRDie from "../rolls/cpr-die-extended.js";
import * as CPRRolls from "../rolls/cpr-rolls.js";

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
 * Register all Actor/Item/ActiveEffect sheets, document subclasses, DataModels,
 * custom dice/roll classes, and expose the `game.cpr` namespace.
 *
 * @param {string} systemId - Active Foundry system ID.
 */
export default function registerDocumentsAndSheets(systemId) {
  // Register Actor Sheet Application Classes using raw i18n keys so Foundry
  // localizes them after language files finish loading.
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

  // Register Item Sheet Application Classes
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

  // Document classes & ActiveEffect sheet
  CONFIG.ActiveEffect.documentClass = CPRActiveEffect;
  DocumentSheetConfig.registerSheet(
    CPRActiveEffect,
    systemId,
    CPRActiveEffectSheet,
    { makeDefault: true },
  );
  CONFIG.Actor.documentClass = actorConstructor;
  CONFIG.Combat.documentClass = CPRCombat;
  CONFIG.Item.documentClass = itemConstructor;
  CONFIG.Combatant.documentClass = CPRCombatant;

  // Actor data models
  Object.assign(CONFIG.Actor.dataModels, {
    blackIce: BlackIceDataModel,
    character: CharacterDataModel,
    container: ContainerDataModel,
    demon: DemonDataModel,
    mook: MookDataModel,
  });

  // Item data models
  Object.assign(CONFIG.Item.dataModels, {
    ammo: AmmoDataModel,
    armor: ArmorDataModel,
    clothing: ClothingDataModel,
    criticalInjury: CriticalInjuryDataModel,
    cyberdeck: CyberdeckDataModel,
    cyberware: CyberwareDataModel,
    drug: DrugDataModel,
    gear: GearDataModel,
    itemUpgrade: ItemUpgradeDataModel,
    netarch: NetArchDataModel,
    program: ProgramDataModel,
    role: RoleDataModel,
    skill: SkillDataModel,
    vehicle: VehicleDataModel,
    weapon: WeaponDataModel,
  });

  // Extended Die class ('red'/'dmg' modifiers) & Roll subclasses for chat reconstruction
  CONFIG.Dice.terms.d = CPRDie;
  CONFIG.Dice.rolls.push(
    CPRRolls.CPRRoll,
    CPRRolls.CPRInitiative,
    CPRRolls.CPRStatRoll,
    CPRRolls.CPRProgramStatRoll,
    CPRRolls.CPRSkillRoll,
    CPRRolls.CPRFacedownRoll,
    CPRRolls.CPRAttackRoll,
    CPRRolls.CPRAimedAttackRoll,
    CPRRolls.CPRAutofireRoll,
    CPRRolls.CPRSuppressiveFireRoll,
    CPRRolls.CPRRoleRoll,
    CPRRolls.CPRInterfaceRoll,
    CPRRolls.CPRDeathSaveRoll,
    CPRRolls.CPRLuckRoll,
    CPRRolls.CPRDamageRoll,
    CPRRolls.CPRHumanityLossRoll,
    CPRRolls.CPRTableRoll,
  );
}
