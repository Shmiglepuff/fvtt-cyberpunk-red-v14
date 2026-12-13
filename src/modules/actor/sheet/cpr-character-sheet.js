import CPRActorSheet from "./cpr-actor-sheet.js";
import CPR from "../../system/config.js";
import {
  cycleEquipState,
  installUninstallCyberwareAction,
  repairCharacterArmor,
  setCharacterMaxHp,
} from "./blocks/character/character-equipment.js";
import {
  promptSetLifepath,
  updateCharacterEurobucks,
  updateCharacterItemAmount,
  updateCharacterRoleAbility,
  updateCharacterSkill,
  updateCharacterWeaponAmmo,
} from "./blocks/character/character-inline-edits.js";
import {
  executeCyberdeckProgram,
  toggleCharacterFightState,
} from "./blocks/character/character-netrunning.js";
import {
  manageCharacterEffect,
  toggleCharacterSectionVisibility,
} from "./blocks/character/character-effects-sections.js";

const { Tabs } = foundry.applications.ux;

/**
 * Character sheet shell delegating equipment, inline edits, netrunning, and
 * effect/section controls to modular blocks under
 * `src/modules/actor/sheet/blocks/character/`.
 *
 * @extends {CPRActorSheet}
 */
export default class CPRCharacterActorSheet extends CPRActorSheet {
  /** @inheritDoc */
  static DEFAULT_OPTIONS = {
    position: {
      width: 1050,
      height: 850,
    },
  };

  /** @inheritDoc */
  static PARTS = {
    form: {
      template: `systems/${CPR.systemId}/templates/actor/cpr-character-sheet.hbs`,
      scrollable: [".right-content-section", ".bottom-content-section"],
    },
  };

  #rightTab = "skills";

  #bottomTab = "fight";

  async _prepareContext(options) {
    const actorSheetData = await super._prepareContext(options);
    const netRoleSelectOptions = {};
    this.actor.itemTypes.role.forEach((role) => {
      netRoleSelectOptions[role.id] = role.system.mainRoleAbility;
    });
    return { ...actorSheetData, netRoleSelectOptions };
  }

  _attachPartListeners(partId, htmlElement, options) {
    super._attachPartListeners(partId, htmlElement, options);
    const root = htmlElement;
    if (!root) return;

    new Tabs({
      navSelector: ".navtabs-right",
      contentSelector: ".right-content-section",
      initial: this.#rightTab,
      callback: (_event, _tabs, active) => {
        this.#rightTab = active;
      },
    }).bind(root);
    new Tabs({
      navSelector: ".navtabs-bottom",
      contentSelector: ".bottom-content-section",
      initial: this.#bottomTab,
      callback: (_event, _tabs, active) => {
        this.#bottomTab = active;
      },
    }).bind(root);

    // Non-mutating UI navigation & visibility controls remain available to observers.
    this._on(".navtabs-right", "click", () => this._clearContentFilter(), root);
    this._on(
      ".toggle-section-visibility",
      "click",
      (event) => this._toggleSectionVisibility(event),
      root,
    );

    if (!this.isEditable) return;

    const onInput = (selector, changeHandler) => {
      this._on(selector, "click", (event) => event.target.select(), root);
      this._on(selector, "change", changeHandler, root);
    };

    this._on(".calculate-hp", "click", () => this._setMaxHp(), root);
    this._on(
      ".calculate-humanity",
      "click",
      () => this._setMaxHumanity(),
      root,
    );
    this._on(".equip", "click", (event) => this._cycleEquipState(event), root);
    this._on(".repair", "click", (event) => this._repairArmor(event), root);
    this._on(
      ".install-remove-cyberware",
      "click",
      (event) => this._installUninstallCyberwareAction(event),
      root,
    );
    this._on(".set-lifepath", "click", () => this._setLifepath(), root);

    onInput(".skill-input", (event) => this._updateSkill(event));
    onInput(".gear-amount-input", (event) => this._updateAmount(event));
    onInput(".ability-input", (event) => this._updateRoleAbility(event));
    this._on(
      ".improvement-points-open-ledger",
      "click",
      () => this.showLedger("improvementPoints"),
      root,
    );
    this._on(
      ".eurobucks-open-ledger",
      "click",
      () => this.showLedger("wealth"),
      root,
    );
    onInput(".weapon-input", (event) => this._updateWeaponAmmo(event));
    this._on(
      ".toggle-fight-state",
      "click",
      (event) => this._toggleFightState(event),
      root,
    );
    this._on(
      ".program-execution",
      "click",
      (event) => this._cyberdeckProgramExecution(event),
      root,
    );
    this._on(
      ".effect-control",
      "click",
      (event) => this.manageEffect(event),
      root,
    );
  }

  _setMaxHp() {
    return setCharacterMaxHp(this);
  }

  _setMaxHumanity() {
    return this.actor.setMaxHumanity();
  }

  async _cycleEquipState(event) {
    return cycleEquipState(this, event, CPRActorSheet._getObjProp);
  }

  async _repairArmor(event) {
    return repairCharacterArmor(this, event);
  }

  async _installUninstallCyberwareAction(event) {
    return installUninstallCyberwareAction(this, event);
  }

  async _setLifepath() {
    return promptSetLifepath(this);
  }

  _toggleSectionVisibility(event) {
    return toggleCharacterSectionVisibility(this, event);
  }

  async _updateSkill(event) {
    return updateCharacterSkill(this, event);
  }

  _updateWeaponAmmo(event) {
    return updateCharacterWeaponAmmo(this, event);
  }

  _updateAmount(event) {
    return updateCharacterItemAmount(this, event);
  }

  async _updateRoleAbility(event) {
    return updateCharacterRoleAbility(this, event);
  }

  async manageEffect(event) {
    return manageCharacterEffect(this, event);
  }

  _updateEurobucks(event) {
    return updateCharacterEurobucks(this, event);
  }

  _toggleFightState(event) {
    return toggleCharacterFightState(this, event);
  }

  async _cyberdeckProgramExecution(event) {
    return executeCyberdeckProgram(this, event);
  }
}
