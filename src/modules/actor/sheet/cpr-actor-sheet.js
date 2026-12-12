import LOGGER from "../../utils/cpr-logger.js";
import SystemUtils from "../../utils/cpr-systemUtils.js";
import CPRSheetUtils from "../../utils/SheetUtils.js";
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

  _on(selector, eventName, handler) {
    this.element
      .querySelectorAll(selector)
      .forEach((el) => el.addEventListener(eventName, handler));
  }

  /** @override */
  _onFirstRender(context, options) {
    super._onFirstRender(context, options);
    // Bind image context menu ONCE on the persistent ApplicationV2 root.
    this._createActorImageContextMenu(this.element);
  }

  /** @override */
  _onRender(context, options) {
    super._onRender(context, options);
    const root = this.element;
    if (!root) return;

    this.#dragDrop.forEach((d) => d.bind(root));

    root.querySelectorAll(".item-thumb").forEach((thumbnail) => {
      const itemId = thumbnail.closest("[data-item-id]")?.dataset.itemId;
      const concealed = this.actor.items.get(itemId)?.system.concealable;
      thumbnail.classList.toggle(
        "item-concealed",
        Boolean(concealed?.concealable && concealed.isConcealed),
      );
    });

    window.requestAnimationFrame(() => {
      if (!this.element) return;
      CPRSheetUtils.setCssClassWidth(this.element, ".type-tag");
      const nameInput = this.element.querySelector('input[name="name"]');
      if (nameInput) CPRSheetUtils.adjustFontSizeToFit(nameInput);
    });

    this._on(".rollable", "click", (event) => this._onRoll(event));
    this._on(".ablate", "click", (event) => this._ablateArmor(event));
    this._on(".armor-current-untrack", "click", (event) =>
      this._makeArmorCurrentTrack(event),
    );
    this._on(".armor-current-track", "click", (event) =>
      this._makeArmorCurrentUntrack(event),
    );
    this._on(".item-action", "click", (event) => this._itemAction(event));
    this._on(".item-view", "click", (event) =>
      this._renderReadOnlyItemCard(event),
    );
    this._on(".item-create", "click", (event) =>
      this._createInventoryItem(event),
    );
    this._on(".reset-deathsave-value", "click", () => this._resetDeathSave());
    this._on(".increase-deathsave-value", "click", () =>
      this._increaseDeathSave(),
    );
    this._on(".filter-contents", "keyup", (event) =>
      this._applyContentFilter(event),
    );
    this._on(".reset-content-filter", "click", () =>
      this._clearContentFilter(),
    );
    this._on(".expand-button", "click", (event) => this._expandButton(event));
    this._on(".toggle-installed-visibility", "click", (event) =>
      this._toggleInstalledVisibility(event),
    );
    this._on(".uninstall-single-item", "click", (event) =>
      this._uninstallSingleItem(event),
    );

    const toggleRowControls = (row, show) => {
      Array.from(row.children).forEach((child) =>
        Array.from(child.children).forEach((gc) =>
          gc.classList.toggle("show", show),
        ),
      );
    };
    root.querySelectorAll(".row.item").forEach((row) => {
      row.addEventListener("mouseenter", () => toggleRowControls(row, true));
      row.addEventListener("mouseleave", () => toggleRowControls(row, false));
    });

    if (!this.isEditable) return;

    root
      .querySelectorAll('input[type="text"]')
      .forEach((input) =>
        input.addEventListener("focusin", () => input.select()),
      );

    this._on(".item-edit", "click", (event) => this._renderItemCard(event));
    this._on(".roll-critical-injury", "click", () =>
      this._rollCriticalInjury(),
    );
    this._on(".fire-checkbox", "click", (event) =>
      this._fireCheckboxToggle(event),
    );
    this._on(".reputation-open-ledger", "click", () =>
      this.showLedger("reputation"),
    );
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
    return this.options.dragDrop.map((d) => {
      d.permissions = {
        dragstart: this._canDragStart.bind(this),
        drop: this._canDragDrop.bind(this),
      };
      d.callbacks = {
        dragstart: this._onDragStart.bind(this),
        dragover: this._onDragOver.bind(this),
        drop: this._onDrop.bind(this),
      };
      return new DragDrop(d);
    });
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
    return createImageContextMenu(html, ".image-block", this.actor);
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
