import LOGGER from "../../utils/cpr-logger.js";

const hotbarHooks = () => {
  /**
   * Translate dropped Documents into Foundry v14 hotbar macros safely.
   */
  Hooks.on("hotbarDrop", (_, data, slot) => {
    if (data?.type === "Macro") return true;
    if (!data?.uuid) return true;

    const document = foundry.utils.fromUuidSync(data.uuid);
    // Compendium drops resolve to lightweight index objects without `.system`
    // (or without a full Document instance); let Foundry handle them cleanly.
    if (!document || !document.uuid || (data.type === "Item" && !document.system)) {
      return true;
    }

    const safeUuid = JSON.stringify(document.uuid);
    let command = `foundry.applications.ui.Hotbar.toggleDocumentSheet(${safeUuid});`;
    const macroObject = {
      name: `${game.user.name} - ${document.name}`,
      type: "script",
      img: document.img,
      command,
    };

    switch (data.type) {
      case "Item": {
        const isRollableItem =
          document.system &&
          (document.type === "weapon" ||
            (document.type === "cyberware" && document.system.isWeapon) ||
            (document.type === "itemUpgrade" &&
              document.system.modifiers?.secondaryWeapon?.configured) ||
            document.type === "skill");

        if (!isRollableItem) break;

        const safeItemName = JSON.stringify(document.name);
        command =
          "// Set this to true if you want to skip the roll verify prompt.\n" +
          "// Do not delete the semi-colon at the end of the line!\n" +
          "const skipPrompt = false;\n\n";

        if (document.type === "skill") {
          command += `game.cpr.macro.rollItemMacro(${safeItemName}, {skipPrompt});`;
        } else {
          command +=
            "// The roll type of the weapon for this macro is configurable.\n" +
            "// By default, we do the standard attack, however the rollType,\n" +
            "// may be configured by setting it to a different value:\n" +
            "//\n" +
            "// damage - Set the rollType to this to roll damage instead of an attack\n" +
            "//\n";
          if (document.system.isRanged) {
            command +=
              "// For ranged weapons, you can configure a number of alternate fire:\n" +
              "// attacks:\n" +
              "//\n" +
              "// aimed       - Performs an aimed shot\n" +
              "// autofire    - Performs an autofire attack,\n" +
              "//               use only for SMG types and Assault Rifles\n" +
              "// suppressive - Performs a suppressive fire attack,\n" +
              "//               use only for SMG types and Assault Rifles\n" +
              "//\n";
          }
          command +=
            '// Simply change the "attack" to one of the above to change the function.\n\n' +
            'const rollType = "attack";\n\n' +
            "// Do not edit anything below this line, please.\n\n" +
            `game.cpr.macro.rollItemMacro(${safeItemName}, {skipPrompt, rollType});`;
        }

        macroObject.command = command;
        macroObject.img =
          document.type === "skill"
            ? `systems/${game.system.id}/icons/chip-skill.png`
            : document.img;
        break;
      }
      case "JournalEntry":
        macroObject.img = `systems/${game.system.id}/icons/memory-card.svg`;
        break;
      default:
        break;
    }

    const existing = game.macros.contents.find(
      (m) => m.name === macroObject.name && m.command === command && m.isOwner,
    );

    if (!existing) {
      Macro.create(macroObject, { displaySheet: false })
        .then((newMacro) => {
          if (newMacro) {
            return game.user.assignHotbarMacro(newMacro, slot);
          }
          return undefined;
        })
        .catch((err) => LOGGER.error(err));
    } else {
      Promise.resolve(game.user.assignHotbarMacro(existing, slot)).catch(
        (err) => LOGGER.error(err),
      );
    }

    return false;
  });
};

export default hotbarHooks;
