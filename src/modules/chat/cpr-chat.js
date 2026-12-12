import { buildChatData, decorateMessageTags } from "./chat-data-setup.js";
import {
  renderRollCard,
  renderItemCard,
  renderDamageApplicationCard,
} from "./chat-card-renderers.js";
import { bindChatListeners } from "./chat-actions.js";
import { applyChatDamage } from "./chat-damage-application.js";

/**
 * Facade for CPR Chat cards and chat message interactions.
 * Implementation is modularized into focused blocks under `src/modules/chat/`:
 * - `chat-actor-resolver.js`
 * - `chat-data-setup.js`
 * - `chat-card-renderers.js`
 * - `chat-actions.js`
 * - `chat-damage-application.js`
 */
export default class CPRChat {
  static ChatDataSetup(content, modeOverride, forceWhisper, isRoll = false) {
    return buildChatData(content, modeOverride, forceWhisper, isRoll);
  }

  static RenderRollCard(incomingRoll, messageOptions = {}) {
    return renderRollCard(incomingRoll, messageOptions);
  }

  static RenderItemCard(item) {
    return renderItemCard(item);
  }

  static RenderDamageApplicationCard(damageData) {
    return renderDamageApplicationCard(damageData);
  }

  static async chatListeners(html) {
    return bindChatListeners(html, (event) => this.damageApplication(event));
  }

  static addMessageTags(html, messageData) {
    return decorateMessageTags(html, messageData);
  }

  static async damageApplication(event) {
    return applyChatDamage(event);
  }
}
