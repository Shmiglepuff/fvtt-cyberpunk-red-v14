import Rules from "../../utils/cpr-rules.js";
import SystemUtils from "../../utils/cpr-systemUtils.js";

/**
 * Ledger helpers shared by both CPRActor and CPRContainerActor.
 * Never mutates live `actor.system[prop].transactions` in place and returns
 * the persistence Promise so callers can safely await and handle errors.
 */

export function isLedgerProperty(actor, prop) {
  const ledgerData = foundry.utils.getProperty(actor.system, prop);
  if (!ledgerData || !foundry.utils.hasProperty(ledgerData, "value")) {
    SystemUtils.DisplayMessage(
      "error",
      SystemUtils.Format("CPR.ledger.errorMessage.missingValue", { prop }),
    );
    return false;
  }
  if (!foundry.utils.hasProperty(ledgerData, "transactions")) {
    SystemUtils.DisplayMessage(
      "error",
      SystemUtils.Format("CPR.ledger.errorMessage.missingTransactions", {
        prop,
      }),
    );
    return false;
  }
  return true;
}

export function listLedgerRecords(actor, prop) {
  if (isLedgerProperty(actor, prop)) {
    return foundry.utils.getProperty(actor.system, `${prop}.transactions`);
  }
  return null;
}

export function clearLedger(actor, prop) {
  if (!isLedgerProperty(actor, prop)) return null;
  return actor.update({
    [`system.${prop}.value`]: 0,
    [`system.${prop}.transactions`]: [],
  });
}

export function deltaLedgerProperty(actor, prop, value, reason) {
  if (!isLedgerProperty(actor, prop)) return null;

  return actor.update(ledgerChange(actor, prop, value, reason));
}

// Compose one document update with the associated HP or Humanity change.
export function ledgerChange(actor, prop, value, reason) {
  const valProp = `system.${prop}.value`;
  const ledgerProp = `system.${prop}.transactions`;
  const currentValue = foundry.utils.getProperty(actor, valProp) ?? 0;
  const newValue = currentValue + value;
  const existingLedger = foundry.utils.getProperty(actor, ledgerProp) ?? [];

  const entry =
    value > 0
      ? [
          SystemUtils.Format("CPR.ledger.increaseSentence", {
            property: prop,
            amount: value,
            total: newValue,
          }),
          reason,
        ]
      : [
          SystemUtils.Format("CPR.ledger.decreaseSentence", {
            property: prop,
            amount: -1 * value,
            total: newValue,
          }),
          reason,
        ];

  return {
    [valProp]: newValue,
    [ledgerProp]: [...existingLedger, entry],
  };
}

export function setLedgerProperty(actor, prop, value, reason) {
  if (!isLedgerProperty(actor, prop)) return null;

  const valProp = `system.${prop}.value`;
  const ledgerProp = `system.${prop}.transactions`;
  const existingLedger = foundry.utils.getProperty(actor, ledgerProp) ?? [];

  const entry = [
    SystemUtils.Format("CPR.ledger.setSentence", {
      property: prop,
      total: value,
    }),
    reason,
  ];

  return actor.update({
    [valProp]: value,
    [ledgerProp]: [...existingLedger, entry],
  });
}

export function loseLedgerValue(actor, ledgerName, value, reason) {
  const currentVal = actor.system?.[ledgerName]?.value ?? 0;
  const delta = -Math.abs(value);
  const resultantValue = currentVal + delta;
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

  return actor.deltaLedgerProperty(ledgerName, delta, reason);
}
