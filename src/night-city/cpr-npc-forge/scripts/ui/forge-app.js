import { feature, citySettings } from "../../../../modules/night-city/registry.js";
/**
 * Night City NPC Forge & Pregen Registry — Main GM Studio App (`cpr-npc-forge`).
 */

import { ASSET_VERSION, MODULE_ID, SETTINGS_KEYS } from "../data/corebook-rules.js";
import { ALL_PREGENS, buildScaledEncounter, ENCOUNTER_PRESETS, PREGEN_MAP } from "../data/encounters.js";
import {
  placeActorsOnActiveScene,
  spawnNpcActor,
  spawnNpcSquad,
  syncNpcToAgentPhone,
  whisperBlueprintToGm,
} from "../engine/foundry-spawner.js";
import { generateCorebookNpc, hydrateNpcBlueprint } from "../engine/npc-generator.js";
import { escapeHtml, resolveLang } from "../engine/utils.js";
import { renderEncounterView } from "./views/encounter-view.js";
import { renderGeneratorView } from "./views/generator-view.js";
import { renderRegistryView } from "./views/registry-view.js";

function ensureStylesheetLoaded() {
  const id = "cpr-npc-forge-runtime-css";
  if (document.getElementById(id)) return;
  const linked = [...document.styleSheets].some((s) => s.href?.includes("cpr-npc-forge/styles/"));
  if (linked) return;
  const link = document.createElement("link");
  link.id = id;
  link.rel = "stylesheet";
  link.href = `systems/cyberpunk-red-core/night-city/${MODULE_ID}/styles/main.css?v=${ASSET_VERSION}`;
  document.head.appendChild(link);
}

class NpcForgeApp {
  constructor() {
    this.isOpen = false;
    this.rootEl = null;
    this.tab = "registry";
    this.selectedPregenId = ALL_PREGENS[0]?.id || "";
    this.filters = { search: "", purpose: "all", faction: "all", tier: "all" };
    this.genConfig = {
      archetypeId: "trooper",
      factionId: "arasaka",
      tierId: "hardened",
      era: "2077",
      sheetType: "auto",
      count: 1,
      customName: "",
      includeLifepath: true,
      placeOnScene: false,
      syncToAgent: false,
    };
    this.generatedBlueprint = generateCorebookNpc(this.genConfig);
    this.encConfig = {
      presetId: ENCOUNTER_PRESETS[0]?.id || "",
      partySize: 4,
      difficulty: "standard",
    };
    this._busy = false;
    this._onEsc = (e) => {
      if (this.isOpen && e.key === "Escape") {
        e.preventDefault();
        this.close();
      }
    };
  }

  t(key, fallback = "") {
    const loc = globalThis.game?.i18n?.localize?.(key);
    return loc && loc !== key ? loc : fallback || key;
  }

