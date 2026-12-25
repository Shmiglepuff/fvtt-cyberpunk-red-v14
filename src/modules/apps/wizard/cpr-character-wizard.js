import {
  LIFEPATH,
  ROLE_LIFEPATHS,
  ROLE_SKILL_TEMPLATES,
  SKILL_MAP,
  STAT_KEYS,
  STEPS,
} from "./character-wizard-data.js";
import {
  applyMethodRules,
  buildMarkdown,
  computeDerived,
  createDefaultWizardState,
  defaultSkills,
  getRoleObj,
  pruneIncompatibleCartItems,
  rollDie,
  switchRole,
} from "./character-wizard-engine.js";
import {
  applyWizardToActor,
  resumeWizard,
  previewExistingActor,
} from "./character-wizard-apply.js";
import {
  applySavedClothingPresetToWizardState,
  createDefaultFashionPresetState,
  deleteWizardClothingPreset,
  readSavedWizardClothingPresets,
  saveWizardClothingPreset,
} from "./character-wizard-presets.js";
import { renderWizardShellHtml } from "./character-wizard-views.js";
import LOGGER from "../../utils/cpr-logger.js";

const { ApplicationV2 } = foundry.applications.api;

/**
 * Native Foundry VTT v14 8-step Character Creation Wizard (`ApplicationV2`)
 * for Cyberpunk RED (2045) + 2077 (CEMK). Automatically opens on newly
 * created `character` actors and writes all stats, skills, role, lifepath,
 * gear, armor, and installed cyberware directly into the target `CPRActor`.
 */
export default class CPRCharacterWizard extends ApplicationV2 {
  static DEFAULT_OPTIONS = {
    id: "cpr-character-wizard",
    classes: ["cpr", "cpr-character-wizard"],
    tag: "div",
    position: {
      width: 1160,
      height: 820,
    },
    window: {
      icon: "fa-solid fa-user-astronaut",
      title: "CPR.characterWizard.title",
      resizable: true,
      contentClasses: ["cpr-cw-window-content"],
    },
  };

  /**
   * Open or focus an existing wizard window bound to a given Character Actor.
   *
   * @param {Actor|null} actor
   * @returns {CPRCharacterWizard}
   */
  static open(actor = null, { resume = false } = {}) {
    const appId = actor?.id
      ? `cpr-character-wizard-${actor.id}`
      : "cpr-character-wizard-standalone";
    const existing = foundry.applications.instances?.get?.(appId);
    if (existing) {
      if (existing.rendered) {
        if (existing.minimized && typeof existing.maximize === "function") {
          existing.maximize().then(() => existing.bringToFront());
        } else {
          existing.bringToFront();
        }
        existing._renderPromise = Promise.resolve(existing);
      } else {
        existing._renderPromise = existing.render({ force: true });
      }
      return existing;
    }

    let wizard;
    try {
      wizard = new CPRCharacterWizard({ actor, resume, id: appId });
    } catch (err) {
      LOGGER.error(
        "CPRCharacterWizard: failed to construct wizard window",
        err,
      );
      globalThis.ui?.notifications?.error(
        `Ошибка запуска Мастера создания: ${err?.message || err}`,
      );
      throw err;
    }

    wizard._renderPromise = Promise.resolve(
      wizard.render({ force: true }),
    ).catch((err) => {
      LOGGER.error("CPRCharacterWizard: failed to render wizard window", err);
      globalThis.ui?.notifications?.error(
        `Ошибка открытия Мастера создания: ${err?.message || err}`,
      );
      throw err;
    });
    return wizard;
  }

  constructor(options = {}) {
    const { actor = null, resume = false, ...appOptions } = options;
    super(appOptions);
    this.actor = actor;
    const rawName = this.actor?.name || "";
    const isGenericName =
      !rawName ||
      /^new actor$/i.test(rawName) ||
      /^новый акт[её]р$/i.test(rawName);
    this.wizardState = createDefaultWizardState(isGenericName ? "" : rawName);
    this.previous = null;
    if (
      actor &&
      (resume || actor.getFlag?.(game.system.id, "charWizardDone"))
    ) {
      this.previous = resumeWizard(actor, this.wizardState);
    }
    this._isApplying = false;
    this._boundContent = null;
    this._renderPromise = null;
    this._resetScroll = false;
    this._searchDebounceTimer = null;
  }

