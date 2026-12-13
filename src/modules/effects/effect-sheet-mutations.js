import LOGGER from "../utils/cpr-logger.js";
import { pickDefaultKeyForCategory } from "./effect-sheet-options.js";

const { FormDataExtended } = foundry.applications.ux;

/**
 * Modifier CRUD, category-switch reconciliation, and flag re-indexing for
 * CPRActiveEffectSheet.
 */

export async function changeModKeyCategory(sheet, event) {
  if (!sheet.isEditable) return;
  const modnum = Number.parseInt(event.currentTarget.dataset.index, 10);
  if (!Number.isInteger(modnum) || modnum < 0) return;

  const keyCategory = event.target.value;
  const defaultKey = pickDefaultKeyForCategory(sheet.document, keyCategory);
  const updateData = {
    [`flags.${game.system.id}.changes.cats.${modnum}`]: keyCategory,
    [`system.changes.${modnum}.key`]: defaultKey,
  };

  if (keyCategory === "stat") {
    updateData[
      `flags.${game.system.id}.changes.situational.${modnum}.isSituational`
    ] = false;
    updateData[
      `flags.${game.system.id}.changes.situational.${modnum}.onByDefault`
    ] = false;
  } else if (keyCategory !== "custom") {
    updateData[`system.changes.${modnum}.type`] = "add";
  }

  await sheet.submit({ updateData });
}

export async function toggleModSituational(sheet, event) {
  if (!sheet.isEditable) return;
  const modnum = event.target.dataset.index;
  await sheet.submit({
    updateData: {
      [`flags.${game.system.id}.changes.situational.${modnum}.isSituational`]:
        event.target.checked,
    },
  });
}

export async function toggleModOnByDefault(sheet, event) {
  if (!sheet.isEditable) return;
  const modnum = event.target.dataset.index;
  await sheet.submit({
    updateData: {
      [`flags.${game.system.id}.changes.situational.${modnum}.onByDefault`]:
        event.target.checked,
    },
  });
}

export async function addEffectMod(sheet) {
  if (!sheet.isEditable) return;
  const submitData = sheet._processFormData(
    null,
    sheet.form,
    new FormDataExtended(sheet.form),
  );
  const changes = Object.values(submitData.system?.changes ?? {});
  const idx = changes.length;
  const change =
    sheet.document.system.schema.fields.changes.element.getInitialValue();
  change.key = pickDefaultKeyForCategory(sheet.document, "skill");
  change.value = "0";
  changes.push(change);

  LOGGER.debug(`adding change defaults for system.changes.${idx}`);
  await sheet.submit({
    updateData: {
      system: { changes },
      [`flags.${game.system.id}.changes.cats.${idx}`]: "skill",
      [`flags.${game.system.id}.changes.situational.${idx}`]: {
        isSituational: false,
        onByDefault: false,
      },
    },
  });
}

export async function deleteEffectMod(sheet, target) {
  if (!sheet.isEditable) return;
  const modnum = Number.parseInt(target?.dataset?.index, 10);
  const submitData = sheet._processFormData(
    null,
    sheet.form,
    new FormDataExtended(sheet.form),
  );
  const changes = Object.values(submitData.system?.changes ?? {});
  if (!Number.isInteger(modnum) || modnum < 0 || modnum >= changes.length) {
    return;
  }
  changes.splice(modnum, 1);

  const changeFlags =
    foundry.utils.getProperty(
      sheet.document,
      `flags.${game.system.id}.changes`,
    ) ?? {};
  const newFlags = { cats: {}, situational: {} };

  const flagArrayCats = Object.entries(changeFlags.cats ?? {}).sort(
    (a, b) => Number(a[0]) - Number(b[0]),
  );
  const flagArraySituational = Object.entries(
    changeFlags.situational ?? {},
  ).sort((a, b) => Number(a[0]) - Number(b[0]));

  flagArrayCats.forEach(([rawIdx, category]) => {
    const index = Number(rawIdx);
    if (index < modnum) {
      newFlags.cats[String(index)] = category;
    } else if (index > modnum) {
      newFlags.cats[String(index - 1)] = category;
    }
  });

  flagArraySituational.forEach(([rawIdx, situationalSettings]) => {
    const index = Number(rawIdx);
    if (index < modnum) {
      newFlags.situational[String(index)] = situationalSettings;
    } else if (index > modnum) {
      newFlags.situational[String(index - 1)] = situationalSettings;
    }
  });

  await sheet.submit({
    updateData: {
      system: { changes },
      [`flags.${game.system.id}.==changes`]: newFlags,
    },
  });
}
