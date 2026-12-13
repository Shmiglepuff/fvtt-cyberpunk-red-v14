import CPRSystemUtils from "../../../utils/cpr-systemUtils.js";
import CPR from "../../config.js";

/**
 * Changelog viewer, JSON error report exporter, and modal background lock
 * helpers for MigrationApp.
 */

export async function showChangelog() {
  const langName = CONFIG.supportedLanguages?.[game.i18n.lang] ?? "English";
  const changelog =
    (await CPRSystemUtils.GetCompendiumDoc(
      CPR.changelogCompendium,
      `Changelog ${langName}`,
    )) ??
    (await CPRSystemUtils.GetCompendiumDoc(
      CPR.changelogCompendium,
      "Changelog English",
    ));
  changelog?.sheet?.render({ force: true });
}

export function downloadReport() {
  const error = game.cpr?.MigrationRunner?.error ?? {};
  const date = new Date();
  const monthString = String(date.getMonth() + 1).padStart(2, "0");
  const dayString = String(date.getDate()).padStart(2, "0");
  const dateString = `${date.getFullYear()}${monthString}${dayString}`;
  const filename = `Migration Error Report - ${game.system.id} - ${dateString}`;

  function replacer(_key, value) {
    return value instanceof Set ? Array.from(value) : value;
  }

  foundry.utils.saveDataToFile(
    JSON.stringify(error, replacer, 2),
    "text/json",
    `${filename}.json`,
  );
}

export function lockBackground(existingBackdrop) {
  let backdrop = existingBackdrop;
  if (!backdrop) {
    backdrop = document.createElement("div");
    backdrop.className = "cpr-migration-backdrop";
    document.body.appendChild(backdrop);
  }

  for (const id of ["board", "interface"]) {
    const el = document.getElementById(id);
    if (el) el.inert = true;
  }
  return backdrop;
}

export function unlockBackground(existingBackdrop) {
  if (existingBackdrop) {
    existingBackdrop.remove();
  }
  for (const id of ["board", "interface"]) {
    const el = document.getElementById(id);
    if (el) el.inert = false;
  }
}
