import CPRActorSheet from "./cpr-actor-sheet.js";
import CPR from "../../system/config.js";
import SystemUtils from "../../utils/cpr-systemUtils.js";
import CPRChat from "../../chat/cpr-chat.js";
import { purchaseContainerItem } from "./blocks/container/container-purchase.js";
import {
  configureVendorSellTo,
  sellItemToContainer,
} from "./blocks/container/container-vendor.js";
import {
  handleContainerDrop,
  handleContainerItemAction,
} from "./blocks/container/container-drop-actions.js";

/**
 * Sheet for containers and shopkeepers. Purchase, vendor sell-to, pricing,
 * drop, and item-action workflows live in modular blocks under
 * `src/modules/actor/sheet/blocks/container/`.
 *
 * @extends {CPRActorSheet}
 */
export default class CPRContainerActorSheet extends CPRActorSheet {
  /** @inheritDoc */
  static DEFAULT_OPTIONS = {
    position: {
      width: 1000,
      height: 750,
    },
  };

  /** @inheritDoc */
  static PARTS = {
    form: {
      template: `systems/${CPR.systemId}/templates/actor/cpr-container-sheet.hbs`,
      scrollable: [".right-content"],
    },
  };

  async _prepareContext(options) {
    const foundryData = await super._prepareContext(options);
    const cprActorData = {
      userOwnedActors: [
        { id: "", name: "--" },
        ...game.actors
          .filter((a) => a.isOwner && a.type === "character")
          .map((a) => ({ id: a.id, name: a.name })),
      ],
    };

    if (game.user.character !== undefined && game.user.character !== null) {
      cprActorData.userCharacter = game.user.character.id;
      cprActorData.tradePartnerId =
        this.tradePartnerId ?? game.user.character.id;
    } else {
      cprActorData.userCharacter = "";
      cprActorData.tradePartnerId = this.tradePartnerId ?? "";
    }
    return { ...foundryData, ...cprActorData };
  }

  _attachPartListeners(partId, htmlElement, options) {
    super._attachPartListeners(partId, htmlElement, options);
    const root = htmlElement;
    if (!root) return;

    this._on(
      'select[name="trade-with-dropdown"]',
      "change",
      (event) => this._setTradePartner(event),
      root,
    );

    if (this.isEditable) {
      this._on(
        ".eurobucks-open-ledger",
        "click",
        () => this.showLedger("wealth"),
        root,
      );
    }

    if (!game.user.isGM) return;

    this._on(
      ".container-type-dropdown",
      "change",
      (event) => this._setContainerType(event),
      root,
    );
    this._on(
      ".checkbox-toggle",
      "click",
      (event) => this._checkboxToggle(event),
      root,
    );
    this._on(
      ".vendor-configure-sell-to",
      "click",
      () => this._configureSellTo(),
      root,
    );
  }

  async _itemAction(event) {
    return handleContainerItemAction(this, event);
  }

  _renderItemCard(event) {
    const itemId = CPRActorSheet._getItemId(event);
    const item = this.actor.items.get(itemId);
    if (!item) return;
    if (event.ctrlKey || event.metaKey) {
      CPRChat.RenderItemCard(item);
    } else {
      const playersCanModify = foundry.utils.getProperty(
        this.actor,
        `flags.${game.system.id}.players-modify`,
      );
      item.sheet.render({
        force: true,
        editable: Boolean(playersCanModify || game.user.isGM),
      });
    }
  }

  _setTradePartner(event) {
    this.tradePartnerId = event.currentTarget.value;
  }

  async _purchaseItem(item, all) {
    return purchaseContainerItem(this, item, all);
  }

  async _sellItemTo(tradePartnerId, item) {
    return sellItemToContainer(this, tradePartnerId, item);
  }

  async _checkboxToggle(event) {
    if (!game.user.isGM) return;
    const flagName = SystemUtils.GetEventDatum(event, "data-flag-name");
    await this.actor.toggleFlag(flagName);
  }

  async _setContainerType(event) {
    if (!game.user.isGM) return;
    const containerType = event.currentTarget.value;
    await this.actor.setContainerType(containerType);
  }

  async _onDrop(event) {
    return handleContainerDrop(this, event, (evt) => super._onDrop(evt));
  }

  async _configureSellTo() {
    if (!game.user.isGM) return undefined;
    return configureVendorSellTo(this);
  }
}
