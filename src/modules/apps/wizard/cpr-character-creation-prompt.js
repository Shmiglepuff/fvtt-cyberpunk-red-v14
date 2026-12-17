import CPRCharacterWizard from "./cpr-character-wizard.js";
import { esc } from "./character-wizard-engine.js";
import LOGGER from "../../utils/cpr-logger.js";

const { ApplicationV2 } = foundry.applications.api;

/**
 * Build the shared Night City 2077 onboarding card HTML used both as a
 * full-sheet stub overlay (covering a brand-new blank character sheet cleanly)
 * and inside the standalone fallback dialog.
 *
 * @param {Actor} actor
 * @returns {string}
 */
export function buildCreationChoiceHtml(actor) {
  const actorName = esc(actor?.name || "Новый Бегущий");

  return `
    <div class="cpr-cwp-card">
      <div class="cpr-cw-breach">
        <div class="cpr-cw-breach-left">
          <span class="cpr-cw-breach-title">НОВЫЙ ПРОФИЛЬ</span>
          <span class="cpr-cw-breach-port">NET // 2077</span>
          <span class="cpr-cw-breach-root">[CHARGEN::INIT]</span>
        </div>
        <span class="cpr-cw-ice-pill">&gt;_ ВЫБОР РЕЖИМА</span>
      </div>

      <div class="cpr-cwp-body">
        <div class="cpr-cwp-hero">
          <div class="cpr-cwp-intro">
            <div class="cpr-cw-kicker">NIGHT CITY // NEW EDGERUNNER</div>
            <h2 class="cpr-cwp-heading">Персонаж «${actorName}» создан</h2>
            <p class="cpr-cwp-desc">
              Выберите способ заполнения листа: пошагово через <strong>Мастер создания Cyberpunk RED 2077</strong> с проверкой правил и автозаписью в лист или <strong>вручную</strong> на стандартном листе актёра.
            </p>
          </div>
        </div>

        <div class="cpr-cwp-choices">
          <button type="button" class="cpr-cwp-choice is-wizard" data-choice="wizard">
            <span class="cpr-cwp-choice-top">
              <i class="fa-solid fa-wand-magic-sparkles" aria-hidden="true"></i>
              <span>МАСТЕР СОЗДАНИЯ 2077</span>
            </span>
            <span class="cpr-cwp-choice-sub">
              8 этапов по правилам RED + 2077 CEMK: Роль, Жизненный путь, СТАТы, 67 навыков, Ночной Рынок, Нейропорт и хром — автоперенос в лист.
            </span>
          </button>

          <button type="button" class="cpr-cwp-choice is-manual" data-choice="manual">
            <span class="cpr-cwp-choice-top">
              <i class="fa-solid fa-pen-to-square" aria-hidden="true"></i>
              <span>ЗАПОЛНИТЬ ЛИСТ ВРУЧНУЮ</span>
            </span>
            <span class="cpr-cwp-choice-sub">
              Открыть чистый лист персонажа и заполнить всё самостоятельно. Мастер всегда доступен по кнопке «Мастер» в шапке листа.
            </span>
          </button>
        </div>
      </div>
    </div>
  `;
}

/**
 * Mount a full-sheet opaque cyberpunk stub overlay right inside a freshly
 * rendered character sheet window so the blank sheet behind it never creates
 * visual clutter while the user picks Wizard vs Manual mode.
 *
 * @param {ApplicationV2} sheetApp
 * @param {HTMLElement} element
 * @param {Function} [onResolved]
 * @returns {boolean}
 */
