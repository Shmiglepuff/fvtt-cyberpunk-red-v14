import CPR from "../system/config.js";
import SystemUtils from "../utils/cpr-systemUtils.js";

const { ApplicationV2, HandlebarsApplicationMixin, DialogV2 } =
  foundry.applications.api;

const LEDGER_NAMES = {
  wealth: "CPR.ledger.wealth",
  improvementpoints: "CPR.ledger.improvementpoints",
  reputation: "CPR.ledger.reputation",
};

/**
 * Format ledger rows for display without ever mutating the actor's live
 * transactions array.
 */
function formatLedgerRows(rawRecords, propName) {
  return (rawRecords ?? []).map((entry) => {
    const first = String(entry?.[0] ?? "");
    const second = entry?.[1] ?? "";
    const tmp = first.replace(propName, "").trim();
    const readable = tmp ? tmp[0].toUpperCase() + tmp.slice(1) : first;
    return [readable, second];
  });
}

/**
 * Persistent ApplicationV2 window displaying and modifying an actor's ledger
 * property (wealth / improvementPoints / reputation).
 */
export default class CPRLedger extends HandlebarsApplicationMixin(
  ApplicationV2,
) {
  static DEFAULT_OPTIONS = {
    classes: ["cpr", "ledger"],
    position: {
      width: 600,
      height: 400,
    },
    window: {
      resizable: true,
      contentClasses: ["cpr-sheet-content"],
    },
    actions: {
      add: CPRLedger.#onModify,
      subtract: CPRLedger.#onModify,
      set: CPRLedger.#onModify,
      deleteLine: CPRLedger.#onDeleteLine,
    },
  };

  static PARTS = {
    form: {
      template: `systems/${CPR.systemId}/templates/dialog/cpr-ledger-form.hbs`,
    },
  };

  constructor(actor, propName, options = {}) {
    super({
      ...options,
      id: options.id ?? `cpr-ledger-${actor.id}-${propName}`,
    });
    this.actor = actor;
    this.propName = propName;
    this.ledgername = LEDGER_NAMES[propName.toLowerCase()];
  }

  get title() {
    return SystemUtils.Format("CPR.ledger.title", {
      property: SystemUtils.Localize(this.ledgername),
    });
  }

  static showDialog(actor, propName) {
    return new CPRLedger(actor, propName).render({ force: true });
  }

  async _prepareContext() {
    const total = this.actor.system?.[this.propName]?.value ?? 0;
    const contents = formatLedgerRows(
      this.actor.listRecords(this.propName),
      this.propName,
    );
    return {
      total,
      ledgername: this.ledgername,
      contents,
      isGM: game.user.isGM,
    };
  }

  static async #onModify(_event, target) {
    const ledgerProp = this.propName;
    const action = target.dataset.action;
    const valueInput = this.element.querySelector('[name="modifyValue"]');
    const reason = this.element.querySelector('[name="reason"]')?.value ?? "";
    const raw = valueInput?.value ?? "";

    if (raw === "") {
      SystemUtils.DisplayMessage("warn", "CPR.messages.eurobucksModifyWarn");
      return;
    }

    const value = Number.parseInt(raw, 10);
    if (Number.isNaN(value)) {
      SystemUtils.DisplayMessage(
        "error",
        "CPR.messages.eurobucksModifyInvalidAction",
      );
      return;
    }

    const note = `${reason} - ${game.user.name}`;
    switch (action) {
      case "add":
        await this.actor.deltaLedgerProperty(ledgerProp, value, note);
        break;
      case "subtract": {
        const delta = value <= 0 ? value : -value;
        await this.actor.deltaLedgerProperty(ledgerProp, delta, note);
        break;
      }
      case "set":
        await this.actor.setLedgerProperty(ledgerProp, value, note);
        break;
      default:
        return;
    }

    this.render();
  }

  static async #onDeleteLine(_event, target) {
    if (!game.user.isGM) return;

    const lineId = Number.parseInt(target.dataset.line, 10);
    const records = foundry.utils.deepClone(
      this.actor.listRecords(this.propName) ?? [],
    );
    if (!Number.isInteger(lineId) || lineId < 0 || lineId >= records.length) {
      return;
    }

    const entry = records[lineId];
    // Parse integers including locale thousands separators (commas, periods, spaces/NBSP).
    const match = String(entry[0] ?? "").match(/-?\d(?:[\d,.\s\u00A0]*\d)?/);
    const parsedNum = match
      ? Number.parseInt(match[0].replace(/[,.\s\u00A0]/g, ""), 10)
      : Number.NaN;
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

    const choice = rawChoice === "cancel" ? null : (rawChoice ?? null);
    if (!choice) return;

    records.splice(lineId, 1);
    const updatePayload = {
      [`system.${this.propName}.transactions`]: records,
    };

    if (choice.action && Number.isFinite(parsedNum)) {
      const currentValue = this.actor.system?.[this.propName]?.value ?? 0;
      updatePayload[`system.${this.propName}.value`] =
        currentValue + choice.sign * Math.abs(parsedNum);
    }

    await this.actor.update(updatePayload);
    this.render();
  }
}
