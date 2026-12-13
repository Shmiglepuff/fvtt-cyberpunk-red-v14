import CPR from "../system/config.js";
import SystemUtils from "../utils/cpr-systemUtils.js";

const { DialogV2 } = foundry.applications.api;

/**
 * Ledger row formatting, numeric value parsing, and deletion confirmation
 * prompt helpers for CPRLedger.
 */

export function formatLedgerRows(rawRecords, propName) {
  return (rawRecords ?? []).map((entry) => {
    const first = String(entry?.[0] ?? "");
    const second = entry?.[1] ?? "";
    const tmp = first.replace(propName, "").trim();
    const readable = tmp ? tmp[0].toUpperCase() + tmp.slice(1) : first;
    return [readable, second];
  });
}

export function parseLedgerEntryValue(sentence) {
  // Parse integers including locale thousands separators (commas, periods, spaces/NBSP).
  const match = String(sentence ?? "").match(/-?\d(?:[\d,.\s\u00A0]*\d)?/);
  return match
    ? Number.parseInt(match[0].replace(/[,.\s\u00A0]/g, ""), 10)
    : Number.NaN;
}

export async function promptLedgerLineDeletion(entry, parsedNum) {
  const displayValue = Number.isFinite(parsedNum)
    ? String(Math.abs(parsedNum))
    : "NaN";

  const content = await foundry.applications.handlebars.renderTemplate(
    `systems/${CPR.systemId}/templates/dialog/cpr-ledger-deletion-prompt.hbs`,
    {
      transaction: entry[0],
      reason: entry[1],
      value: displayValue,
    },
  );

  const rawChoice = await DialogV2.wait({
    window: {
      title: SystemUtils.Localize("CPR.dialog.ledgerDeletion.title"),
    },
    classes: ["cpr", "cpr-dialog"],
    content,
    buttons: [
      {
        action: "yesAdd",
        icon: "fas fa-check",
        label: SystemUtils.Localize("CPR.dialog.ledgerDeletion.yesAdd"),
        callback: () => ({ action: true, sign: 1 }),
      },
      {
        action: "yesSubtract",
        icon: "fas fa-check",
        label: SystemUtils.Localize("CPR.dialog.ledgerDeletion.yesSubtract"),
        callback: () => ({ action: true, sign: -1 }),
      },
      {
        action: "no",
        icon: "fas fa-xmark",
        label: SystemUtils.Localize("CPR.dialog.common.no"),
        callback: () => ({ action: false }),
      },
      {
        action: "cancel",
        icon: "fas fa-xmark",
        label: SystemUtils.Localize("CPR.dialog.common.cancel"),
      },
    ],
    rejectClose: false,
  });

  return rawChoice === "cancel" ? null : (rawChoice ?? null);
}
