import CPRChat from "../../chat/cpr-chat.js";
import * as CPRRolls from "../../rolls/cpr-rolls.js";
import Rules from "../../utils/cpr-rules.js";
import { calcMaxHumanity, setMaxHumanity } from "./actor-derived-stats.js";

/**
 * Cyberware humanity loss rolling, clamping, cyberpsychosis warnings, and
 * atomic derived EMP update for CPRActor.
 */

const MIN_HUMANITY_VALUE = -100;

export async function loseHumanityValue(actor, itemArray, humanityLossType) {
  if (humanityLossType === "none") {
    return setMaxHumanity(actor);
  }

  const { humanity } = actor.system.derivedStats;
  let value = Number.isInteger(humanity.value) ? humanity.value : humanity.max;

  for (const item of itemArray) {
    const formula = `${item.system.humanityLoss[humanityLossType]}`;
    const humRoll = CPRRolls.CPRHumanityLossRoll.create(item.name, formula);
    await humRoll.roll();
    value -= humRoll.resultTotal;
    humRoll.entityData = {
      actor: actor.id,
      token: actor.token?.id ?? null,
      static: humanityLossType === "static",
    };
    await CPRChat.RenderRollCard(humRoll);
  }

  value = Math.max(MIN_HUMANITY_VALUE, value);
  if (value <= 0) {
    Rules.lawyer(false, "CPR.messages.youCyberpsycho");
  }

  // Batch humanity value, recalculated max humanity, and derived EMP into one write.
  const maxHumanity = calcMaxHumanity(actor);
  const clampedValue = Math.min(value, maxHumanity);
  const empValue = Math.floor(clampedValue / 10);

  return actor.update({
    "system.derivedStats.humanity.max": maxHumanity,
    "system.derivedStats.humanity.value": clampedValue,
    "system.stats.emp.value": empValue,
  });
}
