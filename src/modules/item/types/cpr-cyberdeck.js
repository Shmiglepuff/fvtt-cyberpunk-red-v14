import CPR from "../../system/config.js";
import CPRItem from "../cpr-item.js";
import * as CPRRolls from "../../rolls/cpr-rolls.js";
import LOGGER from "../../utils/cpr-logger.js";
import SystemUtils from "../../utils/cpr-systemUtils.js";
import CPRMod from "../../rolls/cpr-modifiers.js";

/**
 * Extend the base CPRItem object with things specific to cyberdecks.
 * @extends {CPRItem}
 */
export default class CPRCyberdeckItem extends CPRItem {
  /**
   * Special logic for uninstalling programs: derez them and delete any spawned
   * Black ICE tokens grouped cleanly by sceneId.
   *
   * @public
   * @param {Array<CPRItem>} programs
   */
  async uninstallPrograms(programs) {
    const tokensByScene = new Map();
    const derezUpdates = [];

    for (const program of programs) {
      if (!program) continue;
      // Capture rezzed state BEFORE derezzing so Black ICE tokens are actually cleaned up.
      const wasRezzed = Boolean(program.system?.isRezzed);
      if (wasRezzed) {
        derezUpdates.push({ _id: program.id, "system.isRezzed": false });
      }
      if (program.system?.class === "blackice" && wasRezzed) {
        const cprFlags = program.flags?.[game.system.id];
        if (cprFlags?.biTokenId && cprFlags?.sceneId) {
          const list = tokensByScene.get(cprFlags.sceneId) ?? [];
          list.push(cprFlags.biTokenId);
          tokensByScene.set(cprFlags.sceneId, list);
        }
      }
    }

    if (derezUpdates.length > 0) {
      if (this.actor) {
        await this.actor.updateEmbeddedDocuments("Item", derezUpdates);
      } else {
        await Item.updateDocuments(derezUpdates);
      }
    }

    for (const [sceneId, tokenIds] of tokensByScene.entries()) {
      const scene = game.scenes.get(sceneId);
      if (!scene) continue;
      const existingIds = tokenIds.filter((id) => scene.tokens.has(id));
      if (existingIds.length > 0) {
        await scene.deleteEmbeddedDocuments("Token", existingIds);
      }
    }
  }

  /**
   * Rez a program and spawn a Black ICE token if applicable.
   *
   * @public
   * @param {CPRItem} program
   * @param {TokenDocument} [callingToken]
   */
  async rezProgram(program, callingToken) {
    const programClass = program.system.class;
    await program.setRezzed();
    if (programClass === "blackice") {
      await this._rezBlackIceToken(program, callingToken);
    }
  }

