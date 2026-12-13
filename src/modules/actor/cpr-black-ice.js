import * as CPRRolls from "../rolls/cpr-rolls.js";
import CPR from "../system/config.js";
import CPRChat from "../chat/cpr-chat.js";
import SystemUtils from "../utils/cpr-systemUtils.js";

/**
 * Black-ICE actors directly extend Actor from Foundry.
 *
 * @extends {Actor}
 */
export default class CPRBlackIceActor extends Actor {
  /** @override */
  static async create(data, options) {
    const createData = data;
    if (typeof data.system === "undefined") {
      createData.prototypeToken = {
        bar1: { attribute: "stats.rez" },
      };
    }
    return super.create(createData, options);
  }

  createStatRoll(statName) {
    const niceStatName = SystemUtils.Localize(CPR.blackIceStatList[statName]);
    const statValue = parseInt(this.system.stats[statName], 10) || 0;
    const cprRoll = CPRRolls.CPRProgramStatRoll.create(niceStatName, statValue);
    const cprFlags = this.isToken
      ? this.token?.flags?.[game.system.id]
      : undefined;
    if (cprFlags?.program !== undefined) {
      cprRoll.rollCardExtraArgs.program = foundry.utils.duplicate(
        cprFlags.program,
      );
    }

    if (!cprRoll.rollCardExtraArgs.program) {
      cprRoll.rollCardExtraArgs.program = {
        system: {
          blackIceType: this.system.class,
          class: "blackice",
          damage: "blackice",
        },
      };
    }
    return cprRoll;
  }

  createDamageRoll(programUUID, netrunnerTokenId, sceneId) {
    let program;
    if (netrunnerTokenId) {
      let netrunnerToken = null;
      if (sceneId) {
        netrunnerToken =
          game.scenes.get(sceneId)?.tokens.get(netrunnerTokenId) ?? null;
      } else {
        for (const scene of game.scenes) {
          const found = scene.tokens.get(netrunnerTokenId);
          if (found) {
            netrunnerToken = found;
            break;
          }
        }
      }
      if (netrunnerToken?.actor) {
        program = netrunnerToken.actor.getOwnedItem(programUUID);
      }
    }
    if (!program && programUUID) {
      program = game.items.find((i) => i.uuid === programUUID);
    }

    let damageFormula = "1d6";
    let programName = this.name;
    let programData = null;
    if (program) {
      damageFormula =
        (this.system.class === "antiprogram"
          ? program.system.damage.blackIce
          : program.system.damage.standard) || "1d6";
      programName = program.name;
      programData = program.system;
    }

    const cprRoll = CPRRolls.CPRDamageRoll.create(
      programName,
      damageFormula,
      "program",
    );
    if (programData) {
      cprRoll.rollCardExtraArgs.program = programData;
    }
    return cprRoll;
  }

  /**
   * Apply damage to the REZ of the Black ICE, clamped at 0.
   * @param {number} damage
   */
  async _applyDamage(damage) {
    const currentRez = this.system.stats.rez.value;
    const newRez = Math.max(0, currentRez - Math.max(damage || 0, 0));
    const rezReduction = Math.max(0, currentRez - newRez);
    await this.update({
      "system.stats.rez.value": newRez,
    });
    await CPRChat.RenderDamageApplicationCard({
      actor: this,
      name: this.token?.name ?? this.name,
      hpReduction: rezReduction,
      rezReduction: true,
    });
  }

  async _reverseDamage(rezReduction) {
    const currentRez = this.system.stats.rez.value;
    const updatedRez = Math.min(
      currentRez + (rezReduction || 0),
      this.system.stats.rez.max,
    );
    await this.update({ "system.stats.rez.value": updatedRez });
  }

  getStat(statName) {
    const statValue =
      statName === "rez"
        ? this.system.stats[statName]?.value
        : this.system.stats[statName];
    return parseInt(statValue, 10) || 0;
  }
}
