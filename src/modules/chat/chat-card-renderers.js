import { CPRInitiative, CPRSuppressiveFireRoll } from "../rolls/cpr-rolls.js";
import {
  resolveChatActor,
  resolveSpeakerFromData,
} from "./chat-actor-resolver.js";
import { buildChatData } from "./chat-data-setup.js";

const { renderTemplate } = foundry.applications.handlebars;

const MAX_ITEM_DESC_LEN = 5000;

/**
 * Truncate an HTML description safely without leaving broken/unclosed tags.
 *
 * @param {string|null|undefined} rawHtml
 * @param {number} maxLen
 * @returns {string}
 */
function truncateHtmlSafely(rawHtml, maxLen) {
  if (!rawHtml || rawHtml.length === 0) {
    return "";
  }
  // Cut at maxLen - 1 when overflowing, drop any partial tag at the boundary,
  // and always sanitize HTML (even when not truncated) before unescaped `{{{trimDesc}}}` output.
  const candidate =
    rawHtml.length <= maxLen
      ? rawHtml
      : `${rawHtml.slice(0, maxLen - 1).replace(/<[^>]*$/, "")}…`;
  if (typeof foundry?.utils?.cleanHTML === "function") {
    return foundry.utils.cleanHTML(candidate);
  }
  if (typeof DOMParser !== "undefined") {
    const doc = new DOMParser().parseFromString(candidate, "text/html");
    return doc.body.innerHTML;
  }
  return candidate;
}

/**
 * Render a chat message meant to show dice results (Roll Card).
 *
 * @param {object} incomingRoll
 * @param {object} [messageOptions={}]
 * @returns {Promise<ChatMessage>}
 */
export async function renderRollCard(incomingRoll, messageOptions = {}) {
  const cprRoll = incomingRoll;

  cprRoll.criticalCard = cprRoll.wasCritical();
  if (cprRoll instanceof CPRInitiative && !cprRoll.calculateCritical) {
    cprRoll.criticalCard = false;
  }

  let actor;
  if (cprRoll.entityData !== undefined && cprRoll.entityData !== null) {
    actor =
      resolveChatActor({
        actorId: cprRoll.entityData.actor,
        tokenId: cprRoll.entityData.token,
      }) ?? undefined;
  }
  cprRoll.actor = actor;

  if (cprRoll._evaluated) {
    cprRoll.diceHTML = await cprRoll.render();
  } else if (cprRoll._tableRoll) {
    cprRoll.diceHTML = await cprRoll._tableRoll.render();
  }

  const html = await renderTemplate(cprRoll.rollCard, cprRoll);
  const chatOptions = buildChatData(
    html,
    messageOptions?.rollMode,
    messageOptions?.forceWhisper,
  );

  // Merge caller-provided messageOptions (e.g., flavor, flags, whisper, speaker)
  // without clobbering rendered card HTML.
  if (messageOptions && typeof messageOptions === "object") {
    const extraOptions = { ...messageOptions };
    delete extraOptions.rollMode;
    delete extraOptions.forceWhisper;
    delete extraOptions.content;
    foundry.utils.mergeObject(chatOptions, extraOptions, { inplace: true });
  }

  if (cprRoll._evaluated) {
    chatOptions.rolls = [cprRoll];
  }

  if (cprRoll instanceof CPRInitiative) {
    foundry.utils.setProperty(chatOptions, "flags.core.initiativeRoll", true);
  }

  if (
    !chatOptions.speaker &&
    cprRoll.entityData !== undefined &&
    cprRoll.entityData !== null
  ) {
    chatOptions.speaker = ChatMessage.getSpeaker({ actor });
  }

  if (
    cprRoll instanceof CPRSuppressiveFireRoll &&
    cprRoll._evaluated &&
    game.combat?.started
  ) {
    const combat = game.combat;
    const actorId = cprRoll.entityData?.actor ?? chatOptions.speaker?.actor;
    if (actorId === combat.combatant?.actor?.id) {
      foundry.utils.setProperty(
        chatOptions,
        "flags." + game.system.id + ".npcSuppressRoll",
        {
          combat: combat.id,
          round: combat.round,
          source: combat.combatant.id,
          total: cprRoll.resultTotal,
        },
      );
    }
  }
  return ChatMessage.create(chatOptions);
}

/**
 * Render an "item card" for an item linked to chat without mutating the Item.
 *
 * @param {Item} item
 * @returns {Promise<ChatMessage>}
 */
export async function renderItemCard(item) {
  const itemTemplate = `systems/${game.system.id}/templates/item/cpr-item-roll-card.hbs`;

  const trimDesc = truncateHtmlSafely(
    item.system?.description?.value,
    MAX_ITEM_DESC_LEN,
  );

  // Pass a plain object to Handlebars so Foundry v14 Document private fields
  // are never accessed across an Object.create() prototype wrapper.
  const renderContext = {
    img: item.img,
    type: item.type,
    name: item.name,
    system: item.system,
    trimDesc,
  };

  const html = await renderTemplate(itemTemplate, renderContext);
  const chatOptions = buildChatData(html);
  const speaker = resolveSpeakerFromData(item);
  if (speaker) {
    chatOptions.speaker = speaker;
  }
  return ChatMessage.create(chatOptions);
}

/**
 * Render a damage application chat card showing dealt damage and ablation.
 *
 * @param {object} damageData
 * @returns {Promise<ChatMessage>}
 */
export async function renderDamageApplicationCard(damageData) {
  const damageApplicationTemplate = `systems/${game.system.id}/templates/chat/cpr-damage-application-card.hbs`;

  const html = await renderTemplate(damageApplicationTemplate, damageData);
  const chatOptions = buildChatData(html);
  const speaker = resolveSpeakerFromData(damageData);
  if (speaker) {
    chatOptions.speaker = speaker;
  }
  return ChatMessage.create(chatOptions);
}
