export default function applyItemsConfig(CPR) {
CPR.weaponTypes = {
  assaultRifle: "CPR.global.weaponType.assaultRifle",
  bow: "CPR.global.weaponType.bowsAndCrossbows",
  grenadeLauncher: "CPR.global.weaponType.grenadeLauncher",
  heavyMelee: "CPR.global.weaponType.heavyMeleeWeapon",
  heavyPistol: "CPR.global.weaponType.heavyPistol",
  heavySmg: "CPR.global.weaponType.heavySmg",
  lightMelee: "CPR.global.weaponType.lightMeleeWeapon",
  martialArts: "CPR.global.weaponType.martialArts",
  medMelee: "CPR.global.weaponType.mediumMeleeWeapon",
  medPistol: "CPR.global.weaponType.mediumPistol",
  rocketLauncher: "CPR.global.weaponType.rocketLauncher",
  shotgun: "CPR.global.weaponType.shotgun",
  smg: "CPR.global.weaponType.smg",
  sniperRifle: "CPR.global.weaponType.sniperRifle",
  thrownWeapon: "CPR.global.weaponType.thrownWeapon",
  unarmed: "CPR.global.weaponType.unarmed",
  vHeavyMelee: "CPR.global.weaponType.veryHeavyMeleeWeapon",
  vHeavyPistol: "CPR.global.weaponType.veryHeavyPistol",
};

CPR.weaponTechTypes = {
  standard: "CPR.global.weaponTechType.standard",
  power: "CPR.global.weaponTechType.power",
  tech: "CPR.global.weaponTechType.tech",
  smart: "CPR.global.weaponTechType.smart",
};

// Sorted A-Z, with custom at the end
CPR.ammoVarieties = {
  arrow: "CPR.global.ammo.variety.arrow",
  battery: "CPR.global.ammo.variety.battery",
  grenade: "CPR.global.ammo.variety.grenade",
  heavyPistol: "CPR.global.ammo.variety.heavyPistol",
  medPistol: "CPR.global.ammo.variety.mediumPistol",
  paintball: "CPR.global.ammo.variety.paintball",
  rifle: "CPR.global.ammo.variety.rifle",
  rocket: "CPR.global.ammo.variety.rocket",
  shotgunShell: "CPR.global.ammo.variety.shell",
  shotgunSlug: "CPR.global.ammo.variety.slug",
  vHeavyPistol: "CPR.global.ammo.variety.veryHeavyPistol",
  custom: "CPR.global.ammo.variety.custom",
};

CPR.attackableCritFailEffects = {
  destroyed: "CPR.itemSheet.critFailEffect.destroyed",
  destroyedBeyondRepair: "CPR.itemSheet.critFailEffect.destroyedBeyondRepair",
  jammed: "CPR.itemSheet.critFailEffect.jam",
  coinToss: "CPR.itemSheet.critFailEffect.coinToss",
};

// Sorted A-Z, with basic at the start and special at the end
CPR.ammoTypes = {
  basic: "CPR.global.ammo.type.basic",
  acid: "CPR.global.ammo.type.acid",
  armorPiercing: "CPR.global.ammo.type.armorPiercing",
  biotoxin: "CPR.global.ammo.type.biotoxin",
  emp: "CPR.global.ammo.type.emp",
  expansive: "CPR.global.ammo.type.expansive",
  flashbang: "CPR.global.ammo.type.flashBang",
  incendiary: "CPR.global.ammo.type.incendiary",
  poison: "CPR.global.ammo.type.poison",
  rubber: "CPR.global.ammo.type.rubber",
  sleep: "CPR.global.ammo.type.sleep",
  smart: "CPR.global.ammo.type.smart",
  smoke: "CPR.global.ammo.type.smoke",
  teargas: "CPR.global.ammo.type.tearGas",
  special: "CPR.global.ammo.type.special",
};

CPR.ammoDamageOverrideModes = {
  none: "CPR.global.generic.no",
  set: "CPR.global.generic.set",
  modify: "CPR.global.generic.modify",
};

CPR.ammoAutofireOverrideModes = {
  none: "CPR.global.generic.no",
  set: "CPR.global.generic.set",
  modify: "CPR.global.generic.modify",
};

CPR.inventoryCategories = {
  weapon: "CPR.global.itemTypes.weapon",
  ammo: "CPR.global.itemTypes.ammo",
  armor: "CPR.global.itemTypes.armor",
  cyberware: "CPR.global.itemTypes.cyberware",
  drug: "CPR.global.itemTypes.drug",
  gear: "CPR.global.itemTypes.gear",
  clothing: "CPR.global.itemTypes.clothing",
  vehicle: "CPR.global.itemTypes.vehicle",
  cyberdeck: "CPR.global.itemTypes.cyberdeck",
  program: "CPR.global.itemTypes.program",
  itemUpgrade: "CPR.global.itemTypes.itemUpgrade",
  netarch: "CPR.global.itemTypes.netArchitecture",
};

// Sorted A-Z
CPR.objectTypes = {
  ammo: "CPR.global.itemTypes.ammo",
  armor: "CPR.global.itemTypes.armor",
  clothing: "CPR.global.itemTypes.clothing",
  criticalInjury: "CPR.global.itemTypes.criticalInjury",
  cyberdeck: "CPR.global.itemTypes.cyberdeck",
  cyberware: "CPR.global.itemTypes.cyberware",
  drug: "CPR.global.itemTypes.drug",
  gear: "CPR.global.itemTypes.gear",
  itemUpgrade: "CPR.global.itemTypes.itemUpgrade",
  netarch: "CPR.global.itemTypes.netArchitecture",
  program: "CPR.global.itemTypes.program",
  role: "CPR.global.itemTypes.role",
  skill: "CPR.global.itemTypes.skill",
  vehicle: "CPR.global.itemTypes.vehicle",
  weapon: "CPR.global.itemTypes.weapon",
};

// The item types item upgrades can target, using the shared object-type labels.
CPR.itemUpgradeTypes = {
  armor: CPR.objectTypes.armor,
  clothing: CPR.objectTypes.clothing,
  cyberdeck: CPR.objectTypes.cyberdeck,
  cyberware: CPR.objectTypes.cyberware,
  gear: CPR.objectTypes.gear,
  vehicle: CPR.objectTypes.vehicle,
  weapon: CPR.objectTypes.weapon,
};

// Sorted A-Z
CPR.clothingVarieties = {
  asiaPop: "CPR.global.clothing.style.asiaPop",
  bagLadyChic: "CPR.global.clothing.style.bagLadyChic",
  bohemian: "CPR.global.clothing.style.bohemian",
  businesswear: "CPR.global.clothing.style.businessWear",
  gangColors: "CPR.global.clothing.style.gangColors",
  genericChic: "CPR.global.clothing.style.genericChic",
  highFashion: "CPR.global.clothing.style.highFashion",
  leisurewear: "CPR.global.clothing.style.leisureWear",
  nomadLeathers: "CPR.global.clothing.style.nomadLeathers",
  urbanFlash: "CPR.global.clothing.style.urbanFlash",
};

// Sorted A-Z
CPR.clothingTypes = {
  bottoms: "CPR.global.clothing.type.bottoms",
  contactLenses: "CPR.global.clothing.type.contactLenses",
  footwear: "CPR.global.clothing.type.footWear",
  glasses: "CPR.global.clothing.type.glasses",
  hats: "CPR.global.clothing.type.hats",
  jacket: "CPR.global.clothing.type.jacket",
  jewelry: "CPR.global.clothing.type.jewelry",
  mirrorshades: "CPR.global.clothing.type.mirrorshades",
  top: "CPR.global.clothing.type.top",
};

//
CPR.cyberwareTypes = {
  cyberAudioSuite: "CPR.global.cyberwareType.cyberAudioSuite",
  cyberEye: "CPR.global.cyberwareType.cyberEye",
  cyberArm: "CPR.global.cyberwareType.cyberArm",
  cyberLeg: "CPR.global.cyberwareType.cyberLeg",
  neuralWare: "CPR.global.cyberwareType.neuralware",
  cyberwareInternal: "CPR.global.cyberwareType.cyberwareInternal",
  cyberwareExternal: "CPR.global.cyberwareType.cyberwareExternal",
  fashionware: "CPR.global.cyberwareType.fashionware",
  borgware: "CPR.global.cyberwareType.borgware",
};

CPR.cyberwareInstallList = {
  mall: "CPR.global.cyberwareInstall.mall",
  clinic: "CPR.global.cyberwareInstall.clinic",
  hospital: "CPR.global.cyberwareInstall.hospital",
  notApplicable: "CPR.global.generic.notApplicable",
};

CPR.cyberwareHumanityLossType = {
  roll: "CPR.dialog.installCyberware.roll",
  static: "CPR.dialog.installCyberware.static",
  none: "CPR.dialog.installCyberware.none",
};


CPR.itemPriceCategory = {
  free: "CPR.global.priceCategory.free",
  dirtCheap: "CPR.global.priceCategory.dirtCheap",
  cheap: "CPR.global.priceCategory.cheap",
  everyday: "CPR.global.priceCategory.everyday",
  costly: "CPR.global.priceCategory.costly",
  premium: "CPR.global.priceCategory.premium",
  expensive: "CPR.global.priceCategory.expensive",
  veryExpensive: "CPR.global.priceCategory.veryExpensive",
  luxury: "CPR.global.priceCategory.luxury",
  superLuxury: "CPR.global.priceCategory.superLuxury",
};

CPR.itemPriceCategoryMap = {
  free: 0,
  dirtCheap: 5,
  cheap: 10,
  everyday: 20,
  costly: 50,
  premium: 100,
  expensive: 500,
  veryExpensive: 1000,
  luxury: 5000,
  superLuxury: 10000,
};

CPR.itemQuality = {
  standard: "CPR.global.itemQuality.standard",
  poor: "CPR.global.itemQuality.poor",
  excellent: "CPR.global.itemQuality.excellent",
};


CPR.upgradableDataPoints = {
  upgradeConfig: {
    configurableTypes: {
      modifier: "CPR.itemSheet.itemUpgrade.modifier",
      override: "CPR.itemSheet.itemUpgrade.override",
    },
  },
  weapon: {
    damage: {
      type: "modifier",
      value: 0,
      isSituational: false,
      onByDefault: false,
      localization: "CPR.global.generic.damage",
    },
    rof: {
      type: "modifier",
      value: 0,
      localization: "CPR.itemSheet.weapon.rof",
    },
    attackmod: {
      type: "modifier",
      value: 0,
      isSituational: false,
      onByDefault: false,
      localization: "CPR.itemSheet.weapon.attackMod",
    },
    magazine: {
      type: "override",
      value: 0,
      localization: "CPR.itemSheet.weapon.magazine",
    },
    secondaryWeapon: {
      type: "item",
      configured: false,
      localization: "CPR.itemSheet.itemUpgrade.isSecondaryWeapon",
    },
  },
  vehicle: {
    sdp: {
      type: "modifier",
      value: 0,
      localization: "CPR.itemSheet.vehicle.sdp",
    },
    seats: {
      type: "modifier",
      value: 0,
      localization: "CPR.itemSheet.vehicle.seats",
    },
    speedCombat: {
      type: "modifier",
      value: 0,
      localization: "CPR.itemSheet.vehicle.combatSpeed",
    },
  },
  cyberware: {
    secondaryWeapon: {
      type: "item",
      configured: false,
      localization: "CPR.itemSheet.itemUpgrade.isSecondaryWeapon",
    },
  },
  cyberdeck: {
    slots: {
      type: "modifier",
      value: 0,
      localization: "CPR.global.generic.slots",
    },
  },
  armor: {
    bodySp: {
      type: "modifier",
      value: 0,
      localization: "CPR.itemSheet.armor.bodyArmorSp",
    },
    headSp: {
      type: "modifier",
      value: 0,
      localization: "CPR.itemSheet.armor.headArmorSp",
    },
    shieldHp: {
      type: "modifier",
      value: 0,
      localization: "CPR.itemSheet.itemUpgrade.shieldHp",
    },
  },
  clothing: {},
  gear: {},
};

}
