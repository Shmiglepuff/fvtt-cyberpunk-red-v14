export default function applyEffectsConfig(CPR) {
CPR.universalBonuses = {
  attack: "CPR.universalBonuses.attack",
  damage: "CPR.universalBonuses.damage",
  damageReduction: "CPR.universalBonuses.damageReduction",
  initiative: "CPR.universalBonuses.initiative",
  fumbleRecovery: "CPR.universalBonuses.fumbleRecovery",
};

// Keyed by v14 ActiveEffect change type (previously the numeric modes).
CPR.effectModifierModes = {
  multiply: "CPR.effectSheet.modifiers.multiply",
  add: "CPR.effectSheet.modifiers.addSubtract",
  downgrade: "CPR.effectSheet.modifiers.lowerOf",
  upgrade: "CPR.effectSheet.modifiers.higherOf",
  override: "CPR.effectSheet.modifiers.override",
};

CPR.effectUses = {
  always: "CPR.effectSheet.uses.always",
  carried: "CPR.effectSheet.uses.carried",
  equipped: "CPR.effectSheet.uses.equipped",
  installed: "CPR.effectSheet.uses.installed",
  rezzed: "CPR.effectSheet.uses.rezzed",
  snorted: "CPR.effectSheet.uses.snorted",
  toggled: "CPR.effectSheet.uses.toggled",
};

// The following item types have the upgradable template:
//  *ammo, armor, cyberware, cyberdeck, *gear, clothing, weapon, vehicle

CPR.activeEffectCategories = {
  combat: "CPR.effectSheet.keyCategory.combat",
  netrun: "CPR.effectSheet.keyCategory.netrun",
  role: "CPR.effectSheet.keyCategory.role",
  skill: "CPR.effectSheet.keyCategory.skill",
  stat: "CPR.effectSheet.keyCategory.stat",
  misc: "CPR.effectSheet.keyCategory.misc",
  custom: "CPR.effectSheet.keyCategory.custom",
};

CPR.activeEffectKeys = {
  combat: {
    "bonuses.hands": "CPR.effectSheet.combat.stats.numberOfHands",
    "bonuses.initiative": "CPR.effectSheet.combat.stats.initiative",
    "bonuses.maxHumanity": "CPR.effectSheet.combat.stats.maxHumanity",
    "bonuses.maxHp": "CPR.effectSheet.combat.stats.maxHp",
    "bonuses.deathSavePenalty": "CPR.effectSheet.combat.stats.deathPenalty",
    "bonuses.universalAttack": "CPR.effectSheet.combat.stats.universalAttack",
    "bonuses.universalDamage": "CPR.effectSheet.combat.stats.universalDamage",
    "bonuses.universalDamageReduction":
      "CPR.effectSheet.combat.stats.universalDamageReduction",
    "bonuses.aimedShot": "CPR.effectSheet.combat.stats.aimedShot",
    "bonuses.singleShot": "CPR.effectSheet.combat.stats.singleShot",
    "bonuses.melee": "CPR.effectSheet.combat.stats.melee",
    "bonuses.ranged": "CPR.effectSheet.combat.stats.ranged",
    "bonuses.autofire": "CPR.effectSheet.combat.stats.autofire",
    "bonuses.suppressive": "CPR.effectSheet.combat.stats.suppressive",
    "bonuses.run": "CPR.effectSheet.combat.stats.runSpeed",
    "bonuses.walk": "CPR.effectSheet.combat.stats.walkSpeed",
  },
  netrun: {
    "bonuses.attack": "CPR.effectSheet.netrun.attack",
    "bonuses.defense": "CPR.effectSheet.netrun.defense",
    "bonuses.brainDamageReduction":
      "CPR.effectSheet.netrun.brainDamageReduction",
    "bonuses.perception_net": "CPR.effectSheet.netrun.perception",
    "bonuses.rez": "CPR.effectSheet.netrun.rez",
    "bonuses.speed": "CPR.effectSheet.netrun.speed",
    "bonuses.backdoor": "CPR.global.role.netrunner.interfaceAbility.backdoor",
    "bonuses.cloak": "CPR.global.role.netrunner.interfaceAbility.cloak",
    "bonuses.control": "CPR.global.role.netrunner.interfaceAbility.control",
    "bonuses.eyedee": "CPR.global.role.netrunner.interfaceAbility.eyedee",
    "bonuses.pathfinder":
      "CPR.global.role.netrunner.interfaceAbility.pathfinder",
    "bonuses.scanner": "CPR.global.role.netrunner.interfaceAbility.scanner",
    "bonuses.slide": "CPR.global.role.netrunner.interfaceAbility.slide",
    "bonuses.virus": "CPR.global.role.netrunner.interfaceAbility.virus",
    "bonuses.zap": "CPR.global.role.netrunner.interfaceAbility.zap",
  },
  role: {
    "bonuses.teamwork": "CPR.effectSheet.roleAbility.exec.teamwork",
    "bonuses.operator": "CPR.effectSheet.roleAbility.fixer.operator",
    "bonuses.backup": "CPR.effectSheet.roleAbility.lawman.backup",
    "bonuses.credibility": "CPR.effectSheet.roleAbility.media.credibility",
    "bonuses.medicalTechCryosystemOperation":
      "CPR.effectSheet.roleAbility.medtech.cryo",
    "bonuses.medicalTechPharmaceuticals":
      "CPR.effectSheet.roleAbility.medtech.pharma",
    "bonuses.medicalTechSkill":
      "CPR.effectSheet.roleAbility.medtech.medicalTechSkill",
    "bonuses.medicine": "CPR.effectSheet.roleAbility.medtech.medicine",
    "bonuses.surgery": "CPR.effectSheet.roleAbility.medtech.surgery",
    "bonuses.surgerySkill": "CPR.effectSheet.roleAbility.medtech.surgerySkill",
    "bonuses.interface": "CPR.effectSheet.roleAbility.netrunner.interface",
    "bonuses.moto": "CPR.effectSheet.roleAbility.nomad.moto",
    "bonuses.charismaticImpact":
      "CPR.effectSheet.roleAbility.rockerboy.charismaticImpact",
    "bonuses.combatAwareness":
      "CPR.effectSheet.roleAbility.solo.combatAwareness",
    "bonuses.damageDeflection":
      "CPR.effectSheet.roleAbility.solo.damageDeflection",
    "bonuses.fumbleRecovery": "CPR.effectSheet.roleAbility.solo.fumbleRecovery",
    "bonuses.initiativeReaction":
      "CPR.effectSheet.roleAbility.solo.initiativeReaction",
    "bonuses.precisionAttack":
      "CPR.effectSheet.roleAbility.solo.precisionAttack",
    "bonuses.spotWeakness": "CPR.effectSheet.roleAbility.solo.spotWeakness",
    "bonuses.threatDetection":
      "CPR.effectSheet.roleAbility.solo.threatDetection",
    "bonuses.fabricationExpertise":
      "CPR.effectSheet.roleAbility.tech.fabricationExpertise",
    "bonuses.fieldExpertise": "CPR.effectSheet.roleAbility.tech.fieldExpertise",
    "bonuses.inventionExpertise":
      "CPR.effectSheet.roleAbility.tech.inventionExpertise",
    "bonuses.maker": "CPR.effectSheet.roleAbility.tech.maker",
    "bonuses.upgradeExpertise":
      "CPR.effectSheet.roleAbility.tech.upgradeExpertise",
  },
  skill: {
    // Note this listing is expanded in cpr-active-effect-sheet.js (getSkillOptionConfigs), it is not used as-is
    "bonuses.accounting": "CPR.global.itemType.skill.accounting",
    "bonuses.acting": "CPR.global.itemType.skill.acting",
    "bonuses.airVehicleTech": "CPR.global.itemType.skill.airVehicleTech",
    "bonuses.animalHandling": "CPR.global.itemType.skill.animalHandling",
    "bonuses.archery": "CPR.global.itemType.skill.archery",
    "bonuses.athletics": "CPR.global.itemType.skill.athletics",
    "bonuses.autofire": "CPR.global.itemType.skill.autofire",
    "bonuses.basicTech": "CPR.global.itemType.skill.basicTech",
    "bonuses.brawling": "CPR.global.itemType.skill.brawling",
    "bonuses.bribery": "CPR.global.itemType.skill.bribery",
    "bonuses.bureaucracy": "CPR.global.itemType.skill.bureaucracy",
    "bonuses.business": "CPR.global.itemType.skill.business",
    "bonuses.composition": "CPR.global.itemType.skill.composition",
    "bonuses.concealOrRevealObject":
      "CPR.global.itemType.skill.concealOrRevealObject",
    "bonuses.concentration": "CPR.global.itemType.skill.concentration",
    "bonuses.contortionist": "CPR.global.itemType.skill.contortionist",
    "bonuses.conversation": "CPR.global.itemType.skill.conversation",
    "bonuses.criminology": "CPR.global.itemType.skill.criminology",
    "bonuses.cryptography": "CPR.global.itemType.skill.cryptography",
    "bonuses.cybertech": "CPR.global.itemType.skill.cybertech",
    "bonuses.dance": "CPR.global.itemType.skill.dance",
    "bonuses.deduction": "CPR.global.itemType.skill.deduction",
    "bonuses.demolitions": "CPR.global.itemType.skill.demolitions",
    "bonuses.driveLandVehicle": "CPR.global.itemType.skill.driveLandVehicle",
    "bonuses.education": "CPR.global.itemType.skill.education",
    "bonuses.electronicsAndSecurityTech":
      "CPR.global.itemType.skill.electronicsAndSecurityTech",
    "bonuses.endurance": "CPR.global.itemType.skill.endurance",
    "bonuses.evasion": "CPR.global.itemType.skill.evasion",
    "bonuses.firstAid": "CPR.global.itemType.skill.firstAid",
    "bonuses.forgery": "CPR.global.itemType.skill.forgery",
    "bonuses.gamble": "CPR.global.itemType.skill.gamble",
    "bonuses.handgun": "CPR.global.itemType.skill.handgun",
    "bonuses.heavyWeapons": "CPR.global.itemType.skill.heavyWeapons",
    "bonuses.humanPerception": "CPR.global.itemType.skill.humanPerception",
    "bonuses.interrogation": "CPR.global.itemType.skill.interrogation",
    "bonuses.landVehicleTech": "CPR.global.itemType.skill.landVehicleTech",
    "bonuses.language": "CPR.global.itemType.skill.language",
    "bonuses.librarySearch": "CPR.global.itemType.skill.librarySearch",
    "bonuses.lipReading": "CPR.global.itemType.skill.lipReading",
    "bonuses.localExpert": "CPR.global.itemType.skill.localExpert",
    "bonuses.meleeWeapon": "CPR.global.itemType.skill.meleeWeapon",
    "bonuses.paintOrDrawOrSculpt":
      "CPR.global.itemType.skill.paintOrDrawOrSculpt",
    "bonuses.paramedic": "CPR.global.itemType.skill.paramedic",
    "bonuses.perception": "CPR.global.itemType.skill.perception",
    "bonuses.perceptionHearing": "CPR.effectSheet.skill.perceptionHearing",
    "bonuses.perceptionSight": "CPR.effectSheet.skill.perceptionSight",
    "bonuses.personalGrooming": "CPR.global.itemType.skill.personalGrooming",
    "bonuses.persuasion": "CPR.global.itemType.skill.persuasion",
    "bonuses.photographyAndFilm":
      "CPR.global.itemType.skill.photographyAndFilm",
    "bonuses.pickLock": "CPR.global.itemType.skill.pickLock",
    "bonuses.pickPocket": "CPR.global.itemType.skill.pickPocket",
    "bonuses.pilotAirVehicle": "CPR.global.itemType.skill.pilotAirVehicle",
    "bonuses.pilotSeaVehicle": "CPR.global.itemType.skill.pilotSeaVehicle",
    "bonuses.resistTortureOrDrugs":
      "CPR.global.itemType.skill.resistTortureOrDrugs",
    "bonuses.riding": "CPR.global.itemType.skill.riding",
    "bonuses.seaVehicleTech": "CPR.global.itemType.skill.seaVehicleTech",
    "bonuses.shoulderArms": "CPR.global.itemType.skill.shoulderArms",
    "bonuses.stealth": "CPR.global.itemType.skill.stealth",
    "bonuses.streetwise": "CPR.global.itemType.skill.streetwise",
    "bonuses.tactics": "CPR.global.itemType.skill.tactics",
    "bonuses.tracking": "CPR.global.itemType.skill.tracking",
    "bonuses.trading": "CPR.global.itemType.skill.trading",
    "bonuses.wardrobeAndStyle": "CPR.global.itemType.skill.wardrobeAndStyle",
    "bonuses.weaponstech": "CPR.global.itemType.skill.weaponstech",
    "bonuses.wildernessSurvival":
      "CPR.global.itemType.skill.wildernessSurvival",
  },
  stat: {
    "system.stats.int.value": "CPR.global.stats.int",
    "system.stats.ref.value": "CPR.global.stats.ref",
    "system.stats.dex.value": "CPR.global.stats.dex",
    "system.stats.tech.value": "CPR.global.stats.tech",
    "system.stats.cool.value": "CPR.global.stats.cool",
    "system.stats.will.value": "CPR.global.stats.will",
    "system.stats.luck.max": "CPR.global.stats.luckMax",
    "system.stats.move.value": "CPR.global.stats.move",
    "system.stats.body.value": "CPR.global.stats.body",
    "system.stats.emp.max": "CPR.global.stats.empMax",
  },
  misc: {
    "bonuses.allActions": "CPR.effectSheet.misc.allActions",
    "bonuses.allActionsHands": "CPR.effectSheet.misc.allActionsHands",
    "bonuses.allActionsSpeech": "CPR.effectSheet.misc.allActionsSpeech",
    "bonuses.hasPainSuppression": "CPR.effectSheet.misc.hasPainSuppression",
  },
};

CPR.defaultSituationalMods = {
  complimentarySkill: {
    value: 1,
    source: "CPR.rolls.defaultMods.complimentarySkill",
    id: "complimentarySkill-coreBook",
  },
  extraTime: {
    value: 1,
    source: "CPR.rolls.defaultMods.extraTime",
    id: "extraTime-coreBook",
  },
  lowLight: {
    value: -1,
    source: "CPR.rolls.defaultMods.lowLight",
    id: "lowLight-coreBook",
  },
  firstTime: {
    value: -1,
    source: "CPR.rolls.defaultMods.firstTime",
    id: "firstTime-coreBook",
  },
  complexTask: {
    value: -2,
    source: "CPR.rolls.defaultMods.complexTask",
    id: "complexTask-coreBook",
  },
  wrongTools: {
    value: -2,
    source: "CPR.rolls.defaultMods.wrongTools",
    id: "wrongTools-coreBook",
  },
  badSleep: {
    value: -2,
    source: "CPR.rolls.defaultMods.badSleep",
    id: "badSleep-coreBook",
  },
  extremeStress: {
    value: -2,
    source: "CPR.rolls.defaultMods.extremeStress",
    id: "extremeStress-coreBook",
  },
  exhausted: {
    value: -4,
    source: "CPR.rolls.defaultMods.exhausted",
    id: "exhausted-coreBook",
  },
  drunkSedated: {
    value: -4,
    source: "CPR.rolls.defaultMods.drunkSedated",
    id: "drunkSedated-coreBook",
  },
  sneakily: {
    value: -4,
    source: "CPR.rolls.defaultMods.sneakily",
    id: "sneakily-coreBook",
  },
  heavilyObscured: {
    value: -4,
    source: "CPR.rolls.defaultMods.heavilyObscured",
    id: "heavilyObscured-coreBook",
  },
};
}