  /**
   * Create a roll object appropriate for rolling for programs located on a cyberdeck.
   *
   * @param {CPRCharacterActor} actor
   * @param {Object} extraData
   * @returns {CPRRoll}
   */
  _createCyberdeckRoll(actor, extraData = {}) {
    let cprRoll;
    const { programId } = extraData;
    const program = actor.getOwnedItem(programId);
    if (!program) {
      LOGGER.error(
        `_createCyberdeckRoll | CPRCyberdeckItem | Unable to locate program ${programId}.`,
      );
      return CPRRolls.CPRRoll.create("Unknown Program", "1d10");
    }

    const roleName = extraData.netRoleItem?.system?.mainRoleAbility ?? "";
    const roleValue = Number.parseInt(extraData.netRoleItem?.system?.rank, 10) || 0;
    const pgmName = program.name;
    const { executionType } = extraData;
    const statValue = program.system[executionType];
    const statName = SystemUtils.Localize(
      `CPR.global.blackIce.stats.${executionType}`,
    );

    const damageFormula = program.system.damage.standard;
    switch (executionType) {
      case "atk": {
        cprRoll = CPRRolls.CPRInterfaceRoll.create(
          "attack",
          roleName,
          roleValue,
          statName,
          statValue,
        );
        cprRoll.rollCardExtraArgs.program = program;
        cprRoll.rollCardExtraArgs.cyberdeck = this;
        cprRoll.ability = "attack";
        cprRoll.setProgramRollCard();
        break;
      }
      case "def": {
        cprRoll = CPRRolls.CPRInterfaceRoll.create(
          "defense",
          roleName,
          roleValue,
          statName,
          statValue,
        );
        cprRoll.ability = "defense";
        break;
      }
      case "damage": {
        cprRoll = CPRRolls.CPRDamageRoll.create(
          pgmName,
          damageFormula,
          "program",
        );
        cprRoll.rollCardExtraArgs.program = program;
        cprRoll.setNetCombat(pgmName);
        break;
      }
      default:
        break;
    }
    if (!cprRoll) return null;
    cprRoll.rollTitle = pgmName;

    const effects = Array.from(actor.allApplicableEffects());
    const allMods = CPRMod.getAllModifiers(effects);
    const filteredMods = allMods.filter(
      (m) => !m.isSituational || (m.isSituational && m.onByDefault),
    );

    if (executionType === "damage") {
      cprRoll.addMod(CPRMod.getRelevantMods(filteredMods, "universalDamage"));
    } else {
      cprRoll.addMod(CPRMod.getRelevantMods(filteredMods, cprRoll.ability));
      cprRoll.addMod(
        CPRMod.getRelevantMods(filteredMods, SystemUtils.slugify(roleName)),
      );
      cprRoll.addMod(
        CPRMod.getRelevantMods(filteredMods, [
          "allActions",
          "allActionsSpeech",
          "allActionsHands",
        ]),
      );
      cprRoll.addMod([
        {
          value: actor.getWoundStateMods(),
          source: SystemUtils.Localize(
            "CPR.rolls.modifiers.sources.woundStatePenalty",
          ),
        },
      ]);
    }
    return cprRoll;
  }

  /**
   * Create a roll object appropriate for rolling Interface actions.
   *
   * @param {CPRCharacterActor} actor
   * @param {Object} rollInfo
   * @returns {CPRRoll}
   */
  _createInterfaceRoll(actor, rollInfo) {
    let rollTitle;
    const roleName = rollInfo.netRoleItem?.system?.mainRoleAbility ?? "";
    const roleValue = Number.parseInt(rollInfo.netRoleItem?.system?.rank, 10) || 0;
    const interfaceAbility =
      rollInfo.interfaceAbility === "perception"
        ? "perception_net"
        : rollInfo.interfaceAbility;
    let rollType = "action";
    switch (interfaceAbility) {
      case "speed": {
        rollTitle = SystemUtils.Localize("CPR.global.generic.speed");
        break;
      }
      case "defense": {
        rollTitle = SystemUtils.Localize("CPR.global.generic.defense");
        break;
      }
      default: {
        rollTitle = SystemUtils.Localize(
          CPR.interfaceAbilities[interfaceAbility],
        );
      }
    }

    let cprRoll;
    if (rollInfo.executionType === "damage") {
      const zap = SystemUtils.Localize(
        "CPR.global.role.netrunner.interfaceAbility.zap",
      );
      cprRoll = CPRRolls.CPRDamageRoll.create(zap, "1d6", "program");
      cprRoll.setNetCombat(zap);
    } else {
      if (interfaceAbility === "zap") rollType = "attack";
      cprRoll = CPRRolls.CPRInterfaceRoll.create(rollType, roleName, roleValue);
      cprRoll.ability = interfaceAbility;
      cprRoll.rollCardExtraArgs.cyberdeck = this;
    }

    cprRoll.rollTitle = rollTitle;

    const effects = Array.from(actor.allApplicableEffects());
    const allMods = CPRMod.getAllModifiers(effects);
    const filteredMods = allMods.filter(
      (m) => !m.isSituational || (m.isSituational && m.onByDefault),
    );

    if (rollInfo.executionType === "damage") {
      cprRoll.addMod(CPRMod.getRelevantMods(filteredMods, "universalDamage"));
    } else {
      cprRoll.addMod(CPRMod.getRelevantMods(filteredMods, interfaceAbility));
      cprRoll.addMod(
        CPRMod.getRelevantMods(filteredMods, SystemUtils.slugify(roleName)),
      );
      cprRoll.addMod(
        CPRMod.getRelevantMods(filteredMods, [
          "allActions",
          "allActionsSpeech",
          "allActionsHands",
        ]),
      );
      cprRoll.addMod([
        {
          value: actor.getWoundStateMods(),
          source: SystemUtils.Localize(
            "CPR.rolls.modifiers.sources.woundStatePenalty",
          ),
        },
      ]);
    }
    return cprRoll;
  }

