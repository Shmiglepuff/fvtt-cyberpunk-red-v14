import * as CPRRolls from "../../../rolls/cpr-rolls.js";
import CPRChat from "../../../chat/cpr-chat.js";
import SystemUtils from "../../../utils/cpr-systemUtils.js";

/**
 * Sheet roll dispatching and fire-mode checkbox handling for CPRActorSheet.
 */

export function getItemIdFromEvent(event) {
  return SystemUtils.GetEventDatum(event, "data-item-id");
}

export function getFireCheckboxMode(actor, event) {
  const weaponID = SystemUtils.GetEventDatum(event, "data-item-id");
  const box = actor.getFlag(game.system.id, `firetype-${weaponID}`);
  return box || CPRRolls.rollTypes.ATTACK;
}

export async function handleFireCheckboxToggle(sheet, event) {
  const weaponID = SystemUtils.GetEventDatum(event, "data-item-id");
  const firemode = SystemUtils.GetEventDatum(event, "data-fire-mode");
  if (!weaponID || !firemode) return;

  const flag = sheet.actor.getFlag(game.system.id, `firetype-${weaponID}`);

  // `sheet.token` is already a TokenDocument in Foundry v14.
  if (sheet.token && firemode === "autofire") {
    const weapon = sheet.actor.items.get(weaponID);
    const weaponDvTable = weapon?.system?.dvTable ?? "";
    const tokenDvFlag = sheet.token.getFlag(game.system.id, "cprDvTable");
    const currentDvTable = weaponDvTable || tokenDvFlag?.name || "";

    if (currentDvTable) {
      const dvTableName = currentDvTable.replace(" (Autofire)", "");
      const dvTables = await SystemUtils.GetDvTables();
      const afTable = dvTables.find(
        (table) =>
          table.name.includes(dvTableName) && table.name.includes("Autofire"),
      );

      let newDvTable = currentDvTable;
      if (afTable) {
        newDvTable = flag === firemode ? dvTableName : afTable.name;
      }
      if (sheet.token.object) {
        await SystemUtils.SetDvTable(sheet.token.object, newDvTable);
      }
    }
  }

  if (flag === firemode) {
    await sheet.actor.unsetFlag(game.system.id, `firetype-${weaponID}`);
  } else {
    await sheet.actor.setFlag(game.system.id, `firetype-${weaponID}`, firemode);
  }
}

