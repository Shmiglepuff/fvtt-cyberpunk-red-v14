import { feature } from "../../night-city/registry.js";
/**
 * Encounter Builder & Presets for Cyberpunk RED / 2077:
 *  - Catalog of world `mook`, NPC `character`, `blackIce`, `demon` actors
 *  - Optional bridge to `cpr-npc-forge` 30 pregens (`mod.api.listPregens` / `spawnNpc`)
 *  - Threat evaluation vs party size + Hardened count
 *  - World setting `encounterPresets` CRUD
 *  - Grid token spawn + `spawnEncounterPresetByName` for Campaign Hub / `/засада` / `[[/wave]]`
 */

import {
  CSS_ROOT,
  SYSTEM_ID,
  TEMPLATE_BASE,
  compareRu,
  normName,
  partyActors,
  refuse,
  safeImg,
  setting,
} from "../core/util.js";
import { setWorldSetting } from "../core/sockets.js";
import SystemAdapter from "../system-adapter.js";
import { CPR_SKILL_META } from "../cpr-adapter-data.js";
import { deckChoices, fitDeck } from "../../combat/npc-deck-kit.js";
import { roles, rows } from "../../combat/npc-planner.js";
import { label as npcLabel } from "../../combat/npc-labels.js";
import { openTactics } from "../../combat/npc-panel.js";

import {
  architecture,
  draw,
  formations,
  missions,
  placeTokens,
  ratings,
  rosterFor,
  tactics,
} from "./encounter-plan.js";
import { dbRead, storeEncounter } from "../../apps/netrunning/site-service.js";
import { t } from "../../apps/netrunning/site-strings.js";

const { ApplicationV2, HandlebarsApplicationMixin, DialogV2 } =
  foundry.applications.api;

export const ENCOUNTER_APP_ID = `${SYSTEM_ID}-encounter-builder`;
export const ENCOUNTER_PRESETS_SETTING = "encounterPresets";

function readPresets() {
  const raw = setting(ENCOUNTER_PRESETS_SETTING, null);
  if (raw && Array.isArray(raw.list)) return foundry.utils.deepClone(raw.list);
  return [];
}

async function savePresets(list) {
  if (!game.user?.isGM) return;
  await setWorldSetting(ENCOUNTER_PRESETS_SETTING, { list });
}

function estimateThreatWeight(actor) {
  if (!actor) return 1;
  if (actor.type === "blackIce") return 1.5;
  if (actor.type === "demon") return 2;
  const hardened = Boolean(actor.system?.derivedStats?.isHardened?.value);
  const hpMax = Number(actor.system?.derivedStats?.hp?.max) || 30;
  if (hardened || hpMax >= 45) return 2;
  if (hpMax <= 25) return 0.7;
  return 1;
}

