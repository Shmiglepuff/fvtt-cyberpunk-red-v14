import { CPRSkillRoll } from "./cpr-check-rolls.js";

/**
 * Standard attack roll with weapon context for linked damage cards.
 */
export class CPRAttackRoll extends CPRSkillRoll {
  static create(
    attackName,
    statName,
    statValue,
    skillName,
    skillValue,
    weaponType,
  ) {
    const roll = super.create(statName, statValue, skillName, skillValue);
    roll.rollTitle = `${attackName}`;
    roll.weaponType = weaponType;
    roll.location = "body";
    roll.rollCard = `systems/${game.system.id}/templates/chat/cpr-attack-rollcard.hbs`;
    return roll;
  }
}

/**
 * Aimed attack: applies -8 penalty and defaults target location to head.
 */
export class CPRAimedAttackRoll extends CPRAttackRoll {
  static create(
    weaponName,
    statName,
    statValue,
    skillName,
    skillValue,
    weaponType,
  ) {
    const roll = super.create(
      weaponName,
      statName,
      statValue,
      skillName,
      skillValue,
      weaponType,
    );
    roll.rollTitle = `${weaponName}`;
    roll.rollCard = `systems/${game.system.id}/templates/chat/cpr-aimed-attack-rollcard.hbs`;
    roll.addMod([{ value: -8, source: "Aimed Shot Penalty" }]);
    roll.location = "head";
    return roll;
  }
}

/**
 * Autofire attack roll.
 */
export class CPRAutofireRoll extends CPRAttackRoll {
  static create(
    weaponName,
    statName,
    statValue,
    skillName,
    skillValue,
    weaponType,
  ) {
    const roll = super.create(
      weaponName,
      statName,
      statValue,
      skillName,
      skillValue,
      weaponType,
    );
    roll.rollTitle = `${weaponName}`;
    roll.rollCard = `systems/${game.system.id}/templates/chat/cpr-autofire-rollcard.hbs`;
    return roll;
  }
}

/**
 * Suppressive fire attack roll.
 */
export class CPRSuppressiveFireRoll extends CPRAttackRoll {
  static create(
    weaponName,
    statName,
    statValue,
    skillName,
    skillValue,
    weaponType,
  ) {
    const roll = super.create(
      weaponName,
      statName,
      statValue,
      skillName,
      skillValue,
      weaponType,
    );
    roll.rollTitle = `${weaponName}`;
    roll.rollCard = `systems/${game.system.id}/templates/chat/cpr-suppressive-fire-rollcard.hbs`;
    return roll;
  }
}
