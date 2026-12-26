import CPR from "../system/config.js";
import CPRMod from "../rolls/cpr-modifiers.js";
import SystemUtils from "../utils/cpr-systemUtils.js";
import {
  buildProgramDamageSelectOptions,
  normalizeRollDialogFormData,
  resolveConfirmedLuck,
} from "./roll-dialog-form.js";

const { ApplicationV2, HandlebarsApplicationMixin } = foundry.applications.api;

/**
 * ApplicationV2 roll-verification dialog. Form normalization and program
 * damage select-option builders live in `src/modules/dialog/roll-dialog-form.js`.
 */
export class CPRRollDialog extends HandlebarsApplicationMixin(ApplicationV2) {
  static DEFAULT_OPTIONS = {
    tag: "form",
    classes: ["cpr", "dialog", "cpr-check-dialog"],
    position: { width: 450, height: "auto" },
    window: {
      resizable: true,
      contentClasses: ["cpr-check-content"],
      title: "CPR.global.generic.title",
    },
    form: {
      handler: CPRRollDialog.#onChangeForm,
      submitOnChange: true,
      closeOnSubmit: false,
    },
    actions: {
      confirm: CPRRollDialog.#onConfirm,
      cancel: CPRRollDialog.#onCancel,
      toggleSituationalMod: CPRRollDialog.#onToggleSituationalMod,
      toggleShowMods: CPRRollDialog.#onToggleShowMods,
    },
  };

  static PARTS = {
    body: { template: "" },
    footer: {
      template: `systems/${CPR.systemId}/templates/dialog/rolls/cpr-roll-dialog-footer.hbs`,
    },
  };

  #resolve = null;

  #settled = false;

  constructor(rollData, actor, item, options = {}) {
    super(options);
    this.rollData = rollData;
    this.actor = actor;
    this.item = item;
    this.prototypeChain = SystemUtils.getPrototypeChain(rollData);
    this.defaultSituationalMods = CPRMod.getDefaultSituationalMods();
    this.showSituationalMods = true;
    this.showDefaultMods = false;
    this.filteredMods = [];
    this._cachedEffects = null;
  }

  get title() {
    return this.rollData.rollTitle;
  }

  _configureRenderParts(options) {
    const parts = super._configureRenderParts(options);
    parts.body.template = this.rollData.rollPrompt;
    return parts;
  }

  static async showDialog(rollData, actor, item) {
    return new Promise((resolve) => {
      const dialog = new this(rollData, actor, item);
      dialog.#resolve = resolve;
      dialog.render({ force: true });
    });
  }

  _getActorEffects() {
    if (!this._cachedEffects) {
      this._cachedEffects = this.actor?.allApplicableEffects
        ? Array.from(this.actor.allApplicableEffects())
        : [];
    }
    return this._cachedEffects;
  }

  async _prepareContext() {
    const data = {
      rollData: this.rollData,
      actor: this.actor,
      prototypeChain: this.prototypeChain,
      showDefaultMods: this.showDefaultMods,
      showSituationalMods: this.showSituationalMods,
    };

    if (this.rollData.rollCardExtraArgs?.program) {
      data.programDamageSelectOptions = this.getProgramDamageSelectOptions();
    }

    if (
      !this.prototypeChain.includes("CPRDeathSaveRoll") &&
      !this.prototypeChain.includes("CPRLuckRoll")
    ) {
      data.defaultSituationalMods = this.defaultSituationalMods;
    }

    data.filteredMods = CPRMod.getSituationalRollMods(
      this.rollData,
      this._getActorEffects(),
      this.item,
      this.actor,
    );
    this.filteredMods = data.filteredMods;
    data.totalMods = this.rollData.totalMods();
    if (this.rollData.weaponType && this.item?.system?.isRanged) {
      const { weaponInfo } = await import("../ops/gear.js");
      data.opsWeapon = weaponInfo(this.item, this.actor, this.rollData);
    }
    return data;
  }

  getProgramDamageSelectOptions() {
    return buildProgramDamageSelectOptions(this.rollData);
  }

  /**
   * Merge changed form fields into rollData without racing with secondary listeners.
   */
  static #onChangeForm(_event, _form, formData) {
    const fd = normalizeRollDialogFormData(
      this.rollData,
      foundry.utils.expandObject(formData.object),
    );
    if (typeof this._beforeFormMerge === "function") {
      this._beforeFormMerge(fd);
    }
    foundry.utils.mergeObject(this.rollData, fd);
    this.render();
  }

  static #onToggleSituationalMod(_event, target) {
    const id = target.dataset.modId;
    const mod =
      this.filteredMods.find((m) => m.id === id) ||
      this.defaultSituationalMods.find((m) => m.id === id);
    if (!mod) return;

    if (this.rollData.mods.some((m) => m.id === id)) {
      this.rollData.removeMod(id);
    } else {
      this.rollData.addMod([mod]);
    }
    this.render();
  }

  static #onToggleShowMods(_event, target) {
    if (target.dataset.target === "situational-mods") {
      this.showSituationalMods = !this.showSituationalMods;
    } else {
      this.showDefaultMods = !this.showDefaultMods;
    }
    this.render();
  }

  static async #onConfirm() {
    const availableLuck = this.actor?.system?.stats?.luck?.value ?? 0;
    const requestedLuck = resolveConfirmedLuck(this);
    this.rollData.luck = requestedLuck;

    if (requestedLuck > 0 && requestedLuck > availableLuck) {
      SystemUtils.DisplayMessage("warn", "CPR.rolls.luckExceedsAvailable");
      return;
    }
    this.#settled = true;
    this.#resolve?.(this.rollData);
    this.close();
  }

  static #onCancel() {
    this.#settled = true;
    this.#resolve?.(undefined);
    this.close();
  }

  _onClose(options) {
    super._onClose(options);
    if (!this.#settled) {
      this.#resolve?.(undefined);
    }
  }
}