/** Validate the entire roster before placing tokens. Only roll for this wave. */
export async function spawnEncounterEntries(
  entries,
  {
    hidden = false,
    addToCombat = false,
    formation = 0,
    initiative = false,
    npcRole = "manual",
    supply = false,
    iceKit = "",
  } = {},
) {
  if (!game.user?.isGM)
    return refuse("Выставлять врагов может только ведущий.");
  const scene = canvas?.scene;
  if (!scene || !canvas.ready)
    return refuse("Откройте сцену, чтобы выставить токены.");
  const grid = Number(scene.grid.size) || 100;
  const center = { x: canvas.stage.pivot.x, y: canvas.stage.pivot.y };
  const forge = feature("cpr-npc-forge");
  const drafts = [],
    resolved = [];
  let blueprints;
  for (const entry of entries ?? []) {
    const count = Number(entry.count ?? 1);
    if (!Number.isInteger(count) || count < 1 || count > 20)
      return refuse("Допустимо от 1 до 20 экземпляров на строку.");
    let actor = entry.uuid
      ? await fromUuid(entry.uuid).catch(() => null)
      : null;
    let blueprint;
    if (!actor && entry.pregenId) {
      actor = game.actors.find(
        (a) =>
          !a.hasPlayerOwner &&
          a.getFlag(SYSTEM_ID, "encounterPregen") === entry.pregenId,
      );
      if (!actor && forge?.active && forge.api?.spawnNpc) {
        blueprints ??= forge.api.listPregens?.() ?? [];
        blueprint = blueprints.find(
          (p) => (p.id || p.key || p.name) === entry.pregenId,
        );
      }
    }
    if (!actor?.getTokenDocument && !blueprint)
      return refuse(
        "Не найден противник «" + entry.name + "». Проверьте состав.",
      );
    resolved.push({ actor, blueprint, count, entry });
  }
  for (const { actor: existing, blueprint, count, entry } of resolved) {
    let actor = existing;
    if (!actor) {
      actor = await forge.api.spawnNpc(blueprint, {
        placeOnScene: false,
        syncToAgent: false,
      });
      if (!actor) return refuse("Не удалось создать NPC " + entry.name);
      await actor.setFlag(SYSTEM_ID, "encounterPregen", entry.pregenId);
    }
    for (let i = 0; i < count; i++) {
      const td = await actor.getTokenDocument(
        { hidden, actorLink: false },
        { parent: scene },
      );
      const data = { ...td.toObject(), hidden, actorLink: false };
      if (
        roles.includes(npcRole) &&
        npcRole !== "manual" &&
        !actor.hasPlayerOwner
      ) {
        data.disposition = -1;
        data.flags ??= {};
        (data.flags[SYSTEM_ID] ??= {}).npcRole = npcRole;
      }
      drafts.push(data);
    }
  }
  if (!drafts.length) return [];
  if (canvas.scene !== scene)
    return refuse("Сцена сменилась. Проверьте состав.");
  const tokens = placeTokens(
    drafts,
    formation,
    center,
    grid,
    canvas.dimensions.sceneRect,
    scene.tokens.map((d) => ({
      x: d.x,
      y: d.y,
      width: d.width * grid,
      height: d.height * grid,
    })),
    (p) =>
      scene.grid.type
        ? canvas.grid.getTopLeftPoint(p)
        : { x: Math.round(p.x), y: Math.round(p.y) },
  );
  const created = await scene.createEmbeddedDocuments("Token", tokens);
  if (supply || npcRole !== "manual") {
    for (const token of created) {
      const actor = token.actor;
      if (!actor || token.actorLink || actor.hasPlayerOwner) continue;
      // Some Forge mooks arrive without the expected core skill items. Restore
      // only the missing combat skills on this unlinked copy, from its own blueprint.
      const source = actor.getFlag(SYSTEM_ID, "encounterPregen");
      if (source && npcRole !== "manual" && forge?.active) {
        blueprints ??= forge.api.listPregens?.() ?? [];
        const bp = blueprints.find((p) => p.id === source);
        // Forge lists fitted cyberware on the NPC blueprint. v14 derives installation
        // from the container, so its legacy isInstalled field alone has no effect.
        // Match only the preset gear on this new unlinked combatant.
        // Use the deck listed on the Forge netrunner, on the combat copy only.
        if (
          bp?.role === "Netrunner" &&
          !actor.hasItemTypeEquipped("cyberdeck")
        ) {
          const deck = actor.itemTypes.cyberdeck.find((i) =>
            bp.gear?.some((name) => normName(name) === normName(i.name)),
          );
          if (deck) await deck.update({ "system.equipped": "equipped" });
        }
        const fitted = new Set((bp?.cyberware ?? []).map(normName));
        const links = actor.itemTypes.cyberware.filter(
          (i) => !i.system.isInstalled && fitted.delete(normName(i.name)),
        );
        if (links.length)
          await actor.update({
            "system.installedItems.list": [
              ...actor.system.installedItems.list,
              ...links.map((i) => i.id),
            ],
          });
        const additions = [];
        for (const key of [
          "handgun",
          "meleeWeapon",
          "shoulderArms",
          "archery",
          "autofire",
          "athletics",
          "heavyWeapons",
          "concentration",
          "cybertech",
          "firstAid",
          "paramedic",
          "resistTortureOrDrugs",
          "evasion",
          "brawling",
        ]) {
          const meta = CPR_SKILL_META[key],
            level = Number(bp?.skills?.[key]);
          if (!meta || !level) continue;
          const names = [meta.en, meta.ru, ...meta.aliases].map(normName);
          if (
            actor.itemTypes.skill.some((i) => names.includes(normName(i.name)))
          )
            continue;
          const name =
            actor.itemTypes.weapon.find((i) =>
              names.includes(normName(i.system.weaponSkill)),
            )?.system.weaponSkill || meta.en;
          additions.push({
            type: "skill",
            name,
            system: {
              level,
              difficulty: ["autofire", "heavyWeapons", "paramedic"].includes(
                key,
              )
                ? "difficult"
                : "typical",
              stat: meta.stat,
              category: ["cybertech", "paramedic", "firstAid"].includes(key)
                ? "techniqueSkills"
                : key === "resistTortureOrDrugs" || key === "athletics"
                  ? "bodySkills"
                  : key === "concentration"
                    ? "awarenessSkills"
                    : meta.stat === "dex"
                      ? "fightingSkills"
                      : "rangedweaponSkills",
            },
          });
        }
        if (additions.length)
          await actor.createEmbeddedDocuments("Item", additions);
      }
      if (npcRole !== "manual")
        await fitDeck(
          actor,
          blueprints?.find((p) => p.id === source),
          iceKit,
        );
      if (!supply) continue;
      const loads = actor.itemTypes.weapon
        .filter(
          (w) =>
            w.system.equipped === "equipped" &&
            w.system.isRanged &&
            Object.hasOwn(rows, w.system.weaponType) &&
            w.system.magazine.value === 0 &&
            w.getMagazineCapacity() > 0 &&
            !w.getInstalledItems("ammo").length,
        )
        .map((w) => ({
          _id: w.id,
          "system.magazine.value": w.getMagazineCapacity(),
        }));
      if (loads.length) await actor.updateEmbeddedDocuments("Item", loads);
    }
  }
  if (addToCombat && created.length) {
    try {
      let combat =
        game.combat?.scene?.id === scene.id
          ? game.combat
          : game.combats.find((c) => c.scene?.id === scene.id && c.active);
      if (!combat)
        combat = await Combat.create({ scene: scene.id, active: true });
      const wave = await combat.createEmbeddedDocuments(
        "Combatant",
        created.map((td) => ({
          tokenId: td.id,
          sceneId: scene.id,
          actorId: td.actorId,
          hidden,
        })),
      );
      if (initiative)
        await combat.rollInitiative(
          wave.map((x) => x.id),
          { messageOptions: hidden ? { rollMode: "gmroll" } : {} },
        );
      if (npcRole !== "manual") await openTactics(combat);
    } catch (err) {
      ui.notifications.error(
        "Токены уже на сцене. Проверьте трекер боя. " + err.message,
      );
      return created;
    }
  }
  ui.notifications?.info(
    "Выставлено токенов: " + created.length + (hidden ? " (скрыто)" : "") + ".",
  );
  return created;
}

