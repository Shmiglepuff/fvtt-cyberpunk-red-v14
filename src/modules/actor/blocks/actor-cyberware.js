import CPRChat from "../../chat/cpr-chat.js";
import * as CPRRolls from "../../rolls/cpr-rolls.js";
import Rules from "../../utils/cpr-rules.js";
import SystemUtils from "../../utils/cpr-systemUtils.js";
import { cprConfirm, cprFormPrompt } from "../../dialog/cpr-dialog.js";
import { calcMaxHumanity, setMaxHumanity } from "./actor-derived-stats.js";

/**
 * Cyberware installation, uninstallation, and humanity loss handling.
 */

const MIN_HUMANITY_VALUE = -100;

export async function installCyberware(actor, itemId) {
  const item = actor.getOwnedItem(itemId);
  if (!item) return false;

  const baseCompatibleFoundationalCyberware = actor.itemTypes.cyberware.filter(
    (cw) =>
      cw.system.isInstalled &&
      cw.system.isFoundational &&
      cw.system.type === item.system.type,
  );

  if (
    baseCompatibleFoundationalCyberware.length < 1 &&
    !item.system.isFoundational
  ) {
    Rules.lawyer(false, "CPR.messages.warnNoFoundationalCyberwareOfCorrectType");
    return false;
  }

  // BFS across installed cyberware hierarchy with cycle guard.
  const compatibleTargetCyberware = [];
  const containerTypes = SystemUtils.getDocTypesFromMixin("container");
  const visited = new Set([item.id]);

  for (const cyberware of baseCompatibleFoundationalCyberware) {
    if (!visited.has(cyberware.id)) {
      visited.add(cyberware.id);
      if (
        cyberware.system.installedItems?.allowed &&
        cyberware.system.installedItems?.allowedTypes?.includes(item.type) &&
        cyberware.availableInstallSlots() >= item.system.size
      ) {
        compatibleTargetCyberware.push(cyberware);
      }
    }
    const queue = [...(cyberware.system.installedItems?.list ?? [])];
    while (queue.length > 0) {
      const id = queue.shift();
      if (!id || visited.has(id)) continue;
      visited.add(id);

      const itemLookup = actor.getOwnedItem(id);
      if (!itemLookup) continue;
      if (containerTypes.includes(itemLookup.type)) {
        if (
          itemLookup.system.installedItems.allowed &&
          itemLookup.system.installedItems.allowedTypes.includes(item.type) &&
          itemLookup.availableInstallSlots() >= item.system.size
        ) {
          compatibleTargetCyberware.push(itemLookup);
        }
        for (const childId of itemLookup.system.installedItems.list ?? []) {
          if (!visited.has(childId)) queue.push(childId);
        }
      }
    }
  }

  const installedCyberware = item
    .recursiveGetAllInstalledItems()
    .filter((i) => i.type === "cyberware");

  const rolledHumanityLoss = installedCyberware.reduce(
    (accumulator, i) => `${accumulator} + ${i.system.humanityLoss.roll}`,
    item.system.humanityLoss.roll,
  );
  const staticHumanityLoss = installedCyberware.reduce(
    (accumulator, i) => accumulator + i.system.humanityLoss.static,
    item.system.humanityLoss.static,
  );

  const humanityLossSelectOptions = {
    roll: SystemUtils.Format("CPR.dialog.installCyberware.roll", {
      loss: rolledHumanityLoss,
    }),
    static: SystemUtils.Format("CPR.dialog.installCyberware.static", {
      loss: staticHumanityLoss,
    }),
    none: SystemUtils.Localize("CPR.dialog.installCyberware.none"),
  };

  const formData = await cprFormPrompt({
    data: {
      item,
      foundationalCyberware: compatibleTargetCyberware,
      foundationalId: compatibleTargetCyberware[0]?._id,
      humanityLossType: "roll",
      humanityLossSelectOptions,
    },
    title: SystemUtils.Localize("CPR.dialog.installCyberware.title"),
    template: `systems/${game.system.id}/templates/dialog/cpr-install-cyberware-prompt.hbs`,
  });
  if (!formData) return false;

  if (!item.system.isFoundational && !formData.foundationalId) {
    Rules.lawyer(false, "CPR.messages.warnNoFoundationalCyberwareOfCorrectType");
    return false;
  }

  const target = item.system.isFoundational
    ? actor
    : actor.getOwnedItem(formData.foundationalId);
  if (!target) return false;

  const installationSuccess = await target.installItems([item]);
  if (installationSuccess) {
    await loseHumanityValue(
      actor,
      [item, ...installedCyberware],
      formData.humanityLossType,
    );
  }
  return installationSuccess;
}

export async function uninstallCyberware(
  actor,
  itemId,
  foundationalId,
  skipConfirm = false,
) {
  const item = actor.getOwnedItem(itemId);
  if (!item) return undefined;

  let confirmRemove = skipConfirm;
  if (!skipConfirm) {
    const dialogTitle = SystemUtils.Localize(
      "CPR.dialog.uninstallCyberware.title",
    );
    const dialogMessage = SystemUtils.Format(
      "CPR.dialog.uninstallCyberware.text",
      { item: item.name },
    );
    confirmRemove = await cprConfirm(dialogMessage, { title: dialogTitle });
  }

  if (!confirmRemove) return undefined;

  const parentId = item.system.installedIn?.[0] ?? foundationalId;
  const target =
    parentId === actor.id ? actor : actor.getOwnedItem(parentId);
  if (target) {
    await target.uninstallItems([item]);
  }
  return setMaxHumanity(actor);
}

export async function loseHumanityValue(actor, itemArray, humanityLossType) {
  if (humanityLossType === "none") {
    return setMaxHumanity(actor);
  }

  const { humanity } = actor.system.derivedStats;
  let value = Number.isInteger(humanity.value) ? humanity.value : humanity.max;

  for (const item of itemArray) {
    const formula = `${item.system.humanityLoss[humanityLossType]}`;
    const humRoll = CPRRolls.CPRHumanityLossRoll.create(item.name, formula);
    await humRoll.roll();
    value -= humRoll.resultTotal;
    humRoll.entityData = {
      actor: actor.id,
      token: actor.token?.id ?? null,
      static: humanityLossType === "static",
    };
    await CPRChat.RenderRollCard(humRoll);
  }

  value = Math.max(MIN_HUMANITY_VALUE, value);
  if (value <= 0) {
    Rules.lawyer(false, "CPR.messages.youCyberpsycho");
  }

  // Batch humanity value, recalculated max humanity, and derived EMP into one write.
  const maxHumanity = calcMaxHumanity(actor);
  const clampedValue = Math.min(value, maxHumanity);
  const empValue = Math.floor(clampedValue / 10);

  return actor.update({
    "system.derivedStats.humanity.max": maxHumanity,
    "system.derivedStats.humanity.value": clampedValue,
    "system.stats.emp.value": empValue,
  });
}
