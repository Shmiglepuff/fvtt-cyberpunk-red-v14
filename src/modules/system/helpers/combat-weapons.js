import LOGGER from "../../utils/cpr-logger.js";

export default function registerCombatWeaponHelpers() {
  Handlebars.registerHelper("cprFireMode", (actor, firemode, weaponID) => {
    const flag = foundry.utils.getProperty(
      actor,
      `flags.${game.system.id}.firetype-${weaponID}`,
    );
    return flag === firemode;
  });

  Handlebars.registerHelper("cprFireFlag", (actor, firetype, weaponID) => {
    const flag = foundry.utils.getProperty(
      actor,
      `flags.${game.system.id}.firetype-${weaponID}`,
    );
    return flag === firetype ? "checked" : "";
  });

  Handlebars.registerHelper("cprProgramHasDamageRoll", (program) => {
    if (!program || typeof program !== "object") return false;
    const dmg = program.system?.damage;
    return Boolean(dmg && (dmg.standard !== "" || dmg.blackIce !== ""));
  });

  Handlebars.registerHelper(
    "cprGetAmmoOverrideProp",
    (ammoItem, override, property) => {
      if (
        !(property === "mode" || property === "value" || property === "minimum")
      ) {
        return LOGGER.debug(
          `The only currently valid property parameters are 'mode', 'value', or 'minimum'. '${property}' is not valid.`,
        );
      }

      if (!(override === "damage" || override === "autofire")) {
        return LOGGER.debug(
          `The only currently valid override keys are 'damage' and 'autofire'. '${override}' is not valid.`,
        );
      }

      return ammoItem?.system?.overrides?.[override]?.[property] ?? "none";
    },
  );

  Handlebars.registerHelper("cprGetWeaponDamage", (weapon) =>
    weapon ? weapon.getWeaponDamage() : "",
  );

  Handlebars.registerHelper("cprGetWeaponAutofireMax", (weapon) => {
    if (!weapon) return 0;
    const weaponAutofireMax = weapon.system.fireModes.autoFire;
    const [ammoItem] = weapon.getInstalledItems("ammo");
    const override = ammoItem?.system?.overrides?.autofire;
    if (override?.mode === "set") {
      return override.value;
    }
    if (override?.mode === "modify") {
      return Math.max(weaponAutofireMax + override.value, override.minimum);
    }
    return weaponAutofireMax;
  });

  Handlebars.registerHelper("cprHighlightDVRuler", (item) => {
    const token = item?.actor?.token ?? item?.actor?.sheet?.token;
    let itemDvTable = item?.system?.dvTable;
    if (!token || !itemDvTable) return false;

    const tokenDoc = token.document ?? token;
    const tokenDv = tokenDoc.getFlag?.(game.system.id, "cprDvTable");
    const firetype = tokenDoc.actor?.getFlag?.(
      game.system.id,
      `firetype-${item.id}`,
    );
    if (firetype === "autofire") {
      itemDvTable = `${itemDvTable} (Autofire)`;
    }
    return tokenDv?.name === itemDvTable;
  });

  Handlebars.registerHelper("cprFilterWeapons", (weapons, type) => {
    if (!Array.isArray(weapons)) return [];
    switch (type) {
      case "ranged":
        return weapons.filter((weapon) => weapon.system.isRanged);
      case "melee":
        return weapons.filter((weapon) => !weapon.system.isRanged);
      default:
        return [];
    }
  });
}