  /**
   * Create a Black ICE Token on the active scene when a Black ICE program is rezzed.
   *
   * @private
   * @param {CPRItem} program
   * @param {TokenDocument} [callingToken]
   */
  async _rezBlackIceToken(program, callingToken) {
    let netrunnerToken = callingToken;
    let scene;
    const blackIceName = program.name;

    if (!netrunnerToken && this.actor?.isToken) {
      netrunnerToken = this.actor.token;
    }

    if (!netrunnerToken && this.actor) {
      // Search across scenes for a token belonging to this Actor ID (`actorId`).
      const matchingTokens = [];
      for (const s of game.scenes) {
        for (const t of s.tokens) {
          if (t.actorId === this.actor.id) {
            matchingTokens.push(t);
          }
        }
      }
      if (matchingTokens.length === 1) {
        [netrunnerToken] = matchingTokens;
      } else {
        LOGGER.error(
          `Attempting to create a Black ICE Token failed because we were unable to find a unique Token associated with World Actor "${this.actor.name}".`,
        );
        SystemUtils.DisplayMessage(
          "error",
          SystemUtils.Localize("CPR.messages.rezBlackIceWithoutToken"),
        );
        return;
      }
    }

    if (netrunnerToken?.isEmbedded && netrunnerToken.parent instanceof Scene) {
      scene = netrunnerToken.parent;
    } else {
      LOGGER.error(
        `_rezBlackIceToken | CPRItem | Attempting to create a Black ICE Token failed because the token does not appear to be part of a scene.`,
      );
      SystemUtils.DisplayMessage(
        "error",
        SystemUtils.Localize("CPR.rezbiwithoutscene"),
      );
      return;
    }

    const blackIceActors = game.actors.filter(
      (bi) => bi.type === "blackIce" && bi.name === blackIceName,
    );
    let blackIce;
    if (blackIceActors.length === 0) {
      try {
        const dynamicFolderName = "CPR Autogenerated";
        const dynamicFolder = await SystemUtils.GetFolder(
          "Actor",
          dynamicFolderName,
        );
        blackIce = await Actor.create({
          name: blackIceName,
          type: "blackIce",
          folder: dynamicFolder,
          img: `systems/${game.system.id}/icons/netrunning/Black_Ice.png`,
          system: {
            class: program.system.blackIceType,
            stats: {
              per: program.system.per,
              spd: program.system.spd,
              atk: program.system.atk,
              def: program.system.def,
              rez: program.system.rez,
            },
            notes: program.system.description.value,
          },
        });
      } catch (error) {
        LOGGER.error(
          `_rezBlackIceToken | CPRItem | Attempting to create a Black ICE Actor failed. Error: ${error}`,
        );
        return;
      }
    } else {
      [blackIce] = blackIceActors;
    }

    const tokenFlags = {
      netrunnerTokenId: netrunnerToken.id,
      sourceCyberdeckId: this.id,
      programUUID: program.uuid,
      sceneId: scene.id,
    };
    const tokenData = [
      {
        name: blackIce.name,
        actorId: blackIce._id,
        actorLink: false,
        texture: { src: blackIce.img },
        x: netrunnerToken.x + 75,
        y: netrunnerToken.y,
        flags: { [game.system.id]: tokenFlags },
      },
    ];
    try {
      const biTokenList = await scene.createEmbeddedDocuments(
        "Token",
        tokenData,
      );
      const biToken = biTokenList.length > 0 ? biTokenList[0] : null;
      if (biToken) {
        if (biToken.actor) {
          await biToken.actor.update({
            system: {
              class: program.system.blackIceType,
              stats: {
                per: program.system.per,
                spd: program.system.spd,
                atk: program.system.atk,
                def: program.system.def,
                rez: program.system.rez,
              },
              notes: program.system.description.value,
            },
          });
        }
        // Persist token & scene IDs to the database so derez/uninstall survive reloads.
        await program.update({
          [`flags.${game.system.id}.biTokenId`]: biToken.id,
          [`flags.${game.system.id}.sceneId`]: scene.id,
        });
      }
    } catch (error) {
      LOGGER.error(
        `_rezBlackIceToken | CPRItem | Attempting to create a Black ICE Token failed. Error: ${error}`,
      );
    }
  }

