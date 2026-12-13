import LOGGER from "../../utils/cpr-logger.js";
import CPR from "../../system/config.js";
import SystemUtils from "../../utils/cpr-systemUtils.js";
import CPRSheetUtils from "../../utils/SheetUtils.js";
import CPRScrollableSheetMixin from "../../utils/cpr-scrollable-sheet.js";
import createImageContextMenu from "../../utils/cpr-imageContextMenu.js";
import { cprConfirm, cprFormPrompt } from "../../dialog/cpr-dialog.js";
import { applyUpgradeValue } from "../mixins/cpr-upgradable.js";
import {
  buildItemSheetContext,
  getChipSystem,
  getItemUpgradeData,
  getRoleSelectOptions,
  getWeaponDVSelectOptions,
  getWeaponSkillSelectOptions,
} from "./item-sheet-context.js";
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
const { Tabs } = foundry.applications.ux;

/**
 * Modular ItemSheetV2 shell delegating context preparation, NET Architecture
 * floors, Role ability dialogs, and installed-item management to focused blocks
 * under `src/modules/item/sheet/`.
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
    const root = this.element;
    if (!root) return;

    new Tabs({
      navSelector: ".navtabs-item",
      contentSelector: ".item-bottom-content-section",
      initial: this.#activeTab,
      callback: (event, tabs, active) => {
        this.#activeTab = active;
      },
    }).bind(root);

    window.requestAnimationFrame(() => {
      if (this.element) {
        CPRSheetUtils.setCssClassWidth(this.element, ".type-tag");
      }
    });

    const on = (selector, evt, handler) =>
      root
        .querySelectorAll(selector)
        .forEach((el) => el.addEventListener(evt, handler));

    // Read-only navigation actions remain available to observers and read-only sheets.
    on(".item-view", "click", (event) => this._renderReadOnlyItemCard(event));
    on(".netarch-item-link", "click", (event) => this._openItemFromId(event));

    if (!this.isEditable) return;

    root
      .querySelectorAll('input[type="text"]')
      .forEach((input) =>
        input.addEventListener("focusin", () => input.select()),
      );

    on(".item-checkbox", "click", (event) => this._itemCheckboxToggle(event));
    on(".item-multi-option", "click", (event) => this._itemMultiOption(event));
    on(".source-action", "click", (event) => this._sourceAction(event));
    on(".select-compatible-ammo", "click", () => this._selectCompatibleAmmo());
    on(".netarch-level-action", "click", (event) =>
      this._netarchLevelAction(event),
    );
    on(".netarch-roll-level", "click", () => this._netarchGenerateFromTables());
    on(".role-ability-action", "click", (event) =>
      this._roleAbilityAction(event),
    );
    on(".select-role-bonuses", "click", (event) =>
      this._selectRoleBonuses(event),
    );
    on(".manage-installed-programs", "click", () =>
      this._manageInstalledItems("program"),
    );
    on(".manage-installed-upgrades", "click", () =>
      this._manageInstalledItems("itemUpgrade"),
    );
    on(".manage-installed-items", "click", () => this._manageInstalledItems());
    on(".uninstall-single-item", "click", (event) =>
      this._uninstallSingleItem(event),
    );
    on(".manage-installable-types", "click", (event) =>
      this._manageInstallableTypes(event),
    );
    on(".netarch-generate-auto", "click", () => {
      if (game.user.isGM) {
        this.item._generateNetarchScene();
      } else {
        SystemUtils.DisplayMessage(
          "error",
          SystemUtils.Localize("CPR.netArchitecture.generation.noGMError"),
        );
      }
    });
    on(".netarch-generate-custom", "click", () => {
      if (game.user.isGM) {
        this.item._customize();
      } else {
        SystemUtils.DisplayMessage(
          "error",
          SystemUtils.Localize("CPR.netArchitecture.generation.noGMError"),
        );
      }
    });
    on(".effect-control", "click", (event) => this.item.manageEffects(event));
    on(".set-usage", "change", (event) => this._setUsage(event));
  }

  /** @override */
  _onClose(options) {
    super._onClose(options);
    this.#readOnly = false;
  }

  async _sourceAction(event) {
    event.preventDefault();
    const actionType = SystemUtils.GetEventDatum(event, "data-action-type");
    const sources = foundry.utils.duplicate(this.item.system.sources ?? []);
    if (actionType === "create") {
      sources.push({ book: "", page: 0 });
    } else if (actionType === "delete") {
      const index = Number(SystemUtils.GetEventDatum(event, "data-index"));
      const label = SystemUtils.FormatSources([sources[index] ?? {}]);
      const message = label
        ? SystemUtils.Format("CPR.itemSheet.common.source.deleteConfirm", {
            source: label,
          })
        : SystemUtils.Localize(
            "CPR.itemSheet.common.source.deleteConfirmBlank",
          );
      const confirmed = await cprConfirm(message, {
        title: SystemUtils.Localize("CPR.itemSheet.common.source.delete"),
      });
      if (!confirmed) return undefined;
      if (Number.isInteger(index) && index >= 0 && index < sources.length) {
        sources.splice(index, 1);
      }
    }
    return this.item.update({ "system.sources": sources });
  }

  _itemCheckboxToggle(event) {
    const target = SystemUtils.GetEventDatum(event, "data-target");
    if (!target || !foundry.utils.hasProperty(this.item, target)) return;
    const value = !foundry.utils.getProperty(this.item, target);
    if (target === "system.concealable.concealable") {
      this.item.setConcealable(value);
    } else if (target === "system.isRanged") {
      this.item.setRanged(value);
    } else {
      this.item.update({ [target]: value });
      LOGGER.log(`Item ${this.item.id} ${target} set to ${value}`);
    }
  }

  async _itemMultiOption(event) {
    const container = event.currentTarget?.closest(".item-multi-select");
    const target = container?.dataset?.target;
    const value = SystemUtils.GetEventDatum(event, "data-value");
    if (!target || !foundry.utils.hasProperty(this.item, target)) return;

    const current = foundry.utils.getProperty(this.item, target);
    if (!Array.isArray(current)) return;

    const next = [...current];
    const idx = next.indexOf(value);
    if (idx !== -1) next.splice(idx, 1);
    else next.push(value);

    await this.item.update({ [target]: next });
  }

  async _selectCompatibleAmmo() {
    const formData = await cprFormPrompt({
      data: {
        header: SystemUtils.Format(
          "CPR.dialog.selectCompatibleAmmo.selectCompatibleAmmo",
          { name: this.item.name },
        ),
        selectedAmmo: this.item.system.ammoVariety,
      },
      title: SystemUtils.Localize("CPR.dialog.selectCompatibleAmmo.title"),
      template: `systems/${game.system.id}/templates/dialog/cpr-select-compatible-ammo-prompt.hbs`,
    });
    if (!formData) return;

    const raw = formData.selectedAmmo;
    const filteredSelectedAmmo = Array.isArray(raw)
      ? raw.filter(Boolean)
      : typeof raw === "string" && raw
        ? [raw]
        : [];
    await this.item.setCompatibleAmmo(filteredSelectedAmmo);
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
