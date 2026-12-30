import CPRChat from "../../chat/cpr-chat.js";
import CPR from "../../system/config.js";
import SystemUtils from "../../utils/cpr-systemUtils.js";
import createImageContextMenu from "../../utils/cpr-imageContextMenu.js";
import CPRScrollableSheetMixin from "../../utils/cpr-scrollable-sheet.js";
import {
  configureBlackIceFromProgram,
  resolveLinkedProgram,
} from "../blocks/black-ice-program-link.js";

const { ActorSheetV2 } = foundry.applications.sheets;
const TextEditor = foundry.applications.ux.TextEditor.implementation;

/**
 * Implement the Black-ICE sheet, which extends ActorSheetV2 directly from Foundry.
 *
 * @extends {ActorSheetV2}
 */
export default class CPRBlackIceActorSheet extends CPRScrollableSheetMixin(
  ActorSheetV2,
) {
  /** @inheritDoc */
  static DEFAULT_OPTIONS = {
    classes: ["cpr", "blackice"],
    position: {
      width: 672,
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

  /** @override */
  async _prepareContext(options) {
    const context = await super._prepareContext(options);
    context.actor = this.actor;
    context.system = this.actor.system;
    context.owner = this.actor.isOwner;
    context.editable = this.isEditable;
    // Translate only the unedited old starter note and never update the actor.
    const source = this.actor.system.notes;
    const displayed =
      source ===
      '<p>This Actor is used for creating Black ICE Actors within the system, we suggest not deleting it.</p><p>See the <a href="https://gitlab.com/cyberpunk-red-team/fvtt-cyberpunk-red-core/-/wikis/System-Documentation/Items/Programs#black-ice">Wiki: Programs page</a> for more information.</p>'
        ? SystemUtils.Localize("CPR.blackIceSheet.defaultNotes")
        : source;
    context.enrichedHTML = {
      notes: displayed
        ? await TextEditor.enrichHTML(displayed, {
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

    const program = resolveLinkedProgram(
      externalData.programUUID,
      externalData.netrunnerTokenId,
      externalData.sceneId,
    );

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

  /** @override */
  _onFirstRender(context, options) {
    super._onFirstRender(context, options);
    createImageContextMenu(this.element, ".bice-icon", this.actor);
  }

  /** @private */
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

    const token = this.token === null ? null : this.token.id;
    cprRoll.entityData = { actor: this.actor.id, token };
    await CPRChat.RenderRollCard(cprRoll);
  }

  /** @private */
  static async #configureFromProgram() {
    if (!this.isEditable) return;
    await configureBlackIceFromProgram(this.actor);
  }
}
