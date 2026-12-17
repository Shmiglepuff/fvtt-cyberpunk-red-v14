import * as CPRRolls from "../../../rolls/cpr-rolls.js";
import SystemUtils from "../../../utils/cpr-systemUtils.js";

/**
 * Fire-mode checkbox state & Autofire DV table switching helpers for
 * CPRActorSheet.
 */

export function getItemIdFromEvent(event) {
  return SystemUtils.GetEventDatum(event, "data-item-id");
}

export function getFireCheckboxMode(actor, event) {
  const weaponID = SystemUtils.GetEventDatum(event, "data-item-id");
  const box = actor.getFlag(game.system.id, `firetype-${weaponID}`);
  return box || CPRRolls.rollTypes.ATTACK;
}

export async function handleFireCheckboxToggle(sheet, event) {
  const weaponID = SystemUtils.GetEventDatum(event, "data-item-id");
  const firemode = SystemUtils.GetEventDatum(event, "data-fire-mode");
  if (!weaponID || !firemode) return;

  const flag = sheet.actor.getFlag(game.system.id, `firetype-${weaponID}`);

  // `sheet.token` is already a TokenDocument in Foundry v14.
  if (sheet.token && (firemode === "autofire" || flag === "autofire")) {
    const weapon = sheet.actor.items.get(weaponID);
    const weaponDvTable = weapon?.system?.dvTable ?? "";
    const tokenDvFlag = sheet.token.getFlag(game.system.id, "cprDvTable");
    const currentDvTable = weaponDvTable || tokenDvFlag?.name || "";

    if (currentDvTable) {
      const dvTableName = currentDvTable.replace(" (Autofire)", "");
      const dvTables = await SystemUtils.GetDvTables();
      const afTable = dvTables.find(
        (table) =>
          table.name.includes(dvTableName) && table.name.includes("Autofire"),
      );

      let newDvTable = dvTableName;
      if (afTable && firemode === "autofire" && flag !== "autofire") {
        newDvTable = afTable.name;
      }
      if (sheet.token.object) {
        await SystemUtils.SetDvTable(sheet.token.object, newDvTable);
      }
    }
  }

  if (flag === firemode) {
    await sheet.actor.unsetFlag(game.system.id, `firetype-${weaponID}`);
  } else {
    await sheet.actor.setFlag(game.system.id, `firetype-${weaponID}`, firemode);
  }
}
