import CPRMod from "./rolls/cpr-modifiers.js";
import CPR from "./system/config.js";
import LOGGER from "./utils/cpr-logger.js";
import SystemUtils from "./utils/cpr-systemUtils.js";

const { ActiveEffectConfig } = foundry.applications.sheets;
const { FormDataExtended } = foundry.applications.ux;

/**
 * Extend Foundry's ApplicationV2 ActiveEffectConfig to give CPR a friendlier
 * "Changes" tab: user-readable, category-aware modifier keys plus situational /
 * on-by-default toggles.
 *
 * @extends {ActiveEffectConfig}
 */
export default class CPRActiveEffectSheet extends ActiveEffectConfig {
  /** @inheritDoc */
  static DEFAULT_OPTIONS = {
    classes: ["cpr", "active-effect-sheet"],
    position: {
      width: 675,
      height: "auto",
    },
    window: {
      resizable: true,
    },
    actions: {
      addMod: CPRActiveEffectSheet.#onAddMod,
      deleteMod: CPRActiveEffectSheet.#onDeleteMod,
    },
  };

  /** @inheritDoc */
  static PARTS = {
    ...ActiveEffectConfig.PARTS,
    changes: {
      template: `systems/${CPR.systemId}/templates/effects/cpr-active-effect-changes.hbs`,
      scrollable: ["ol[data-changes]"],
    },
  };

  /** @override */
  // eslint-disable-next-line class-methods-use-this
  _onChangeForm() {}

  /** @override */
  _processChangeSubmission(change) {
    super._processChangeSubmission(change);
    if (typeof change.value !== "string") change.value = String(change.value);
  }

  /** @override */
  async _preparePartContext(partId, context) {
    const partContext = await super._preparePartContext(partId, context);
    if (partId !== "changes") return partContext;

    const modList = CPRMod.getAllModifiers([this.document], true);

    // Lazily compute option configs at most once per render instead of per row.
    let skillOptionConfigs = null;
    let otherOptionConfigs = null;

    modList.forEach((change, i) => {
      const name = `system.changes.${i}.key`;
      const selectClasses = ["key-key", "force-submit"];
      const value = change.key;
      switch (change.category) {
        case "skill": {
          if (!skillOptionConfigs) {
            skillOptionConfigs = CPRActiveEffectSheet.getSkillOptionConfigs(
              this.document,
            );
          }
          const select = foundry.applications.fields.createSelectInput({
            name,
            options: skillOptionConfigs,
            value,
          });
          select.classList.add(...selectClasses);
          change.keyInput = new Handlebars.SafeString(select.outerHTML);
          break;
        }
        case "custom": {
          const textInput = foundry.applications.fields.createTextInput({
            name,
            value,
          });
          textInput.classList.add("key-input", "force-submit");
          change.keyInput = new Handlebars.SafeString(textInput.outerHTML);
          break;
        }
        default: {
          if (!otherOptionConfigs) {
            otherOptionConfigs = CPRActiveEffectSheet.getOtherOptionConfigs(
              this.document,
            );
          }
          const select = foundry.applications.fields.createSelectInput({
            name,
            options: otherOptionConfigs[change.category] ?? [],
            value,
          });
          select.classList.add(...selectClasses);
          change.keyInput = new Handlebars.SafeString(select.outerHTML);
          break;
        }
      }
    });

    partContext.modList = modList;
    return partContext;
  }

  /**
   * Bind listeners per rendered part so partial ApplicationV2 re-renders never
   * stack duplicate listeners on surviving parts.
   *
   * @override
   */
  _attachPartListeners(partId, htmlElement, options) {
    super._attachPartListeners(partId, htmlElement, options);
    if (!this.isEditable) return;

    htmlElement.querySelectorAll('input[type="text"]').forEach((input) => {
      input.addEventListener("focusin", () => input.select());
    });

    if (partId !== "changes") return;

    htmlElement.querySelectorAll(".force-submit").forEach((el) => {
      el.addEventListener("change", () => this.submit());
    });

    htmlElement
      .querySelectorAll(".effect-key-category")
      .forEach((el) =>
        el.addEventListener("change", (event) =>
          this.#changeModKeyCategory(event),
        ),
      );

    htmlElement
      .querySelectorAll(".toggle-situational")
      .forEach((el) =>
        el.addEventListener("change", (event) =>
          this.#toggleSituational(event),
        ),
      );

    htmlElement
      .querySelectorAll(".toggle-on-by-default")
      .forEach((el) =>
        el.addEventListener("change", (event) =>
          this.#toggleOnByDefault(event),
        ),
      );
  }

  /**
   * Persist key category change (and clear situational flags for stat mods)
   * in a single batched submit roundtrip.
   *
   * @private
   */
  async #changeModKeyCategory(event) {
    const modnum = event.currentTarget.dataset.index;
    const keyCategory = event.target.value;
    const updateData = {
      [`flags.${game.system.id}.changes.cats.${modnum}`]: keyCategory,
    };

    if (keyCategory === "stat") {
      updateData[
        `flags.${game.system.id}.changes.situational.${modnum}.isSituational`
      ] = false;
      updateData[
        `flags.${game.system.id}.changes.situational.${modnum}.onByDefault`
      ] = false;
    }

