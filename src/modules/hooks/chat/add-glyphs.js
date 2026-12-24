import { showRollSummary } from "../../chat/roll-summary.js";
import CPRChat from "../../chat/cpr-chat.js";

const AddGlyphs = () => {
  /**
   * Enable clickable damage/roll listeners and message tags using native DOM.
   */
  Hooks.on("renderChatMessageHTML", (message, html, msg) => {
    const root = html instanceof HTMLElement ? html : html?.[0];
    if (!root) return;
    if (root.classList.contains("blind") && !game.user.isGM) return;

    showRollSummary(message, root);
    CPRChat.chatListeners(root);
    CPRChat.addMessageTags(root, msg);
  });
};

export default AddGlyphs;
