import { modifyNative, damageNative } from "../../automation/c93/rolls.js";
import { modify, card as profileCard } from "../../automation/rules.js";
import { jammed, smokeRoll } from "../../combat/npc-field.js";
import { label as npcLabel } from "../../combat/npc-labels.js";
import * as CPRRolls from "../../rolls/cpr-rolls.js";
import SystemUtils from "../../utils/cpr-systemUtils.js";

/**
 * Item action routing, roll creation routing, and post-dialog roll confirmation
 * (ammo discharge & autofire setup) for CPRItem.
 */

export function dispatchItemUpgradeAction(item, actor, actionAttributes) {
  switch (item.system.type) {
    case "weapon":
      if (item.system.modifiers.secondaryWeapon.configured) {
        return item._weaponAction(actor, actionAttributes);
      }
      break;
    default:
  }
  return null;
}

export function dispatchItemAction(item, actor, actionAttributes) {
  switch (item.type) {
    case "cyberware":
      return item._cyberwareAction(actor, actionAttributes);
    case "itemUpgrade":
      return item._itemUpgradeAction(actor, actionAttributes);
    case "weapon":
      return item._weaponAction(actor, actionAttributes);
    case "ammo":
      return item._ammoAction(actionAttributes);
    default:
      return Promise.resolve();
  }
}

export async function confirmItemRoll(item, cprRoll) {
  const itemType = item.type;
  const cprItemData = item.system;
  const localCprRoll = cprRoll;

  if (SystemUtils.hasMixin(itemType, "loadable")) {
    if (localCprRoll instanceof CPRRolls.CPRAttackRoll) {
      if (cprItemData.isRanged) {
        await item.dischargeItem(localCprRoll);
        if (item.actor && profileCard(item) === 18) {
          const { afterShot } = await import("../../automation/equipment.js");
          await afterShot(item, localCprRoll);
        }
        const ammoType = item._getLoadedAmmoProp("type");
        if (ammoType !== undefined && ammoType !== "undefined") {
          localCprRoll.rollCardExtraArgs.ammoType = ammoType;
        }
      }
    }
    if (localCprRoll instanceof CPRRolls.CPRDamageRoll) {
      if (localCprRoll.isAutofire) {
        localCprRoll.setAutofire();
      }
    }
  }
  return localCprRoll;
}

export function dispatchCreateItemRoll(item, type, actor, extraData = {}) {
  if (jammed(item)) {
    const msg = npcLabel("offline");
    ui.notifications.warn(msg);
    throw Error(msg);
  }
  switch (type) {
    case CPRRolls.rollTypes.SKILL:
      return modifyNative(
        modify(item._createSkillRoll(actor), actor, item, type, extraData),
        actor,
        item,
        type,
        extraData,
      );
    case CPRRolls.rollTypes.INTERFACEABILITY:
      return item._createInterfaceRoll(actor, extraData);
    case CPRRolls.rollTypes.ROLEABILITY:
      return modify(
        item._createRoleRoll(type, actor, extraData),
        actor,
        item,
        type,
      );
    case CPRRolls.rollTypes.SUPPRESSIVE:
    case CPRRolls.rollTypes.AUTOFIRE:
    case CPRRolls.rollTypes.AIMED:
    case CPRRolls.rollTypes.RICOCHET:
    case CPRRolls.rollTypes.CHARGED:
    case CPRRolls.rollTypes.ATTACK: {
      const roll = item._createAttackRoll(type, actor);
      if (type !== CPRRolls.rollTypes.SUPPRESSIVE)
        smokeRoll(roll, actor, item, extraData?.npcAim);
      return modifyNative(
        modify(roll, actor, item, type),
        actor,
        item,
        type,
        extraData,
      );
    }
    case CPRRolls.rollTypes.DAMAGE: {
      const damageType = extraData.damageType ? extraData.damageType : type;
      return damageNative(
        item._createDamageRoll(damageType, actor),
        actor,
        item,
      );
    }
    case CPRRolls.rollTypes.CYBERDECKPROGRAM:
      return item._createCyberdeckRoll(actor, extraData);
    default:
      return null;
  }
}