/** Spawn a saved Encounter Builder preset by exact or fuzzy name. */
export async function spawnEncounterPresetByName(name, opts = {}) {
  if (!game.user?.isGM) return null;
  const q = normName(name);
  if (!q) return null;
  const presets = readPresets();
  const preset =
    presets.find((p) => normName(p.name) === q) ??
    presets.find((p) => normName(p.name).includes(q));
  if (!preset) {
    ui.notifications?.warn(`Пресет столкновения «${name}» не найден.`);
    return null;
  }
  return spawnEncounterEntries(preset.entries, {
    formation: preset.formation,
    npcRole: preset.npcRole,
    supply: preset.supply,
    iceKit: preset.iceKit,
    ...opts,
  });
}

export class EncounterBuilderApp extends HandlebarsApplicationMixin(
  ApplicationV2,
) {
  searchQuery = "";

  roster = new Map();

  spawnHidden = false;

  addToCombat = true;

  partySize = Math.min(20, partyActors().length || 4);
  rating = 1;
  netRating = 1;
  formation = 0;
  initiative = false;
  npcRole = "manual";
  supply = false;
  iceKit = "";
  mission = null;
  tactic = null;
  network = null;
  busy = false;

  // A local history avoids repeating the last suggestions after reopening the window.
  static get historyKey() {
    return [SYSTEM_ID, game.world.id, game.user.id, "encounters"].join(".");
  }
  vary(mode) {
    const history = JSON.parse(
      sessionStorage.getItem(EncounterBuilderApp.historyKey) || "{}",
    );
    if (mode === "both" || this.mission === null)
      this.mission = draw(
        missions.map((_, i) => i),
        (history.missions ??= []),
      );
    if (mode !== "net") {
      this.tactic = draw(
        tactics.map((_, i) => i),
        (history.tactics ??= []),
      );
      this.formation = draw(
        formations.map((_, i) => i),
        (history.formations ??= []),
      );
      const query = normName(this.searchQuery);
      const pool = this.catalog.filter(
        (x) => x.physical && (!query || x.search.includes(query)),
      );
      if (pool.length)
        this.roster = rosterFor(
          pool,
          this.partySize,
          this.rating,
          (history.roster ??= []),
        );
      else ui.notifications.warn("В выборке нет NPC. Текущий состав сохранён.");
    }
    if (mode !== "scene" || !this.network)
      this.network = architecture(
        this.mission,
        this.netRating,
        (history.net ??= {}),
      );
    sessionStorage.setItem(
      EncounterBuilderApp.historyKey,
      JSON.stringify(history),
    );
    this.render();
  }

  static DEFAULT_OPTIONS = {
    id: ENCOUNTER_APP_ID,
    classes: ["cpr", CSS_ROOT],
    window: {
      title: "Конструктор столкновений — Cyberpunk RED / 2077",
      icon: "fa-solid fa-crosshairs",
      resizable: true,
    },
    position: { width: 940, height: 720 },
    actions: {
      vary: function (_event, target) {
        this.vary(target.dataset.mode);
      },
      draft: async function () {
        if (!this.network) return;
        const { openEncounterDraft } =
          await import("../../apps/netrunning/site-view.js");
        if (await openEncounterDraft(this.network, missions[this.mission][0]))
          await this.minimize();
      },
      addEntry: EncounterBuilderApp.#onAddEntry,
      stepCount: EncounterBuilderApp.#onStepCount,
      removeEntry: EncounterBuilderApp.#onRemoveEntry,
      clearRoster: EncounterBuilderApp.#onClearRoster,
      savePreset: EncounterBuilderApp.#onSavePreset,
      loadPreset: EncounterBuilderApp.#onLoadPreset,
      deletePreset: EncounterBuilderApp.#onDeletePreset,
      spawnAll: EncounterBuilderApp.#onSpawnAll,
      openForgeMod: EncounterBuilderApp.#onOpenForgeMod,
    },
  };

  static PARTS = {
    main: {
      template: `${TEMPLATE_BASE}/apps/gm-console/encounter-builder.hbs`,
      scrollable: [".gmc-eb-scroll"],
    },
  };

  static open() {
    if (!game.user?.isGM) {
      return refuse("Конструктор столкновений — только для ведущего.");
    }
    const existing = foundry.applications.instances?.get(ENCOUNTER_APP_ID);
    if (existing) {
      existing.render({ force: true });
      existing.bringToFront();
      return existing;
    }
    const app = new this();
    app.render({ force: true });
    return app;
  }

  async _prepareContext() {
    const catalog = [];
    for (const actor of game.actors ?? []) {
      if (!SystemAdapter.isNpcOrMonster(actor)) continue;
      const hardened = Boolean(actor.system?.derivedStats?.isHardened?.value);
      const hpMax =
        actor.type === "blackIce" || actor.type === "demon"
          ? `REZ ${actor.system?.stats?.rez?.max ?? 10}`
          : `ПЗ ${actor.system?.derivedStats?.hp?.max ?? 30}`;
      catalog.push({
        key: `actor:${actor.uuid}`,
        physical:
          ["mook", "character"].includes(actor.type) && !actor.hasPlayerOwner,
        sourcePregen: actor.getFlag(SYSTEM_ID, "encounterPregen"),
        uuid: actor.uuid,
        pregenId: "",
        name: actor.name,
        img: safeImg(actor.img, "icons/svg/mystery-man.svg"),
        sub: `${actor.type}${hardened ? " · ★ Hardened" : ""} · ${hpMax}`,
        weight: estimateThreatWeight(actor),
        search: normName(
          `${actor.name} ${actor.type} ${hardened ? "hardened закаленный" : ""}`,
        ),
      });
    }

    // Optional companion bridge: cpr-npc-forge 30 pregens
    const forgeMod = feature("cpr-npc-forge");
    const hasForgeMod = Boolean(forgeMod?.active);
    if (hasForgeMod && typeof forgeMod.api?.listPregens === "function") {
      const pregens = forgeMod.api.listPregens() ?? [];
      for (const p of pregens) {
        const pid = p.id || p.key || p.name;
        const name = p.nameRu || p.name || p.nameEn || pid;
        const faction = p.factionMeta?.ru || p.faction || "";
        const tier = p.tierMeta?.ru || p.tier || p.role || "NPC";
        catalog.push({
          key: `pregen:${pid}`,
          uuid: "",
          physical: !["social", "net"].includes(p.purpose),
          pregenId: pid,
          name: name + " [Forge]",
          img: safeImg(p.img, "icons/svg/mystery-man.svg"),
          sub: [tier, faction].filter(Boolean).join(" · "),
          weight: Number(p.tierMeta?.crWeight) || (p.hardened ? 2 : 1),
          search: normName(
            [name, p.nameEn, p.role, p.faction, faction, tier, "forge"].join(
              " ",
            ),
          ),
        });
      }
    }

    const pregenKeys = new Set(catalog.map((x) => x.pregenId).filter(Boolean));
    for (const entry of catalog) {
      if (entry.uuid && pregenKeys.has(entry.sourcePregen))
        entry.physical = false;
    }
    catalog.sort((a, b) => compareRu(a.name, b.name));

    this.catalog = catalog;
    const rosterRows = [...this.roster.values()];
    const totalCount = rosterRows.reduce((s, r) => s + r.count, 0);
    const totalWeight = rosterRows.reduce(
      (s, r) => s + r.count * (r.weight || 1),
      0,
    );
    const partySize = this.partySize;
    this.totalWeight = totalWeight;
    const threatLabel = this.threat();
    const group = (labels, value) =>
      labels.map((label, i) => ({ label, i, active: value === i }));
    const nodes = this.network?.nodes ?? [];
    const ice = nodes.flatMap((n) =>
      [n.ice, n.support].filter(Boolean).map((k) => t(k)),
    );
    return {
      mission: missions[this.mission]?.[0],
      brief: missions[this.mission]?.[1],
      tactic: tactics[this.tactic],
      netObjective: nodes.find((n) => n.command && n.name !== "Освещение")
        ?.name,
      netDV: nodes[2]?.dv,
      netSummary: nodes.length + " эт. · " + ice.join(" / "),
      ratings: group(ratings, this.rating),
      security: group(
        [6, 8, 10, 12].map((dv) => "СЛ " + dv + " · ИНТФ " + (dv - 4)),
        this.netRating,
      ),
      formations: group(formations, this.formation),
      initiative: this.initiative,
      roleOptions: roles.map((id) => ({
        id,
        label: npcLabel(id),
        active: this.npcRole === id,
      })),
      npcTitle: npcLabel("ai"),
      supply: this.supply,
      iceKit: this.iceKit,
      iceChoices: deckChoices(this.iceKit),
      iceTitle: npcLabel("netKit"),
      supplyLabel: npcLabel("ammo"),
      supplyHint: npcLabel("ammoHint"),
      searchQuery: this.searchQuery,
      catalog,
      roster: rosterRows,
      totalCount,
      partySize,
      threatLabel,
      presets: readPresets(),
      spawnHidden: this.spawnHidden,
      addToCombat: this.addToCombat,
      hasForgeMod,
    };
  }

  threat() {
    const ratio = this.totalWeight / this.partySize;
    return !ratio
      ? "Пусто"
      : ratio < 0.8
        ? "Лёгкое"
        : ratio <= 1.35
          ? "Сбалансированное"
          : ratio <= 2.1
            ? "Опасное"
            : "Предельное";
  }

  _onRender() {
    const root = this.element;
    if (!root) return;
    for (const input of root.querySelectorAll("[data-plan]")) {
      input.addEventListener("change", () => {
        const key = input.dataset.plan;
        if (key === "partySize")
          this.partySize = Math.clamp(
            Math.round(Number(input.value) || 1),
            1,
            20,
          );
        if (["formation", "rating", "netRating"].includes(key))
          this[key] = Number(input.value);
        if (key === "initiative") this.initiative = input.checked;
        if (key === "npcRole") this.npcRole = input.value;
        if (key === "iceKit") this.iceKit = input.value;
        if (key === "supply") this.supply = input.checked;
        if (key === "partySize") {
          input.value = this.partySize;
          root.querySelector("[data-estimate]").textContent =
            "Примерная оценка для группы из " + this.partySize + " чел.";
          root.querySelector("[data-threat]").textContent = this.threat();
        }
      });
    }
    const inp = root.querySelector('[data-eb="search"]');
    if (inp && !inp.dataset.gmcBound) {
      inp.dataset.gmcBound = "1";
      inp.addEventListener("input", () => {
        this.searchQuery = inp.value;
        this.#filterCatalog();
      });
    }
    if (this.searchQuery) this.#filterCatalog();

    const hid = root.querySelector('[data-eb="hidden"]');
    if (hid && !hid.dataset.gmcBound) {
      hid.dataset.gmcBound = "1";
      hid.addEventListener("change", () => {
        this.spawnHidden = hid.checked;
      });
    }
    const cmb = root.querySelector('[data-eb="combat"]');
    if (cmb && !cmb.dataset.gmcBound) {
      cmb.dataset.gmcBound = "1";
      cmb.addEventListener("change", () => {
        this.addToCombat = cmb.checked;
        this.render();
      });
    }
  }

  #filterCatalog() {
    const q = normName(this.searchQuery);
    for (const row of this.element?.querySelectorAll("[data-eb-row]") ?? []) {
      row.hidden = Boolean(q && !(row.dataset.search || "").includes(q));
    }
  }

  static #onAddEntry(_ev, target) {
    const key = target.dataset.key;
    if (!key) return;
    const existing = this.roster.get(key);
    if (existing) {
      existing.count = Math.min(20, existing.count + 1);
    } else {
      this.roster.set(key, {
        key,
        uuid: target.dataset.uuid || "",
        pregenId: target.dataset.pregenId || "",
        name: target.dataset.name || "Враг",
        weight: Number(target.dataset.weight) || 1,
        count: 1,
      });
    }
    this.render();
  }

  static #onStepCount(_ev, target) {
    const key = target.dataset.key;
    const delta = Number(target.dataset.delta) || 0;
    const entry = this.roster.get(key);
    if (!entry) return;
    entry.count = Math.min(20, entry.count + delta);
    if (entry.count <= 0) this.roster.delete(key);
    this.render();
  }

  static #onRemoveEntry(_ev, target) {
    this.roster.delete(target.dataset.key);
    this.render();
  }

  static #onClearRoster() {
    this.roster.clear();
    this.render();
  }

  static async #onSavePreset() {
    if (!this.roster.size)
      return refuse("Добавьте хотя бы одного врага в состав.");
    const name = await DialogV2.wait({
      window: {
        title: "Сохранить пресет столкновения",
        icon: "fa-solid fa-floppy-disk",
      },
      classes: ["cpr", CSS_ROOT],
      content: `<div class="gmc-form"><label>Название пресета <input type="text" name="name" placeholder="Засада Мальстрёма"></label></div>`,
      buttons: [
        {
          action: "save",
          label: "Сохранить",
          default: true,
          callback: (_ev, _btn, dlg) =>
            dlg.element.querySelector('[name="name"]')?.value?.trim() || false,
        },
        { action: "cancel", label: "Отмена", callback: () => false },
      ],
      rejectClose: false,
    });
    if (!name) return null;
    const list = readPresets().filter(
      (p) => normName(p.name) !== normName(name),
    );
    list.unshift({
      id: foundry.utils.randomID(8),
      name,
      entries: [...this.roster.values()],
      hasDesign: !!this.network,
      npcRole: this.npcRole,
      supply: this.supply,
      iceKit: this.iceKit,
      formation: this.formation,
      rating: this.rating,
      netRating: this.netRating,
      partySize: this.partySize,
    });
    const kept = list.slice(0, 40);
    if (this.network) {
      try {
        await storeEncounter(
          kept[0].id,
          { mission: this.mission, tactic: this.tactic, network: this.network },
          kept.map((p) => p.id),
        );
      } catch (err) {
        return refuse(t(err.message) || err.message);
      }
    }
    await savePresets(kept);
    this.render();
    ui.notifications?.info(`Пресет «${name}» сохранён.`);
    return true;
  }

  static #onLoadPreset(_ev, target) {
    const id = target.dataset.presetId;
    const preset = readPresets().find((p) => p.id === id);
    if (!preset) return;
    this.roster.clear();
    const design = preset.hasDesign ? dbRead().encounters?.[id] : null;
    if (preset.hasDesign && !design)
      ui.notifications.warn(
        "У активного ведущего есть доступ к сетевой части пресета.",
      );
    this.mission = design?.mission ?? null;
    this.network = design?.network ?? null;
    this.tactic = design?.tactic ?? null;
    this.formation = preset.formation ?? 0;
    this.npcRole = preset.npcRole ?? "manual";
    this.supply = !!preset.supply;
    this.iceKit = preset.iceKit || "";
    this.partySize = preset.partySize ?? this.partySize;
    this.rating = preset.rating ?? 1;
    this.netRating = preset.netRating ?? 1;
    for (const e of preset.entries ?? []) {
      this.roster.set(e.key || e.uuid || e.name, { ...e });
    }
    this.render();
  }

  static async #onDeletePreset(_ev, target) {
    const id = target.dataset.presetId;
    const list = readPresets().filter((p) => p.id !== id);
    await savePresets(list);
    if (game.users.activeGM === game.user && dbRead().encounters?.[id])
      await storeEncounter(
        id,
        null,
        list.map((p) => p.id),
      );
    this.render();
  }

  static async #onSpawnAll() {
    if (!this.roster.size) return refuse("Состав столкновения пуст.");
    if (this.busy) return;
    this.busy = true;
    try {
      await spawnEncounterEntries([...this.roster.values()], {
        formation: this.formation,
        initiative: this.initiative,
        npcRole: this.npcRole,
        supply: this.supply,
        iceKit: this.iceKit,
        hidden: this.spawnHidden,
        addToCombat: this.addToCombat,
      });
    } catch (err) {
      ui.notifications.error(err.message);
    } finally {
      this.busy = false;
    }
    return true;
  }

  static #onOpenForgeMod() {
    feature("cpr-npc-forge")?.api?.toggle?.();
  }
}

export default EncounterBuilderApp;
