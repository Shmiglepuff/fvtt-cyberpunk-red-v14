import CPR from "../system/config.js";
import CPRMod from "../rolls/cpr-modifiers.js";
import SystemUtils from "../utils/cpr-systemUtils.js";

const { ApplicationV2, HandlebarsApplicationMixin } = foundry.applications.api;

/**
 * ApplicationV2 roll-verification dialog.
 */
export class CPRRollDialog extends HandlebarsApplicationMixin(ApplicationV2) {
  static DEFAULT_OPTIONS = {
    tag: "form",
    classes: ["cpr", "dialog"],
    position: { width: 450, height: "auto" },
    window: {
      resizable: true,
      contentClasses: ["cpr-sheet-content"],
      title: "CPR.global.generic.title",
    },
    form: {
      handler: CPRRollDialog.#onChangeForm,
      submitOnChange: true,
      closeOnSubmit: false,
    },
    actions: {
      confirm: CPRRollDialog.#onConfirm,
      cancel: CPRRollDialog.#onCancel,
      toggleSituationalMod: CPRRollDialog.#onToggleSituationalMod,
      toggleShowMods: CPRRollDialog.#onToggleShowMods,
    },
  };

  static PARTS = {
    body: { template: "" },
    footer: {
      template: `systems/${CPR.systemId}/templates/dialog/rolls/cpr-roll-dialog-footer.hbs`,
    },
  };

  #resolve = null;

  #settled = false;

  constructor(rollData, actor, item, options = {}) {
    super(options);
    this.rollData = rollData;
    this.actor = actor;
    this.item = item;
    this.prototypeChain = SystemUtils.getPrototypeChain(rollData);
    this.defaultSituationalMods = CPRMod.getDefaultSituationalMods();
    this.showSituationalMods = true;
    this.showDefaultMods = false;
    this.filteredMods = [];
    this._cachedEffects = null;
  }

  get title() {
    return this.rollData.rollTitle;
  }

  _configureRenderParts(options) {
    const parts = super._configureRenderParts(options);
    parts.body.template = this.rollData.rollPrompt;
    return parts;
  }

  static async showDialog(rollData, actor, item) {
    return new Promise((resolve) => {
      const dialog = new this(rollData, actor, item);
      dialog.#resolve = resolve;
      dialog.render({ force: true });
    });
  }

  _getActorEffects() {
    if (!this._cachedEffects) {
      this._cachedEffects = this.actor?.allApplicableEffects
        ? Array.from(this.actor.allApplicableEffects())
        : [];
    }
    return this._cachedEffects;
  }

  async _prepareContext() {
    const data = {};
    data.rollData = this.rollData;
    data.actor = this.actor;
    data.prototypeChain = this.prototypeChain;

    if (this.rollData.rollCardExtraArgs?.program) {
      data.programDamageSelectOptions = this.getProgramDamageSelectOptions();
    }

    if (
      !this.prototypeChain.includes("CPRDeathSaveRoll") &&
      !this.prototypeChain.includes("CPRLuckRoll")
    ) {
      data.defaultSituationalMods = this.defaultSituationalMods;
    }
    data.showDefaultMods = this.showDefaultMods;
    data.showSituationalMods = this.showSituationalMods;

    data.filteredMods = CPRMod.getSituationalRollMods(
      this.rollData,
      this._getActorEffects(),
      this.item,
      this.actor,
    );
    this.filteredMods = data.filteredMods;
    data.totalMods = this.rollData.totalMods();
    return data;
  }

  getProgramDamageSelectOptions() {
    const program = this.rollData.rollCardExtraArgs?.program;
    const damage = program?.system?.damage ?? program?.damage;
    if (!damage || typeof damage !== "object") {
      return [];
    }
    const standardDamage = damage.standard;
    const blackIceDamage = damage.blackIce;
    return [
      {
        value: standardDamage,
        label: `${SystemUtils.Format("CPR.itemSheet.program.damageTo", {
          programType: SystemUtils.Localize(
            "CPR.itemSheet.program.nonBlackIce",
          ),
        })}: (${standardDamage})`,
      },
      {
        value: blackIceDamage,
        label: `${SystemUtils.Format("CPR.itemSheet.program.damageTo", {
          programType: SystemUtils.Localize("CPR.itemSheet.program.blackIce"),
        })}: (${blackIceDamage})`,
      },
    ];
  }

  /**
   * Merge changed form fields into rollData without racing with secondary listeners.
   */
  static #onChangeForm(_event, _form, formData) {
    const fd = foundry.utils.expandObject(formData.object);

    // Handle aimed-shot toggle cleanly inside the form submit handler so the
    // still-rendered <select name="location"> never overwrites "body" back to "head".
    if ("isAimed" in fd) {
      const nextAimed = Boolean(fd.isAimed);
      if (nextAimed !== Boolean(this.rollData.isAimed)) {
        fd.location = nextAimed ? "head" : "body";
      }
    }

    // Clamp empty / negative luck inputs safely.
    if ("luck" in fd) {
      const parsedLuck = Number(fd.luck);
      fd.luck =
        Number.isFinite(parsedLuck) && parsedLuck > 0
          ? Math.floor(parsedLuck)
          : 0;
    }

