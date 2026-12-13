import CPRItem from "../cpr-item.js";
import { buildRoleAbilityRoll } from "./role/role-roll-builder.js";
import { collectRoleMods } from "./role/role-modifiers.js";

/**
 * Extend CPRItem with character role ability rolls and bonus extraction.
 * Implementation lives in `src/modules/item/types/role/`.
 *
 * @extends {CPRItem}
 */
export default class CPRRoleItem extends CPRItem {
  _createRoleRoll(_rollType, actor, rollInfo) {
    return buildRoleAbilityRoll(this, actor, rollInfo);
  }

  getRoleMods(bonusName, isUniversalBonus = false) {
    return collectRoleMods(this, bonusName, isUniversalBonus);
  }
}
