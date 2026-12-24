import DEV_MODE from "../devMode.js";

export default function applyCoreConfig(CPR) {
// Sometimes we need to access this before the game.system can be referenced
CPR.systemId = "cyberpunk-red-core";

// The official DLC module id, referenced when excluding its packs etc.
CPR.dlcModuleId = "cyberpunk-red-dlc";

// Sorted as shown on char sheet (with resources pushed to bottom)
CPR.statList = {
  int: "CPR.global.stats.int",
  ref: "CPR.global.stats.ref",
  dex: "CPR.global.stats.dex",
  tech: "CPR.global.stats.tech",
  cool: "CPR.global.stats.cool",
  will: "CPR.global.stats.will",
  move: "CPR.global.stats.move",
  body: "CPR.global.stats.body",
  luck: "CPR.global.stats.luck",
  emp: "CPR.global.stats.emp",
};

// Sorted A-Z
CPR.roleList = {
  exec: "CPR.global.role.exec.name",
  fixer: "CPR.global.role.fixer.name",
  lawman: "CPR.global.role.lawman.name",
  media: "CPR.global.role.media.name",
  medtech: "CPR.global.role.medtech.name",
  netrunner: "CPR.global.role.netrunner.name",
  nomad: "CPR.global.role.nomad.name",
  rockerboy: "CPR.global.role.rockerboy.name",
  solo: "CPR.global.role.solo.name",
  tech: "CPR.global.role.tech.name",
};

// Sorted A-Z
CPR.roleAbilityList = {
  backup: "CPR.global.role.lawman.ability.backup",
  charismaticImpact: "CPR.global.role.rockerboy.ability.charismaticImpact",
  combatAwareness: "CPR.global.role.solo.ability.combatAwareness",
  credibility: "CPR.global.role.media.ability.credibility",
  damageDeflection: "CPR.global.role.solo.ability.damageDeflection",
  fabricationExpertise: "CPR.global.role.tech.ability.fabricationExpertise",
  fieldExpertise: "CPR.global.role.tech.ability.fieldExpertise",
  fumbleRecovery: "CPR.global.role.solo.ability.fumbleRecovery",
  initiativeReaction: "CPR.global.role.solo.ability.initiativeReaction",
  interface: "CPR.global.role.netrunner.ability.interface",
  inventionExpertise: "CPR.global.role.tech.ability.inventionExpertise",
  maker: "CPR.global.role.tech.ability.maker",
  medicine: "CPR.global.role.medtech.ability.medicine",
  medicalTechSkill: "CPR.global.role.medtech.ability.medicalTechSkill",
  "medicalTech(CryosystemOperation)":
    "CPR.global.role.medtech.ability.medicalTech(CryosystemOperation)",
  "medicalTech(Pharmaceuticals)":
    "CPR.global.role.medtech.ability.medicalTech(Pharmaceuticals)",
  moto: "CPR.global.role.nomad.ability.moto",
  operator: "CPR.global.role.fixer.ability.operator",
  precisionAttack: "CPR.global.role.solo.ability.precisionAttack",
  spotWeakness: "CPR.global.role.solo.ability.spotWeakness",
  surgery: "CPR.global.role.medtech.ability.surgery",
  surgerySkill: "CPR.global.role.medtech.ability.surgerySkill",
  teamwork: "CPR.global.role.exec.ability.teamwork",
  threatDetection: "CPR.global.role.solo.ability.threatDetection",
  upgradeExpertise: "CPR.global.role.tech.ability.upgradeExpertise",
};

// Sorted A-Z
CPR.skillCategories = {
  awarenessSkills: "CPR.global.skillCategories.awarenessSkills",
  bodySkills: "CPR.global.skillCategories.bodySkills",
  controlSkills: "CPR.global.skillCategories.controlSkills",
  educationSkills: "CPR.global.skillCategories.educationSkills",
  fightingSkills: "CPR.global.skillCategories.fightingSkills",
  performanceSkills: "CPR.global.skillCategories.performanceSkills",
  rangedweaponSkills: "CPR.global.skillCategories.rangedWeaponSkills",
  socialSkills: "CPR.global.skillCategories.socialSkills",
  techniqueSkills: "CPR.global.skillCategories.techniqueSkills",
};

// Sorted for weapon skill selection (most common categories at the top).
CPR.skillCategoriesForWeapons = {
  fightingSkills: "CPR.global.skillCategories.fightingSkills",
  rangedweaponSkills: "CPR.global.skillCategories.rangedWeaponSkills",
  bodySkills: "CPR.global.skillCategories.bodySkills",
  controlSkills: "CPR.global.skillCategories.controlSkills",
  awarenessSkills: "CPR.global.skillCategories.awarenessSkills",
  educationSkills: "CPR.global.skillCategories.educationSkills",
  performanceSkills: "CPR.global.skillCategories.performanceSkills",
  socialSkills: "CPR.global.skillCategories.socialSkills",
  techniqueSkills: "CPR.global.skillCategories.techniqueSkills",
};

// Sorted A-Z
CPR.skillList = {
  accounting: "CPR.global.itemType.skill.accounting",
  acting: "CPR.global.itemType.skill.acting",
  airVehicleTech: "CPR.global.itemType.skill.airVehicleTech",
  animalHandling: "CPR.global.itemType.skill.animalHandling",
  archery: "CPR.global.itemType.skill.archery",
  athletics: "CPR.global.itemType.skill.athletics",
  autofire: "CPR.global.itemType.skill.autofire",
  basicTech: "CPR.global.itemType.skill.basicTech",
  brawling: "CPR.global.itemType.skill.brawling",
  bribery: "CPR.global.itemType.skill.bribery",
  bureaucracy: "CPR.global.itemType.skill.bureaucracy",
  business: "CPR.global.itemType.skill.business",
  composition: "CPR.global.itemType.skill.composition",
  concealOrRevealObject: "CPR.global.itemType.skill.concealOrRevealObject",
  concentration: "CPR.global.itemType.skill.concentration",
  contortionist: "CPR.global.itemType.skill.contortionist",
  conversation: "CPR.global.itemType.skill.conversation",
  criminology: "CPR.global.itemType.skill.criminology",
  cryptography: "CPR.global.itemType.skill.cryptography",
  cybertech: "CPR.global.itemType.skill.cybertech",
  dance: "CPR.global.itemType.skill.dance",
  deduction: "CPR.global.itemType.skill.deduction",
  demolitions: "CPR.global.itemType.skill.demolitions",
  driveLandVehicle: "CPR.global.itemType.skill.driveLandVehicle",
  education: "CPR.global.itemType.skill.education",
  electronicsAndSecurityTech:
    "CPR.global.itemType.skill.electronicsAndSecurityTech",
  endurance: "CPR.global.itemType.skill.endurance",
  evasion: "CPR.global.itemType.skill.evasion",
  forgery: "CPR.global.itemType.skill.forgery",
  firstAid: "CPR.global.itemType.skill.firstAid",
  gamble: "CPR.global.itemType.skill.gamble",
  handgun: "CPR.global.itemType.skill.handgun",
  heavyWeapons: "CPR.global.itemType.skill.heavyWeapons",
  humanPerception: "CPR.global.itemType.skill.humanPerception",
  interrogation: "CPR.global.itemType.skill.interrogation",
  landVehicleTech: "CPR.global.itemType.skill.landVehicleTech",
  language: "CPR.global.itemType.skill.language",
  librarySearch: "CPR.global.itemType.skill.librarySearch",
  lipReading: "CPR.global.itemType.skill.lipReading",
  localExpert: "CPR.global.itemType.skill.localExpert",
  martialArts: "CPR.global.itemType.skill.martialArts",
  meleeWeapon: "CPR.global.itemType.skill.meleeWeapon",
  paintOrDrawOrSculpt: "CPR.global.itemType.skill.paintOrDrawOrSculpt",
  paramedic: "CPR.global.itemType.skill.paramedic",
  perception: "CPR.global.itemType.skill.perception",
  personalGrooming: "CPR.global.itemType.skill.personalGrooming",
  persuasion: "CPR.global.itemType.skill.persuasion",
  photographyAndFilm: "CPR.global.itemType.skill.photographyAndFilm",
  pickLock: "CPR.global.itemType.skill.pickLock",
  pickPocket: "CPR.global.itemType.skill.pickPocket",
  pilotAirVehicle: "CPR.global.itemType.skill.pilotAirVehicle",
  pilotSeaVehicle: "CPR.global.itemType.skill.pilotSeaVehicle",
  playInstrument: "CPR.global.itemType.skill.playInstrument",
  resistTortureOrDrugs: "CPR.global.itemType.skill.resistTortureOrDrugs",
  riding: "CPR.global.itemType.skill.riding",
  science: "CPR.global.itemType.skill.science",
  seaVehicleTech: "CPR.global.itemType.skill.seaVehicleTech",
  shoulderArms: "CPR.global.itemType.skill.shoulderArms",
  stealth: "CPR.global.itemType.skill.stealth",
  streetWise: "CPR.global.itemType.skill.streetwise",
  tactics: "CPR.global.itemType.skill.tactics",
  trading: "CPR.global.itemType.skill.trading",
  tracking: "CPR.global.itemType.skill.tracking",
  wardrobeAndStyle: "CPR.global.itemType.skill.wardrobeAndStyle",
  weaponstech: "CPR.global.itemType.skill.weaponstech",
  wildernessSurvival: "CPR.global.itemType.skill.wildernessSurvival",
};

// Unsorted
CPR.skillDifficulties = {
  typical: "CPR.global.itemType.skill.difficulty.typical",
  difficult: "CPR.global.itemType.skill.difficulty.difficult",
  role: "CPR.global.itemType.skill.difficulty.role",
};

// Some skills like Martial Arts are not skills in them selves but a type of
// skill;
CPR.skillTypes = {
  generic: "CPR.global.itemType.skill.skillType.generic",
  language: "CPR.global.itemType.skill.skillType.language",
  localExpert: "CPR.global.itemType.skill.skillType.localExpert",
  martialArt: "CPR.global.itemType.skill.skillType.martialArt",
  playInstrument: "CPR.global.itemType.skill.skillType.playInstrument",
  science: "CPR.global.itemType.skill.skillType.science",
};

// Sorted as listed in core rule book

CPR.woundState = {
  notWounded: "CPR.global.woundState.notWounded",
  lightlyWounded: "CPR.global.woundState.lightlyWounded",
  seriouslyWounded: "CPR.global.woundState.seriouslyWounded",
  mortallyWounded: "CPR.global.woundState.mortallyWounded",
  dead: "CPR.global.woundState.dead",
};

// Sorted A-Z
CPR.equipped = {
  carried: "CPR.global.equipState.carried",
  equipped: "CPR.global.equipState.equipped",
  owned: "CPR.global.equipState.owned",
};



CPR.containerType = {
  shop: "CPR.containerSheet.containerType.shop",
  loot: "CPR.containerSheet.containerType.loot",
  stash: "CPR.containerSheet.containerType.stash",
  custom: "CPR.containerSheet.containerType.custom",
};



CPR.roleSpecialOptions = {
  "--": "CPR.global.generic.notApplicable",
  varying: "CPR.global.generic.varying",
};



CPR.eraModes = {
  2077: "CPR.settings.eraMode.2077",
  2045: "CPR.settings.eraMode.2045",
};

  CPR.themes = {
    auto: "CPR.settings.theme.name.auto",
    nightcity: "CPR.settings.theme.name.nightcity",
    silverhand: "CPR.settings.theme.name.silverhand",
    blackwall: "CPR.settings.theme.name.blackwall",
    afterlife: "CPR.settings.theme.name.afterlife",
    aldecaldos: "CPR.settings.theme.name.aldecaldos",
    valentinos: "CPR.settings.theme.name.valentinos",
    trauma: "CPR.settings.theme.name.trauma",
    arasaka: "CPR.settings.theme.name.arasaka",
    militech: "CPR.settings.theme.name.militech",
    kiroshi: "CPR.settings.theme.name.kiroshi",
    street: "CPR.settings.theme.name.street",
    dark: "CPR.settings.theme.name.dark",
    light: "CPR.settings.theme.name.light",
  };

CPR.migrationDocTypes = {
  items: "CPR.migration.docType.items",
  actors: "CPR.migration.docType.actors",
  scenes: "CPR.migration.docType.scenes",
  tokens: "CPR.migration.docType.tokens",
  packs: "CPR.migration.docType.packs",
  packDocuments: "CPR.migration.docType.packDocuments",
};

/**
 * Module ids to be ignored by migration wizard.
 */
CPR.migrationIgnoredModules = [
  ...(DEV_MODE.migrations.migrateDlcCompendia ? [] : [CPR.dlcModuleId]),
];

}
