import { distancePack } from "../../night-city/registry.js";
import { corgoAvailable } from "../../apps/browser/pack-visibility.js";
import { corgoDistances } from "../../system/corgo/distances.js";
import { GetCompendiumDocs } from "./compendium-cache.js";

/**
 * DV RollTable lookup, token flag persistence, world rolltable query, and
 * folder lookup helpers.
 */

export async function GetDvTables() {
  const packId = distancePack();
  const tableList = await GetCompendiumDocs(packId);
  // Respect custom world DV tables. The optional profiles are display data,
  // so looking up a weapon never imports roll tables into the world.
  if (packId === game.system.id + ".internal_dv-tables" && corgoAvailable()) {
    const existing = new Set(tableList.map((t) => t.name));
    for (const table of corgoDistances) {
      if (!existing.has(table.name)) tableList.push(table);
    }
  }
  tableList.sort((a, b) => a.name.localeCompare(b.name, game.i18n?.lang));
  return tableList;
}

/**
 * Persist the selected DV range table on a TokenDocument in a single atomic update.
 *
 * @param {Token|TokenDocument} token - Target token or token document
 * @param {string|null} tableName - DV RollTable name, or null/empty to clear
 */
export async function SetDvTable(token, tableName) {
  const tokenDoc = token?.document ?? token;
  if (!tokenDoc) return;

  const dvTables = tableName ? await GetDvTables() : [];
  const selectedTable = tableName
    ? dvTables.find((table) => table.name === tableName)
    : null;

  if (!selectedTable) {
    await tokenDoc.update({ [`flags.${game.system.id}.-=cprDvTable`]: null });
    return;
  }

  const dvSetting = { name: selectedTable.name, table: {} };
  for (const result of selectedTable.results) {
    if (result.type === "text") {
      const [start, end] = result.range;
      dvSetting.table[`${start}_${end}`] =
        result.description || result.name || "";
    }
  }

  // Use Foundry's forced-replacement `==` operator so object replacement is atomic
  // in a single database update instead of unsetFlag + setFlag.
  await tokenDoc.update({
    [`flags.${game.system.id}.==cprDvTable`]: dvSetting,
  });
}

export function GetRollTables(tableName, useRegExp) {
  if (!game.tables) return [];
  if (useRegExp) {
    const searchString = new RegExp(tableName);
    return game.tables.filter((t) => searchString.test(t.name));
  }
  return game.tables.filter((t) => t.name === tableName);
}

export async function GetFolder(
  type,
  name,
  { parent = null, forceCreate = false } = {},
) {
  const folderList = game.folders.filter(
    (folder) => folder.name === name && folder.type === type,
  );
  return folderList.length > 0 && !forceCreate
    ? folderList[0]
    : Folder.create({ name, type, folder: parent });
}
