const ITEM_DEFAULT_ICONS = Object.freeze({
  ammo: "Default_Ammo.svg",
  armor: "Default_Armor.svg",
  clothing: "Default_Clothing.svg",
  criticalInjury: "Default_Critical_Injury.svg",
  cyberdeck: "Default_Cyberdeck.svg",
  cyberware: "Default_Cyberware.svg",
  gear: "Default_Gear.svg",
  netarch: "Default_Net_Architecture.svg",
  program: "Default_Program.svg",
  role: "Default_Role.svg",
  skill: "Default_Skill.svg",
  vehicle: "Default_Vehicle.svg",
  weapon: "Default_Weapon.svg",
});

const ACTOR_DEFAULT_ICONS = Object.freeze({
  blackIce: "default-blackice.svg",
  container: "Default_Container.svg",
  demon: "default-demon.svg",
  mook: "Default_Mook.svg",
});

export function SetUserSetting(type, name, value, extraSettings) {
  const existing = game.settings.get(game.system.id, "userSettings");
  const userSettings = existing ? foundry.utils.deepClone(existing) : {};

  if (type === "sheetConfig") {
    const settingKey = `${extraSettings}-${name}`;
    userSettings.sheetConfig ??= {};
    userSettings.sheetConfig[settingKey] = value;
  } else {
    userSettings[name] = value;
  }

  return game.settings.set(game.system.id, "userSettings", userSettings);
}

export function GetUserSetting(type, name, extraSettings) {
  const userSettings = game.settings.get(game.system.id, "userSettings") || {};
  if (type === "sheetConfig") {
    return userSettings.sheetConfig?.[`${extraSettings}-${name}`];
  }
  return userSettings[name];
}

export function GetDefaultImage(foundryObject, objectType) {
  const basePath = `systems/${game.system.id}/icons/compendium/default`;
  if (foundryObject === "Item") {
    const file = ITEM_DEFAULT_ICONS[objectType] ?? "Default_Gear.svg";
    return `${basePath}/${file}`;
  }
  if (foundryObject === "Actor") {
    const file =
      ACTOR_DEFAULT_ICONS[objectType] ?? "Default_CPR_Mystery_Man.svg";
    return `${basePath}/${file}`;
  }
  return "";
}

export function getPrototypeChain(objectData) {
  const prototypeChain = [];
  let currentPrototype = objectData;
  while (currentPrototype) {
    currentPrototype = Object.getPrototypeOf(currentPrototype);
    if (currentPrototype && currentPrototype.constructor.name !== "Object") {
      prototypeChain.push(currentPrototype.constructor.name);
    }
  }
  return prototypeChain;
}

export function getUserTargetedOrSelected(targetedOrSelected) {
  const tokens =
    targetedOrSelected === "selected"
      ? [...(canvas?.tokens?.controlled ?? [])]
      : Array.from(game.user?.targets ?? []);
  tokens.sort((a, b) => a.name.localeCompare(b.name, game.i18n?.lang));
  return tokens;
}
