import CPRItem from "../cpr-item.js";
import {
  createCyberdeckInterfaceRoll,
  createCyberdeckProgramRoll,
} from "./cyberdeck/cyberdeck-rolls.js";
import {
  derezBlackIceToken,
  rezBlackIceToken,
} from "./cyberdeck/cyberdeck-blackice-tokens.js";
import {
  derezCyberdeckProgram,
  reduceCyberdeckProgramRez,
  resetCyberdeckProgramRez,
  rezCyberdeckProgram,
  uninstallCyberdeckPrograms,
} from "./cyberdeck/cyberdeck-programs.js";

/**
 * Extend CPRItem with Cyberdeck-specific roll and program/Black-ICE management.
 * Implementation is modularized under `src/modules/item/types/cyberdeck/`.
 *
 * @extends {CPRItem}
 */
export default class CPRCyberdeckItem extends CPRItem {
  async uninstallPrograms(programs) {
    return uninstallCyberdeckPrograms(this, programs);
  }

  async rezProgram(program, callingToken) {
    return rezCyberdeckProgram(this, program, callingToken);
  }

  _createCyberdeckRoll(actor, extraData = {}) {
    return createCyberdeckProgramRoll(this, actor, extraData);
  }

  _createInterfaceRoll(actor, rollInfo) {
    return createCyberdeckInterfaceRoll(this, actor, rollInfo);
  }

  async _rezBlackIceToken(program, callingToken) {
    return rezBlackIceToken(this, program, callingToken);
  }

  // eslint-disable-next-line class-methods-use-this
  async derezProgram(program) {
    return derezCyberdeckProgram(program);
  }

  static async _derezBlackIceToken(programData) {
    return derezBlackIceToken(programData);
  }

  // eslint-disable-next-line class-methods-use-this
  async resetRezProgram(program) {
    return resetCyberdeckProgramRez(program);
  }

  // eslint-disable-next-line class-methods-use-this
  async reduceRezProgram(program, reduceAmount = 1) {
    return reduceCyberdeckProgramRez(program, reduceAmount);
  }
}
