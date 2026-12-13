import LOGGER from "../../../../utils/cpr-logger.js";
import SystemUtils from "../../../../utils/cpr-systemUtils.js";
import { cprConfirm, cprFormPrompt } from "../../../../dialog/cpr-dialog.js";

/**
 * Mook name-change prompt, Delete-key removal, and Shift-click cyberware
 * install/uninstall interactions for CPRMookActorSheet.
 */

export async function promptChangeMookName(sheet) {
  const dialogData = await cprFormPrompt({
    data: { name: sheet.actor.name },
    title: SystemUtils.Localize("CPR.mookSheet.dialog.modNameTitle"),
    template: `systems/${game.system.id}/templates/dialog/cpr-mook-name-prompt.hbs`,
  });
  if (!dialogData) return;

  if (!sheet.actor.isToken) {
    await sheet.actor.update(dialogData);
  } else {
    await sheet.token.update(dialogData);
    await sheet.actor.update(dialogData);
  }
}

export async function handleMookKeyPress(sheet, event) {
  if (event.key !== "Delete" && event.keyCode !== 46) return;

  LOGGER.debug("DEL key was pressed");
  const itemId = SystemUtils.GetEventDatum(event, "data-item-id");
  const item = sheet.actor.getOwnedItem(itemId);
  if (!item) return;

  switch (item.type) {
    case "skill": {
      await item.setSkillLevel(0);
      break;
    }
    case "cyberware": {
      if (item.system.core === true) {
        SystemUtils.DisplayMessage(
          "error",
          SystemUtils.Localize("CPR.messages.cannotDeleteCoreCyberware"),
        );
        return;
      }
      const foundationalId = SystemUtils.GetEventDatum(
        event,
        "data-foundational-id",
      );
      const confirmRemove = await cprConfirm(
        `${SystemUtils.Localize("CPR.dialog.removeCyberware.text")} ${item.name}?`,
        {
          title: SystemUtils.Localize("CPR.dialog.removeCyberware.title"),
        },
      );
      if (!confirmRemove) return;

      await sheet.actor.uninstallCyberware(itemId, foundationalId, true);
      await sheet._deleteOwnedItem(item, true);
      break;
    }
    default: {
      await sheet._deleteOwnedItem(item);
      break;
    }
  }
}

export async function handleMookInstallAction(sheet, event) {
  if (!event.shiftKey) return;
  const itemId = SystemUtils.GetEventDatum(event, "data-item-id");
  const item = sheet.actor.getOwnedItem(itemId);
  if (!item || item.type !== "cyberware") return;

  if (item.system.core === true) {
    SystemUtils.DisplayMessage(
      "error",
      SystemUtils.Localize("CPR.messages.cannotDeleteCoreCyberware"),
    );
    return;
  }

  if (item.system.isInstalled === false) {
    await sheet.actor.installCyberware(itemId);
    return;
  }

  const foundationalId = SystemUtils.GetEventDatum(
    event,
    "data-foundational-id",
  );
  const confirmRemove = await cprConfirm(
    `${SystemUtils.Localize("CPR.dialog.removeCyberware.text")} ${item.name}?`,
    {
      title: SystemUtils.Localize("CPR.dialog.removeCyberware.title"),
    },
  );
  if (!confirmRemove) return;

  await sheet.actor.uninstallCyberware(itemId, foundationalId, true);
}