export async function handleSheetRoll(sheet, event) {
  let rollType = SystemUtils.GetEventDatum(event, "data-roll-type");
  let cprRoll;
  let item = null;

  switch (rollType) {
    case CPRRolls.rollTypes.DEATHSAVE:
    case CPRRolls.rollTypes.FACEDOWN:
    case CPRRolls.rollTypes.STAT: {
      const rollName = SystemUtils.GetEventDatum(event, "data-roll-title");
      if (
        rollType === CPRRolls.rollTypes.STAT &&
        rollName === "luck" &&
        game.settings.get(game.system.id, "homebrewLuckRoll")
      ) {
        rollType = CPRRolls.rollTypes.LUCKROLL;
      }
      cprRoll = sheet.actor.createRoll(rollType, rollName);
      break;
    }
    case CPRRolls.rollTypes.ROLEABILITY: {
      const itemId = getItemIdFromEvent(event);
      const rollSubType = SystemUtils.GetEventDatum(event, "data-roll-subtype");
      const subRoleName = SystemUtils.GetEventDatum(event, "data-roll-title");
      item = sheet.actor.getOwnedItem(itemId);
      if (!item) return;
      cprRoll = item.createRoll(rollType, sheet.actor, {
        rollSubType,
        subRoleName,
      });
      break;
    }
    case CPRRolls.rollTypes.SKILL: {
      const itemId = getItemIdFromEvent(event);
      item = sheet.actor.getOwnedItem(itemId);
      if (!item) return;
      cprRoll = item.createRoll(rollType, sheet.actor);
      break;
    }
    case CPRRolls.rollTypes.DAMAGE: {
      const itemId = getItemIdFromEvent(event);
      item = sheet.actor.getOwnedItem(itemId);
      if (!item) return;
      const damageType = getFireCheckboxMode(sheet.actor, event);
      cprRoll = item.createRoll(rollType, sheet.actor, { damageType });
      if (cprRoll && damageType === CPRRolls.rollTypes.AIMED) {
        cprRoll.location =
          sheet.actor.getFlag(game.system.id, "aimedLocation") ||
          cprRoll.location;
      }
      break;
    }
    case CPRRolls.rollTypes.ATTACK: {
      const itemId = getItemIdFromEvent(event);
      item = sheet.actor.getOwnedItem(itemId);
      if (!item) return;
      rollType = getFireCheckboxMode(sheet.actor, event);
      cprRoll = item.createRoll(rollType, sheet.actor);
      break;
    }
    case CPRRolls.rollTypes.INTERFACEABILITY: {
      const interfaceAbility = SystemUtils.GetEventDatum(
        event,
        "data-interface-ability",
      );
      const cyberdeckId = SystemUtils.GetEventDatum(event, "data-cyberdeck-id");
      const cyberdeck = sheet.actor.getOwnedItem(cyberdeckId);
      if (!cyberdeck) return;
      item = cyberdeck;
      const netRoleItem = sheet.actor.itemTypes.role.find(
        (r) => r.id === sheet.actor.system.roleInfo.activeNetRole,
      );
      if (!netRoleItem) {
        SystemUtils.DisplayMessage(
          "error",
          SystemUtils.Localize("CPR.messages.noNetrunningRoleConfigured"),
        );
        return;
      }
      cprRoll = cyberdeck.createRoll(rollType, sheet.actor, {
        interfaceAbility,
        cyberdeck,
        netRoleItem,
      });
      break;
    }
    case CPRRolls.rollTypes.CYBERDECKPROGRAM: {
      const programId = SystemUtils.GetEventDatum(event, "data-program-id");
      const cyberdeckId = SystemUtils.GetEventDatum(event, "data-cyberdeck-id");
      const executionType = SystemUtils.GetEventDatum(
        event,
        "data-execution-type",
      );
      const cyberdeck = sheet.actor.getOwnedItem(cyberdeckId);
      if (!cyberdeck) return;
      item = cyberdeck;
      const netRoleItem = sheet.actor.itemTypes.role.find(
        (r) => r.id === sheet.actor.system.roleInfo.activeNetRole,
      );
      if (!netRoleItem) {
        SystemUtils.DisplayMessage(
          "error",
          SystemUtils.Localize("CPR.messages.noNetrunningRoleConfigured"),
        );
        return;
      }
      cprRoll = cyberdeck.createRoll(rollType, sheet.actor, {
        cyberdeckId,
        programId,
        executionType,
        netRoleItem,
      });
      break;
    }
    default:
      return;
  }

  if (!cprRoll) return;

  const keepRolling = await cprRoll.handleRollDialog(event, sheet.actor, item);
  if (!keepRolling) return;

  if (item !== null && sheet.actor.isOwner) {
    cprRoll = await item.confirmRoll(cprRoll);
  }

  await cprRoll.roll();

  if (cprRoll instanceof CPRRolls.CPRDeathSaveRoll) {
    cprRoll.saveResult = sheet.actor.isOwner
      ? await sheet.actor.processDeathSave(cprRoll)
      : cprRoll.initialRoll !== 10 &&
          cprRoll.resultTotal < sheet.actor.system.stats.body.value
        ? SystemUtils.Localize("CPR.rolls.success")
        : SystemUtils.Localize("CPR.rolls.failed");
  }
  if (cprRoll instanceof CPRRolls.CPRLuckRoll) {
    cprRoll.saveResult = cprRoll.computeSaveResult();
  }

  if (
    sheet.actor.isOwner &&
    Number.isInteger(cprRoll.luck) &&
    cprRoll.luck > 0
  ) {
    const luckStat = sheet.actor.system.stats.luck.value;
    await sheet.actor.update({
      "system.stats.luck.value": Math.max(0, luckStat - cprRoll.luck),
    });
  }

  const token = sheet.token?.id ?? null;
  const targetedTokens = SystemUtils.getUserTargetedOrSelected("targeted");

  cprRoll.entityData = {
    actor: sheet.actor.id,
    token,
    tokens: targetedTokens,
  };
  if (item) {
    cprRoll.entityData.item = item.id;
  }
  await CPRChat.RenderRollCard(cprRoll);

  if (sheet.actor.isOwner && cprRoll instanceof CPRRolls.CPRAimedAttackRoll) {
    await sheet.actor.setFlag(game.system.id, "aimedLocation", cprRoll.location);
  }
}
