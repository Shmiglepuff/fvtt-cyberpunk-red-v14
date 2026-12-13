import SystemUtils from "../../../../utils/cpr-systemUtils.js";
import { cprFormPrompt } from "../../../../dialog/cpr-dialog.js";
import { getItemIdFromEvent } from "../sheet-rolls.js";

/**
 * Inline sheet field edits (skill level, item amount, weapon magazine,
 * role ability rank, eurobucks ledger, lifepath prompt) for CPRCharacterActorSheet.
 */

export async function promptSetLifepath(sheet) {
  const dialogData = await cprFormPrompt({
    data: foundry.utils.duplicate(sheet.actor.system.lifepath),
    title: SystemUtils.Localize("CPR.dialog.setLifepath.title"),
    template: `systems/${game.system.id}/templates/dialog/cpr-set-lifepath-prompt.hbs`,
  });
  if (!dialogData) return;
  await sheet.actor.setLifepath(dialogData);
}

export async function updateCharacterSkill(sheet, event) {
  const item = sheet.actor.getOwnedItem(getItemIdFromEvent(event));
  if (!item) return;
  const parsed = Number.parseInt(event.target.value, 10);
  if (!Number.isFinite(parsed)) {
    SystemUtils.DisplayMessage(
      "error",
      SystemUtils.Localize("CPR.messages.amountNotNumber"),
    );
    return;
  }
  await item.setSkillLevel(parsed);
}

export function updateCharacterWeaponAmmo(sheet, event) {
  const item = sheet.actor.getOwnedItem(getItemIdFromEvent(event));
  if (!item) return;
  const updateType = SystemUtils.GetEventDatum(event, "data-item-prop");
  if (updateType === "system.magazine.value") {
    if (!Number.isNaN(Number.parseInt(event.target.value, 10))) {
      item.setWeaponAmmo(event.target.value);
    } else {
      SystemUtils.DisplayMessage(
        "error",
        SystemUtils.Localize("CPR.messages.amountNotNumber"),
      );
    }
  }
}

export function updateCharacterItemAmount(sheet, event) {
  const item = sheet.actor.getOwnedItem(getItemIdFromEvent(event));
  if (!item) return;
  if (!Number.isNaN(Number.parseInt(event.target.value, 10))) {
    item.setItemAmount(event.target.value);
  } else {
    SystemUtils.DisplayMessage(
      "error",
      SystemUtils.Localize("CPR.messages.amountNotNumber"),
    );
  }
}

export async function updateCharacterRoleAbility(sheet, event) {
  const item = sheet.actor.getOwnedItem(getItemIdFromEvent(event));
  if (!item) return;
  const subskill = SystemUtils.GetEventDatum(event, "data-subskill-name");
  const parsed = Number.parseInt(event.target.value, 10);

  if (Number.isNaN(parsed)) {
    SystemUtils.DisplayMessage(
      "error",
      SystemUtils.Localize("CPR.messages.amountNotNumber"),
    );
    return;
  }

  const value = Math.max(0, parsed);
  if (!foundry.utils.hasProperty(item.system, "rank")) return;

  if (subskill) {
    const abilities = foundry.utils.duplicate(item.system.abilities ?? []);
    const matching = abilities.filter((a) => a.name === subskill);
    if (matching.length !== 1) {
      SystemUtils.DisplayMessage(
        "error",
        SystemUtils.Localize("CPR.messages.multipleAbilitiesWithTheSameName"),
      );
      return;
    }
    matching[0].rank = value;
    await item.update({ "system.abilities": abilities });
  } else {
    await item.update({ "system.rank": value });
  }
}

export function updateCharacterEurobucks(sheet, event) {
  const row = event.currentTarget?.parentElement?.parentElement;
  const valueInput = row?.children?.[1];
  const reasonInput = row?.nextElementSibling?.lastElementChild;
  const rawValue = valueInput?.value ?? "";
  const reason = reasonInput?.value ?? "";
  let action = SystemUtils.GetEventDatum(event, "data-action");

  if (rawValue === "") {
    SystemUtils.DisplayMessage(
      "warn",
      SystemUtils.Localize("CPR.messages.eurobucksModifyWarn"),
    );
    return;
  }

  const value = Number.parseInt(rawValue, 10);
  if (Number.isNaN(value)) {
    action = "error";
  }

  switch (action) {
    case "add":
      sheet._gainLedger("wealth", value, `${reason} - ${game.user.name}`);
      break;
    case "subtract":
      sheet._loseLedger("wealth", value, `${reason} - ${game.user.name}`);
      break;
    case "set":
      sheet._setLedger("wealth", value, `${reason} - ${game.user.name}`);
      break;
    default:
      SystemUtils.DisplayMessage(
        "error",
        SystemUtils.Localize("CPR.messages.eurobucksModifyInvalidAction"),
      );
  }
}
