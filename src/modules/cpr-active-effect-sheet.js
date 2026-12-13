import CPRMod from "./rolls/cpr-modifiers.js";
import CPR from "./system/config.js";
import {
  getOtherOptionConfigs,
  getSkillOptionConfigs,
  populateChangeKeyInputs,
} from "./effects/effect-sheet-options.js";
import {
  addEffectMod,
  changeModKeyCategory,
  deleteEffectMod,
  toggleModOnByDefault,
  toggleModSituational,
} from "./effects/effect-sheet-mutations.js";

const { ActiveEffectConfig } = foundry.applications.sheets;

/**
 * ApplicationV2 ActiveEffectConfig shell delegating option building and
 * modifier CRUD to modular blocks under `src/modules/effects/`.
 *
 * @extends {ActiveEffectConfig}
 */
export default class CPRActiveEffectSheet extends ActiveEffectConfig {
  /** @inheritDoc */
  static DEFAULT_OPTIONS = {
    classes: ["cpr", "active-effect-sheet"],
    position: {
      width: 675,
      height: "auto",
    },
    window: {
      resizable: true,
    },
    actions: {
      addMod: CPRActiveEffectSheet.#onAddMod,
      deleteMod: CPRActiveEffectSheet.#onDeleteMod,
    },
  };

  /** @inheritDoc */
  static PARTS = {
    ...ActiveEffectConfig.PARTS,
    changes: {
      template: `systems/${CPR.systemId}/templates/effects/cpr-active-effect-changes.hbs`,
      scrollable: ["ol[data-changes]"],
    },
  };

  /** @override */
  // eslint-disable-next-line class-methods-use-this
  _onChangeForm() {}

  /** @override */
  _processChangeSubmission(change) {
    super._processChangeSubmission(change);
    if (typeof change.value !== "string") change.value = String(change.value);
  }

  /** @override */
  async _preparePartContext(partId, context) {
    const partContext = await super._preparePartContext(partId, context);
    if (partId !== "changes") return partContext;

    const modList = CPRMod.getAllModifiers([this.document], true);
    populateChangeKeyInputs(this.document, modList);

    partContext.modList = modList;
    return partContext;
  }

  /** @override */
  _attachPartListeners(partId, htmlElement, options) {
    super._attachPartListeners(partId, htmlElement, options);
    if (!this.isEditable) return;

    htmlElement.querySelectorAll('input[type="text"]').forEach((input) => {
      input.addEventListener("focusin", () => input.select());
    });

    if (partId !== "changes") return;

    htmlElement.querySelectorAll(".force-submit").forEach((el) => {
      el.addEventListener("change", () => this.submit());
    });

    htmlElement
      .querySelectorAll(".effect-key-category")
      .forEach((el) =>
        el.addEventListener("change", (event) =>
          changeModKeyCategory(this, event),
        ),
      );

    htmlElement
      .querySelectorAll(".toggle-situational")
      .forEach((el) =>
        el.addEventListener("change", (event) =>
          toggleModSituational(this, event),
        ),
      );

    htmlElement
      .querySelectorAll(".toggle-on-by-default")
      .forEach((el) =>
        el.addEventListener("change", (event) =>
          toggleModOnByDefault(this, event),
        ),
      );
  }

  /** @private */
  static async #onAddMod() {
    return addEffectMod(this);
  }

  /** @private */
  static async #onDeleteMod(_event, target) {
    return deleteEffectMod(this, target);
  }

  static getSkillOptionConfigs(effect) {
    return getSkillOptionConfigs(effect);
  }

  static getOtherOptionConfigs(effect) {
    return getOtherOptionConfigs(effect);
  }
}