  _scheduleSearchRerender(focusId, caret) {
    clearTimeout(this._searchDebounceTimer);
    this._searchDebounceTimer = setTimeout(() => {
      this._rerender({ focusId, caret });
    }, 100);
  }

  /** @override */
  get title() {
    const base =
      game?.i18n?.localize?.("CPR.characterWizard.title") ||
      "Мастер создания персонажа — Киберпанк 2077";
    const who = this.wizardState?.name?.trim() || this.actor?.name;
    return who ? `${base} // ${who}` : base;
  }

  /** @override */
  async _renderHTML() {
    const drv = computeDerived(this.wizardState);
    if (this.previous)
      previewExistingActor(this.actor, this.wizardState, this.previous, drv);
    return renderWizardShellHtml(this.wizardState, drv, {
      hasActor: Boolean(this.actor),
      isApplying: this._isApplying,
      savedClothingPresets: readSavedWizardClothingPresets(),
    });
  }

  /** @override */
  _replaceHTML(result, content) {
    // The compact layout scrolls the body instead of the two columns.
    const positions = [".cpr-cw-body", ".cpr-cw-scroll", ".cpr-cw-aside"].map(
      (selector) => [
        selector,
        this._resetScroll ? 0 : content.querySelector(selector)?.scrollTop || 0,
      ],
    );
    const active = content.ownerDocument.activeElement;
    const focusId =
      content.contains(active) &&
      active.matches('input[type="radio"], #cw-stat-budget')
        ? active.id
        : null;
    const open =
      !this._resetScroll && content.querySelector(".cpr-cw-ability")?.open;
    this._resetScroll = false;
    content.innerHTML = result;
    const ability = content.querySelector(".cpr-cw-ability");
    if (open && ability) ability.open = true;
    for (const [selector, top] of positions) {
      const panel = content.querySelector(selector);
      if (panel && top) panel.scrollTop = top;
    }
    if (focusId)
      content
        .querySelector(`#${CSS.escape(focusId)}`)
        ?.focus({ preventScroll: true });
  }

  /** @override */
  _onRender() {
    if (!this.element) return;
    const content =
      this.element.querySelector(".window-content") || this.element;
    if (this._boundContent === content) return;
    this._boundContent = content;

    content.addEventListener("click", (e) => this._handleClick(e));
    content.addEventListener("change", (e) => this._handleChange(e));
    content.addEventListener("input", (e) => this._handleInput(e));
    content.addEventListener("keydown", (e) => this._handleKeydown(e));
  }

  _rerender({ resetScroll = false, focusId = null, caret = null } = {}) {
    if (resetScroll) this._resetScroll = true;
    this.render({ force: !this.rendered }).then(() => {
      if (focusId && this.element) {
        const el = this.element.querySelector(`#${focusId}`);
        if (el) {
          el.focus();
          if (typeof caret === "number" && el.setSelectionRange) {
            el.setSelectionRange(caret, caret);
          }
        }
      }
    });
  }

  async _applyAndOpenSheet() {
    if (!this.actor || this._isApplying) return;
    this._isApplying = true;
    this._rerender();
    try {
      const summary = await applyWizardToActor(
        this.actor,
        this.wizardState,
        this.previous,
      );
      const presetNote = summary.fashionPresetName
        ? `, пресет «${summary.fashionPresetName}» → Гардероб (Слот ${summary.fashionPresetSlot + 1})`
        : "";
      globalThis.ui?.notifications?.info(
        `Персонаж «${summary.name}» сохранён: ПЗ ${summary.hp}, ЧЛ ${summary.humanity}/${summary.maxHumanity}, наличные ${summary.cashLeft} €$${presetNote}.`,
      );
      const targetActor = this.actor;
      await this.close();
      targetActor.sheet?.render({ force: true });
    } catch (err) {
      LOGGER.error(
        "CPRCharacterWizard: failed applying character to actor",
        err,
      );
      globalThis.ui?.notifications?.error(
        `Ошибка записи персонажа: ${err?.message || err}`,
      );
      this._isApplying = false;
      this._rerender();
    }
  }

