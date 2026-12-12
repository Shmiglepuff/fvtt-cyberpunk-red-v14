import CPRActorSheet from "./cpr-actor-sheet.js";
import CPR from "../../system/config.js";
import Rules from "../../utils/cpr-rules.js";
import SystemUtils from "../../utils/cpr-systemUtils.js";
import { cprFormPrompt } from "../../dialog/cpr-dialog.js";

const { Tabs } = foundry.applications.ux;

/**
 * Extend the basic CPRActorSheet with Character specific functionality.
 * @extends {CPRActorSheet}
 */
export default class CPRCharacterActorSheet extends CPRActorSheet {
  /**
   * Set default options for character sheets, which include making sure vertical scrollbars do not
   * get reset when re-rendering.
   * See https://foundryvtt.com/api/v12/classes/client.Application.html for the complete list of options available.
   *
   * @static
   * @override
   */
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
    const characterSheetData = {};

    // Prepare options for selecting a net role.
    const netRoleSelectOptions = {};
    this.actor.itemTypes.role.forEach((role) => {
      netRoleSelectOptions[role.id] = role.system.mainRoleAbility;
    });
    characterSheetData.netRoleSelectOptions = netRoleSelectOptions;

    return { ...actorSheetData, ...characterSheetData };
  }

  /**
   * Add listeners specific to the Character sheet. Remember additional listeners are added from the
   * parent class, CPRActor.
   *
   * @param {*} html - the DOM object
   */
  _onRender(context, options) {
    super._onRender(context, options);
    const root = this.element;

    // Two independent tab strips (right pane + bottom pane), preserved per render.
    new Tabs({
      navSelector: ".navtabs-right",
      contentSelector: ".right-content-section",
      initial: this.#rightTab,
      callback: (event, tabs, active) => {
        this.#rightTab = active;
      },
    }).bind(root);
    new Tabs({
      navSelector: ".navtabs-bottom",
      contentSelector: ".bottom-content-section",
      initial: this.#bottomTab,
      callback: (event, tabs, active) => {
        this.#bottomTab = active;
      },
    }).bind(root);

    // A select-on-click + change-to-handler pairing used by the numeric inputs.
    const onInput = (selector, changeHandler) => {
      this._on(selector, "click", (event) => event.target.select());
      this._on(selector, "change", changeHandler);
    };

    this._on(".navtabs-right", "click", () => this._clearContentFilter());
    this._on(".calculate-hp", "click", () => this._setMaxHp());
    this._on(".calculate-humanity", "click", () => this._setMaxHumanity());
    this._on(".equip", "click", (event) => this._cycleEquipState(event));
    this._on(".repair", "click", (event) => this._repairArmor(event));
    this._on(".install-remove-cyberware", "click", (event) =>
      this._installUninstallCyberwareAction(event),
    );
    this._on(".set-lifepath", "click", () => this._setLifepath());
    this._on(".toggle-section-visibility", "click", (event) =>
      this._toggleSectionVisibility(event),
    );

    if (!this.isEditable) return;
    // Listeners for editable fields under here.

    onInput(".skill-input", (event) => this._updateSkill(event));
    onInput(".gear-amount-input", (event) => this._updateAmount(event));
    onInput(".ability-input", (event) => this._updateRoleAbility(event));
    this._on(".improvement-points-open-ledger", "click", () =>
      this.showLedger("improvementPoints"),
    );
    this._on(".eurobucks-input-button", "click", (event) =>
      this._updateEurobucks(event),
    );
    this._on(".eurobucks-open-ledger", "click", () =>
      this.showLedger("wealth"),
    );
    onInput(".weapon-input", (event) => this._updateWeaponAmmo(event));
    this._on(".toggle-fight-state", "click", (event) =>
      this._toggleFightState(event),
    );
    this._on(".program-execution", "click", (event) =>
      this._cyberdeckProgramExecution(event),
    );
    this._on(".effect-control", "click", (event) => this.manageEffect(event));
  }

  /**
   * Calculate and set the max HP on this actor. Called when the calculator is clicked.
   * If current hp is full and the max changes, we should update the current to match.
   * We assume that to be preferred behavior more often than not.
   *
   * @callback
   * @private
   */
  _setMaxHp() {
    const maxHp = this.actor.calcMaxHp();
    const { hp } = this.actor.system.derivedStats;
    this.actor.update({
      "system.derivedStats.hp.max": maxHp,
      "system.derivedStats.hp.value": hp.max === hp.value ? maxHp : hp.value,
    });
  }

  /**
   * Calls the actor method to calculate and set the max humanity on this actor
   * If current humanity is full and the max changes, we should update the current and EMP to match.
   * We assume that to be preferred behavior more often than not, especially during character creation.
   *
   * @callback
   * @private
   */
  _setMaxHumanity() {
    this.actor.setMaxHumanity();
  }

  /**
   * Called when an equipment glyph on the gear tab is clicked. This cycles the equip attribute from
   * from owned to carried to equipped and back to owned.
   *
   * @callback
   * @private
   * @param {} event - object with details of the event
   */
  async _cycleEquipState(event) {
    const item = this.actor.getOwnedItem(CPRActorSheet._getItemId(event));
    if (!item) return;
    const prop = CPRActorSheet._getObjProp(event);
    let newValue;
    switch (item.system.equipped) {
      case "owned": {
        newValue = "carried";
        break;
      }
      case "carried": {
        if (item.type === "weapon") {
          Rules.lawyer(
            this.actor.canHoldWeapon(item),
            "CPR.messages.warningTooManyHands",
          );
        }
        // Auto-track ALL covered locations for armor (supports dual head+body).
        if (item.type === "armor") {
          if (item.system.isHeadLocation) {
            await this.actor.updateTrackedArmor("head", item.id);
          }
          if (item.system.isBodyLocation) {
            await this.actor.updateTrackedArmor("body", item.id);
          }
          if (item.system.isShield) {
            await this.actor.updateTrackedArmor("shield", item.id);
          }
        }
        newValue = "equipped";
        if (item.type === "cyberdeck") {
          if (this.actor.hasItemTypeEquipped(item.type)) {
            Rules.lawyer(false, "CPR.messages.errorTooManyCyberdecks");
            newValue = "owned";
          }
        }
        break;
      }
      case "equipped": {
        if (item.type === "armor" && item.system.isTracked) {
          if (item.system.isHeadLocation) {
            await this.actor.updateTrackedArmor("head");
          }
          if (item.system.isBodyLocation) {
            await this.actor.updateTrackedArmor("body");
          }
          if (item.system.isShield) {
            await this.actor.updateTrackedArmor("shield");
          }
        }
        newValue = "owned";
        break;
      }
      default: {
        newValue = "carried";
        break;
      }
    }

    // Batch parent + nested installed equip-state updates into one DB write.
    const updates = [{ _id: item.id, [prop]: newValue }];
    if (SystemUtils.hasMixin(item.type, "container")) {
      const equippableTypes = SystemUtils.getDocTypesFromMixin("equippable");
      for (const installedItem of item.recursiveGetAllInstalledItems()) {
        if (equippableTypes.includes(installedItem.type)) {
          updates.push({ _id: installedItem.id, [prop]: newValue });
        }
      }
    }
    await this.actor.updateEmbeddedDocuments("Item", updates);
  }

  async _repairArmor(event) {
    const itemId = CPRActorSheet._getItemId(event);
    const item = this.actor.getOwnedItem(itemId);
    if (!item) return;

    const resolveEffectiveSp = (baseSp, upgradeKey) => {
      const upg = item.getTotalUpgradeValues(upgradeKey);
      return upg.type === "override" ? upg.value : baseSp + upg.value;
    };

    const currentArmorBodyValue = resolveEffectiveSp(
      item.system.bodyLocation.sp,
      "bodySp",
    );
    const currentArmorHeadValue = resolveEffectiveSp(
      item.system.headLocation.sp,
      "headSp",
    );
    const currentArmorShieldValue = resolveEffectiveSp(
      item.system.shieldHitPoints.max,
      "shieldHp",
    );

    // Batch all 3 item repairs into one DB roundtrip.
    await item.update({
      "system.headLocation.ablation": 0,
      "system.bodyLocation.ablation": 0,
      "system.shieldHitPoints.value": currentArmorShieldValue,
    });

    // Batch all tracked externalData updates into one actor write with loop guard.
    const actorUpdates = {};
    if (itemId === this.actor.system.externalData.currentArmorBody.id) {
      actorUpdates["system.externalData.currentArmorBody.value"] =
        currentArmorBodyValue;
    }
    if (itemId === this.actor.system.externalData.currentArmorHead.id) {
      actorUpdates["system.externalData.currentArmorHead.value"] =
        currentArmorHeadValue;
    }
    if (itemId === this.actor.system.externalData.currentArmorShield.id) {
      actorUpdates["system.externalData.currentArmorShield.value"] =
        currentArmorShieldValue;
    }
    if (Object.keys(actorUpdates).length > 0) {
      await this.actor.update(actorUpdates, { cprSkipArmorSync: true });
    }
  }

  /**
   * This callback functions like a toggle switch. Both install and remove glyphs call it, and it
   * flips the field to indicate cyberware is installed or not.
   *
   * @async
   * @callback
   * @private
   * @param {*} event - object with details of the event
   */
  async _installUninstallCyberwareAction(event) {
    const itemId = CPRActorSheet._getItemId(event);
    const item = this.actor.getOwnedItem(itemId);
    if (item.system.isInstalled) {
      const foundationalId = SystemUtils.GetEventDatum(
        event,
        "data-installation-id",
      );
      await this.actor.uninstallCyberware(itemId, foundationalId);
    } else {
      await this.actor.installCyberware(itemId);
    }
  }

  /**
   * Pops up the dialog box to set life path details, and persists the answers to the actor.
   *
   * @callback
   * @private
   * @returns {null}
   */
  async _setLifepath() {
    // Show "Set Lifepath" dialog.
    const dialogData = await cprFormPrompt({
      data: foundry.utils.duplicate(this.actor.system.lifepath),
      title: SystemUtils.Localize("CPR.dialog.setLifepath.title"),
      template: `systems/${game.system.id}/templates/dialog/cpr-set-lifepath-prompt.hbs`,
    });
    if (!dialogData) {
      return;
    }

    await this.actor.setLifepath(dialogData);
  }

  /**
   * This is called when the eye glyph is clicked on the skill tab.
   *
   * @callback
   * @private
   * @param {*} event - object with details of the event
   */
  _toggleSectionVisibility(event) {
    const collapsibleElement = event.currentTarget.closest(".collapsible");
    const skillCategory = event.currentTarget.id.replace("-showFavorites", "");
    const categoryTarget = collapsibleElement.querySelector(
      `#${skillCategory}`,
    );

    if (
      collapsibleElement
        .querySelector(".collapse-icon")
        ?.classList.contains("hide")
    ) {
      categoryTarget?.click();
    }
    collapsibleElement
      .querySelectorAll(".show-favorites, .hide-favorites")
      .forEach((el) => el.classList.toggle("hide"));
    const itemOrderedList = collapsibleElement.querySelector(":scope > ol");
    const itemList = itemOrderedList
      ? Array.from(itemOrderedList.children).filter((c) => c.tagName === "LI")
      : [];
    itemList.forEach((lineItem) => {
      if (
        lineItem.classList.contains("item") &&
        lineItem.classList.contains("favorite")
      ) {
        lineItem.classList.toggle("hide");
      }
    });
    if (
      collapsibleElement
        .querySelector(".show-favorites")
        ?.classList.contains("hide")
    ) {
      if (!this.collapsedSections.includes(event.currentTarget.id)) {
        this.collapsedSections.push(event.currentTarget.id);
      }
    } else {
      this.collapsedSections = this.collapsedSections.filter(
        (sectionName) => sectionName !== event.currentTarget.id,
      );
      categoryTarget?.click();
    }
  }

  /**
   * Called when a skill level input field changes. Persists the change to the skill "item"
   * associated with the actor.
   *
   * @callback
   * @private
   * @param {*} event - object with details of the event
   */
  async _updateSkill(event) {
    const item = this.actor.getOwnedItem(CPRActorSheet._getItemId(event));
    await item.setSkillLevel(parseInt(event.target.value, 10));
  }

  /**
   * Called when the amount of loaded ammunition in a weapon in the Fight tab is changed
   *
   * @callback
   * @private
   * @param {*} event - object with details of the event
   */
  _updateWeaponAmmo(event) {
    const item = this.actor.getOwnedItem(CPRActorSheet._getItemId(event));
    if (!item) return;
    const updateType = SystemUtils.GetEventDatum(event, "data-item-prop");
    if (updateType === "system.magazine.value") {
      if (!Number.isNaN(parseInt(event.target.value, 10))) {
        item.setWeaponAmmo(event.target.value);
      } else {
        SystemUtils.DisplayMessage(
          "error",
          SystemUtils.Localize("CPR.messages.amountNotNumber"),
        );
      }
    }
  }

  /**
   * Called when the (in-line) ammount of an item in the gear tab changes
   *
   * @callback
   * @private
   * @param {*} event - object with details of the event
   */
  _updateAmount(event) {
    const item = this.actor.getOwnedItem(CPRActorSheet._getItemId(event));
    if (!Number.isNaN(parseInt(event.target.value, 10))) {
      item.setItemAmount(event.target.value);
    } else {
      SystemUtils.DisplayMessage(
        "error",
        SystemUtils.Localize("CPR.messages.amountNotNumber"),
      );
    }
  }

  /**
   * Called when a role ability is changed in the role tab. Role abilities are not objects unlike skills,
   * so this perists those changes to the actor and adjusts sub skills.
   *
   * @callback
   * @private
   * @param {*} event - object with details of the event
   */
  async _updateRoleAbility(event) {
    const item = this.actor.getOwnedItem(CPRActorSheet._getItemId(event));
    const cprItemData = foundry.utils.duplicate(item.system);
    const subskill = SystemUtils.GetEventDatum(event, "data-subskill-name");
    const value = parseInt(event.target.value, 10);
    if (!Number.isNaN(value)) {
      if (foundry.utils.hasProperty(cprItemData, "rank")) {
        if (subskill) {
          const updateSubskill = cprItemData.abilities.filter(
            (a) => a.name === subskill,
          );
          if (updateSubskill.length === 1) {
            updateSubskill[0].rank = value;
          } else {
            SystemUtils.DisplayMessage(
              "error",
              SystemUtils.Localize(
                "CPR.messages.multipleAbilitiesWithTheSameName",
              ),
            );
          }
        } else {
          cprItemData.rank = value;
        }
        await item.update({ system: cprItemData });
      }
    } else {
      SystemUtils.DisplayMessage(
        "error",
        SystemUtils.Localize("CPR.messages.amountNotNumber"),
      );
    }
  }

  /**
   * Create a new active effect for this actor. This sets up all the defaults.
   * Note: It would be nice to add custom properties, but they seem to be ignored by Foundry.
   * This is why we provide a custom CPRActiveEffect object elsewhere in the code base.
   *
   * @async - deleteEffect may pop up a dialog
   * @returns {ActiveEffect} - the newly created or updated document
   */
  async manageEffect(event) {
    event.preventDefault();
    const action = SystemUtils.GetEventDatum(event, "data-action");
    const effectUuid = SystemUtils.GetEventDatum(event, "data-effect-id");
    const effect = Array.from(this.actor.allApplicableEffects()).find(
      (e) => e.uuid === effectUuid,
    );
    switch (action) {
      case "create":
        return this.actor.createEffect();
      case "edit":
        return effect?.sheet?.render({ force: true }) ?? null;
      case "copy":
        return effect ? this.actor.copyEffect(effect) : null;
      case "delete":
        return effect ? this.actor.constructor.deleteEffect(effect) : null;
      case "toggle":
        return effect ? effect.update({ disabled: !effect.disabled }) : null;
      default:
        return null;
    }
  }

  /**
   * Called when any of the 3 glyphs to change eurobucks is clicked. This saves the change and a reason
   * if provided to the actor in the for of a "ledger."
   *
   * @callback
   * @private
   * @param {*} event - object with details of the event
   */
  _updateEurobucks(event) {
    let { value } = event.currentTarget.parentElement.parentElement.children[1];
    const reason =
      event.currentTarget.parentElement.parentElement.nextElementSibling
        .lastElementChild.value;
    let action = SystemUtils.GetEventDatum(event, "data-action");
    if (value !== "") {
      value = parseInt(value, 10);
      if (Number.isNaN(value)) {
        action = "error";
      }
      switch (action) {
        case "add": {
          this._gainLedger("wealth", value, `${reason} - ${game.user.name}`);
          break;
        }
        case "subtract": {
          this._loseLedger("wealth", value, `${reason} - ${game.user.name}`);
          break;
        }
        case "set": {
          this._setLedger("wealth", value, `${reason} - ${game.user.name}`);
          break;
        }
        default: {
          SystemUtils.DisplayMessage(
            "error",
            SystemUtils.Localize("CPR.messages.eurobucksModifyInvalidAction"),
          );
          break;
        }
      }
    } else {
      SystemUtils.DisplayMessage(
        "warn",
        SystemUtils.Localize("CPR.messages.eurobucksModifyWarn"),
      );
    }
  }

  /**
   * Create set a flag on the actor of what their current Fight State is which affects
   * what is viewed in the Fight Tab of the character sheet.
   *
   * Currently the two fight states are valid:
   *
   * "Meatspace" - Fight data relative to combat when not "jacked in"
   * "Netspace"  - Fight data relative to combat when "jacked in"
   *
   * @private
   * @param {Object} event - object capturing event data (what was clicked and where?)
   */
  _toggleFightState(event) {
    const fightState = SystemUtils.GetEventDatum(event, "data-state");
    this.actor.setFlag(game.system.id, "fightState", fightState);
  }

  /**
   * A dispatcher method to do things based on what is clicked in the "net" view of
   * the Fight tab. Mostly this is around rez-management of programs.
   *
   * @async
   * @callback
   * @private
   */
  async _cyberdeckProgramExecution(event) {
    const executionType = SystemUtils.GetEventDatum(
      event,
      "data-execution-type",
    );
    const programId = SystemUtils.GetEventDatum(event, "data-program-id");
    const program = this.actor.getOwnedItem(programId);
    const cyberdeckId = SystemUtils.GetEventDatum(event, "data-cyberdeck-id");
    const cyberdeck = this.actor.getOwnedItem(cyberdeckId);
    if (!program || !cyberdeck) return;

    const { token } = this;
    switch (executionType) {
      case "rez": {
        if (!program.system.isRezzed) {
          await cyberdeck.rezProgram(program, token);
        }
        break;
      }
      case "derez": {
        if (program.system.isRezzed) {
          await cyberdeck.derezProgram(program);
        }
        break;
      }
      case "reduce-rez": {
        if (program.system.isRezzed) {
          await cyberdeck.reduceRezProgram(program);
        }
        break;
      }
      case "reset-rez": {
        if (program.system.isRezzed) {
          await cyberdeck.resetRezProgram(program);
        }
        break;
      }
      case "atk":
      case "def":
      case "damage": {
        await this._onRoll(event);
        break;
      }
      default:
    }
  }
}
