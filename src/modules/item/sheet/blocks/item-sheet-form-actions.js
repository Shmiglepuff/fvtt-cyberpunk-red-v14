import LOGGER from "../../../utils/cpr-logger.js";
import SystemUtils from "../../../utils/cpr-systemUtils.js";
import { cprConfirm, cprFormPrompt } from "../../../dialog/cpr-dialog.js";

/**
 * Form field interaction handlers (sources, checkboxes, multi-selects,
 * compatible ammo) for CPRItemSheet.
 */

export async function handleItemSourceAction(sheet, event) {
  event.preventDefault();
  const actionType = SystemUtils.GetEventDatum(event, "data-action-type");
  const sources = foundry.utils.duplicate(sheet.item.system.sources ?? []);
  if (actionType === "create") {
    sources.push({ book: "", page: 0 });
  } else if (actionType === "delete") {
    const index = Number(SystemUtils.GetEventDatum(event, "data-index"));
    const label = SystemUtils.FormatSources([sources[index] ?? {}]);
    const message = label
      ? SystemUtils.Format("CPR.itemSheet.common.source.deleteConfirm", {
          source: label,
        })
      : SystemUtils.Localize("CPR.itemSheet.common.source.deleteConfirmBlank");
    const confirmed = await cprConfirm(message, {
      title: SystemUtils.Localize("CPR.itemSheet.common.source.delete"),
    });
    if (!confirmed) return undefined;
    if (Number.isInteger(index) && index >= 0 && index < sources.length) {
      sources.splice(index, 1);
    }
  }
  return sheet.item.update({ "system.sources": sources });
}

export function handleItemCheckboxToggle(sheet, event) {
  const target = SystemUtils.GetEventDatum(event, "data-target");
  if (!target || !foundry.utils.hasProperty(sheet.item, target)) return;
  const value = !foundry.utils.getProperty(sheet.item, target);
  if (target === "system.concealable.concealable") {
    sheet.item.setConcealable(value);
  } else if (target === "system.isRanged") {
    sheet.item.setRanged(value);
  } else {
    sheet.item.update({ [target]: value });
    LOGGER.log(`Item ${sheet.item.id} ${target} set to ${value}`);
  }
}

export async function handleItemMultiOption(sheet, event) {
  const container = event.currentTarget?.closest(".item-multi-select");
  const target = container?.dataset?.target;
  const value = SystemUtils.GetEventDatum(event, "data-value");
  if (!target || !foundry.utils.hasProperty(sheet.item, target)) return;

  const current = foundry.utils.getProperty(sheet.item, target);
  if (!Array.isArray(current)) return;

  const next = [...current];
  const idx = next.indexOf(value);
  if (idx !== -1) next.splice(idx, 1);
  else next.push(value);

  await sheet.item.update({ [target]: next });
}

export async function handleSelectCompatibleAmmo(sheet) {
  const formData = await cprFormPrompt({
    data: {
      header: SystemUtils.Format(
        "CPR.dialog.selectCompatibleAmmo.selectCompatibleAmmo",
        { name: sheet.item.name },
      ),
      selectedAmmo: sheet.item.system.ammoVariety,
    },
    title: SystemUtils.Localize("CPR.dialog.selectCompatibleAmmo.title"),
    template: `systems/${game.system.id}/templates/dialog/cpr-select-compatible-ammo-prompt.hbs`,
  });
  if (!formData) return;

  const raw = formData.selectedAmmo;
  const filteredSelectedAmmo = Array.isArray(raw)
    ? raw.filter(Boolean)
    : typeof raw === "string" && raw
      ? [raw]
      : [];
  await sheet.item.setCompatibleAmmo(filteredSelectedAmmo);
}
