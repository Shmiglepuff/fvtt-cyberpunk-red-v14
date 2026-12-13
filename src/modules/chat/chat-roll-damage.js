import SystemUtils from "../utils/cpr-systemUtils.js";
import { resolveChatActor } from "./chat-actor-resolver.js";
import { renderRollCard } from "./chat-card-renderers.js";

/**
 * Roll weapon or cyberdeck/program damage directly from a chat attack card.
 *
 * @param {Event} event
 * @param {HTMLElement} target
 */
export async function handleChatRollDamage(event, target) {
  const ds = target.dataset;
  const { actorId, itemId, tokenId } = ds;
  const location = ds.damageLocation;
  const attackType = ds.attackType;

  const actor = resolveChatActor({ actorId, tokenId });
  const item = actor?.items?.get(itemId) ?? null;
  const displayName = actor ? actor.name : "ERROR";

  if (!actor || !item) {
    SystemUtils.DisplayMessage(
      "warn",
      `[${displayName}] ${SystemUtils.Localize("CPR.actormissingitem")} ${itemId}`,
    );
    return;
  }

  if (!actor.isOwner) {
    SystemUtils.DisplayMessage(
      "warn",
      SystemUtils.Localize("CPR.messages.insufficientPermissions"),
    );
    return;
  }

  let rollType = item.type !== "cyberdeck" ? "damage" : "cyberdeckProgram";
  let cprRoll;

  if (item.type !== "cyberdeck") {
    cprRoll = item.createRoll(rollType, actor, {
      damageType: attackType,
    });
  } else {
    const { programId } = ds;
    const program = actor.getOwnedItem(programId);
    if (programId !== "zap") {
      if (!program || typeof program !== "object") {
        SystemUtils.DisplayMessage(
          "warn",
          `[${displayName}] ${SystemUtils.Localize("CPR.actormissingitem")} ${programId}`,
        );
        return;
      }
      if (
        !program.system?.damage?.standard &&
        !program.system?.damage?.blackIce
      ) {
        SystemUtils.DisplayMessage(
          "warn",
          SystemUtils.Localize("CPR.chat.rollDamage.warningProgramDmg"),
        );
        return;
      }
    }

    rollType = programId === "zap" ? "interfaceAbility" : rollType;
    const netRoleItem = actor.itemTypes?.role?.find(
      (r) => r.id === actor.system?.roleInfo?.activeNetRole,
    );
    if (!netRoleItem) {
      SystemUtils.DisplayMessage(
        "warn",
        SystemUtils.Localize("CPR.messages.noNetrunningRoleConfigured"),
      );
      return;
    }

    cprRoll = item.createRoll(rollType, actor, {
      cyberdeckId: itemId,
      interfaceAbility: "zap",
      programId,
      executionType: "damage",
      netRoleItem,
    });
  }

  if (!cprRoll) return;

  if (location) {
    cprRoll.location = location;
  }

  const keepRolling = await cprRoll.handleRollDialog(event, actor, item);
  if (!keepRolling) return;

  cprRoll = await item.confirmRoll(cprRoll);
  await cprRoll.roll();

  const targetedTokens = SystemUtils.getUserTargetedOrSelected("targeted");
  cprRoll.entityData = {
    actor: actorId,
    token: tokenId,
    item: itemId,
    tokens: targetedTokens,
  };
  await renderRollCard(cprRoll);
}