  async _handleClick(event) {
    const btn = event.target?.closest?.("[data-action]");
    if (!btn || btn.disabled) return;
    const act = btn.dataset.action;
    if (
      act === "close" ||
      act === "toggleControls" ||
      act === "detach" ||
      act === "attach"
    ) {
      return;
    }
    event.preventDefault();

    if (act === "goto-step") {
      this.wizardState.step = Number(btn.dataset.step);
      this._rerender({ resetScroll: true });
    } else if (act === "prev-step") {
      if (this.wizardState.step > 0) {
        this.wizardState.step -= 1;
        this._rerender({ resetScroll: true });
      }
    } else if (act === "next-step") {
      if (this.wizardState.step < STEPS.length - 1) {
        this.wizardState.step += 1;
        this._rerender({ resetScroll: true });
      } else {
        await this._copyMarkdown();
      }
    } else if (act === "apply-actor") {
      await this._applyAndOpenSheet();
    } else if (act === "skip-to-sheet") {
      const targetActor = this.actor;
      if (targetActor) {
        await targetActor.setFlag(game.system.id, "charWizardDone", true);
      }
      await this.close();
      targetActor?.sheet?.render({ force: true });
    } else if (act === "reset-all") {
      this.wizardState = createDefaultWizardState(this.actor?.name || "");
      this._rerender({ resetScroll: true });
    } else if (act === "copy-md") {
      await this._copyMarkdown();
    } else if (act === "roll-lp") {
      const f = btn.dataset.field;
      const arr = LIFEPATH[f];
      if (arr) {
        this.wizardState.lifepath[f] = arr[rollDie(arr.length) - 1];
        this._rerender();
      }
    } else if (act === "roll-culture") {
      const idx = rollDie(10) - 1;
      this.wizardState.lifepath.cultureIdx = idx;
      this.wizardState.lifepath.nativeLang = LIFEPATH.cultures[idx].langs[0];
      this._rerender();
    } else if (act === "roll-role-lp") {
      for (const q of ROLE_LIFEPATHS[this.wizardState.role] || []) {
        this.wizardState.lifepath.roleAnswers[q.key] =
          q.opts[rollDie(q.opts.length) - 1];
      }
      this._rerender();
    } else if (act === "roll-all-lp") {
      const cIdx = rollDie(10) - 1;
      this.wizardState.lifepath.cultureIdx = cIdx;
      const langs = LIFEPATH.cultures[cIdx].langs;
      this.wizardState.lifepath.nativeLang = langs[rollDie(langs.length) - 1];
      for (const f of [
        "personality",
        "clothing",
        "hairstyle",
        "affectation",
        "valueMost",
        "feelPeople",
        "valuedPerson",
        "valuedPossession",
        "familyBg",
        "environment",
        "crisis",
        "lifeGoal",
      ]) {
        this.wizardState.lifepath[f] =
          LIFEPATH[f][rollDie(LIFEPATH[f].length) - 1];
      }
      for (const q of ROLE_LIFEPATHS[this.wizardState.role] || []) {
        this.wizardState.lifepath.roleAnswers[q.key] =
          q.opts[rollDie(q.opts.length) - 1];
      }
      const nf = Math.max(0, rollDie(10) - 7);
      const ne = Math.max(0, rollDie(10) - 7);
      const nl = Math.max(0, rollDie(10) - 7);
      this.wizardState.lifepath.friends = Array.from(
        { length: nf },
        () => LIFEPATH.friendsRel[rollDie(10) - 1],
      );
      this.wizardState.lifepath.enemies = Array.from({ length: ne }, () => ({
        who: LIFEPATH.enemyWho[rollDie(10) - 1],
        cause: LIFEPATH.enemyCause[rollDie(10) - 1],
        force: LIFEPATH.enemyForce[rollDie(10) - 1],
        revenge: LIFEPATH.enemyRevenge[rollDie(6) - 1],
      }));
      this.wizardState.lifepath.loves = Array.from(
        { length: nl },
        () => LIFEPATH.tragicLove[rollDie(10) - 1],
      );
      this._rerender();
    } else if (act === "roll-conn") {
      const c = btn.dataset.conn;
      const n = Math.max(0, rollDie(10) - 7);
      if (c === "friends") {
        this.wizardState.lifepath.friends = Array.from(
          { length: n },
          () => LIFEPATH.friendsRel[rollDie(10) - 1],
        );
      } else if (c === "loves") {
        this.wizardState.lifepath.loves = Array.from(
          { length: n },
          () => LIFEPATH.tragicLove[rollDie(10) - 1],
        );
      } else if (c === "enemies") {
        this.wizardState.lifepath.enemies = Array.from({ length: n }, () => ({
          who: LIFEPATH.enemyWho[rollDie(10) - 1],
          cause: LIFEPATH.enemyCause[rollDie(10) - 1],
          force: LIFEPATH.enemyForce[rollDie(10) - 1],
          revenge: LIFEPATH.enemyRevenge[rollDie(6) - 1],
        }));
      }
      this._rerender();
    } else if (act === "add-conn") {
      const c = btn.dataset.conn;
      if (c === "friends") {
        this.wizardState.lifepath.friends.push(
          LIFEPATH.friendsRel[rollDie(10) - 1],
        );
      } else if (c === "loves") {
        this.wizardState.lifepath.loves.push(
          LIFEPATH.tragicLove[rollDie(10) - 1],
        );
      } else if (c === "enemies") {
        this.wizardState.lifepath.enemies.push({
          who: LIFEPATH.enemyWho[rollDie(10) - 1],
          cause: LIFEPATH.enemyCause[rollDie(10) - 1],
          force: LIFEPATH.enemyForce[rollDie(10) - 1],
          revenge: LIFEPATH.enemyRevenge[rollDie(6) - 1],
        });
      }
      this._rerender();
    } else if (act === "del-conn") {
      this.wizardState.lifepath[btn.dataset.conn].splice(
        Number(btn.dataset.idx),
        1,
      );
      this._rerender();
    } else if (act === "stat-inc" || act === "stat-dec") {
      const k = btn.dataset.stat;
      const delta = act === "stat-inc" ? 1 : -1;
      this.wizardState.stats[k] = Math.max(
        2,
        Math.min(
          this.wizardState.statCap,
          (this.wizardState.stats[k] ?? 6) + delta,
        ),
      );
      this._rerender();
    } else if (act === "stats-flat") {
      STAT_KEYS.forEach((k, i) => {
        const { statBudget, statCap } = this.wizardState;
        this.wizardState.stats[k] = Math.min(
          statCap,
          Math.max(
            2,
            Math.floor(statBudget / STAT_KEYS.length) +
              Number(i < statBudget % STAT_KEYS.length),
          ),
        );
      });
      this._rerender();
    } else if (act === "stats-rec") {
      this.wizardState.stats = {
        ...getRoleObj(this.wizardState.role).recStats,
      };
      this._rerender();
    } else if (act === "roll-streetrat") {
      this.wizardState.streetratRow = rollDie(10) - 1;
      applyMethodRules(this.wizardState, "streetrat");
      this._rerender();
    } else if (act === "pick-streetrat") {
      this.wizardState.streetratRow = Number(btn.dataset.row);
      applyMethodRules(this.wizardState, "streetrat");
      this._rerender();
    } else if (act === "roll-edgerunner-all") {
      this.wizardState.edgerunnerRolls = STAT_KEYS.map(() => rollDie(10) - 1);
      applyMethodRules(this.wizardState, "edgerunner");
      this._rerender();
    } else if (act === "roll-edgerunner-one") {
      this.wizardState.edgerunnerRolls[Number(btn.dataset.idx)] =
        rollDie(10) - 1;
      applyMethodRules(this.wizardState, "edgerunner");
      this._rerender();
    } else if (act === "skill-cat") {
      this.wizardState.ui.skillCat = btn.dataset.cat;
      this._rerender();
    } else if (act === "skill-inc" || act === "skill-dec") {
      const id = btn.dataset.skill;
      const sk = SKILL_MAP[id];
      const minL = sk.basic || this.wizardState.method === "edgerunner" ? 2 : 0;
      const delta = act === "skill-inc" ? 1 : -1;
      this.wizardState.skills[id] = Math.max(
        minL,
        Math.min(
          this.wizardState.skillCap,
          (this.wizardState.skills[id] || 0) + delta,
        ),
      );
      this._rerender();
    } else if (act === "skills-template") {
      this.wizardState.skills = {
        ...ROLE_SKILL_TEMPLATES[this.wizardState.role],
      };
      this._rerender();
    } else if (act === "skills-reset") {
      if (this.wizardState.method === "edgerunner") {
        const next = {};
        for (const id of Object.keys(
          ROLE_SKILL_TEMPLATES[this.wizardState.role],
        )) {
          next[id] = 2;
        }
        this.wizardState.skills = next;
      } else {
        this.wizardState.skills = defaultSkills();
      }
      this._rerender();
    } else if (act === "gear-tab") {
      this.wizardState.ui.gearTab = btn.dataset.tab;
      this._rerender();
    } else if (act === "chrome-tab") {
      this.wizardState.ui.chromeTab = btn.dataset.tab;
      this._rerender();
    } else if (act === "cart-inc" || act === "cart-dec") {
      const ck = btn.dataset.cart;
      const id = btn.dataset.id;
      const delta = act === "cart-inc" ? 1 : -1;
      const next = Math.max(0, (this.wizardState[ck][id] || 0) + delta);
      if (next === 0) delete this.wizardState[ck][id];
      else this.wizardState[ck][id] = next;
      if (ck === "cartFashion" && this.wizardState.fashionPreset) {
        this.wizardState.fashionPreset.savedPresetId = "";
      }
      this._rerender();
    } else if (act === "save-fashion-preset") {
      await this._saveCurrentFashionPreset();
    } else if (act === "load-fashion-preset") {
      const presetId = btn.dataset.presetId;
      const found = readSavedWizardClothingPresets().find(
        (p) => p.id === presetId,
      );
      if (
        found &&
        applySavedClothingPresetToWizardState(this.wizardState, found)
      ) {
        globalThis.ui?.notifications?.info(
          `Загружен пресет одежды «${found.name}»`,
        );
        this._rerender();
      }
    } else if (act === "delete-fashion-preset") {
      const presetId = btn.dataset.presetId;
      await deleteWizardClothingPreset(presetId, this.wizardState);
      globalThis.ui?.notifications?.info("Пресет одежды удалён");
      this._rerender();
    } else if (act === "fashion-gender") {
      const fp =
        this.wizardState.fashionPreset ||
        (this.wizardState.fashionPreset = createDefaultFashionPresetState());
      fp.bodyGender = btn.dataset.gender === "male" ? "male" : "female";
      fp.savedPresetId = "";
      this._rerender();
    } else if (act === "tech-inc" || act === "tech-dec") {
      const k = btn.dataset.k;
      const tm = this.wizardState.roleOptions.techMaker;
      const sum = tm.field + tm.upgrade + tm.fabrication + tm.invention;
      if (
        act === "tech-inc" &&
        sum < this.wizardState.roleRank * 2 &&
        tm[k] < this.wizardState.roleRank
      )
        tm[k] += 1;
      if (act === "tech-dec" && tm[k] > 0) tm[k] -= 1;
      this._rerender();
    } else if (act === "med-inc" || act === "med-dec") {
      const k = btn.dataset.k;
      const mp = this.wizardState.roleOptions.medtechPts;
      const sum = mp.surgery + mp.pharma + mp.cryo;
      if (act === "med-inc" && sum < this.wizardState.roleRank) mp[k] += 1;
      if (act === "med-dec" && mp[k] > 0) {
        mp[k] -= 1;
        if (
          k === "pharma" &&
          this.wizardState.roleOptions.medtechRecipes.length > mp.pharma
        ) {
          this.wizardState.roleOptions.medtechRecipes =
            this.wizardState.roleOptions.medtechRecipes.slice(0, mp.pharma);
        }
      }
      this._rerender();
    }
  }

