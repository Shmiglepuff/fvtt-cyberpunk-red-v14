import LOGGER from "../../utils/cpr-logger.js";
import SystemUtils from "../../utils/cpr-systemUtils.js";
import CPRScrollableSheetMixin from "../../utils/cpr-scrollable-sheet.js";
import createImageContextMenu from "../../utils/cpr-imageContextMenu.js";
import {
  buildActorSheetContext,
  prepareActiveEffectCategories,
} from "./blocks/sheet-context.js";
import {
  cancelContentFilterDebounce,
  handleApplyContentFilter,
  handleClearContentFilter,
  handleExpandButton,
  handleToggleInstalledVisibility,
  persistCollapsedSections,
} from "./blocks/sheet-ui-state.js";
import {
  getFireCheckboxMode,
  getItemIdFromEvent,
  handleFireCheckboxToggle,
  handleSheetRoll,
} from "./blocks/sheet-rolls.js";
import {
  handleCreateInventoryItem,
  handleDeleteOwnedItem,
  handleItemAction,
  handleRenderItemCard,
  handleSetDvIconState,
  handleSplitItem,
  handleUninstallSingleItem,
} from "./blocks/sheet-item-actions.js";
import {
  drawCriticalInjuryTable,
  promptCriticalInjuryTable,
  rollCriticalInjury,
} from "./blocks/sheet-critical-injuries.js";
import { loseLedgerValue, showActorLedger } from "./blocks/sheet-ledger.js";
import {
  handleSheetDragStart,
  handleSheetDrop,
} from "./blocks/sheet-drag-drop.js";
import { attachActorSheetPartListeners } from "./blocks/sheet-listeners.js";

const { ActorSheetV2 } = foundry.applications.sheets;
const DragDrop = foundry.applications.ux.DragDrop.implementation;

/**
 * Modular ActorSheetV2 base class shared by Character, Mook, and Container
 * sheets. Implementation is split into 7 focused blocks under
 * `src/modules/actor/sheet/blocks/`.
 *
 * @extends {ActorSheetV2}
 */
