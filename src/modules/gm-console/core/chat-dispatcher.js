/**
 * Single delegated click dispatcher for GM Console chat card buttons
 * (`data-gmc-act="..."`) plus physical DOM removal of `.gmc-gm-only` elements
 * for non-GM clients on Foundry v14's `renderChatMessageHTML` hook.
 */

import { registeredChatAction } from "./chat-actions.js";
import { CHAT_ACTION_ATTR } from "./util.js";

let chatListenersRegistered = false;
const activeChatClicks = new Set();
const lastChatClickAt = new Map();
const CLICK_GUARD_MS = 80;

function chatClickKey(messageId, button) {
  const row = button.closest(".gmc-target-row, .target-row");
  const sub =
    row?.dataset.targetToken ||
    row?.dataset.targetActor ||
    button.dataset.defense ||
    button.dataset.status ||
    button.dataset.effectId ||
    button.dataset.itemIdx ||
    button.dataset.row ||
    "";
  return `${messageId}:${button.dataset[CHAT_ACTION_ATTR]}:${sub}`;
}

async function handleChatActionClick(event) {
  const button =
    event.target instanceof Element
      ? event.target.closest(".chat-message [data-gmc-act]")
      : null;
  if (!button) return;
  event.preventDefault();
  if (button.dataset.done || button.dataset.gmcBusy || button.disabled) return;

  const li = button.closest(".chat-message[data-message-id]");
  const message = li ? game.messages?.get(li.dataset.messageId) : null;
  if (!message) return;

  const action = registeredChatAction(button.dataset[CHAT_ACTION_ATTR]);
  if (!action) return;

  const clickKey = chatClickKey(message.id, button);
  const now = Date.now();
  if (
    activeChatClicks.has(clickKey) ||
    now - (lastChatClickAt.get(clickKey) ?? 0) < CLICK_GUARD_MS
  ) {
    return;
  }

  lastChatClickAt.set(clickKey, now);
  activeChatClicks.add(clickKey);
  button.dataset.gmcBusy = "1";
  button.disabled = true;

  try {
    await action(message, button, event);
  } catch (err) {
    console.error("cyberpunk-red-core | GM Console chat action error", err);
    ui.notifications?.error(err?.message ?? String(err));
  } finally {
    activeChatClicks.delete(clickKey);
    delete button.dataset.gmcBusy;
    if (lastChatClickAt.size > 64) lastChatClickAt.clear();
    if (!button.dataset.done) button.disabled = false;
  }
}

export function registerGmConsoleChatListeners() {
  if (chatListenersRegistered) return;
  chatListenersRegistered = true;

  // Works simultaneously across #chat-log, popout ChatLog, and #chat-notifications.
  document.addEventListener("click", handleChatActionClick);

  Hooks.on("renderChatMessageHTML", (message, html) => {
    const root = html instanceof HTMLElement ? html : html?.[0];
    if (!root) return;
    if (!root.dataset.messageId && message?.id) {
      root.dataset.messageId = message.id;
    }
    // Physically remove GM-only controls from non-GM DOM (never rely on CSS display:none).
    if (!game.user?.isGM) {
      for (const el of root.querySelectorAll(".gmc-gm-only")) {
        el.remove();
      }
    }
  });
}
