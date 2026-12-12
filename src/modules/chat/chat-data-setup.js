import SystemUtils from "../utils/cpr-systemUtils.js";

/**
 * Normalize a chat message container element (native HTMLElement or jQuery wrapper).
 *
 * @param {HTMLElement|JQuery|null|undefined} html
 * @returns {HTMLElement|null}
 */
export function resolveHtmlRoot(html) {
  if (!html) return null;
  if (html instanceof HTMLElement) return html;
  return html[0] instanceof HTMLElement ? html[0] : null;
}

/**
 * Build ChatMessage creation data honoring Foundry v14 roll modes and whisper IDs.
 *
 * @param {string} content
 * @param {string} [modeOverride]
 * @param {string} [forceWhisper]
 * @param {boolean} [isRoll=false]
 * @returns {object}
 */
export function buildChatData(
  content,
  modeOverride,
  forceWhisper,
  isRoll = false,
) {
  const rollMode = modeOverride || game.settings.get("core", "rollMode");
  const chatData = {
    author: game.user.id,
    rollMode,
    content,
  };

  if (isRoll) {
    chatData.sound = CONFIG.sounds.dice;
  }

  if (typeof ChatMessage.applyRollMode === "function") {
    ChatMessage.applyRollMode(chatData, rollMode);
  } else {
    if (["gmroll", "blindroll"].includes(rollMode)) {
      chatData.whisper = ChatMessage.getWhisperRecipients("GM").map(
        (u) => u.id,
      );
    }
    if (rollMode === "blindroll") {
      chatData.blind = true;
    } else if (rollMode === "selfroll") {
      chatData.whisper = [game.user.id];
    }
  }

  if (forceWhisper) {
    chatData.speaker = ChatMessage.getSpeaker();
    chatData.whisper = ChatMessage.getWhisperRecipients(forceWhisper).map(
      (u) => (typeof u === "string" ? u : u.id),
    );
  }

  return chatData;
}

/**
 * Inject blind / self / whisper mode indicator pill next to the timestamp
 * using native DOM. Idempotent across repeated renders.
 *
 * @param {HTMLElement|JQuery} html
 * @param {object} messageData
 */
export function decorateMessageTags(html, messageData) {
  const root = resolveHtmlRoot(html);
  if (!root || root.querySelector(".chat-mode-indicator")) return;

  const timestampTag = root.querySelector(".message-timestamp");
  if (!timestampTag) return;

  const msg = messageData?.message ?? messageData;
  if (!msg) return;

  const whisperTargets = Array.isArray(msg.whisper) ? msg.whisper : [];
  const isBlind = Boolean(msg.blind);
  const isWhisper = whisperTargets.length > 0;
  const isSelf =
    isWhisper && whisperTargets.length === 1 && whisperTargets[0] === msg.author;

  let labelKey = null;
  if (isBlind) {
    labelKey = "CPR.chat.blind";
  } else if (isSelf) {
    labelKey = "CPR.chat.self";
  } else if (isWhisper) {
    labelKey = "CPR.chat.whisper";
  }
  if (!labelKey) return;

  const indicator = document.createElement("span");
  indicator.className = "chat-mode-indicator";
  indicator.textContent = SystemUtils.Localize(labelKey);
  timestampTag.before(indicator);
}
