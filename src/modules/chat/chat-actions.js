import LOGGER from "../utils/cpr-logger.js";
import SystemUtils from "../utils/cpr-systemUtils.js";
import { resolveChatActor } from "./chat-actor-resolver.js";
import { resolveHtmlRoot } from "./chat-data-setup.js";
import { renderRollCard } from "./chat-card-renderers.js";
import { applyChatDamage } from "./chat-damage-application.js";

/**
 * Roll weapon or cyberdeck/program damage directly from a chat attack card.
 *
 * @param {Event} event
 * @param {HTMLElement} target
 */
async function handleRollDamage(event, target) {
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
      if (!program.system?.damage?.standard && !program.system?.damage?.blackIce) {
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

/**
 * Bind delegated native DOM click listeners for CPR interactive chat cards.
 * Fast-paths out on messages without any `.clickable` controls and is idempotent.
 *
 * @param {HTMLElement|JQuery} html
 * @param {Function} [damageHandler=applyChatDamage]
 */
export function bindChatListeners(html, damageHandler = applyChatDamage) {
  const root = resolveHtmlRoot(html);
  if (!root || root.dataset.cprChatListenersBound === "1") return;
  if (!root.querySelector(".clickable")) return;

  root.dataset.cprChatListenersBound = "1";

  root.addEventListener("click", async (event) => {
    const target = event.target?.closest?.(".clickable");
    if (!target || !root.contains(target)) return;

    const clickAction = target.dataset.action;
    if (!clickAction) return;

    switch (clickAction) {
      case "toggleVisibility": {
        const elementName = target.dataset.visibleElement;
        if (!elementName) break;
        const selector = `.${CSS.escape(elementName)}`;
        root.querySelectorAll(selector).forEach((el) => {
          el.classList.toggle("hide");
        });
        break;
      }

      case "rollDamage": {
        await handleRollDamage(event, target);
        break;
      }

      case "itemEdit": {
        const { itemId, actorId, tokenId } = target.dataset;
        const actor = resolveChatActor({ actorId, tokenId });
        const item = actor?.items?.get(itemId);
        if (!item) break;
        item.sheet.render({ force: true, editable: false });
        break;
      }

      case "displayInjury": {
        const injuryName = target.dataset.itemName;
        const injuryComp = target.dataset.itemComp;
        if (!injuryName || !injuryComp) break;
        const injury = await SystemUtils.GetCompendiumDoc(
          injuryComp,
          injuryName,
        );
        if (!injury) break;
        injury.sheet.render({ force: true, editable: false });
        break;
      }

      case "applyDamage": {
        await damageHandler(event);
        break;
      }

      case "reverseDamage": {
        const { actorId, tokenId, location } = target.dataset;
        const actor = resolveChatActor({ actorId, tokenId });
        if (!actor) break;
        if (!actor.isOwner) {
          SystemUtils.DisplayMessage(
            "warn",
            SystemUtils.Localize("CPR.messages.insufficientPermissions"),
          );
          break;
        }
        const hpReduction = Number.parseInt(target.dataset.hpReduction, 10) || 0;
        const ablation = Number.parseInt(target.dataset.ablation, 10) || 0;
        const shieldAblation =
          Number.parseInt(target.dataset.shieldAblation, 10) || 0;
        await actor._reverseDamage(
          hpReduction,
          location,
          ablation,
          shieldAblation,
        );
        break;
      }

      default: {
        LOGGER.warn(`No action defined for ${clickAction}`);
      }
    }
  });
}
