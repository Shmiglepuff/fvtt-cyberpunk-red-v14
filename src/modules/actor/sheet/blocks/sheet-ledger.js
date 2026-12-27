import CPRLedger from "../../../dialog/cpr-ledger-form.js";
import LOGGER from "../../../utils/cpr-logger.js";
export { loseLedgerValue } from "../../blocks/actor-ledger.js";
import SystemUtils from "../../../utils/cpr-systemUtils.js";

/**
 * Ledger interaction helpers (Wealth, IP, Reputation) for CPRActorSheet.
 */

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
