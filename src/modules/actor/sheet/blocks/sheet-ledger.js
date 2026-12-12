import CPRLedger from "../../../dialog/cpr-ledger-form.js";
import LOGGER from "../../../utils/cpr-logger.js";
import Rules from "../../../utils/cpr-rules.js";
import SystemUtils from "../../../utils/cpr-systemUtils.js";

/**
 * Ledger interaction helpers (Wealth, IP, Reputation) for CPRActorSheet.
 */

export function loseLedgerValue(actor, ledgerName, value, reason) {
  const currentVal = actor.system?.[ledgerName]?.value ?? 0;
  const resultantValue = currentVal - value;
  let rulesWarning = "";
  switch (ledgerName) {
    case "improvementPoints":
      rulesWarning = "CPR.messages.warningNotEnoughIp";
      break;
    case "wealth":
      rulesWarning = "CPR.messages.warningNotEnoughEb";
      break;
    case "reputation":
      rulesWarning = "CPR.messages.warningNotEnoughReputation";
      break;
    default:
      break;
  }
  // Spending exact remaining balance to 0 is legal; warn only if dropping below 0.
  Rules.lawyer(resultantValue >= 0, rulesWarning);

  const delta = value > 0 ? -value : value;
  return actor.deltaLedgerProperty(ledgerName, delta, reason);
}

export async function showActorLedger(actor, prop) {
  if (actor.isLedgerProperty(prop)) {
    await CPRLedger.showDialog(actor, prop).catch((err) => LOGGER.debug(err));
  } else {
    SystemUtils.DisplayMessage(
      "error",
      SystemUtils.Localize("CPR.messages.ledgerErrorIsNoLedger"),
    );
  }
}