  #getSetting(key, fallback) {
    try {
      const v = citySettings.get(MODULE_ID, key);
      return v !== undefined ? v : fallback;
    } catch {
      return fallback;
    }
  }

  open(tab = null) {
    if (!globalThis.game?.user?.isGM) {
      globalThis.ui?.notifications?.warn("Кузница НПС доступна только Мастеру (ГМу).");
      return;
    }
    ensureStylesheetLoaded();
    if (!this.isOpen) {
      this.genConfig.era = String(this.#getSetting(SETTINGS_KEYS.DEFAULT_ERA, "2077"));
      this.genConfig.sheetType = String(this.#getSetting(SETTINGS_KEYS.DEFAULT_ACTOR_TYPE, "auto"));
      this.genConfig.syncToAgent = Boolean(this.#getSetting(SETTINGS_KEYS.AUTO_SYNC_AGENT, false));
    }
    if (tab && ["registry", "generator", "encounters"].includes(tab)) {
      this.tab = tab;
    }
    this.isOpen = true;
    this.#mount();
    this.render();
  }

  close() {
    this.isOpen = false;
    if (this.rootEl) {
      this.rootEl.hidden = true;
    }
  }

  toggle(tab = null) {
    if (this.isOpen && !tab) this.close();
    else this.open(tab);
  }

  #mount() {
    if (this.rootEl && document.body.contains(this.rootEl)) {
      this.rootEl.hidden = false;
      return;
    }
    const backdrop = document.createElement("div");
    backdrop.id = "cpr-npc-forge-root";
    backdrop.className = "cpr-forge-backdrop";
    backdrop.setAttribute("role", "dialog");
    backdrop.setAttribute("aria-modal", "true");
    backdrop.addEventListener("click", (e) => this.#handleClick(e));
    backdrop.addEventListener("input", (e) => this.#handleInput(e));
    backdrop.addEventListener("change", (e) => this.#handleChange(e));
    document.body.append(backdrop);
    window.addEventListener("keydown", this._onEsc);
    this.rootEl = backdrop;
  }

  render() {
    if (!this.rootEl) return;
    const lang = resolveLang();
    const agentActive = Boolean(feature("cpr-agent-net")?.active);
    const ctx = {
      lang,
      t: (k, fb) => this.t(k, fb),
      filters: this.filters,
      selectedPregenId: this.selectedPregenId,
      genConfig: this.genConfig,
      generatedBlueprint: this.generatedBlueprint,
      encConfig: this.encConfig,
      agentActive,
    };

    let bodyHtml = "";
    if (this.tab === "registry") bodyHtml = renderRegistryView(ctx);
    else if (this.tab === "generator") bodyHtml = renderGeneratorView(ctx);
    else bodyHtml = renderEncounterView(ctx);

    this.rootEl.innerHTML = `
      <div class="cpr-forge-window">
        <header class="cpr-forge-header">
          <div class="cpr-forge-brand">
            <span class="cpr-forge-logo"><i class="fa-solid fa-hammer"></i></span>
            <div>
              <h2>${escapeHtml(this.t("CPR_FORGE.title", "КУЗНИЦА НПС // РЕЕСТР ПРЕГЕНОВ 2077"))}</h2>
              <small>Cyberpunk RED Corebook + 2077 CEMK · ${ALL_PREGENS.length} прегенов</small>
            </div>
          </div>

          <nav class="cpr-forge-tabs" role="tablist">
            <button type="button" role="tab" class="cpr-f-tab ${this.tab === "registry" ? "is-active" : ""}" aria-selected="${this.tab === "registry"}" data-forge-tab="registry">
              <i class="fa-solid fa-book-skull"></i>
              <span>${escapeHtml(this.t("CPR_FORGE.tabs.registry", "Реестр прегенов"))}</span>
            </button>
            <button type="button" role="tab" class="cpr-f-tab ${this.tab === "generator" ? "is-active" : ""}" aria-selected="${this.tab === "generator"}" data-forge-tab="generator">
              <i class="fa-solid fa-wand-magic-sparkles"></i>
              <span>${escapeHtml(this.t("CPR_FORGE.tabs.generator", "Генератор НПС"))}</span>
            </button>
            <button type="button" role="tab" class="cpr-f-tab ${this.tab === "encounters" ? "is-active" : ""}" aria-selected="${this.tab === "encounters"}" data-forge-tab="encounters">
              <i class="fa-solid fa-users-viewfinder"></i>
              <span>${escapeHtml(this.t("CPR_FORGE.tabs.encounters", "Отряды и сцены"))}</span>
            </button>
          </nav>

          <button type="button" class="cpr-f-close-btn" data-forge-close aria-label="Close" title="${escapeHtml(this.t("CPR_FORGE.actions.close", "Закрыть"))}">
            <i class="fa-solid fa-xmark"></i>
          </button>
        </header>

        <main class="cpr-forge-body">
          ${bodyHtml}
        </main>
      </div>
    `;
  }

  #reroll() {
    this.generatedBlueprint = generateCorebookNpc(this.genConfig);
  }

  #handleInput(event) {
    if (event.target.matches("[data-reg-search]")) {
      this.filters.search = event.target.value;
      const pos = event.target.selectionStart;
      this.render();
      const el = this.rootEl?.querySelector("[data-reg-search]");
      if (el) {
        el.focus();
        if (pos !== null) el.setSelectionRange(pos, pos);
      }
      return;
    }
    if (event.target.matches("[data-gen-name]")) {
      this.genConfig.customName = event.target.value;
      if (this.generatedBlueprint) {
        const clean = this.genConfig.customName.trim();
        if (clean) {
          this.generatedBlueprint.nameRu = clean;
          this.generatedBlueprint.nameEn = clean;
          const h3 = this.rootEl?.querySelector(".cpr-f-detail-name");
          if (h3) h3.textContent = clean;
        }
      }
    }
  }

  #handleChange(event) {
    if (event.target.matches("[data-reg-faction]")) {
      this.filters.faction = event.target.value;
      this.render();
      return;
    }
    if (event.target.matches("[data-reg-tier]")) {
      this.filters.tier = event.target.value;
      this.render();
      return;
    }
    const genField = event.target.dataset.genField;
    if (genField) {
      this.genConfig[genField] = genField === "count" ? Number(event.target.value) : event.target.value;
      this.#reroll();
      this.render();
      return;
    }
    const genCheck = event.target.dataset.genCheck;
    if (genCheck) {
      this.genConfig[genCheck] = Boolean(event.target.checked);
      if (genCheck === "includeLifepath") this.#reroll();
      this.render();
      return;
    }
    if (event.target.matches("[data-enc-party]")) {
      this.encConfig.partySize = Number(event.target.value) || 4;
      this.render();
      return;
    }
    if (event.target.matches("[data-enc-diff]")) {
      this.encConfig.difficulty = event.target.value;
      this.render();
    }
  }

  async #handleClick(event) {
    if (event.target === this.rootEl || event.target.closest("[data-forge-close]")) {
      this.close();
      return;
    }

    const tabBtn = event.target.closest("[data-forge-tab]");
    if (tabBtn) {
      this.tab = tabBtn.dataset.forgeTab;
      this.render();
      return;
    }

    // Registry filters & selection
    const purposeBtn = event.target.closest("[data-reg-purpose]");
    if (purposeBtn) {
      this.filters.purpose = purposeBtn.dataset.regPurpose;
      this.render();
      return;
    }
    const selectPregen = event.target.closest("[data-select-pregen]");
    if (selectPregen) {
      this.selectedPregenId = selectPregen.dataset.selectPregen;
      this.render();
      return;
    }

    // Generator tier buttons & reroll
    const genTierBtn = event.target.closest("[data-gen-tier]");
    if (genTierBtn) {
      this.genConfig.tierId = genTierBtn.dataset.genTier;
      this.#reroll();
      this.render();
      return;
    }
    if (event.target.closest("[data-reroll-generated]")) {
      this.#reroll();
      this.render();
      return;
    }

    // Encounter selection & pregen peek
    const selectEnc = event.target.closest("[data-select-enc]");
    if (selectEnc) {
      this.encConfig.presetId = selectEnc.dataset.selectEnc;
      this.render();
      return;
    }
    const jumpPregen = event.target.closest("[data-jump-pregen]");
    if (jumpPregen) {
      this.selectedPregenId = jumpPregen.dataset.jumpPregen;
      this.filters = { search: "", purpose: "all", faction: "all", tier: "all" };
      this.tab = "registry";
      this.render();
      return;
    }

    if (this._busy) return;

    // Registry spawn actions
    const spawnOne = event.target.closest("[data-spawn-pregen]");
    if (spawnOne) {
      const p = PREGEN_MAP[spawnOne.dataset.spawnPregen];
      if (!p) return;
      this._busy = true;
      try {
        const actor = await spawnNpcActor(p);
        if (actor) {
          globalThis.ui?.notifications?.info(`${this.t("CPR_FORGE.toast.createdOne", "Создан НПС:")} ${actor.name}`);
          actor.sheet?.render(true);
        }
      } finally {
        this._busy = false;
      }
      return;
    }

    const spawnScene = event.target.closest("[data-spawn-pregen-scene]");
    if (spawnScene) {
      const p = PREGEN_MAP[spawnScene.dataset.spawnPregenScene];
      if (!p) return;
      this._busy = true;
      try {
        const actor = await spawnNpcActor(p, { placeOnScene: true });
        if (actor) {
          globalThis.ui?.notifications?.info(`${this.t("CPR_FORGE.toast.createdOne", "Создан НПС:")} ${actor.name}`);
        }
      } finally {
        this._busy = false;
      }
      return;
    }

    const spawnSquad = event.target.closest("[data-spawn-pregen-squad]");
    if (spawnSquad) {
      const p = PREGEN_MAP[spawnSquad.dataset.spawnPregenSquad];
      if (!p) return;
      this._busy = true;
      try {
        const list = await spawnNpcSquad(p, 3, { placeOnScene: Boolean(globalThis.canvas?.scene) });
        if (list.length) {
          globalThis.ui?.notifications?.info(`${this.t("CPR_FORGE.toast.createdSquad", "Создан отряд:")} ${p.nameRu} ×${list.length}`);
        }
      } finally {
        this._busy = false;
      }
      return;
    }

    const whisperPre = event.target.closest("[data-whisper-pregen]");
    if (whisperPre) {
      const p = PREGEN_MAP[whisperPre.dataset.whisperPregen];
      if (p) {
        await whisperBlueprintToGm(p);
        globalThis.ui?.notifications?.info(this.t("CPR_FORGE.toast.whispered", "Статблок отправлен ГМу."));
      }
      return;
    }

    const syncPhone = event.target.closest("[data-sync-pregen-phone]");
    if (syncPhone) {
      const p = PREGEN_MAP[syncPhone.dataset.syncPregenPhone];
      if (p) {
        const ok = await syncNpcToAgentPhone(p);
        if (ok) {
          globalThis.ui?.notifications?.info(`${this.t("CPR_FORGE.toast.syncedPhone", "Добавлен в телефон:")} ${p.nameRu}`);
        }
      }
      return;
    }

    // Generator spawn & whisper
    if (event.target.closest("[data-spawn-generated]")) {
      this._busy = true;
      try {
        const count = Math.max(1, Math.min(6, Number(this.genConfig.count) || 1));
        if (count === 1) {
          const actor = await spawnNpcActor(this.generatedBlueprint, {
            actorType: this.genConfig.sheetType === "auto" ? this.generatedBlueprint.sheetType : this.genConfig.sheetType,
            placeOnScene: this.genConfig.placeOnScene,
            syncToAgent: this.genConfig.syncToAgent,
          });
          if (actor) {
            globalThis.ui?.notifications?.info(`${this.t("CPR_FORGE.toast.createdOne", "Создан НПС:")} ${actor.name}`);
            actor.sheet?.render(true);
          }
        } else {
          const created = [];
          for (let i = 0; i < count; i += 1) {
            const unitBp = i === 0 ? this.generatedBlueprint : generateCorebookNpc(this.genConfig);
            const actor = await spawnNpcActor(unitBp, {
              actorType: this.genConfig.sheetType === "auto" ? unitBp.sheetType : this.genConfig.sheetType,
              placeOnScene: false,
              syncToAgent: i === 0 && this.genConfig.syncToAgent,
            });
            if (actor) created.push(actor);
          }
          if (this.genConfig.placeOnScene && created.length) {
            await placeActorsOnActiveScene(created);
          }
          globalThis.ui?.notifications?.info(`${this.t("CPR_FORGE.toast.createdSquad", "Создан отряд:")} ×${created.length}`);
        }
      } finally {
        this._busy = false;
      }
      return;
    }

    if (event.target.closest("[data-whisper-generated]")) {
      await whisperBlueprintToGm(this.generatedBlueprint);
      globalThis.ui?.notifications?.info(this.t("CPR_FORGE.toast.whispered", "Статблок отправлен ГМу."));
      return;
    }

    // Encounter full squad spawn
    const spawnEnc = event.target.closest("[data-spawn-encounter]");
    if (spawnEnc) {
      const toScene = spawnEnc.dataset.spawnEncounter === "scene";
      const scaled = buildScaledEncounter(this.encConfig.presetId, {
        partySize: this.encConfig.partySize,
        difficulty: this.encConfig.difficulty,
      });
      this._busy = true;
      try {
        const allCreated = [];
        for (const { pregen, count } of scaled.units) {
          const batch = await spawnNpcSquad(hydrateNpcBlueprint(pregen), count, { placeOnScene: false });
          allCreated.push(...batch);
        }
        if (toScene && allCreated.length) {
          await placeActorsOnActiveScene(allCreated);
        }
        globalThis.ui?.notifications?.info(
          `${this.t("CPR_FORGE.toast.createdSquad", "Создан отряд:")} ${scaled.preset.nameRu} (×${allCreated.length})`,
        );
      } finally {
        this._busy = false;
      }
    }
  }
}

const npcForgeApp = new NpcForgeApp();
export default npcForgeApp;
