import CPRActorSheet from "./cpr-actor-sheet.js";
import CPR from "../../system/config.js";
import SystemUtils from "../../utils/cpr-systemUtils.js";
import CPRChat from "../../chat/cpr-chat.js";
import { purchaseContainerItem } from "./blocks/container/container-purchase.js";
import {
  configureVendorSellTo,
  sellItemToContainer,
} from "./blocks/container/container-vendor.js";

const TextEditor = foundry.applications.ux.TextEditor.implementation;

/**
 * Sheet for containers and shopkeepers. Purchase, vendor sell-to, and pricing
 * workflows live in modular blocks under `src/modules/actor/sheet/blocks/container/`.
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
    const itemId = SystemUtils.GetEventDatum(event, "data-item-id");
    const item = this.actor.getOwnedItem(itemId);
    const actionType = SystemUtils.GetEventDatum(event, "data-action-type");
    if (!item) return;

    switch (actionType) {
      case "delete": {
        const playersCanDelete = Boolean(
          foundry.utils.getProperty(
            this.actor,
            `flags.${game.system.id}.players-delete`,
          ),
        );
        if (!game.user.isGM && !playersCanDelete) {
          SystemUtils.DisplayMessage(
            "warn",
            SystemUtils.Localize("CPR.messages.insufficientPermissions"),
          );
          return;
        }
        await this._deleteOwnedItem(item);
        break;
      }
      case "purchase":
        await this._purchaseItem(item, true);
        break;
      case "purchaseFraction":
        await this._purchaseItem(item, false);
        break;
      default:
        await item.doAction(this.actor, event.currentTarget.attributes);
    }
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
    const dragData = TextEditor.getDragEventData(event);
    // Block self-drop for both world containers and unlinked synthetic token containers.
    if (
      dragData?.type === "Item" &&
      dragData.system?.actorId === this.actor.id &&
      (dragData.system?.tokenId ?? null) === (this.token?.id ?? null)
    ) {
      return undefined;
    }

    const containerType = foundry.utils.getProperty(
      this.actor,
      `flags.${game.system.id}.container-type`,
    );
    if (!containerType && game.user.isGM) {
      await this.actor.setContainerType("shop");
    }

    const playersCanCreate = foundry.utils.getProperty(
      this.actor,
      `flags.${game.system.id}.players-create`,
    );
    const playersCanSell = foundry.utils.getProperty(
      this.actor,
      `flags.${game.system.id}.players-sell`,
    );

    if (game.user.isGM || playersCanCreate || playersCanSell) {
      if (!game.user.isGM && !playersCanCreate) {
        const tradePartnerId = dragData?.system?.actorId;
        if (!tradePartnerId) {
          SystemUtils.DisplayMessage(
            "warn",
            SystemUtils.Localize("CPR.messages.tradeDragInWarn"),
          );
          return undefined;
        }
        const vendorData = this.actor.system.vendor;
        if (dragData.type === "Item") {
          const item = await Item.implementation.fromDropData(dragData);
          if (!item) return undefined;
          if (item.system?.core) {
            SystemUtils.DisplayMessage(
              "warn",
              SystemUtils.Localize("CPR.messages.dontAddCoreItems"),
            );
            return undefined;
          }
          if (item.type === "cyberware" && item.system?.isInstalled) {
            SystemUtils.DisplayMessage(
              "warn",
              SystemUtils.Localize("CPR.messages.cannotDropInstalledCyberware"),
            );
            return undefined;
          }
          if (vendorData.itemTypes?.[item.type]?.isPurchasing) {
            await this._sellItemTo(tradePartnerId, item);
            return undefined;
          }
          SystemUtils.DisplayMessage(
            "warn",
            SystemUtils.Localize("CPR.messages.tradeDragNotBuying"),
          );
          return undefined;
        }
      }
      return super._onDrop(event);
    }

    SystemUtils.DisplayMessage(
      "warn",
      SystemUtils.Localize("CPR.messages.tradeDragInWarn"),
    );
    return undefined;
  }

  async _configureSellTo() {
    if (!game.user.isGM) return undefined;
    return configureVendorSellTo(this);
  }
}