  _handleChange(event) {
    const t = event.target;
    if (!t) return;
    if (t.dataset?.statEntry || t.dataset?.skillEntry) {
      const target = t.dataset.statEntry
        ? this.wizardState.stats
        : this.wizardState.skills;
      const key = t.dataset.statEntry || t.dataset.skillEntry;
      if (!Object.hasOwn(target, key) && !SKILL_MAP[key]) return;
      if (Number.isSafeInteger(t.valueAsNumber) && t.checkValidity())
        target[key] = t.valueAsNumber;
      else t.value = String(target[key] ?? 0);
      this._rerender();
    } else if (
      t.dataset?.budget &&
      [
        "roleRank",
        "statBudget",
        "skillBudget",
        "cashBudget",
        "kitBudget",
        "fashionBudget",
        "soulBudget",
        "statCap",
        "skillCap",
        "startIP",
        "startRep",
      ].includes(t.dataset.budget)
    ) {
      if (
        !Number.isSafeInteger(t.valueAsNumber) ||
        t.valueAsNumber < Number(t.min)
      ) {
        t.value = String(this.wizardState[t.dataset.budget]);
        globalThis.ui?.notifications?.warn(
          game.i18n.localize("CPR.manual.invalid"),
        );
        return;
      }
      this.wizardState[t.dataset.budget] = t.valueAsNumber;
      this._rerender();
    } else if (t.name === "cw_era") {
      this.wizardState.era2077 = t.value === "2077";
      pruneIncompatibleCartItems(this.wizardState);
      this._rerender();
    } else if (t.name === "cw_method") {
      applyMethodRules(this.wizardState, t.value);
      this._rerender();
    } else if (t.name === "cw_role") {
      switchRole(this.wizardState, t.value);
      this._rerender();
    } else if (t.id === "cw-stat-budget") {
      this.wizardState.statBudget = Number(t.value);
      this._rerender();
    } else if (t.id === "cw-lp-culture") {
      this.wizardState.lifepath.cultureIdx = Number(t.value);
      this.wizardState.lifepath.nativeLang =
        LIFEPATH.cultures[this.wizardState.lifepath.cultureIdx].langs[0];
      this._rerender();
    } else if (t.dataset?.lpField) {
      this.wizardState.lifepath[t.dataset.lpField] = t.value;
    } else if (t.dataset?.rlpKey) {
      this.wizardState.lifepath.roleAnswers[t.dataset.rlpKey] = t.value;
    } else if (t.id === "cw-neuroport-2077") {
      this.wizardState.useNeuroport2077 = t.checked;
      pruneIncompatibleCartItems(this.wizardState);
      this._rerender();
    } else if (t.id === "cw-sell-soul") {
      this.wizardState.sellSoul = t.checked;
      this._rerender();
    } else if (t.id === "cw-soul-patron") {
      this.wizardState.soulPatron = t.value;
    } else if (t.id === "cw-housing") {
      this.wizardState.housing = t.value;
      this._rerender();
    } else if (t.id === "cw-lifestyle") {
      this.wizardState.lifestyle = t.value;
      this._rerender();
    } else if (t.dataset?.medRecipe) {
      const rc = t.dataset.medRecipe;
      const maxR = this.wizardState.roleOptions.medtechPts.pharma;
      const arr = this.wizardState.roleOptions.medtechRecipes;
      if (t.checked) {
        if (arr.length < maxR && !arr.includes(rc)) arr.push(rc);
        else t.checked = false;
      } else {
        this.wizardState.roleOptions.medtechRecipes = arr.filter(
          (x) => x !== rc,
        );
      }
      this._rerender();
    } else if (t.id === "cw-exec-role") {
      this.wizardState.roleOptions.execMemberRole = t.value;
    } else if (t.id === "cw-fashion-save-wardrobe") {
      const fp =
        this.wizardState.fashionPreset ||
        (this.wizardState.fashionPreset = createDefaultFashionPresetState());
      fp.saveToWardrobe = Boolean(t.checked);
      this._rerender();
    } else if (t.id === "cw-fashion-preset-slot") {
      const fp =
        this.wizardState.fashionPreset ||
        (this.wizardState.fashionPreset = createDefaultFashionPresetState());
      fp.wardrobeSlotIdx = Math.max(0, Math.min(5, Number(t.value) || 0));
      this._rerender();
    } else if (t.id === "cw-fashion-palette") {
      const fp =
        this.wizardState.fashionPreset ||
        (this.wizardState.fashionPreset = createDefaultFashionPresetState());
      fp.paletteId = t.value || "";
      fp.savedPresetId = "";
      this._rerender();
    } else if (t.dataset?.nomadIdx !== undefined) {
      this.wizardState.roleOptions.nomadPicks[Number(t.dataset.nomadIdx)] =
        t.value;
    }
  }

