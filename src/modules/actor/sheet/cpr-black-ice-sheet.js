import CPRChat from "../../chat/cpr-chat.js";
import CPR from "../../system/config.js";
import SystemUtils from "../../utils/cpr-systemUtils.js";
import createImageContextMenu from "../../utils/cpr-imageContextMenu.js";
import CPRScrollableSheetMixin from "../../utils/cpr-scrollable-sheet.js";
import { cprFormPrompt } from "../../dialog/cpr-dialog.js";

const { ActorSheetV2 } = foundry.applications.sheets;
const TextEditor = foundry.applications.ux.TextEditor.implementation;

/**
 * Implement the Black-ICE sheet, which extends ActorSheetV2 directly from Foundry. This does
 * not extend CPRActor, as there is very little overlap between Black-ICE and mooks/characters.
 *
 * @extends {ActorSheetV2}
 */
export default class CPRBlackIceActorSheet extends CPRScrollableSheetMixin(
  ActorSheetV2,
) {
  /** @inheritDoc */
  static DEFAULT_OPTIONS = {
    classes: ["blackice"],
    position: {
      width: 575,
      height: "auto",
    },
    window: {
      resizable: true,
      contentClasses: ["cpr-sheet-content"],
    },
    form: {
      submitOnChange: true,
      closeOnSubmit: false,
    },
    actions: {
      roll: CPRBlackIceActorSheet.#onRoll,
      configureFromProgram: CPRBlackIceActorSheet.#configureFromProgram,
    },
  };

  /** @inheritDoc */
  static PARTS = {
    form: {
      template: `systems/${CPR.systemId}/templates/actor/cpr-black-ice-sheet.hbs`,
    },
  };

  /**
   * Get actor data into a more convenient organized structure for the template,
   * including the linked program's damage formula (which lives on the program,
   * not the actor).
   *
   * @override
   * @param {object} options
   * @returns {Promise<object>} the template context
   */
  async _prepareContext(options) {
    const context = await super._prepareContext(options);
    context.actor = this.actor;
    context.system = this.actor.system;
    context.owner = this.actor.isOwner;
    context.editable = this.isEditable;
    context.enrichedHTML = {
      notes: this.actor.system.notes
        ? await TextEditor.enrichHTML(this.actor.system.notes, {
            relativeTo: this.actor,
            secrets: this.actor.isOwner,
          })
        : "",
    };

    const externalData = {
      programUUID: this.actor.token?.getFlag(game.system.id, "programUUID"),
      netrunnerTokenId: this.actor.token?.getFlag(
        game.system.id,
        "netrunnerTokenId",
      ),
      sceneId: this.actor.token?.getFlag(game.system.id, "sceneId"),
    };

    let program;
    if (externalData.netrunnerTokenId) {
      let netrunnerToken = null;
      if (externalData.sceneId) {
        netrunnerToken =
          game.scenes
            .get(externalData.sceneId)
            ?.tokens.get(externalData.netrunnerTokenId) ?? null;
      } else {
        for (const scene of game.scenes) {
          const found = scene.tokens.get(externalData.netrunnerTokenId);
          if (found) {
            netrunnerToken = found;
            break;
          }
        }
      }
      if (netrunnerToken?.actor) {
        program = netrunnerToken.actor.getOwnedItem(externalData.programUUID);
      }
    }
    if (!program && externalData.programUUID) {
      program = game.items.find((i) => i.uuid === externalData.programUUID);
    }

    let damageFormula = SystemUtils.Localize(
      "CPR.global.generic.notApplicable",
    );
    if (program) {
      damageFormula =
        this.actor.system.class === "antiprogram"
          ? program.system.damage.blackIce
          : program.system.damage.standard;
    }
    context.externalData = externalData;
    context.damageFormula = damageFormula;

    return context;
  }

  /**
   * Wire up the image context menu after each render. `this.element` is a native
   * HTMLElement under ApplicationV2.
   *
   * @override
   */
  _onFirstRender(context, options) {
    super._onFirstRender(context, options);
    createImageContextMenu(this.element, ".bice-icon", this.actor);
  }

  /**
   * Dispatcher that executes a roll based on the "type" datum on the clicked
   * element. Bound as a declarative action, so `this` is the sheet instance.
   *
   * @private
   * @this {CPRBlackIceActorSheet}
   * @param {PointerEvent} event
   * @param {HTMLElement} target - the clicked element carrying the roll data
   */
  static async #onRoll(event, target) {
    const { rollType, rollTitle } = target.dataset;
    let cprRoll;
    switch (rollType) {
      case "stat": {
        cprRoll = this.actor.createStatRoll(rollTitle);
        break;
      }
      case "damage": {
        cprRoll = this.actor.createDamageRoll(
          target.dataset.programUuid,
          target.dataset.netrunnerId,
          target.dataset.sceneId,
        );
        break;
      }
      default:
        return;
    }
    if (!cprRoll) return;
    cprRoll.setNetCombat(this.actor.name);

    const keepRolling = await cprRoll.handleRollDialog(event, this.actor);
    if (!keepRolling) {
      return;
    }
    await cprRoll.roll();

    // output to chat
    const token = this.token === null ? null : this.token.id;
    cprRoll.entityData = { actor: this.actor.id, token };
    await CPRChat.RenderRollCard(cprRoll);
  }

  /**
   * Create/link a Black-ICE actor from a program Item. This is called when a user
   * rezzes Black-ICE they have in their Cyberdeck. Bound as a declarative action.
   *
   * @private
   * @this {CPRBlackIceActorSheet}
   * @returns {Promise<void>}
   */
  static async #configureFromProgram() {
    // Only configure Black ICE from a token.
    if (!this.actor.isToken) {
      SystemUtils.DisplayMessage(
        "error",
        SystemUtils.Localize("CPR.messages.linkBlackIceWithoutToken"),
      );
      return;
    }
    const biPrograms = game.items.filter(
      (i) => i.type === "program" && i.system.class === "blackice",
    );
    // Sorts the biPrograms list before 'selecting Black Ice Actor from Program' link box
    biPrograms.sort((a, b) => {
      const progA = a.name.toUpperCase();
      const progB = b.name.toUpperCase();
      if (progA < progB) {
        return -1;
      }
      if (progA > progB) {
        return 1;
      }
      return 0;
    });

    const linkedProgramUUID = this.actor.token.getFlag(
      game.system.id,
      "programUUID",
    );

    // Show "Configure Black Ice Actor From Program" prompt
    let dialogData = {
      biProgramList: biPrograms,
      programUUID: linkedProgramUUID || "unlink",
    };
    dialogData = await cprFormPrompt({
      data: dialogData,
      title: SystemUtils.Localize(
        "CPR.dialog.configureBlackIceActorFromProgram.title",
      ),
      template: `systems/${game.system.id}/templates/dialog/cpr-configure-bi-actor-from-program-prompt.hbs`,
    });
    if (!dialogData) {
      return;
    }

    const { programUUID } = dialogData;
    if (programUUID === "unlink") {
      await this.actor.token.update({
        [`flags.${game.system.id}.-=programUUID`]: null,
        [`flags.${game.system.id}.-=netrunnerTokenId`]: null,
        [`flags.${game.system.id}.-=sceneId`]: null,
      });
    } else {
      const program = biPrograms.find(
        (p) => p.uuid === dialogData.programUUID,
      );
      if (!program) return;
      await this.actor.update({
        name: program.name,
        img: program.img,
        "system.class": program.system.blackIceType,
        "system.stats": {
          per: program.system.per,
          spd: program.system.spd,
          atk: program.system.atk,
          def: program.system.def,
          rez: program.system.rez,
        },
        "system.notes": program.system.description.value,
      });
      await this.actor.token.update({
        name: program.name,
        texture: {
          src: program.img,
        },
        [`flags.${game.system.id}.programUUID`]: program.uuid,
        [`flags.${game.system.id}.-=netrunnerTokenId`]: null,
        [`flags.${game.system.id}.-=sceneId`]: null,
      });
    }
    this.render();
  }
}
