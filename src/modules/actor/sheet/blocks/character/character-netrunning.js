import SystemUtils from "../../../../utils/cpr-systemUtils.js";

/**
 * Fight-state toggle (Meatspace/Netspace) and Cyberdeck program execution
 * dispatcher for CPRCharacterActorSheet.
 */

export function toggleCharacterFightState(sheet, event) {
  const fightState = SystemUtils.GetEventDatum(event, "data-state");
  return sheet.actor.setFlag(game.system.id, "fightState", fightState);
}

export async function executeCyberdeckProgram(sheet, event) {
  const executionType = SystemUtils.GetEventDatum(event, "data-execution-type");
  const programId = SystemUtils.GetEventDatum(event, "data-program-id");
  const program = sheet.actor.getOwnedItem(programId);
  const cyberdeckId = SystemUtils.GetEventDatum(event, "data-cyberdeck-id");
  const cyberdeck = sheet.actor.getOwnedItem(cyberdeckId);
  if (!program || !cyberdeck) return;

  const { token } = sheet;
  switch (executionType) {
    case "rez":
      if (!program.system.isRezzed) {
        await cyberdeck.rezProgram(program, token);
      }
      break;
    case "derez":
      if (program.system.isRezzed) {
        await cyberdeck.derezProgram(program);
      }
      break;
    case "reduce-rez":
      if (program.system.isRezzed) {
        await cyberdeck.reduceRezProgram(program);
      }
      break;
    case "reset-rez":
      if (program.system.isRezzed) {
        await cyberdeck.resetRezProgram(program);
      }
      break;
    case "atk":
    case "def":
    case "damage":
      await sheet._onRoll(event);
      break;
    default:
      break;
  }
}
