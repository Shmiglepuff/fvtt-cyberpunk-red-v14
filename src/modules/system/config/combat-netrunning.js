export default function applyCombatNetrunningConfig(CPR) {
CPR.criticalInjuryTables = {
  "Critical Injuries (Head)": "critical-injuries-head",
  "Critical Injuries (Body)": "critical-injuries-body",
};

CPR.netArchDifficulty = {
  basic: "CPR.dialog.netArchitectureRolltableSelection.basic",
  standard: "CPR.dialog.netArchitectureRolltableSelection.standard",
  uncommon: "CPR.dialog.netArchitectureRolltableSelection.uncommon",
  advanced: "CPR.dialog.netArchitectureRolltableSelection.advanced",
};

CPR.defaultCriticalInjuryTable = `${CPR.systemId}.internal_critical-injury-tables`;
CPR.defaultNetArchTable = `${CPR.systemId}.internal_net-rolltables`;
CPR.defaultDvTable = `${CPR.systemId}.internal_dv-tables`;
CPR.changelogCompendium = `${CPR.systemId}.other_changelog`;

CPR.criticalInjuryLocation = {
  body: "CPR.global.location.body",
  head: "CPR.global.location.head",
};

CPR.criticalInjuryQuickFix = {
  firstAidParamedic: "CPR.global.criticalInjury.firstAidOrParamedic",
  paramedic: "CPR.global.itemType.skill.paramedic",
  notApplicable: "CPR.global.generic.notApplicable",
};

CPR.criticalInjuryTreatment = {
  paramedicSurgery: "CPR.global.criticalInjury.paramedicOrSurgery",
  quickFix: "CPR.global.criticalInjury.quickfix",
  surgery: "CPR.global.role.medtech.ability.surgery",
};

CPR.aimedLocation = {
  head: "CPR.global.location.head",
  heldItem: "CPR.global.location.heldItem",
  leg: "CPR.global.location.leg",
};

CPR.damageLocation = {
  brain: "CPR.global.location.brain",
  head: "CPR.global.location.head",
  heldItem: "CPR.global.location.heldItem",
  leg: "CPR.global.location.leg",
};

CPR.blackIceType = {
  antipersonnel: "CPR.global.blackIce.type.antiPersonnel",
  antiprogram: "CPR.global.blackIce.type.antiProgram",
  other: "CPR.global.blackIce.type.other",
};

CPR.blackIceStatList = {
  per: "CPR.global.blackIce.stats.per",
  spd: "CPR.global.blackIce.stats.spd",
  atk: "CPR.global.blackIce.stats.atk",
  def: "CPR.global.blackIce.stats.def",
  rez: "CPR.global.generic.rez",
};

CPR.demonStatList = {
  rez: "CPR.global.generic.rez",
  interface: "CPR.global.role.netrunner.ability.interface",
  netactions: "CPR.global.demon.netActions",
  combatNumber: "CPR.global.demon.combatNumber",
};

CPR.programClassList = {
  antipersonnelattacker: "CPR.global.programClass.antiPersonnelAttacker",
  antiprogramattacker: "CPR.global.programClass.antiProgramAttacker",
  booster: "CPR.global.programClass.booster",
  defender: "CPR.global.programClass.defender",
  blackice: "CPR.global.programClass.blackice",
};

CPR.interfaceAbilities = {
  scanner: "CPR.global.role.netrunner.interfaceAbility.scanner",
  backdoor: "CPR.global.role.netrunner.interfaceAbility.backdoor",
  cloak: "CPR.global.role.netrunner.interfaceAbility.cloak",
  control: "CPR.global.role.netrunner.interfaceAbility.control",
  eyedee: "CPR.global.role.netrunner.interfaceAbility.eyedee",
  pathfinder: "CPR.global.role.netrunner.interfaceAbility.pathfinder",
  slide: "CPR.global.role.netrunner.interfaceAbility.slide",
  virus: "CPR.global.role.netrunner.interfaceAbility.virus",
  zap: "CPR.global.role.netrunner.interfaceAbility.zap",
};
}
