import { CPRRoll } from "../../../rolls/cpr-rolls.js";
import SystemUtils from "../../../utils/cpr-systemUtils.js";
import { cprFormPrompt } from "../../../dialog/cpr-dialog.js";

/**
 * NET Architecture RollTable generator (Foundry v14 TableResult.description/.name
 * compatible) for CPRItemSheet.
 */

export const BLACK_ICE_NAME_MAP = Object.freeze({
  Asp: "CPR.netArchitecture.floor.options.blackIce.asp",
  Giant: "CPR.netArchitecture.floor.options.blackIce.giant",
  Hellhound: "CPR.netArchitecture.floor.options.blackIce.hellhound",
  Kraken: "CPR.netArchitecture.floor.options.blackIce.kraken",
  Liche: "CPR.netArchitecture.floor.options.blackIce.liche",
  Raven: "CPR.netArchitecture.floor.options.blackIce.raven",
  Scorpion: "CPR.netArchitecture.floor.options.blackIce.scorpion",
  Skunk: "CPR.netArchitecture.floor.options.blackIce.skunk",
  Wisp: "CPR.netArchitecture.floor.options.blackIce.wisp",
  Dragon: "CPR.netArchitecture.floor.options.blackIce.dragon",
  Killer: "CPR.netArchitecture.floor.options.blackIce.killer",
  Sabertooth: "CPR.netArchitecture.floor.options.blackIce.sabertooth",
});

function getTableResultText(result) {
  const raw = result?.description || result?.name || result?.text || "";
  return String(raw).replace(/<[^>]*>/g, "").trim();
}

export async function netarchDrawFromTableCustom(table, number) {
  let abortCounter = 0;
  const drawDuplicatesRegex = /^(?:File|Control Node)/;
  const drawnNumbers = new Set();
  const drawnResults = [];

  while (drawnResults.length < number) {
    const res = await table.draw({ displayChat: false });
    const resultText = getTableResultText(res.results?.[0]);
    if (!drawnNumbers.has(res.roll.total)) {
      if (!drawDuplicatesRegex.test(resultText)) {
        drawnNumbers.add(res.roll.total);
      }
      drawnResults.push(res);
    }
    abortCounter += 1;
    if (abortCounter > 1000) break;
  }
  return drawnResults;
}

export async function netarchGenerateFromTables(sheet) {
  const formData = await cprFormPrompt({
    data: {},
    title: SystemUtils.Localize(
      "CPR.dialog.netArchitectureRolltableSelection.title",
    ),
    template: `systems/${game.system.id}/templates/dialog/cpr-netarch-rolltable-generation-prompt.hbs`,
  });
  if (!formData || !formData.difficulty) return;

  const difficultyLabel =
    formData.difficulty[0].toUpperCase() + formData.difficulty.slice(1);
  const tableSetting = game.settings.get(
    game.system.id,
    "netArchRollTableCompendium",
  );
  const lobby = await SystemUtils.GetCompendiumDoc(
    tableSetting,
    "First Two Floors (The Lobby)",
  );
  const other = await SystemUtils.GetCompendiumDoc(
    tableSetting,
    `All Other Floors (${difficultyLabel})`,
  );
  if (!lobby || !other) {
    SystemUtils.DisplayMessage(
      "error",
      SystemUtils.Localize("CPR.messages.compendiumNotFound"),
    );
    return;
  }

  const numberOfFloorsRoll = CPRRoll.create(
    SystemUtils.Localize("CPR.rolls.roll"),
    "3d6",
  );
  await numberOfFloorsRoll.roll();
  const numberOfFloors = numberOfFloorsRoll.resultTotal;

  let branchCounter = 0;
  let branchCheck = CPRRoll.create(
    SystemUtils.Localize("CPR.rolls.roll"),
    "1d10",
  );
  await branchCheck.roll();
  while (branchCheck.initialRoll >= 7) {
    branchCounter += 1;
    if (branchCounter > 7) break;
    // Foundry v14 Roll instances cannot be evaluated twice; create a fresh roll per check.
    branchCheck = CPRRoll.create(
      SystemUtils.Localize("CPR.rolls.roll"),
      "1d10",
    );
    await branchCheck.roll();
  }

  let floors = await netarchDrawFromTableCustom(lobby, 2);
  if (numberOfFloors > 2) {
    floors = floors.concat(
      await netarchDrawFromTableCustom(other, numberOfFloors - 2),
    );
  }

  const prop = [];
  let index = 0;
  let floorIndex = 1;
  let minfloorIndexbranch = 3;
  let branch = "a";

  for (const floor of floors) {
    const resultText = getTableResultText(floor.results?.[0]);
    let content = "CPR.global.programClass.blackice";
    if (/^Password/.test(resultText)) {
      content = "CPR.netArchitecture.floor.options.password";
    } else if (/^File/.test(resultText)) {
      content = "CPR.netArchitecture.floor.options.file";
    } else if (/^Control Node/.test(resultText)) {
      content = "CPR.netArchitecture.floor.options.controlnode";
    }

    let dv = "N/A";
    const match = /DV(\d+)/.exec(resultText);
    if (match?.[1]) {
      [, dv] = match;
    }

    let blackice = "--";
    if (content === "CPR.global.programClass.blackice") {
      blackice = BLACK_ICE_NAME_MAP[resultText] ?? "--";
    }

    if (
      branchCounter > 0 &&
      floorIndex > minfloorIndexbranch &&
      floorIndex > numberOfFloors / (branchCounter + 1) &&
      index !== numberOfFloors - 1
    ) {
      floorIndex = minfloorIndexbranch;
      minfloorIndexbranch += 1;
      branch = String.fromCharCode(branch.charCodeAt(0) + 1);
      branchCounter -= 1;
    }

    prop.push({
      index,
      floor: floorIndex.toString(),
      branch,
      dv,
      content,
      blackice,
      description: `Roll ${floor.roll.total}: ${resultText}`,
    });
    index += 1;
    floorIndex += 1;
  }

  await sheet.item.update({ "system.floors": prop });
}
