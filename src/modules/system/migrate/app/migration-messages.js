import CPRSystemUtils from "../../../utils/cpr-systemUtils.js";
import { MIGRATION_PHASES } from "./migration-phases.js";

const { renderTemplate } = foundry.applications.handlebars;

/**
 * Message history, pagination controls, status text, and button bar rendering
 * for MigrationApp.
 */

export function renderNav(app) {
  const messageCount = app.messages.length;
  const { currentMessageIndex } = app;

  const messageCountElement = app.element?.querySelector(".message-count");
  if (messageCountElement) {
    messageCountElement.textContent = `${currentMessageIndex + 1}/${messageCount}`;
  }

  const notificationIcon = app.element?.querySelector(".notification-icon");
  if (notificationIcon) {
    notificationIcon.style.display = "none";
    if (app.unreadMessages.size) {
      notificationIcon.style.display = "";
      notificationIcon.setAttribute(
        "data-tooltip",
        CPRSystemUtils.Format("CPR.migration.app.unreadMessages", {
          messages: Array.from(app.unreadMessages)
            .map((i) => i + 1)
            .join(", "),
        }),
      );
    }
  }

  const navIcons = app.element?.querySelectorAll(".message-nav > i") ?? [];
  const [prevIcon, nextIcon] = navIcons;
  if (!prevIcon || !nextIcon) return;

  prevIcon.style.display = "";
  nextIcon.style.display = "";

  if (messageCount <= 1) {
    prevIcon.style.display = "none";
    nextIcon.style.display = "none";
    return;
  }

  if (currentMessageIndex === 0) prevIcon.style.display = "none";
  if (currentMessageIndex === messageCount - 1) nextIcon.style.display = "none";
}

export function navigateMessages(app, target) {
  if (!app.userChangedMessage) app.userChangedMessage = true;
  const { direction } = target.dataset;
  const { currentMessageIndex } = app;

  const newIndex =
    direction === "back" ? currentMessageIndex - 1 : currentMessageIndex + 1;
  if (newIndex < 0 || newIndex >= app.messages.length) return;
  app.currentMessageIndex = newIndex;
  app.unreadMessages.delete(newIndex);

  const message = app.messages[newIndex];
  const messageElement = app.element?.querySelector(".messages .message");
  if (messageElement) {
    messageElement.innerHTML = message;
  }
  renderNav(app);
}

export function changeStatus(app) {
  const statusString = app.currentStatus;
  if (!statusString) return;
  const statusElement = app.element?.querySelector(".progress-status");
  if (statusElement) {
    statusElement.textContent = statusString;
  }
}

export function addMessage(app, lastMsgTime, setLastMsgTime) {
  const phase = app.currentPhase;
  const { addMessage: shouldAdd } = MIGRATION_PHASES[phase] ?? {};
  const { messageData } = app.phaseContext ?? {};
  if (!shouldAdd) return;

  let message = game.i18n.localize(`CPR.migration.messages.${phase}`);
  if (messageData) {
    message = game.i18n.format(`CPR.migration.messages.${phase}`, messageData);
  }
  app.messages.push(message);

  const forceShowMessage = phase === "error" || phase === "userPrevented";
  if (forceShowMessage || !app.userChangedMessage) {
    app.currentMessageIndex = app.messages.length - 1;
    const messageElement = app.element?.querySelector(".messages .message");
    if (messageElement) {
      messageElement.innerHTML = message;
    }

    const now = Date.now();
    if (app.messages.length > 1 && now - lastMsgTime < 5000) {
      app.unreadMessages.add(app.messages.length - 2);
    }
    setLastMsgTime(Date.now());
  } else {
    app.unreadMessages.add(app.messages.length - 1);
  }

  renderNav(app);
}

export async function addButtons(app) {
  if (!app.buttons) return;
  const messagesElement = app.element?.querySelector(".messages");
  if (!messagesElement) return;

  // Replace any previously rendered button bar (e.g. transitioning userConfirm -> error).
  messagesElement.querySelector(".buttons")?.remove();

  const buttonsTemplate = await renderTemplate(
    `systems/${game.system.id}/templates/migration/migration-buttons.hbs`,
    app.buttons,
  );
  const htmlTemplate = document.createElement("template");
  htmlTemplate.innerHTML = buttonsTemplate;
  const [element] = htmlTemplate.content.children;
  if (element) {
    messagesElement.appendChild(element);
  }
}
