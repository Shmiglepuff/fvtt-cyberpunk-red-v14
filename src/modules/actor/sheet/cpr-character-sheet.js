import { bindCharacterExtensions } from "./blocks/character/character-extensions.js";
import { bindCharacterProfile } from "./blocks/character/character-profile.js";
import CPRActorSheet from "./cpr-actor-sheet.js";
import CPR from "../../system/config.js";
import {
  cycleEquipState,
  installUninstallCyberwareAction,
  repairCharacterArmor,
  setCharacterMaxHp,
  setItemEquipState,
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
import {
  adjustCharacterHp,
  buildCharacterHudData,
  burnCharacterLuck,
  restoreCharacterLuck,
  rollCharacterInitiative,
} from "./blocks/character/character-hud.js";
import {
  buildRipperdocData,
  openRipperdocBrowser,
  openTherapyDialog,
  openZoneInstallPicker,
} from "./blocks/character/character-ripperdoc.js";
import {
  buildGearLoadoutData,
  openGearCatalog,
  openGearSlotPicker,
} from "./blocks/character/character-gear.js";
import {
  openWardrobe2077Modal,
  readSheetWardrobeState,
  getWardrobeIconicSets,
  getIconicSetOwnership,
  saveActorWardrobeState,
} from "./blocks/character/character-wardrobe.js";
import {
  executeQuickhack2077,
  injectImmunoblocker2077,
  rollNeuroportEject,
  rollNeuroportJackIn,
} from "./blocks/character/character-quickhacks.js";
import {
  computeNeuroportProfile,
  getWorldEraMode,
} from "../../system/era-2077.js";
import CPRNetrunningDeckApp from "../../apps/netrunning/cpr-netrunning-deck.js";
import { canAccessNetrunningDeck } from "../../apps/netrunning/netrunning-engine.js";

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
      scrollable: [".cp-panel"],
    },
  };

  #extensionContext;

  #ripperBodyOverride = "";

  get bodyVariantOverride() {
    return this.#ripperBodyOverride;
  }

  setLocalBodyVariant(variant) {
    if (variant !== "female" && variant !== "male") return;
    this.#ripperBodyOverride = variant;
  }

  async _prepareContext(options) {
    const actorSheetData = await super._prepareContext(options);
    const activeTheme =
      document?.documentElement?.getAttribute("data-cpr-theme") ||
      game.settings.get(game.system.id, "theme") ||
      "nightcity";
    const hudData = buildCharacterHudData(this.actor, { activeTheme });
    const ripperdocData = buildRipperdocData(this.actor, {
      bodyVariant: this.#ripperBodyOverride,
    });
    const gearLoadoutData = buildGearLoadoutData(this.actor, {
      wardrobe: readSheetWardrobeState(this.actor, game.user.isGM),
      bodyVariant: this.#ripperBodyOverride,
    });
    const ownedClothes = new Set(gearLoadoutData.wardrobe.unlockedIds);
    const showWardrobeSets =
      game.user.isGM ||
      getWardrobeIconicSets().some(
        (set) => getIconicSetOwnership(set, ownedClothes).unlocked,
      );
    const eraMode = getWorldEraMode();
    const neuroport = computeNeuroportProfile(this.actor);
    const cp2077 = {
      eraMode,
      is2077: eraMode === "2077",
      neuroport,
      isNetrunner: neuroport.interfaceRank > 0,
      canOpenNetDeck:
        neuroport.interfaceRank > 0 &&
        canAccessNetrunningDeck(this.actor, game?.user),
    };
    this.#extensionContext = {
      hudData,
      cp2077,
      gearLoadoutData,
      ripperdocData,
    };
    return {
      ...actorSheetData,
      editable: this.isEditable,
      showWardrobeSets,
      canCreatePackItems:
        this.isEditable &&
        (game.user.isGM ||
          game.settings.get(game.system.id, "playersCreateInventory")),
      hudData,
      ripperdocData,
      gearLoadoutData,
      cp2077,
    };
  }

  // Foundry disables every form control in locked packs and observer sheets,
  // including buttons used purely for navigating this window.
  _toggleDisabled(disabled) {
    super._toggleDisabled(disabled);
    if (!disabled || this.isEditable) return;
    const profile = this.element.querySelector(".cpr-profile");
    if (!profile) return;
    const navigation = [
      "[data-view]",
      "[data-return]",
      "[data-backpack]",
      "[data-pack-close]",
      "[data-pack-filter]",
      "[data-pack-type]",
      "[data-mode]",
      "[data-region]",
      ".ca-nodes button",
      ".ca-name",
      ".cp-zone",
      ".cp-dot",
      ".cp-slot",
      ".cp-tray .cp-tile:not(.cp-empty)",
      ".cpr-play-filter button",
      'input[type="search"]',
    ];
    for (const el of profile.querySelectorAll(navigation.join(","))) {
      el.disabled = false;
    }
  }

  _attachPartListeners(partId, htmlElement, options) {
    super._attachPartListeners(partId, htmlElement, options);
    const root = htmlElement;
    if (!root) return;
    const sheetEl = root.matches?.(".actor-sheet")
      ? root
      : (root.querySelector(".actor-sheet") ??
        root.closest?.(".actor-sheet") ??
        this.element?.querySelector?.(".actor-sheet") ??
        root);

    bindCharacterExtensions(this, sheetEl, this.#extensionContext, {
      hack: executeQuickhack2077,
      immuno: injectImmunoblocker2077,
      program: executeCyberdeckProgram,
    });
    bindCharacterProfile(this, sheetEl, this.#extensionContext, {
      wardrobe: openWardrobe2077Modal,
      save: saveActorWardrobeState,
      install: openZoneInstallPicker,
      equip: openGearSlotPicker,
      catalog: openGearCatalog,
    });
    if (!this.isEditable) return;
    this._on(
      "[data-death-save]",
      "click",
      (event) => this._onRoll(event),
      root,
    );
    this._on(
      ".cpr-ripper-open-catalog",
      "click",
      (event) => {
        const zoneType = event.currentTarget?.dataset?.zoneType ?? "";
        openRipperdocBrowser(this, zoneType);
      },
      root,
    );
    this._on(
      ".cpr-ripper-slot-add",
      "click",
      (event) => {
        const zoneType = event.currentTarget?.dataset?.zoneType;
        if (zoneType) openZoneInstallPicker(this, zoneType);
      },
      root,
    );

    this._on(
      ".cpr-2077-open-netdeck-btn",
      "click",
      () => CPRNetrunningDeckApp.open(this.actor),
      root,
    );

    this._on(
      ".cpr-ripper-therapy-btn",
      "click",
      () => openTherapyDialog(this),
      root,
    );
    this._on(
      ".cpr-ripper-immuno-btn",
      "click",
      () => injectImmunoblocker2077(this),
      root,
    );
    this._on(
      ".cpr-2077-jackin-btn",
      "click",
      () => rollNeuroportJackIn(this),
      root,
    );
    this._on(
      ".cpr-2077-eject-btn",
      "click",
      () => rollNeuroportEject(this),
      root,
    );
    this._on(
      ".cpr-2077-qh-btn",
      "click",
      (event) => {
        const qhId = event.currentTarget?.dataset?.quickhackId;
        if (qhId) executeQuickhack2077(this, qhId);
      },
      root,
    );
    this._on(
      ".cpr-hud-hp-adjust",
      "click",
      (event) => {
        const delta = Number.parseInt(
          event.currentTarget?.dataset?.delta ?? "0",
          10,
        );
        if (delta) adjustCharacterHp(this, delta);
      },
      root,
    );
    this._on(
      ".cpr-hud-luck-burn",
      "click",
      () => burnCharacterLuck(this),
      root,
    );
    this._on(
      ".cpr-hud-luck-restore",
      "click",
      () => restoreCharacterLuck(this),
      root,
    );
    this._on(
      "[data-init]",
      "click",
      (event) => rollCharacterInitiative(this, event),
      root,
    );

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

  /**
   * Dropping cyberware onto the Ripperdoc Body-Map auto-launches installation;
   * dropping equippable gear onto the Inventory Paper-Doll auto-equips it.
   *
   * @override
   */
  async _onDrop(event) {
    const droppedOnRipperdoc = Boolean(
      event.target?.closest?.(".cp-scan, .cp-chrome, .cp-registry"),
    );
    const droppedOnInventory = Boolean(
      event.target?.closest?.(".cp-wear, .cp-kit, .cp-pockets"),
    );

    // Support dragging already-owned items from Backpack onto Ripperdoc or Paper-Doll.
    if (this.isEditable && (droppedOnRipperdoc || droppedOnInventory)) {
      const TextEditorImpl =
        foundry?.applications?.ux?.TextEditor?.implementation ??
        globalThis.TextEditor;
      const dragData = TextEditorImpl?.getDragEventData?.(event);
      if (dragData?.type === "Item" && dragData.uuid) {
        const sourceItem = await fromUuid(dragData.uuid);
        if (sourceItem?.parent?.uuid === this.actor.uuid) {
          if (
            droppedOnRipperdoc &&
            sourceItem.type === "cyberware" &&
            !sourceItem.system?.isInstalled
          ) {
            await this.actor.installCyberware(sourceItem.id);
            return sourceItem;
          }
          if (
            droppedOnInventory &&
            [
              "weapon",
              "armor",
              "clothing",
              "cyberdeck",
              "drug",
              "gear",
            ].includes(sourceItem.type) &&
            sourceItem.system?.equipped !== "equipped"
          ) {
            await setItemEquipState(this.actor, sourceItem, "equipped");
            return sourceItem;
          }
        }
      }
    }

    const created = await super._onDrop(event);
    const item = Array.isArray(created) ? created[0] : created;
    if (!this.isEditable || !item) return created;

    if (
      droppedOnRipperdoc &&
      item.type === "cyberware" &&
      !item.system?.isInstalled
    ) {
      await this.actor.installCyberware(item.id);
    } else if (
      droppedOnInventory &&
      ["weapon", "armor", "clothing", "cyberdeck", "drug", "gear"].includes(
        item.type,
      ) &&
      item.system?.equipped !== "equipped"
    ) {
      await setItemEquipState(this.actor, item, "equipped");
    }
    return created;
  }
}
