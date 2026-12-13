import {
  MIGRATION_PHASES,
  prepareProgressBars,
} from "./migration-phase-defs.js";

const { renderTemplate } = foundry.applications.handlebars;

/**
 * Interactive hold-to-confirm UX, document-ready DOM transitions, and status
 * overlays for MigrationApp. Static phase definitions and progress-bar factory
 * live in `migration-phase-defs.js`.
 */

export { MIGRATION_PHASES, prepareProgressBars };

export function setupHoldToConfirm(app) {
  const confirmButton = app.element?.querySelector(
    ".migration-button[data-action='confirmMigration']",
  );
  if (!confirmButton) return;

  confirmButton.style.position = "relative";
  confirmButton.setAttribute("data-tooltip", "Click and Hold");
  confirmButton.setAttribute("data-tooltip-direction", "DOWN");

  const prefersReducedMotion =
    typeof window !== "undefined" &&
    window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;

  const holdMeter = document.createElement("div");
  holdMeter.classList.add("hold-meter");
  confirmButton.appendChild(holdMeter);

  // If reduced motion disables the fill transition, allow normal click/keyboard activation
  // instead of waiting forever for a `transitionend` event that will never fire.
  const computedDuration =
    typeof getComputedStyle === "function"
      ? getComputedStyle(holdMeter).transitionDuration
      : "";
  if (prefersReducedMotion || computedDuration === "0s") {
    return;
  }

  const stopImmediatePropagation = (event) => {
    // Allow keyboard activation (Enter/Space yields detail === 0) while requiring hold on mouse click.
    if (event.detail !== 0) {
      event.stopImmediatePropagation();
    }
  };
  confirmButton.addEventListener("click", stopImmediatePropagation);

  confirmButton.addEventListener("mousedown", (event) => {
    if (event.button !== 0) return;
    holdMeter.classList.add("mouse-down");
  });

  const releaseHold = () => {
    holdMeter.classList.remove("mouse-down");
  };
  window.addEventListener("mouseup", releaseHold);
  window.addEventListener("blur", releaseHold);
  app._mouseUpCleanup = () => {
    window.removeEventListener("mouseup", releaseHold);
    window.removeEventListener("blur", releaseHold);
  };

  holdMeter.addEventListener("transitionend", (event) => {
    if (event.propertyName && event.propertyName !== "transform") return;
    if (holdMeter.classList.contains("mouse-down")) {
      confirmButton.removeEventListener("click", stopImmediatePropagation);
      confirmButton.click();
      app._mouseUpCleanup?.();
      app._mouseUpCleanup = null;
    }
  });
}

export async function handlePrepareDocuments(app) {
  app._mouseUpCleanup?.();
  app._mouseUpCleanup = null;

  app.element?.querySelector(".buttons")?.remove();

  const progressTemplate = await renderTemplate(
    `systems/${game.system.id}/templates/migration/migration-progress.hbs`,
    { progress: app.progress },
  );

  const htmlTemplate = document.createElement("template");
  htmlTemplate.innerHTML = progressTemplate;
  const [progressElement] = htmlTemplate.content.children;

  progressElement.querySelectorAll(".progress-count").forEach((elem) => {
    elem.style.display = "none";
  });

  const compendiaChoiceSection = app.element?.querySelector(".progress form");
  compendiaChoiceSection?.replaceWith(progressElement);
}

export function handleDocumentsReady(app) {
  for (const [docType, progress] of Object.entries(app.progress)) {
    progress.element = app.element?.querySelector(
      `#migration-progress-${docType}`,
    );
    progress.max = app.migrationRunner.totalDocs[docType];
    progress.render();
  }
  const totalElement = app.element?.querySelector(".total-docs");
  if (totalElement) {
    totalElement.textContent = `(${app.migrationRunner.totalDocs.total})`;
  }

  app.element?.querySelectorAll(".progress-count").forEach((elem) => {
    elem.style.display = "";
  });
}

export function renderOverlay(app, { text, classes = [] } = {}) {
  const { element } = app;
  const alertOverlay = element?.querySelector(".alert-overlay");
  if (!alertOverlay) return;
  const alertText = alertOverlay.querySelector(".alert-text");

  if (text && alertText) {
    alertText.textContent = game.i18n.localize(text);
  }

  const container = element.querySelector("ol.dialog-list");
  if (container) {
    const { height, width } = getComputedStyle(container);
    alertOverlay.style.height = height;
    alertOverlay.style.width = width;
    alertOverlay.style.lineHeight = height;
  }

  alertOverlay.classList.add(...classes);
}

export function handleEnd(app) {
  const spinner = app.element?.querySelector(".spinner");
  if (spinner) spinner.style.display = "none";
}
