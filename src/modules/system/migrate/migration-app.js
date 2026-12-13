import DEV_MODE from "../devMode.js";
import {
  MIGRATION_PHASES,
  handleDocumentsReady,
  handleEnd,
  handlePrepareDocuments,
  prepareProgressBars,
  renderOverlay,
  setupHoldToConfirm,
} from "./app/migration-phases.js";
import {
  buildPackSelectionContext,
  confirmPackSelection,
  getModPackOptions,
  openModuleManagement,
  togglePackSelection,
} from "./app/migration-pack-selection.js";
import {
  addButtons,
  addMessage,
  changeStatus,
  navigateMessages,
  renderNav,
} from "./app/migration-messages.js";
import {
  downloadReport,
  lockBackground,
  showChangelog,
  unlockBackground,
} from "./app/migration-reports.js";

const { ApplicationV2, HandlebarsApplicationMixin } = foundry.applications.api;

/**
 * ApplicationV2 wizard for guiding GMs through world and compendium migrations.
 * Implementation is modularized into focused blocks under
 * `src/modules/system/migrate/app/`.
 */
export default class MigrationApp extends HandlebarsApplicationMixin(
  ApplicationV2,
) {
  constructor(options = {}) {
    super(options);
    this.#migrationRunner = options.migrationRunner;
    this.progress = MigrationApp.prepareProgressBars();
    this.messages = [];
    this.modPackOptions = MigrationApp.getModPackOptions();
    this.modPackChoiceIds = [];
  }

  static PHASES = MIGRATION_PHASES;

  #currentPhase = "init";

  #errorPhase;

  phaseContext = {};

  currentMessageIndex = 0;

  userChangedMessage = false;

  unreadMessages = new Set();

  #lastMsgTime = Date.now();

  #backdropElement = null;

  #migrationRunner;

  confirmMigration;

  rejectMigration;

  get migrationRunner() {
    return this.#migrationRunner;
  }

  get currentPhase() {
    return this.#currentPhase;
  }

  get errorPhase() {
    return this.#errorPhase;
  }

  get buttons() {
    const phase = this.#currentPhase;
    return MigrationApp.PHASES[phase].buttons || null;
  }

  get currentStatus() {
    const phase = this.#currentPhase;
    const phaseData = MigrationApp.PHASES[phase];
    const { docType, statusChange } = phaseData;
    if (!statusChange) return null;
    let statusString = game.i18n.localize(`CPR.migration.status.${phase}`);
    if (docType) {
      statusString = game.i18n.format("CPR.migration.status.migratingDocs", {
        docType: game.i18n.localize(`CPR.migration.docType.${docType}`),
      });
    }
    return statusString;
  }

  get migrationSuccessful() {
    return this.migrationRunner.migrationSuccessful;
  }

  static DEFAULT_OPTIONS = {
    id: "cpr-migration",
    classes: ["cpr", "dialog", "cpr-migration-dialog"],
    tag: "dialog",
    window: {
      title: "CPR.migration.app.title",
    },
    position: {
      width: 650,
      height: 600,
    },
    actions: {
      returnToSetup: MigrationApp.returnToSetup,
      navigate: MigrationApp.navigateMessages,
      confirmMigration: MigrationApp.confirmMigration,
      togglePackSelection: MigrationApp.togglePackSelection,
      openModuleManagement: MigrationApp.openModuleManagement,
      refresh: MigrationApp.refresh,
    },
    modal: true,
  };

  static PARTS = {
    body: {
      template: `systems/cyberpunk-red-core/templates/migration/migration-app.hbs`,
    },
  };

  async _prepareContext(options) {
    const context = await super._prepareContext(options);
    context.runner = this.migrationRunner;
    context.progress = this.progress;
    context.status = this.currentStatus;
    context.messages = this.messages;
    context.currentMessage = this.currentMessageIndex + 1;
    context.buttons = this.buttons;

    const packSelection = buildPackSelectionContext(this.modPackOptions);
    context.packModules = packSelection.packModules;
    context.hasInactiveModules = packSelection.hasInactiveModules;
    context.worldPacks = packSelection.worldPacks;
    return context;
  }

  /** @override */
  _onFirstRender(_context, _options) {
    const { element } = this;
    element.show();
    if (this.options.modal && DEV_MODE.migrations.app.modal) {
      this.#backdropElement = lockBackground(this.#backdropElement);
    }

    this.renderNav();

    const headerCloseButton = element.querySelector(
      ".window-header [data-action='close']",
    );
    if (headerCloseButton) headerCloseButton.style.display = "none";

    element.addEventListener("keydown", this._preventEscape.bind(this));
  }

  /** @override */
  _onClose(_options) {
    if (this._mouseUpCleanup) {
      this._mouseUpCleanup();
      this._mouseUpCleanup = null;
    }
    unlockBackground(this.#backdropElement);
    this.#backdropElement = null;
  }

  // eslint-disable-next-line class-methods-use-this
  _preventEscape(event) {
    if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
    }
  }

  // eslint-disable-next-line class-methods-use-this
  close(_options = {}) {
    // Migration dialog stays open until completion or return-to-setup.
  }

  static refresh() {
    if (!this.migrationSuccessful) return;
    window.location.reload();
  }

  static getModPackOptions() {
    return getModPackOptions();
  }

  static async openModuleManagement() {
    return openModuleManagement();
  }

  static async togglePackSelection(event, target) {
    return togglePackSelection(event, target);
  }

  async confirmPackSelection() {
    return confirmPackSelection(this);
  }

  static navigateMessages(_event, target) {
    navigateMessages(this, target);
  }

  static async showChangelog() {
    return showChangelog();
  }

  userConfirm() {
    return new Promise((resolve) => {
      this.confirmMigration = () => resolve(true);
      this.rejectMigration = () => resolve(false);
    });
  }

  static async confirmMigration() {
    if (this._confirmingMigration) return;
    this._confirmingMigration = true;
    try {
      await this.confirmPackSelection();
      this.confirmMigration?.();
    } finally {
      this._confirmingMigration = false;
    }
  }

  static returnToSetup() {
    if (this.currentPhase === "userConfirm") this.rejectMigration?.();
    if (this.errorPhase) MigrationApp.downloadReport();
    if (!DEV_MODE.migrations.app.returnToSetup) return;
    game.shutDown();
  }

  static downloadReport() {
    return downloadReport();
  }

  static prepareProgressBars() {
    return prepareProgressBars();
  }

  async setCurrentPhase(value, phaseContext) {
    if (!Object.keys(MigrationApp.PHASES).includes(value)) {
      throw new Error(`Invalid phase: ${value}`);
    }

    this.phaseContext = phaseContext ?? {};
    if (value === "error") {
      this.#errorPhase = this.#currentPhase;
      const { error } = this.migrationRunner;
      if (error?.data?.migrationData) {
        error.data.migrationData.errorPhase = this.#errorPhase;
      }
    }
    this.#currentPhase = value;
    await this.onPhaseChange();
  }

  async onPhaseChange() {
    const phase = this.#currentPhase;
    const capitalized = phase ? phase[0].toUpperCase() + phase.slice(1) : "";
    const functionName = `on${capitalized}`;
    this.changeStatus();
    await this.addMessage();
    await this.addButtons();
    if (typeof this[functionName] !== "function") return;
    await this[functionName]();
  }

  async onUserConfirm() {
    setupHoldToConfirm(this);
  }

  async onPrepareDocuments() {
    return handlePrepareDocuments(this);
  }

  async onDocumentsReady() {
    handleDocumentsReady(this);
  }

  async onError() {
    this.generateOverlay({ text: "CPR.migration.app.overlay.error" });
  }

  async onUserPrevented() {
    this.generateOverlay({
      text: "CPR.migration.app.overlay.warning",
      classes: ["warning"],
    });
  }

  async onMigrationComplete() {
    this.generateOverlay({
      text: "CPR.migration.app.overlay.success",
      classes: ["success"],
    });
  }

  generateOverlay(options) {
    renderOverlay(this, options);
  }

  async onEnd() {
    handleEnd(this);
  }

  changeStatus() {
    changeStatus(this);
  }

  async addMessage() {
    addMessage(this, this.#lastMsgTime, (t) => {
      this.#lastMsgTime = t;
    });
  }

  renderNav() {
    renderNav(this);
  }

  async addButtons() {
    return addButtons(this);
  }
}

/**
 * Strings that are generated programatically, pasted here to
 * pass our language-unused-strings test.
 *
 * CPR.migration.docType.packsDocs
 * CPR.migration.docType.scenesTokens
 * CPR.migration.messages.error
 * CPR.migration.messages.migrationComplete
 * CPR.migration.messages.prepareDocuments
 * CPR.migration.messages.userConfirm
 * CPR.migration.messages.userPrevented
 * CPR.migration.status.error
 * CPR.migration.status.migrationComplete
 * CPR.migration.status.migrateMisc
 * CPR.migration.status.prepareDocuments
 * CPR.migration.status.userConfirm
 * CPR.migration.status.userPrevented
 */