    if (typeof fd.additionalMods === "string") {
      const mods = fd.additionalMods
        .replace(/ +/g, ",")
        .replace(/,+/g, ",")
        .split(",");
      if (mods.some((m) => m !== "" && Number.isNaN(Number(m)))) {
        SystemUtils.DisplayMessage(
          "warn",
          "CPR.rolls.modifiers.additionalModWarning",
        );
      }
      fd.additionalMods = mods
        .filter((m) => m !== "" && !Number.isNaN(Number(m)))
        .map(Number);
    }

    // Delegate varied-skill change if subclass implements it.
    if (typeof this._beforeFormMerge === "function") {
      this._beforeFormMerge(fd);
    }

    foundry.utils.mergeObject(this.rollData, fd);
    this.render();
  }

  static #onToggleSituationalMod(_event, target) {
    const id = target.dataset.modId;
    const mod =
      this.filteredMods.find((m) => m.id === id) ||
      this.defaultSituationalMods.find((m) => m.id === id);
    if (!mod) return;

    if (this.rollData.mods.some((m) => m.id === id)) {
      this.rollData.removeMod(id);
    } else {
      this.rollData.addMod([mod]);
    }
    this.render();
  }

  static #onToggleShowMods(_event, target) {
    if (target.dataset.target === "situational-mods") {
      this.showSituationalMods = !this.showSituationalMods;
    } else {
      this.showDefaultMods = !this.showDefaultMods;
    }
    this.render();
  }

  static async #onConfirm() {
    const availableLuck = this.actor?.system?.stats?.luck?.value ?? 0;
    const luckInput = this.element?.querySelector('[name="luck"]');
    const rawLuck = luckInput ? Number(luckInput.value) : Number(this.rollData.luck);
    const requestedLuck = Number.isFinite(rawLuck) ? Math.max(0, rawLuck) : 0;
    this.rollData.luck = requestedLuck;

    if (requestedLuck > availableLuck) {
      SystemUtils.DisplayMessage("warn", "CPR.rolls.luckExceedsAvailable");
      return;
    }
    this.#settled = true;
    this.#resolve?.(this.rollData);
    this.close();
  }

  static #onCancel() {
    this.#settled = true;
    this.#resolve?.(undefined);
    this.close();
  }

  _onClose(options) {
    super._onClose(options);
    if (!this.#settled) {
      this.#resolve?.(undefined);
    }
  }
}

/**
 * Role ability roll dialog supporting selectable "varying" skills.
 */
export class CPRRoleRollDialog extends CPRRollDialog {
  async _prepareContext() {
    const skillIsVarying =
      this.item?.system?.skill === "varying" ||
      this.item?.system?.abilities?.find(
        (a) => a.name === this.rollData.roleName,
      )?.skill === "varying";

    // Resolve "varying" to the first sorted skill BEFORE calling super._prepareContext()
    // so initial render computes filteredMods for the actual selected skill.
    if (
      skillIsVarying &&
      this.rollData.skillName === "varying" &&
      Array.isArray(this.rollData.skillList) &&
      this.rollData.skillList.length > 0
    ) {
      const sortedSkills = [...this.rollData.skillList].sort((a, b) =>
        a.name.localeCompare(b.name, game.i18n?.lang),
      );
      const firstSkill = sortedSkills[0];
      this.rollData.skillName = firstSkill.name;
      this.rollData.skillValue = firstSkill.system.level;
      this.rollData.statName = firstSkill.system.stat;
      this.rollData.statValue = this.actor.getStat(firstSkill.system.stat);
      this._applySkillMods(firstSkill.name, null);
    }

    const data = await super._prepareContext();
    if (skillIsVarying) {
      data.isVarying = true;
    }
    return data;
  }

  _beforeFormMerge(fd) {
    if (fd.skillName && fd.skillName !== this.rollData.skillName) {
      const skill = this.rollData.skillList?.find(
        (s) => s.name === fd.skillName,
      );
      if (skill) {
        const previousSkillName = this.rollData.skillName;
        this.rollData.skillValue = skill.system.level;
        this.rollData.statName = skill.system.stat;
        this.rollData.statValue = this.actor.getStat(skill.system.stat);
        this._applySkillMods(skill.name, previousSkillName);
      }
    }
  }

  _applySkillMods(newSkillName, previousSkillName) {
    const allMods = CPRMod.getAllModifiers(this._getActorEffects());
    const newSlug = SystemUtils.slugify(newSkillName ?? "");
    const newSkillMods = CPRMod.getRelevantMods(allMods, [
      newSlug,
      `${newSlug}Hearing`,
      `${newSlug}Sight`,
    ]);

    for (const m of newSkillMods) {
      if (!m.isSituational || m.onByDefault) {
        this.rollData.addMod([m]);
      }
    }

    if (previousSkillName) {
      const prevSlug = SystemUtils.slugify(previousSkillName);
      const previousSkillMods = CPRMod.getRelevantMods(allMods, [
        prevSlug,
        `${prevSlug}Hearing`,
        `${prevSlug}Sight`,
      ]);
      for (const previousMod of previousSkillMods) {
        if (this.rollData.mods.some((cur) => previousMod.id === cur.id)) {
          this.rollData.removeMod(previousMod.id);
        }
      }
    }
  }
}
