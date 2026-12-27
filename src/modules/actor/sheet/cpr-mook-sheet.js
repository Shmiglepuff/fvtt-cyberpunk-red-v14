import CPRActorSheet from "./cpr-actor-sheet.js";
import CPR from "../../system/config.js";
import { prepareMookPanel, bindMookPanel } from "./blocks/mook/mook-panel.js";
import { runMookSkillWizard } from "./blocks/mook/mook-skill-wizard.js";
import {
  handleMookInstallAction,
  handleMookKeyPress,
  promptChangeMookName,
} from "./blocks/mook/mook-item-interactions.js";

/**
 * Mook sheet shell delegating skill wizard and keyboard/shift-click item
 * interactions to modular blocks under `src/modules/actor/sheet/blocks/mook/`.
 *
 * @extends {CPRActorSheet}
 */
export default class CPRMookActorSheet extends CPRActorSheet {
  /** @inheritDoc */
  static DEFAULT_OPTIONS = {
    position: {
      width: 976,
      height: 724,
    },
  };

  /** @inheritDoc */
  static PARTS = {
    // template chosen per-instance in _configureRenderParts (full vs limited view).
    form: { template: "", scrollable: [".nc-list", ".nc-aside", ".nc-notes"] },
  };

  /** @override */
  _configureRenderParts(options) {
    const parts = super._configureRenderParts(options);
    parts.form.template =
      !game.user.isGM && this.actor.limited
        ? `systems/${CPR.systemId}/templates/actor/cpr-mook-sheet-limited.hbs`
        : `systems/${CPR.systemId}/templates/actor/cpr-mook-sheet.hbs`;
    return parts;
  }

  /** @override */
  async _prepareContext(options) {
    const foundryData = await super._prepareContext(options);
    const baseSystem = foundryData.actor.system;
    const equippedArmor = this.actor.itemTypes.armor.filter(
      (item) => item.system.equipped === "equipped",
    );
    const installedWeapons = this.actor.itemTypes.cyberware.filter(
      (cw) => cw.system.isInstalled && cw.system.isWeapon === true,
    );
    const equippedWeapons = this.actor.itemTypes.weapon
      .filter((item) => item.system.equipped === "equipped")
      .concat(installedWeapons);

    // Expose view-only equipped arrays via prototype delegation without mutating live DataModel.
    foundryData.system = Object.assign(Object.create(baseSystem), {
      equippedArmor,
      equippedWeapons,
    });
    if (game.user.isGM || !this.actor.limited) {
      foundryData.npc = await prepareMookPanel(this.actor, foundryData);
      foundryData.npc.canImport = this.options.canImport;
    }
    return foundryData;
  }

  /** @override */
  _attachPartListeners(partId, htmlElement, options) {
    super._attachPartListeners(partId, htmlElement, options);
    if (htmlElement?.matches(".nc-npc")) bindMookPanel(this, htmlElement);
    if (!this.isEditable || !htmlElement) return;

    this._on(
      ".mod-mook-skill",
      "click",
      () => this._modMookSkills(),
      htmlElement,
    );
    this._on(
      ".change-mook-name",
      "click",
      () => this._changeMookName(),
      htmlElement,
    );
    this._on(
      ".changeable",
      "keydown",
      (event) => this._handleKeyPress(event),
      htmlElement,
    );
    this._on(
      ".installable",
      "click",
      (event) => this._handleInstallAction(event),
      htmlElement,
    );
  }

  /** Foundry disables every form element in observer mode, including navigation. */
  async _onRender(context, options) {
    await super._onRender(context, options);
    if (!this.isEditable) {
      for (const control of this.element.querySelectorAll(
        ".nc-npc [data-npc-ui]",
      ))
        control.disabled = false;
    }
  }

  async _modMookSkills() {
    return runMookSkillWizard(this);
  }

  async _changeMookName() {
    return promptChangeMookName(this);
  }

  async _handleKeyPress(event) {
    return handleMookKeyPress(this, event);
  }

  async _handleInstallAction(event) {
    return handleMookInstallAction(this, event);
  }
}