  _handleInput(event) {
    const t = event.target;
    if (!t) return;
    if (t.id === "cw-name") {
      this.wizardState.name = t.value;
      const plate = this.element?.querySelector(".cpr-cw-nameplate span");
      if (plate) plate.textContent = t.value.trim() || "V";
      if (this.window?.title) this.window.title.innerText = this.title;
    } else if (t.id === "cw-notes") {
      this.wizardState.notes = t.value;
    } else if (t.id === "cw-lp-native-lang") {
      this.wizardState.lifepath.nativeLang = t.value;
    } else if (t.dataset?.skillSpec) {
      this.wizardState.skillSpecs[t.dataset.skillSpec] = t.value;
    } else if (t.id === "cw-exec-name") {
      this.wizardState.roleOptions.execMemberName = t.value;
    } else if (t.id === "cw-skill-search") {
      this.wizardState.ui.skillSearch = t.value;
      this._scheduleSearchRerender("cw-skill-search", t.selectionStart);
    } else if (t.id === "cw-gear-search") {
      this.wizardState.ui.gearSearch = t.value;
      this._scheduleSearchRerender("cw-gear-search", t.selectionStart);
    } else if (t.id === "cw-chrome-search") {
      this.wizardState.ui.chromeSearch = t.value;
      this._scheduleSearchRerender("cw-chrome-search", t.selectionStart);
    } else if (t.id === "cw-fashion-preset-name") {
      const fp =
        this.wizardState.fashionPreset ||
        (this.wizardState.fashionPreset = createDefaultFashionPresetState());
      fp.name = t.value;
    }
  }

