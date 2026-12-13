import SystemUtils from "../../../utils/cpr-systemUtils.js";
import { cprConfirm, cprFormPrompt } from "../../../dialog/cpr-dialog.js";
import { BLACK_ICE_NAME_MAP } from "./netarch-table-generator.js";

/**
 * NET Architecture floor CRUD, reordering, and item link opener for
 * CPRItemSheet.
 */

const FLOOR_NUMBERS = Array.from({ length: 18 }, (_, i) => String(i + 1));
const BRANCH_LABELS = ["a", "b", "c", "d", "e", "f", "g", "h"];
const DV_OPTIONS = [
  "N/A",
  ...Array.from({ length: 17 }, (_, i) => String(i + 4)),
];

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