    await this.submit({ updateData });
  }

  /**
   * Toggle whether a change is situational in a single batched submit.
   *
   * @private
   */
  async #toggleSituational(event) {
    const modnum = event.target.dataset.index;
    await this.submit({
      updateData: {
        [`flags.${game.system.id}.changes.situational.${modnum}.isSituational`]:
          event.target.checked,
      },
    });
  }

  /**
   * Toggle whether a situational change is on by default in a single batched submit.
   *
   * @private
   */
  async #toggleOnByDefault(event) {
    const modnum = event.target.dataset.index;
    await this.submit({
      updateData: {
        [`flags.${game.system.id}.changes.situational.${modnum}.onByDefault`]:
          event.target.checked,
      },
    });
  }

  /** @private */
  static async #onAddMod() {
    const submitData = this._processFormData(
      null,
      this.form,
      new FormDataExtended(this.form),
    );
    const changes = Object.values(submitData.system?.changes ?? {});
    const idx = changes.length;
    const change =
      this.document.system.schema.fields.changes.element.getInitialValue();
    change.value = "0";
    changes.push(change);
    LOGGER.debug(`adding change defaults for system.changes.${idx}`);
    await this.submit({
      updateData: {
        system: { changes },
        [`flags.${game.system.id}.changes.cats.${idx}`]: "skill",
        [`flags.${game.system.id}.changes.situational.${idx}`]: {
          isSituational: false,
          onByDefault: false,
        },
      },
    });
  }

  /** @private */
  static async #onDeleteMod(event, target) {
    const modnum = parseInt(target.dataset.index, 10);
    const submitData = this._processFormData(
      null,
      this.form,
      new FormDataExtended(this.form),
    );
    const changes = Object.values(submitData.system?.changes ?? {});
    if (Number.isInteger(modnum) && modnum >= 0 && modnum < changes.length) {
      changes.splice(modnum, 1);
    }

    const changeFlags =
      foundry.utils.getProperty(
        this.document,
        `flags.${game.system.id}.changes`,
      ) ?? {};
    const newFlags = { cats: {}, situational: {} };
    const flagArrayCats = Object.entries(changeFlags.cats ?? {}).sort(
      (a, b) => Number(a[0]) - Number(b[0]),
    );
    const flagArraySituational = Object.entries(
      changeFlags.situational ?? {},
    ).sort((a, b) => Number(a[0]) - Number(b[0]));

    flagArrayCats.forEach(([rawIdx, category]) => {
      const index = Number(rawIdx);
      if (index < modnum) {
        newFlags.cats[String(index)] = category;
      } else if (index > modnum) {
        newFlags.cats[String(index - 1)] = category;
      }
    });

    flagArraySituational.forEach(([rawIdx, situationalSettings]) => {
      const index = Number(rawIdx);
      if (index < modnum) {
        newFlags.situational[String(index)] = situationalSettings;
      } else if (index > modnum) {
        newFlags.situational[String(index - 1)] = situationalSettings;
      }
    });

    await this.submit({
      updateData: {
        system: { changes },
        [`flags.${game.system.id}.==changes`]: newFlags,
      },
    });
  }

  /**
   * Generate a mapping of skill names and bonus object references for the AE sheet.
   *
   * @param {ActiveEffect} effect
   * @returns {Array<object>}
   */
  static getSkillOptionConfigs(effect) {
    const skillMap = { ...CPR.activeEffectKeys.skill };
    const skillList = [...game.items.filter((i) => i.type === "skill")];
    const parent = effect.parent;
    if (parent?.documentName === "Item" && parent.isOwned && parent.parent) {
      skillList.push(
        ...parent.parent.items.filter((i) => i.type === "skill"),
      );
    } else if (parent?.documentName === "Actor") {
      skillList.push(...parent.items.filter((i) => i.type === "skill"));
    }

    for (const skill of skillList) {
      skillMap[`bonuses.${SystemUtils.slugify(skill.name)}`] = skill.name;
    }

    const changes = effect.system?.changes ?? effect.changes ?? [];
    const usedKeys = new Set(changes.map((c) => c.key));

    const skillOptionConfigs = Object.entries(skillMap).map(([key, value]) => ({
      value: key,
      label: SystemUtils.Localize(value),
      disabled: usedKeys.has(key),
    }));

    return skillOptionConfigs.sort((a, b) => a.label.localeCompare(b.label));
  }

  /**
   * Generate configuration options for all key categories except "skill".
   *
   * @param {ActiveEffect} effect
   * @returns {object}
   */
  static getOtherOptionConfigs(effect) {
    const configs = {};
    const changes = effect.system?.changes ?? effect.changes ?? [];
    const usedKeys = new Set(changes.map((c) => c.key));

    Object.entries(CPR.activeEffectKeys).forEach(([categoryKey, data]) => {
      configs[categoryKey] = Object.entries(data).map(([effectKey, value]) => ({
        value: effectKey,
        label: SystemUtils.Localize(value),
        disabled: usedKeys.has(effectKey),
      }));
    });

    return configs;
  }
}
