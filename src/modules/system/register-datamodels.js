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

/**
 * Register all Actor & Item TypeDataModels, custom CPRDie term, and CPRRoll
 * subclasses on Foundry's global `CONFIG`.
 */
export default function registerDataModelsAndRolls() {
  Object.assign(CONFIG.Actor.dataModels, {
    blackIce: BlackIceDataModel,
    character: CharacterDataModel,
    container: ContainerDataModel,
    demon: DemonDataModel,
    mook: MookDataModel,
  });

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
