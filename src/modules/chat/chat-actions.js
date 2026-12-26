import { undoImpact } from "../ops/battle.js";
import { once } from "../ops/core.js";
import LOGGER from "../utils/cpr-logger.js";
import SystemUtils from "../utils/cpr-systemUtils.js";
import { resolveChatActor } from "./chat-actor-resolver.js";
import { resolveHtmlRoot } from "./chat-data-setup.js";
import { applyChatDamage } from "./chat-damage-application.js";
import { handleChatRollDamage } from "./chat-roll-damage.js";
import { rollImmunoblockerComedown } from "../actor/sheet/blocks/character/character-quickhacks.js";
import { extinguishOverheatOnActor } from "../apps/netrunning/netrunning-effects.js";

/**
 * Bind delegated native DOM click listeners for CPR interactive chat cards.
 * Fast-paths out on messages without any `.clickable` controls and is idempotent.
 * Damage rolling lives in `chat-roll-damage.js`.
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
        await once(target, () => handleChatRollDamage(event, target));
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
        if (target.dataset.operation) {
          try {
            await undoImpact(actor, target.dataset.operation);
          } catch (e) {
            ui.notifications.warn(e.message);
          }
          break;
        }
        const hpReduction =
          Number.parseInt(target.dataset.hpReduction, 10) || 0;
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

      case "immunoComedown": {
        const { actorId, tokenId } = target.dataset;
        const actor = resolveChatActor({ actorId, tokenId });
        if (!actor) break;
        if (!actor.isOwner) {
          SystemUtils.DisplayMessage(
            "warn",
            SystemUtils.Localize("CPR.messages.insufficientPermissions"),
          );
          break;
        }
        const tokenDoc = tokenId
          ? canvas?.tokens?.get?.(tokenId)?.document
          : null;
        await rollImmunoblockerComedown(actor, tokenDoc);
        break;
      }

      case "extinguishOverheat": {
        const { actorId, tokenId } = target.dataset;
        const actor = resolveChatActor({ actorId, tokenId });
        if (!actor) break;
        if (!actor.isOwner) {
          SystemUtils.DisplayMessage(
            "warn",
            SystemUtils.Localize("CPR.messages.insufficientPermissions"),
          );
          break;
        }
        await extinguishOverheatOnActor(actor);
        break;
      }

      default: {
        LOGGER.warn(`No action defined for ${clickAction}`);
      }
    }
  });
}