  async _handleKeydown(event) {
    const t = event.target;
    if (!t || t.id !== "cw-fashion-preset-name") return;
    if (event.key === "Enter") {
      event.preventDefault();
      // IME-safe Enter submit guard (including Safari keyCode 229 fallback)
      if (event.isComposing || event.keyCode === 229) return;
      await this._saveCurrentFashionPreset();
    }
  }

  async _saveCurrentFashionPreset() {
    const { preset } = await saveWizardClothingPreset(this.wizardState);
    if (!preset) {
      globalThis.ui?.notifications?.warn(
        "Сначала выберите одежду в разделе «Одежда и Стиль».",
      );
      return;
    }
    globalThis.ui?.notifications?.info(
      `Пресет одежды «${preset.name}» сохранён (Слот ${preset.wardrobeSlotIdx + 1} Гардероба 2077).`,
    );
    this._rerender();
  }

  async _copyMarkdown() {
    const md = buildMarkdown(
      this.wizardState,
      computeDerived(this.wizardState),
    );
    try {
      await navigator.clipboard.writeText(md);
      globalThis.ui?.notifications?.info(
        "Лист персонажа в Markdown скопирован в буфер обмена!",
      );
    } catch {
      globalThis.ui?.notifications?.warn(
        "Не удалось скопировать в буфер обмена (ограничение браузера).",
      );
    }
  }
}