export function mountSheetCreationStub(sheetApp, element, onResolved) {
  const root = element instanceof HTMLElement ? element : element?.[0];
  const actor = sheetApp?.actor;
  if (!root || !actor) return false;

  const content = root.querySelector(".window-content") || root;
  if (content.querySelector(".cpr-cwp-sheet-overlay")) return true;

  content.classList.add("cpr-cwp-host");
  const overlay = document.createElement("div");
  overlay.className = "cpr-cwp-sheet-overlay";
  overlay.setAttribute("role", "dialog");
  overlay.setAttribute("aria-modal", "true");
  overlay.innerHTML = buildCreationChoiceHtml(actor);

  overlay.addEventListener("click", async (event) => {
    const btn = event.target?.closest?.("[data-choice]");
    if (!btn || btn.disabled) return;
    event.preventDefault();
    event.stopPropagation();

    const choice = btn.dataset.choice;
    const sysId = game?.system?.id || "cyberpunk-red-core";

    if (choice === "wizard") {
      btn.disabled = true;
      try {
        const wizard = CPRCharacterWizard.open(actor);
        if (wizard?._renderPromise) await wizard._renderPromise;
        if (typeof onResolved === "function") onResolved();
        overlay.remove();
        content.classList.remove("cpr-cwp-host");
        if (sheetApp?.rendered) {
          await sheetApp.close({ animate: false }).catch(() => {});
        }
      } catch (err) {
        btn.disabled = false;
        LOGGER.error(
          "CPRCharacterCreationPrompt: failed to launch wizard",
          err,
        );
        globalThis.ui?.notifications?.error(
          `Не удалось открыть Мастер создания: ${err?.message || err}`,
        );
      }
    } else if (choice === "manual") {
      if (typeof onResolved === "function") onResolved();
      overlay.remove();
      content.classList.remove("cpr-cwp-host");
      if (typeof actor.setFlag === "function") {
        await actor.setFlag(sysId, "charWizardDone", true).catch(() => {});
      }
    }
  });

  content.append(overlay);
  return true;
}

/**
 * Standalone fallback ApplicationV2 choice modal (used only when a brand-new
 * character actor is created without rendering its character sheet).
 */
export default class CPRCharacterCreationPrompt extends ApplicationV2 {
  static DEFAULT_OPTIONS = {
    id: "cpr-character-creation-prompt",
    classes: ["cpr", "cpr-character-creation-prompt"],
    tag: "div",
    position: {
      width: 620,
      height: "auto",
    },
    window: {
      icon: "fa-solid fa-user-astronaut",
      title: "CPR.characterWizard.promptTitle",
      resizable: false,
      contentClasses: ["cpr-cw-prompt-window"],
    },
  };

  static open(actor) {
    const appId = `cpr-character-creation-prompt-${actor?.id || "new"}`;
    const existing = foundry.applications.instances.get(appId);
    if (existing) {
      existing.bringToFront();
      return existing;
    }
    const prompt = new CPRCharacterCreationPrompt({ actor, id: appId });
    prompt.render({ force: true });
    return prompt;
  }

  constructor(options = {}) {
    const { actor = null, ...appOptions } = options;
    super(appOptions);
    this.actor = actor;
    this._boundContent = null;
  }

  /** @override */
  get title() {
    const base =
      game?.i18n?.localize?.("CPR.characterWizard.promptTitle") ||
      "Новый персонаж — выбор способа создания";
    return this.actor?.name ? `${base} // ${this.actor.name}` : base;
  }

  /** @override */
  async _renderHTML() {
    return `<div class="cpr-cwp-root">${buildCreationChoiceHtml(this.actor)}</div>`;
  }

  /** @override */
  // eslint-disable-next-line class-methods-use-this
  _replaceHTML(result, content) {
    content.innerHTML = result;
  }

  /** @override */
  _onRender() {
    if (!this.element) return;
    const content =
      this.element.querySelector(".window-content") || this.element;
    if (this._boundContent === content) return;
    this._boundContent = content;

    content.addEventListener("click", async (event) => {
      const btn = event.target?.closest?.("[data-choice]");
      if (!btn || btn.disabled) return;
      event.preventDefault();
      const choice = btn.dataset.choice;
      const targetActor = this.actor;
      const sysId = game?.system?.id || "cyberpunk-red-core";

      if (choice === "wizard") {
        btn.disabled = true;
        try {
          const wizard = CPRCharacterWizard.open(targetActor);
          if (wizard?._renderPromise) await wizard._renderPromise;
          await this.close({ animate: false });
          if (targetActor?.sheet?.rendered) {
            await targetActor.sheet.close({ animate: false }).catch(() => {});
          }
        } catch (err) {
          btn.disabled = false;
          LOGGER.error(
            "CPRCharacterCreationPrompt: failed to launch wizard from modal",
            err,
          );
          globalThis.ui?.notifications?.error(
            `Не удалось открыть Мастер создания: ${err?.message || err}`,
          );
        }
      } else if (choice === "manual") {
        if (targetActor && typeof targetActor.setFlag === "function") {
          await targetActor.setFlag(sysId, "charWizardDone", true);
        }
        await this.close();
        if (targetActor?.sheet) {
          if (targetActor.sheet.rendered) targetActor.sheet.bringToFront();
          else targetActor.sheet.render({ force: true });
        }
      }
    });
  }
}
