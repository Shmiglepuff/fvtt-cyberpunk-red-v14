import CPRCharacterCreationPrompt, {
  mountSheetCreationStub,
} from "../../apps/wizard/cpr-character-creation-prompt.js";
import CPRCharacterWizard from "../../apps/wizard/cpr-character-wizard.js";
import LOGGER from "../../utils/cpr-logger.js";

const promptedActorIds = new Set();

/**
 * Check whether the world setting enabling the new-character creation prompt
 * is turned on (defaults to true).
 *
 * @returns {boolean}
 */
export function isAutoOpenWizardEnabled() {
  const sysId = game?.system?.id || "cyberpunk-red-core";
  try {
    if (game?.settings?.settings?.has?.(`${sysId}.autoOpenCharacterWizard`)) {
      return Boolean(game.settings.get(sysId, "autoOpenCharacterWizard"));
    }
  } catch (err) {
    LOGGER.warn("Character Wizard setting check failed", err);
  }
  return true;
}

/**
 * Determine whether an Actor should display the Manual-vs-Wizard choice prompt.
 *
 * @param {Actor} actor
 * @param {object} [options]
 * @returns {boolean}
 */
export function shouldPromptCharacterWizard(actor, options = {}) {
  if (!actor || actor.type !== "character") return false;
  if (
    options?.fromCompendium ||
    options?.pack ||
    options?.keepId ||
    options?.cprSkipWizard
  ) {
    return false;
  }
  if (!isAutoOpenWizardEnabled()) return false;

  const sysId = game?.system?.id || "cyberpunk-red-core";
  if (actor.getFlag?.(sysId, "charWizardDone")) return false;
  return Boolean(actor.getFlag?.(sysId, "pendingCharWizard"));
}

function clearPendingWizardFlag(actor) {
  const sysId = game?.system?.id || "cyberpunk-red-core";
  if (typeof actor?.unsetFlag === "function") {
    actor
      .unsetFlag(sysId, "pendingCharWizard")
      .catch((err) => LOGGER.warn("Wizard flag cleanup failed", err));
  }
}

/**
 * Consume the one-shot `pendingCharWizard` flag and display the Night City 2077
 * Manual-vs-Wizard stub overlay directly inside the newly opened character sheet
 * (or as a standalone modal if no sheet was opened).
 *
 * @param {Actor} actor
 * @param {ApplicationV2|null} [sheetApp]
 * @param {HTMLElement|null} [element]
 */
function triggerCreationChoicePrompt(actor, sheetApp = null, element = null) {
  if (!actor?.id) return;
  if (!shouldPromptCharacterWizard(actor)) return;

  if (sheetApp && element) {
    promptedActorIds.add(actor.id);
    const mounted = mountSheetCreationStub(sheetApp, element, () => {
      clearPendingWizardFlag(actor);
    });
    if (mounted) return;
  }

  if (promptedActorIds.has(actor.id)) return;
  promptedActorIds.add(actor.id);
  clearPendingWizardFlag(actor);
  setTimeout(() => {
    CPRCharacterCreationPrompt.open(actor);
  }, 60);
}

/**
 * Inject a compact relaunch button inside the character sheet HUD breach bar
 * without modifying the character sheet Handlebars template.
 *
 * @param {ApplicationV2} app
 * @param {HTMLElement} element
 */
function injectSheetWizardButton(app, element) {
  if (!app?.isEditable || app?.actor?.type !== "character") return;
  const root = element instanceof HTMLElement ? element : element?.[0];
  if (!root || root.querySelector(".cpr-hud-wizard-btn")) return;

  const host =
    root.querySelector(".cpr-hud-breach-right") ||
    root.querySelector(".window-header");
  if (!host) return;

  const btn = document.createElement("button");
  btn.type = "button";
  btn.className = "cpr-hud-wizard-btn";
  btn.dataset.tooltip =
    game?.i18n?.localize?.("CPR.characterWizard.reopenTooltip") ||
    "Открыть Мастер создания персонажа 2077";
  btn.innerHTML = `<i class="fa-solid fa-wand-magic-sparkles" aria-hidden="true"></i> ${game?.i18n?.localize?.("CPR.characterWizard.reopenButton") || "Мастер"}`;
  btn.addEventListener("click", (ev) => {
    ev.preventDefault();
    ev.stopPropagation();
    CPRCharacterWizard.open(app.actor, { resume: true });
  });

  host.prepend(btn);
}