export default class CPRActorSheet extends CPRScrollableSheetMixin(
  ActorSheetV2,
) {
  /** @inheritDoc */
  static DEFAULT_OPTIONS = {
    classes: ["cpr", "actor"],
    position: {
      width: 800,
      height: 500,
    },
    window: {
      resizable: true,
      contentClasses: ["cpr-sheet-content"],
    },
    form: {
      submitOnChange: true,
      closeOnSubmit: false,
    },
    dragDrop: [{ dragSelector: ".item", dropSelector: null }],
  };

  #dragDrop;

  constructor(options) {
    super(options);
    this.collapsedSections =
      SystemUtils.GetUserSetting(
        "sheetConfig",
        "sheetCollapsedSections",
        this.id,
      ) || [];
    this.cprContentFilter = "";
    this._contentFilterTimer = null;
    this.#dragDrop = this.#createDragDropHandlers();
  }

  /** @override */
  async _prepareContext(options) {
    const foundryData = await super._prepareContext(options);
    return buildActorSheetContext(this, foundryData);
  }

  async prepareActiveEffectCategories() {
    return prepareActiveEffectCategories(this.actor);
  }

  _on(selector, eventName, handler, root = this.element) {
    root
      ?.querySelectorAll(selector)
      .forEach((el) => el.addEventListener(eventName, handler));
  }

  /** @override */
  _onFirstRender(context, options) {
    super._onFirstRender(context, options);
    // Bind image context menu ONCE on the persistent ApplicationV2 root.
    this._createActorImageContextMenu(this.element);
  }

  /** @override */
  _attachPartListeners(partId, htmlElement, options) {
    super._attachPartListeners(partId, htmlElement, options);
    if (!htmlElement) return;
    this.#dragDrop.forEach((d) => d.bind(htmlElement));
    attachActorSheetPartListeners(this, htmlElement);
  }

  /** @override */
  _onClose(options) {
    cancelContentFilterDebounce(this);
    persistCollapsedSections(this);
    super._onClose(options);
  }

  _expandButton(event) {
    return handleExpandButton(this, event);
  }

  async _toggleInstalledVisibility(event) {
    return handleToggleInstalledVisibility(this, event);
  }

  async _onRoll(event) {
    return handleSheetRoll(this, event);
  }

  _getFireCheckbox(event) {
    return getFireCheckboxMode(this.actor, event);
  }

  _increaseDeathSave() {
    this.actor.increaseDeathPenalty();
  }

  _resetDeathSave() {
    this.actor.resetDeathPenalty();
  }

  async _ablateArmor(event) {
    const location = SystemUtils.GetEventDatum(event, "data-location");
    await this.actor._ablateArmor(location, 1);
  }

  async _itemAction(event) {
    return handleItemAction(this, event);
  }

  async _setDvIconState(item) {
    return handleSetDvIconState(this, item);
  }

  _makeArmorCurrentTrack(event) {
    const location = SystemUtils.GetEventDatum(event, "data-location");
    const id = SystemUtils.GetEventDatum(event, "data-item-id");
    this.actor.updateTrackedArmor(location, id);
  }

  _makeArmorCurrentUntrack(event) {
    const location = SystemUtils.GetEventDatum(event, "data-location");
    this.actor.updateTrackedArmor(location);
  }

  // eslint-disable-next-line class-methods-use-this
  _updateOwnedItemProp(item, prop, value) {
    return item.update({ [prop]: value });
  }

  _updateOwnedItem(item) {
    return this.actor.updateEmbeddedDocuments("Item", [
      { _id: item.id, system: item.system },
    ]);
  }

  _renderItemCard(event) {
    return handleRenderItemCard(this, event, true);
  }

  _renderReadOnlyItemCard(event) {
    return handleRenderItemCard(this, event, false);
  }

  static _getItemId(event) {
    return getItemIdFromEvent(event);
  }

  static _getObjProp(event) {
    return SystemUtils.GetEventDatum(event, "data-item-prop");
  }

  async _deleteOwnedItem(item, skipConfirm = false) {
    return handleDeleteOwnedItem(this, item, skipConfirm);
  }

  async _fireCheckboxToggle(event) {
    return handleFireCheckboxToggle(this, event);
  }

  static async _setCriticalInjuryTable(tableSetting) {
    return promptCriticalInjuryTable(tableSetting);
  }

  async _rollCriticalInjury() {
    return rollCriticalInjury(this);
  }

  async _drawCriticalInjuryTable(table, injuryCompName, iteration) {
    return drawCriticalInjuryTable(this, table, injuryCompName, iteration);
  }

  _listEbRecords() {
    return this.actor.listRecords("wealth");
  }

  _clearEbRecords() {
    return this.actor.clearLedger("wealth");
  }

  _setLedger(ledgerName, value, reason) {
    LOGGER.debug(`setting ${ledgerName} to ${value}`);
    return this.actor.setLedgerProperty(ledgerName, value, reason);
  }

  _gainLedger(ledgerName, value, reason) {
    return this.actor.deltaLedgerProperty(ledgerName, value, reason);
  }

  _loseLedger(ledgerName, value, reason) {
    return loseLedgerValue(this.actor, ledgerName, value, reason);
  }

  async showLedger(prop) {
    return showActorLedger(this.actor, prop);
  }

  _listIpRecords() {
    return this.actor.listRecords("improvementPoints");
  }

  _clearIpRecords() {
    return this.actor.clearLedger("improvementPoints");
  }

  #createDragDropHandlers() {
    return this.options.dragDrop.map(
      (d) =>
        new DragDrop({
          ...d,
          permissions: {
            dragstart: this._canDragStart.bind(this),
            drop: this._canDragDrop.bind(this),
          },
          callbacks: {
            dragstart: this._onDragStart.bind(this),
            dragover: this._onDragOver.bind(this),
            drop: this._onDrop.bind(this),
          },
        }),
    );
  }

  _canDragStart(_selector) {
    return this.isEditable;
  }

  _canDragDrop(_selector) {
    return this.isEditable;
  }

  _onDragOver(event) {
    void this.isEditable;
    event.preventDefault();
  }

  _onDragStart(event) {
    return handleSheetDragStart(this, event);
  }

  async _onDrop(event) {
    return handleSheetDrop(this, event, (evt) => super._onDrop(evt));
  }

  async _splitItem(item) {
    return handleSplitItem(this, item);
  }

  _createActorImageContextMenu(html) {
    return createImageContextMenu(
      html,
      ".image-block, .actor-details-image, .mook-image-block, .mook-image-limited",
      this.actor,
    );
  }

  _applyContentFilter(event) {
    return handleApplyContentFilter(this, event);
  }

  _clearContentFilter() {
    return handleClearContentFilter(this);
  }

  async _createInventoryItem(event) {
    return handleCreateInventoryItem(this, event);
  }

  async _uninstallSingleItem(event) {
    return handleUninstallSingleItem(this, event);
  }
}
