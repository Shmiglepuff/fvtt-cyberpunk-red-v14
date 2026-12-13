import CPR from "../../system/config.js";
import CPRScrollableSheetMixin from "../../utils/cpr-scrollable-sheet.js";
import createImageContextMenu from "../../utils/cpr-imageContextMenu.js";
import { applyUpgradeValue } from "../mixins/cpr-upgradable.js";
import {
  buildItemSheetContext,
  getChipSystem,
  getItemUpgradeData,
  getRoleSelectOptions,
  getWeaponDVSelectOptions,
  getWeaponSkillSelectOptions,
} from "./item-sheet-context.js";
import { bindItemSheetRender } from "./blocks/item-sheet-listeners.js";
import {
  handleItemCheckboxToggle,
  handleItemMultiOption,
  handleItemSourceAction,
  handleSelectCompatibleAmmo,
} from "./blocks/item-sheet-form-actions.js";
import {
  netarchDrawFromTableCustom,
  netarchGenerateFromTables,
  netarchLevelAction,
  openItemFromId,
} from "./item-sheet-netarch.js";
import {
  handleRoleAbilityAction,
  handleSelectRoleBonuses,
} from "./item-sheet-role.js";
import {
  manageInstallableTypes,
  manageInstalledItems,
  renderReadOnlyItemCard,
  selectInstallableItems,
  uninstallSingleItem,
} from "./item-sheet-installed.js";

const { ItemSheetV2 } = foundry.applications.sheets;

/**
 * Modular ItemSheetV2 shell delegating context preparation, DOM listeners,
 * form actions, NET Architecture floors, Role ability dialogs, and installed-item
 * management to focused blocks under `src/modules/item/sheet/`.
 *
 * @extends {ItemSheetV2}
 */
export default class CPRItemSheet extends CPRScrollableSheetMixin(ItemSheetV2) {
  /** @inheritDoc */
  static DEFAULT_OPTIONS = {
    classes: ["cpr", "item"],
    position: {
      width: 715,
      height: 400,
    },
    window: {
      resizable: true,
      contentClasses: ["cpr-sheet-content"],
    },
    form: {
      submitOnChange: true,
      closeOnSubmit: false,
    },
  };

  /** @inheritDoc */
  static PARTS = {
    form: {
      template: `systems/${CPR.systemId}/templates/item/cpr-item-sheet.hbs`,
      scrollable: [".item-bottom-content-section"],
    },
  };

  #activeTab = "item-description";

  #readOnly = false;

  /** @override */
  _initializeApplicationOptions(options) {
    const applied = super._initializeApplicationOptions(options);
    const type = options.document?.type;
    if (type) applied.classes.push(type);
    return applied;
  }

  /** @override */
  get isEditable() {
    return this.#readOnly ? false : super.isEditable;
  }

  /** @override */
  _configureRenderOptions(options) {
    super._configureRenderOptions(options);
    if (options.editable === false) this.#readOnly = true;
    else if (options.editable === true) this.#readOnly = false;
  }

  /** @override */
  async _prepareContext(options) {
    const foundryData = await super._prepareContext(options);
    return buildItemSheetContext(this, foundryData);
  }

  _getChipSystem() {
    return getChipSystem(this.item);
  }

  _applyUpgrade(baseValue, dataPoint) {
    return applyUpgradeValue(
      baseValue,
      this.item.getTotalUpgradeValues(dataPoint),
    );
  }

  static async _getWeaponDVSelectOptions() {
    return getWeaponDVSelectOptions();
  }

  static _getWeaponSkillSelectOptions(skillsList) {
    return getWeaponSkillSelectOptions(skillsList);
  }

  static _getRoleSelectOptions(skillList, options = {}) {
    return getRoleSelectOptions(skillList, options);
  }

  static _getItemUpgradeData(item) {
    return getItemUpgradeData(item);
  }

  /** @override */
  _onFirstRender(context, options) {
    super._onFirstRender(context, options);
    // Bind ContextMenu once on the persistent ApplicationV2 root element.
    this._createItemImageContextMenu(this.element);
  }

  /** @override */
  _onRender(context, options) {
    super._onRender(context, options);
    if (!this.element) return;
    bindItemSheetRender(this, this.element, {
      initialTab: this.#activeTab,
      onTabChange: (active) => {
        this.#activeTab = active;
      },
    });
  }

  /** @override */
  _onClose(options) {
    super._onClose(options);
    this.#readOnly = false;
  }

  async _sourceAction(event) {
    return handleItemSourceAction(this, event);
  }

  _itemCheckboxToggle(event) {
    return handleItemCheckboxToggle(this, event);
  }

  async _itemMultiOption(event) {
    return handleItemMultiOption(this, event);
  }

  async _selectCompatibleAmmo() {
    return handleSelectCompatibleAmmo(this);
  }

  async _selectRoleBonuses(event) {
    return handleSelectRoleBonuses(this, event);
  }

  async _netarchGenerateFromTables() {
    return netarchGenerateFromTables(this);
  }

  // eslint-disable-next-line class-methods-use-this
  async _netarchDrawFromTableCustom(table, number) {
    return netarchDrawFromTableCustom(table, number);
  }

  async _netarchLevelAction(event) {
    return netarchLevelAction(this, event);
  }

  // eslint-disable-next-line class-methods-use-this
  _openItemFromId(event) {
    return openItemFromId(event);
  }

  async _manageInstalledItems(itemType) {
    return manageInstalledItems(this, itemType);
  }

  async _uninstallSingleItem(event) {
    return uninstallSingleItem(this, event);
  }

  async _roleAbilityAction(event) {
    return handleRoleAbilityAction(this, event);
  }

  async _selectInstallableItems(itemType = false) {
    return selectInstallableItems(this, itemType);
  }

  _renderReadOnlyItemCard(event) {
    return renderReadOnlyItemCard(this, event);
  }

  _createItemImageContextMenu(html) {
    return createImageContextMenu(html, ".item-image-block", this.item);
  }

  async _manageInstallableTypes() {
    return manageInstallableTypes(this);
  }

  async _setUsage(event) {
    return this.item._setUsage(event.target.value);
  }
}
