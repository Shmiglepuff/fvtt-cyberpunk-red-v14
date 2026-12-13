import { CPRRoll } from "../../rolls/cpr-rolls.js";
import SystemUtils from "../../utils/cpr-systemUtils.js";
import { cprConfirm, cprFormPrompt } from "../../dialog/cpr-dialog.js";

/**
 * NET Architecture floor management and RollTable generation helpers
 * for CPRItemSheet (Foundry v14 TableResult.description/.name compatible).
 */

const FLOOR_NUMBERS = Array.from({ length: 18 }, (_, i) => String(i + 1));
const BRANCH_LABELS = ["a", "b", "c", "d", "e", "f", "g", "h"];
const DV_OPTIONS = [
  "N/A",
  ...Array.from({ length: 17 }, (_, i) => String(i + 4)),
];

const BLACK_ICE_NAME_MAP = Object.freeze({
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

function buildNetarchFloorFormOptions() {
  const blackiceoptions = { "--": "--" };
  for (const key of Object.values(BLACK_ICE_NAME_MAP)) {
    blackiceoptions[key] = SystemUtils.Localize(key);
  }
  return {
    floornumbers: FLOOR_NUMBERS,
    branchlabels: BRANCH_LABELS,
    dvoptions: DV_OPTIONS,
    contentoptions: {
      "CPR.netArchitecture.floor.options.password": SystemUtils.Localize(
        "CPR.netArchitecture.floor.options.password",
      ),
      "CPR.netArchitecture.floor.options.file": SystemUtils.Localize(
        "CPR.netArchitecture.floor.options.file",
      ),
      "CPR.netArchitecture.floor.options.controlnode": SystemUtils.Localize(
        "CPR.netArchitecture.floor.options.controlnode",
      ),
      "CPR.global.programClass.blackice": SystemUtils.Localize(
        "CPR.global.programClass.blackice",
      ),
    },
    blackiceoptions,
  };
}

/**
 * Extract plain text from a Foundry v14 TableResult (`description` / `name` / legacy `text`).
 *
 * @param {TableResult|undefined} result
 * @returns {string}
 */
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
  if (!formData) return;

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
    `All Other Floors (${formData.difficulty.capitalize()})`,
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

export async function netarchLevelAction(sheet, event) {
  const target = Number(SystemUtils.GetEventDatum(event, "data-action-target"));
  const action = SystemUtils.GetEventDatum(event, "data-action-type");
  const prop = foundry.utils.duplicate(sheet.item.system.floors ?? []);

  if (action === "delete") {
    const confirmSetting = game.settings.get(
      game.system.id,
      "deleteItemConfirmation",
    );
    if (confirmSetting) {
      const dialogMessage = `${SystemUtils.Localize(
        "CPR.dialog.deleteConfirmation.message",
      )} ${SystemUtils.Localize(
        "CPR.netArchitecture.floor.deleteConfirmation",
      )}?`;
      const confirmDelete = await cprConfirm(dialogMessage, {
        title: SystemUtils.Localize("CPR.dialog.deleteConfirmation.title"),
      });
      if (!confirmDelete) return;
    }

    const deleteIdx = prop.findIndex((floor) => floor.index === target);
    if (deleteIdx !== -1) {
      prop.splice(deleteIdx, 1);
      await sheet.item.update({ "system.floors": prop });
    }
    return;
  }

  if (action === "up" || action === "down") {
    if (prop.length < 2) return;
    const indices = prop.map((floor) => floor.index);
    let swapPartner =
      action === "up" ? Math.min(...indices) : Math.max(...indices);

    if (target === swapPartner) return;

    for (const i of indices) {
      if (action === "up" && i < target && i > swapPartner) swapPartner = i;
      if (action === "down" && i > target && i < swapPartner) swapPartner = i;
    }

    const idx1 = prop.findIndex((floor) => floor.index === target);
    const idx2 = prop.findIndex((floor) => floor.index === swapPartner);
    if (idx1 === -1 || idx2 === -1) return;

    prop[idx1].index = swapPartner;
    prop[idx2].index = target;
    await sheet.item.update({ "system.floors": prop });
    return;
  }

  if (action === "create") {
    const formData = await cprFormPrompt({
      data: {
        ...buildNetarchFloorFormOptions(),
        floor: "1",
        branch: "a",
        dv: "N/A",
        content: "CPR.netArchitecture.floor.options.password",
        blackice: "--",
        description: "",
        returnType: "string",
      },
      title: SystemUtils.Localize("CPR.dialog.netArchitectureNewFloor.title"),
      template: `systems/${game.system.id}/templates/dialog/cpr-netarch-level-prompt.hbs`,
      width: "330px",
    });
    if (!formData) return;

    const maxIndex = prop.reduce(
      (max, floor) => (floor.index > max ? floor.index : max),
      -1,
    );
    prop.push({
      index: maxIndex + 1,
      floor: formData.floor,
      branch: formData.branch,
      dv: formData.dv,
      content: formData.content,
      blackice: formData.blackice,
      description: formData.description,
    });
    await sheet.item.update({ "system.floors": prop });
    return;
  }

  if (action === "edit") {
    const editIdx = prop.findIndex((floor) => floor.index === target);
    if (editIdx === -1) return;
    const editElement = prop[editIdx];

    const formData = await cprFormPrompt({
      data: {
        ...buildNetarchFloorFormOptions(),
        floor: editElement.floor,
        branch: editElement.branch,
        dv: editElement.dv,
        content: editElement.content,
        blackice: editElement.blackice,
        description: editElement.description,
        returnType: "string",
      },
      title: SystemUtils.Localize("CPR.dialog.netArchitectureNewFloor.title"),
      template: `systems/${game.system.id}/templates/dialog/cpr-netarch-level-prompt.hbs`,
    });
    if (!formData) return;

    prop[editIdx] = {
      index: editElement.index,
      floor: formData.floor,
      branch: formData.branch,
      dv: formData.dv,
      content: formData.content,
      blackice: formData.blackice,
      description: formData.description,
    };
    await sheet.item.update({ "system.floors": prop });
  }
}

export function openItemFromId(event) {
  const itemId = SystemUtils.GetEventDatum(event, "data-item-id");
  const itemEntity = game.items.get(itemId);
  if (itemEntity) {
    itemEntity.sheet.render({ force: true });
  } else {
    SystemUtils.DisplayMessage(
      "error",
      SystemUtils.Format("CPR.messages.itemDoesNotExistError", {
        itemid: itemId,
      }),
    );
  }
}