  /**
   * Remove a program from the rezzed state on the Cyberdeck.
   *
   * @public
   * @param {CPRItem} program
   */
  // eslint-disable-next-line class-methods-use-this
  async derezProgram(program) {
    await program.unsetRezzed();
    if (program.system.class === "blackice") {
      await CPRCyberdeckItem._derezBlackIceToken(program);
    }
  }

  /**
   * Remove a Black ICE Token from the game as it is de-rezzed.
   *
   * @private
   * @param {CPRItem} programData
   */
  static async _derezBlackIceToken(programData) {
    const cprFlags = programData.flags?.[game.system.id];
    if (!cprFlags) {
      LOGGER.error(
        `_derezBlackIceToken | CPRItem | No flags found in programData.`,
      );
      return;
    }

    const { biTokenId, sceneId } = cprFlags;
    if (!biTokenId || !sceneId) {
      LOGGER.error(
        `_derezBlackIceToken | CPRItem | Unable to retrieve biTokenId and sceneId from programData: ${programData.name} (${programData._id})`,
      );
      return;
    }

    const scene = game.scenes.get(sceneId);
    if (!scene) {
      LOGGER.error(
        `_derezBlackIceToken | CPRItem | Unable to locate sceneId ${sceneId}`,
      );
      return;
    }

    if (scene.tokens.has(biTokenId)) {
      await scene.deleteEmbeddedDocuments("Token", [biTokenId]);
    } else {
      LOGGER.warn(
        `_derezBlackIceToken | CPRItem | Unable to find biTokenId (${biTokenId}) in scene ${scene.name} (${scene.id}). May have been already deleted.`,
      );
    }
  }

  /**
   * Reset a rezzed program's REZ to its maximum.
   *
   * @public
   * @param {CPRItem} program
   */
  // eslint-disable-next-line class-methods-use-this
  async resetRezProgram(program) {
    await program.update({ "system.rez.value": program.system.rez.max });
  }

  /**
   * Reduce the rezzed value of a rezzed program and sync any spawned Black ICE token.
   *
   * @public
   * @param {CPRItem} program
   * @param {Number} reduceAmount
   */
  // eslint-disable-next-line class-methods-use-this
  async reduceRezProgram(program, reduceAmount = 1) {
    const newRez = Math.max(program.system.rez.value - reduceAmount, 0);
    const cprFlags = program.flags?.[game.system.id];
    if (program.system.class === "blackice" && cprFlags?.biTokenId) {
      const targetScene =
        (cprFlags.sceneId && game.scenes.get(cprFlags.sceneId)) || canvas.scene;
      const biToken = targetScene?.tokens.get(cprFlags.biTokenId);
      if (biToken?.actor) {
        await biToken.actor.update({
          "system.stats.rez.value": newRez,
        });
      }
    }
    await program.update({ "system.rez.value": newRez });
  }
}
