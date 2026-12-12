import * as CPRRolls from "../../../rolls/cpr-rolls.js";
import CPRChat from "../../../chat/cpr-chat.js";
import SystemUtils from "../../../utils/cpr-systemUtils.js";
import { cprFormPrompt } from "../../../dialog/cpr-dialog.js";

/**
 * Critical Injury table selection and drawing helpers for CPRActorSheet
 * (Foundry v14 TableResult.name/.description compatible).
 */

function getTableResultLabel(result) {
  return result?.name || result?.description || result?.text || "";
}

export async function promptCriticalInjuryTable(tableSetting) {
  const critInjuryTables = await SystemUtils.GetCompendiumDocs(tableSetting);
  const tableNames = critInjuryTables.map((t) => t.name).sort();
  if (tableNames.length === 0) return undefined;

  const formData = await cprFormPrompt({
    data: { tableNames, currentTable: 0 },
    title: SystemUtils.Localize(
      "CPR.dialog.rollCriticalInjury.criticalinjurytitleprompt",
    ),
    template: `systems/${game.system.id}/templates/dialog/cpr-roll-critical-injury-prompt.hbs`,
  });
  if (!formData) return undefined;
  return tableNames[formData.currentTable];
}

export async function drawCriticalInjuryTable(
  sheet,
  table,
  injuryCompName,
  iteration = 0,
) {
  if (!table) return;

  const dupeSetting = game.settings.get(
    game.system.id,
    "preventDuplicateCriticalInjuries",
  );

  if (iteration > 1000) {
    SystemUtils.DisplayMessage(
      "error",
      SystemUtils.Localize("CPR.messages.criticalInjuryDuplicateLoopWarning"),
    );
    return;
  }

  const ownedInjuryNames = new Set(
    (sheet.actor.itemTypes.criticalInjury ?? []).map((i) => i.name),
  );
  let hurts = 0;
  for (const injury of table.results) {
    if (ownedInjuryNames.has(getTableResultLabel(injury))) {
      hurts += 1;
    } else {
      break;
    }
  }
  if (hurts === table.results.size && dupeSetting === "reroll") {
    SystemUtils.DisplayMessage(
      "warn",
      SystemUtils.Localize("CPR.messages.criticalInjuryDuplicateAllWarning"),
    );
    return;
  }

  const res = await table.draw({ displayChat: false });
  if (!res?.results || res.results.length !== 1) return;

  const injuryName = getTableResultLabel(res.results[0]);
  const injury = await SystemUtils.GetCompendiumDoc(injuryCompName, injuryName);
  if (!injury) {
    SystemUtils.DisplayMessage(
      "warn",
      SystemUtils.Localize(
        "CPR.dialog.rollCriticalInjury.criticalInjuryNoneWarning",
      ),
    );
    return;
  }

  if (ownedInjuryNames.has(injuryName)) {
    if (dupeSetting === "reroll") {
      await drawCriticalInjuryTable(
        sheet,
        table,
        injuryCompName,
        iteration + 1,
      );
      return;
    }
    if (dupeSetting === "warn") {
      SystemUtils.DisplayMessage(
        "warn",
        SystemUtils.Localize("CPR.messages.criticalInjuryDuplicateWarning"),
      );
    }
  }

  const cprItemData = {
    name: injury.name,
    type: injury.type,
    img: injury.img,
    system: foundry.utils.duplicate(injury.system),
    effects: injury.effects.map((e) => {
      const obj = e.toObject();
      delete obj._id;
      return obj;
    }),
  };

  const result = await sheet.actor.createEmbeddedDocuments("Item", [
    cprItemData,
  ]);
  if (!result?.[0]) return;

  const cprRoll = CPRRolls.CPRTableRoll.create(
    injury.name,
    res.roll,
    `systems/${game.system.id}/templates/chat/cpr-critical-injury-rollcard.hbs`,
  );

  cprRoll.rollCardExtraArgs.tableName = table.name;
  cprRoll.rollCardExtraArgs.itemName = result[0].name;
  cprRoll.rollCardExtraArgs.itemImg = result[0].img;
  cprRoll.entityData = {
    actor: sheet.actor.id,
    item: injury.name,
    comp: injuryCompName,
    ...(sheet.token ? { token: sheet.token.id } : {}),
  };
  await CPRChat.RenderRollCard(cprRoll);
}

export async function rollCriticalInjury(sheet) {
  const tableSetting = game.settings.get(
    game.system.id,
    "criticalInjuryRollTableCompendium",
  );
  const tableName = await promptCriticalInjuryTable(tableSetting);
  if (tableName === undefined) return;

  const rollTable = await SystemUtils.GetCompendiumDoc(tableSetting, tableName);
  if (!rollTable) return;

  const injuryCompName = SystemUtils.GetCompendiumIdByLabel(tableName);
  await drawCriticalInjuryTable(sheet, rollTable, injuryCompName, 0);
}
