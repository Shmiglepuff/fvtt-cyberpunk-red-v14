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
  rollDie,
  switchRole,
} from "./character-wizard-engine.js";
import { applyWizardToActor } from "./character-wizard-apply.js";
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
  static open(actor = null) {
    const appId = actor?.id
      ? `cpr-character-wizard-${actor.id}`
      : "cpr-character-wizard-standalone";
    const existing = foundry.applications.instances.get(appId);
    if (existing) {
      existing.bringToFront();
      return existing;
    }
    const wizard = new CPRCharacterWizard({ actor, id: appId });
    wizard.render({ force: true });
    return wizard;
  }

  constructor(options = {}) {
    super(options);
    this.actor = options.actor ?? null;
    const rawName = this.actor?.name || "";
    const isGenericName =
      !rawName ||
      /^new actor$/i.test(rawName) ||
      /^новый акт[её]р$/i.test(rawName);
    this.state = createDefaultWizardState(isGenericName ? "" : rawName);
    this._isApplying = false;
    this._listenersBound = false;
    this._savedScrollTop = 0;
  }

  /** @override */
  get title() {
    const base =
      game?.i18n?.localize?.("CPR.characterWizard.title") ||
      "Мастер создания персонажа — Cyberpunk RED 2077";
    const who = this.state?.name?.trim() || this.actor?.name;
    return who ? `${base} // ${who}` : base;
  }

  /** @override */
  async _renderHTML() {
    const drv = computeDerived(this.state);
    return renderWizardShellHtml(this.state, drv, {
      hasActor: Boolean(this.actor),
      isApplying: this._isApplying,
    });
  }

  /** @override */
  _replaceHTML(result, content) {
    const prevScroll = content.querySelector(".cpr-cw-scroll");
    if (prevScroll) this._savedScrollTop = prevScroll.scrollTop;

    content.innerHTML = result;

    const nextScroll = content.querySelector(".cpr-cw-scroll");
    if (nextScroll && this._savedScrollTop > 0) {
      nextScroll.scrollTop = this._savedScrollTop;
    }
  }

  /** @override */
  _onRender() {
    if (this._listenersBound || !this.element) return;
    this._listenersBound = true;

    this.element.addEventListener("click", (e) => this._handleClick(e));
    this.element.addEventListener("change", (e) => this._handleChange(e));
    this.element.addEventListener("input", (e) => this._handleInput(e));
  }

  _rerender({ resetScroll = false, focusId = null, caret = null } = {}) {
    if (resetScroll) this._savedScrollTop = 0;
    this.render({ force: true }).then(() => {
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
      const summary = await applyWizardToActor(this.actor, this.state);
      globalThis.ui?.notifications?.info(
        `Персонаж «${summary.name}» создан: ПЗ ${summary.hp}, ЧЛ ${summary.humanity}/${summary.maxHumanity}, наличные ${summary.cashLeft} eb.`,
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
    if (!btn) return;
    const act = btn.dataset.action;

    if (act === "goto-step") {
      this.state.step = Number(btn.dataset.step);
      this._rerender({ resetScroll: true });
    } else if (act === "prev-step") {
      if (this.state.step > 0) {
        this.state.step -= 1;
        this._rerender({ resetScroll: true });
      }
    } else if (act === "next-step") {
      if (this.state.step < STEPS.length - 1) {
        this.state.step += 1;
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
      this.state = createDefaultWizardState(this.actor?.name || "");
      this._rerender({ resetScroll: true });
    } else if (act === "copy-md") {
      await this._copyMarkdown();
    } else if (act === "roll-lp") {
      const f = btn.dataset.field;
      const arr = LIFEPATH[f];
      if (arr) {
        this.state.lifepath[f] = arr[rollDie(arr.length) - 1];
        this._rerender();
      }
    } else if (act === "roll-culture") {
      const idx = rollDie(10) - 1;
      this.state.lifepath.cultureIdx = idx;
      this.state.lifepath.nativeLang = LIFEPATH.cultures[idx].langs[0];
      this._rerender();
    } else if (act === "roll-role-lp") {
      for (const q of ROLE_LIFEPATHS[this.state.role] || []) {
        this.state.lifepath.roleAnswers[q.key] =
          q.opts[rollDie(q.opts.length) - 1];
      }
      this._rerender();
    } else if (act === "roll-all-lp") {
      const cIdx = rollDie(10) - 1;
      this.state.lifepath.cultureIdx = cIdx;
      const langs = LIFEPATH.cultures[cIdx].langs;
      this.state.lifepath.nativeLang = langs[rollDie(langs.length) - 1];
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
        this.state.lifepath[f] = LIFEPATH[f][rollDie(LIFEPATH[f].length) - 1];
      }
      for (const q of ROLE_LIFEPATHS[this.state.role] || []) {
        this.state.lifepath.roleAnswers[q.key] =
          q.opts[rollDie(q.opts.length) - 1];
      }
      const nf = Math.max(0, rollDie(10) - 7);
      const ne = Math.max(0, rollDie(10) - 7);
      const nl = Math.max(0, rollDie(10) - 7);
      this.state.lifepath.friends = Array.from(
        { length: nf },
        () => LIFEPATH.friendsRel[rollDie(10) - 1],
      );
      this.state.lifepath.enemies = Array.from({ length: ne }, () => ({
        who: LIFEPATH.enemyWho[rollDie(10) - 1],
        cause: LIFEPATH.enemyCause[rollDie(10) - 1],
        force: LIFEPATH.enemyForce[rollDie(10) - 1],
        revenge: LIFEPATH.enemyRevenge[rollDie(6) - 1],
      }));
      this.state.lifepath.loves = Array.from(
        { length: nl },
        () => LIFEPATH.tragicLove[rollDie(10) - 1],
      );
      this._rerender();
    } else if (act === "roll-conn") {
      const c = btn.dataset.conn;
      const n = Math.max(0, rollDie(10) - 7);
      if (c === "friends") {
        this.state.lifepath.friends = Array.from(
          { length: n },
          () => LIFEPATH.friendsRel[rollDie(10) - 1],
        );
      } else if (c === "loves") {
        this.state.lifepath.loves = Array.from(
          { length: n },
          () => LIFEPATH.tragicLove[rollDie(10) - 1],
        );
      } else if (c === "enemies") {
        this.state.lifepath.enemies = Array.from({ length: n }, () => ({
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
        this.state.lifepath.friends.push(LIFEPATH.friendsRel[rollDie(10) - 1]);
      } else if (c === "loves") {
        this.state.lifepath.loves.push(LIFEPATH.tragicLove[rollDie(10) - 1]);
      } else if (c === "enemies") {
        this.state.lifepath.enemies.push({
          who: LIFEPATH.enemyWho[rollDie(10) - 1],
          cause: LIFEPATH.enemyCause[rollDie(10) - 1],
          force: LIFEPATH.enemyForce[rollDie(10) - 1],
          revenge: LIFEPATH.enemyRevenge[rollDie(6) - 1],
        });
      }
      this._rerender();
    } else if (act === "del-conn") {
      this.state.lifepath[btn.dataset.conn].splice(Number(btn.dataset.idx), 1);
      this._rerender();
    } else if (act === "stat-inc" || act === "stat-dec") {
      const k = btn.dataset.stat;
      const delta = act === "stat-inc" ? 1 : -1;
      this.state.stats[k] = Math.max(
        2,
        Math.min(8, (this.state.stats[k] || 6) + delta),
      );
      this._rerender();
    } else if (act === "stats-flat") {
      STAT_KEYS.forEach((k, i) => {
        this.state.stats[k] = i < 2 ? 7 : 6;
      });
      this._rerender();
    } else if (act === "stats-rec") {
      this.state.stats = { ...getRoleObj(this.state.role).recStats };
      this._rerender();
    } else if (act === "roll-streetrat") {
      this.state.streetratRow = rollDie(10) - 1;
      applyMethodRules(this.state, "streetrat");
      this._rerender();
    } else if (act === "pick-streetrat") {
      this.state.streetratRow = Number(btn.dataset.row);
      applyMethodRules(this.state, "streetrat");
      this._rerender();
    } else if (act === "roll-edgerunner-all") {
      this.state.edgerunnerRolls = STAT_KEYS.map(() => rollDie(10) - 1);
      applyMethodRules(this.state, "edgerunner");
      this._rerender();
    } else if (act === "roll-edgerunner-one") {
      this.state.edgerunnerRolls[Number(btn.dataset.idx)] = rollDie(10) - 1;
      applyMethodRules(this.state, "edgerunner");
      this._rerender();
    } else if (act === "skill-cat") {
      this.state.ui.skillCat = btn.dataset.cat;
      this._rerender();
    } else if (act === "skill-inc" || act === "skill-dec") {
      const id = btn.dataset.skill;
      const sk = SKILL_MAP[id];
      const minL = sk.basic || this.state.method === "edgerunner" ? 2 : 0;
      const delta = act === "skill-inc" ? 1 : -1;
      this.state.skills[id] = Math.max(
        minL,
        Math.min(6, (this.state.skills[id] || 0) + delta),
      );
      this._rerender();
    } else if (act === "skills-template") {
      this.state.skills = { ...ROLE_SKILL_TEMPLATES[this.state.role] };
      this._rerender();
    } else if (act === "skills-reset") {
      if (this.state.method === "edgerunner") {
        const next = {};
        for (const id of Object.keys(ROLE_SKILL_TEMPLATES[this.state.role])) {
          next[id] = 2;
        }
        this.state.skills = next;
      } else {
        this.state.skills = defaultSkills();
      }
      this._rerender();
    } else if (act === "gear-tab") {
      this.state.ui.gearTab = btn.dataset.tab;
      this._rerender();
    } else if (act === "chrome-tab") {
      this.state.ui.chromeTab = btn.dataset.tab;
      this._rerender();
    } else if (act === "cart-inc" || act === "cart-dec") {
      const ck = btn.dataset.cart;
      const id = btn.dataset.id;
      const delta = act === "cart-inc" ? 1 : -1;
      const next = Math.max(0, (this.state[ck][id] || 0) + delta);
      if (next === 0) delete this.state[ck][id];
      else this.state[ck][id] = next;
      this._rerender();
    } else if (act === "tech-inc" || act === "tech-dec") {
      const k = btn.dataset.k;
      const tm = this.state.roleOptions.techMaker;
      const sum = tm.field + tm.upgrade + tm.fabrication + tm.invention;
      if (act === "tech-inc" && sum < 8 && tm[k] < 4) tm[k] += 1;
      if (act === "tech-dec" && tm[k] > 0) tm[k] -= 1;
      this._rerender();
    } else if (act === "med-inc" || act === "med-dec") {
      const k = btn.dataset.k;
      const mp = this.state.roleOptions.medtechPts;
      const sum = mp.surgery + mp.pharma + mp.cryo;
      if (act === "med-inc" && sum < 4) mp[k] += 1;
      if (act === "med-dec" && mp[k] > 0) {
        mp[k] -= 1;
        if (
          k === "pharma" &&
          this.state.roleOptions.medtechRecipes.length > mp.pharma
        ) {
          this.state.roleOptions.medtechRecipes =
            this.state.roleOptions.medtechRecipes.slice(0, mp.pharma);
        }
      }
      this._rerender();
    }
  }

  _handleChange(event) {
    const t = event.target;
    if (!t) return;
    if (t.id === "cw-era-2077") {
      this.state.era2077 = t.checked;
      this._rerender();
    } else if (t.name === "cw_method") {
      applyMethodRules(this.state, t.value);
      this._rerender();
    } else if (t.name === "cw_role") {
      switchRole(this.state, t.value);
      this._rerender();
    } else if (t.id === "cw-stat-budget") {
      this.state.statBudget = Number(t.value);
      this._rerender();
    } else if (t.id === "cw-lp-culture") {
      this.state.lifepath.cultureIdx = Number(t.value);
      this.state.lifepath.nativeLang =
        LIFEPATH.cultures[this.state.lifepath.cultureIdx].langs[0];
      this._rerender();
    } else if (t.dataset?.lpField) {
      this.state.lifepath[t.dataset.lpField] = t.value;
    } else if (t.dataset?.rlpKey) {
      this.state.lifepath.roleAnswers[t.dataset.rlpKey] = t.value;
    } else if (t.id === "cw-neuroport-2077") {
      this.state.useNeuroport2077 = t.checked;
      this._rerender();
    } else if (t.id === "cw-sell-soul") {
      this.state.sellSoul = t.checked;
      this._rerender();
    } else if (t.id === "cw-soul-patron") {
      this.state.soulPatron = t.value;
    } else if (t.id === "cw-housing") {
      this.state.housing = t.value;
      this._rerender();
    } else if (t.id === "cw-lifestyle") {
      this.state.lifestyle = t.value;
      this._rerender();
    } else if (t.dataset?.medRecipe) {
      const rc = t.dataset.medRecipe;
      const maxR = this.state.roleOptions.medtechPts.pharma;
      const arr = this.state.roleOptions.medtechRecipes;
      if (t.checked) {
        if (arr.length < maxR && !arr.includes(rc)) arr.push(rc);
        else t.checked = false;
      } else {
        this.state.roleOptions.medtechRecipes = arr.filter((x) => x !== rc);
      }
      this._rerender();
    } else if (t.id === "cw-exec-role") {
      this.state.roleOptions.execMemberRole = t.value;
    } else if (t.dataset?.nomadIdx !== undefined) {
      this.state.roleOptions.nomadPicks[Number(t.dataset.nomadIdx)] = t.value;
    }
  }

  _handleInput(event) {
    const t = event.target;
    if (!t) return;
    if (t.id === "cw-name") {
      this.state.name = t.value;
      const plate = this.element?.querySelector(".cpr-cw-nameplate span");
      if (plate) plate.textContent = `${t.value.trim() || "V"} // MERC`;
    } else if (t.id === "cw-notes") {
      this.state.notes = t.value;
    } else if (t.id === "cw-lp-native-lang") {
      this.state.lifepath.nativeLang = t.value;
    } else if (t.dataset?.skillSpec) {
      this.state.skillSpecs[t.dataset.skillSpec] = t.value;
    } else if (t.id === "cw-exec-name") {
      this.state.roleOptions.execMemberName = t.value;
    } else if (t.id === "cw-skill-search") {
      this.state.ui.skillSearch = t.value;
      this._rerender({ focusId: "cw-skill-search", caret: t.selectionStart });
    } else if (t.id === "cw-gear-search") {
      this.state.ui.gearSearch = t.value;
      this._rerender({ focusId: "cw-gear-search", caret: t.selectionStart });
    } else if (t.id === "cw-chrome-search") {
      this.state.ui.chromeSearch = t.value;
      this._rerender({ focusId: "cw-chrome-search", caret: t.selectionStart });
    }
  }

  async _copyMarkdown() {
    const md = buildMarkdown(this.state, computeDerived(this.state));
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