/**
 * Inject a 1-click "Мастер создания персонажа 2077" button into the Actors
 * directory footer for users who can create actors.
 *
 * @param {HTMLElement} html
 */
function injectDirectoryWizardButton(html) {
  if (!game?.user?.can?.("ACTOR_CREATE")) return;
  const root = html instanceof HTMLElement ? html : html?.[0];
  if (!root || root.querySelector(".cpr-wizard-dir-btn")) return;

  const container = root.querySelector(".directory-footer") ?? root;
  const btn = document.createElement("button");
  btn.type = "button";
  btn.className = "cpr-wizard-dir-btn";
  const label =
    game?.i18n?.localize?.("CPR.characterWizard.directoryLaunch") ||
    "Мастер создания персонажа 2077";
  btn.innerHTML = `<i class="fa-solid fa-user-astronaut" aria-hidden="true"></i> ${label}`;
  btn.addEventListener("click", async () => {
    const defaultName =
      game?.i18n?.localize?.("CPR.characterWizard.defaultNewActorName") ||
      "Новый Бегущий";
    const actor = await Actor.create(
      { name: defaultName, type: "character" },
      { renderSheet: false, cprSkipWizard: true },
    );
    if (actor) CPRCharacterWizard.open(actor);
  });

  container.append(btn);
}

/**
 * Ensure the "character" (Персонаж) option sits at the very top of Foundry's
 * Create Actor type dropdown while preserving any explicit pre-selected type.
 *
 * @param {HTMLElement} element
 */
export function prioritizeCharacterInCreateDialog(element) {
  const root = element instanceof HTMLElement ? element : element?.[0];
  const select = root?.querySelector?.('select[name="type"]');
  if (!select) return;

  const charOption = select.querySelector('option[value="character"]');
  const mookOption = select.querySelector('option[value="mook"]');
  if (!charOption || !mookOption) return;

  const hasExplicitSelection = Boolean(
    select.querySelector("option[selected]"),
  );
  const currentValue = select.value;
  if (select.firstElementChild !== charOption) {
    select.prepend(charOption);
  }
  select.value =
    hasExplicitSelection && currentValue ? currentValue : "character";
}

/**
 * Register Foundry VTT v14 hooks so creating a new blank Character actor
 * presents the Manual-vs-Wizard choice prompt cleanly on top of the sheet,
 * while also providing 1-click relaunch buttons on character sheets and the
 * Actors directory.
 */
const OpenCharacterWizard = () => {
  Hooks.once("ready", () => {
    if (game?.cpr) {
      game.cpr.openCharacterWizard = (actor, options) =>
        CPRCharacterWizard.open(actor, options);
      game.cpr.openCharacterCreationPrompt = (actor) =>
        CPRCharacterCreationPrompt.open(actor);
    }
  });

  // Primary trigger: right after Actor.createDialog finishes rendering the new sheet.
  Hooks.on("renderCPRCharacterActorSheet", (app, element) => {
    injectSheetWizardButton(app, element);
    if (app?.actor?.isOwner && shouldPromptCharacterWizard(app.actor)) {
      triggerCreationChoicePrompt(app.actor, app, element);
    }
  });

  // Fallback trigger: if a character is created without automatically rendering its sheet.
  Hooks.on("createActor", (actor, options, userId) => {
    if (!actor || actor.type !== "character") return;
    if (userId && game?.user?.id && userId !== game.user.id) return;
    if (!shouldPromptCharacterWizard(actor, options)) return;

    setTimeout(() => {
      if (!promptedActorIds.has(actor.id)) {
        triggerCreationChoicePrompt(actor);
      }
    }, 250);
  });

  Hooks.on("renderActorDirectory", (_app, html) => {
    injectDirectoryWizardButton(html);
  });

  Hooks.on("renderDialogV2", (_dialog, element) => {
    prioritizeCharacterInCreateDialog(element);
  });
};

export default OpenCharacterWizard;
