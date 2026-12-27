import { feature } from "../../night-city/registry.js";
/**
 * Campaign Hub & 30-Second End-of-Session Wizard for Cyberpunk RED / 2077:
 *  - Tab 1: Session Plan (Lazy DM + 8-step Episode Beat Launcher + Secrets checklist)
 *  - Tab 2: Auto-Chronicle & Discord Markdown / Journal export
 *  - Tab 3: NPC CRM (`flags["cyberpunk-red-core"].npcMeta` + live non-rerendering filter + Agent bridge)
 *  - Tab 4: Campaign Arcs & Fronts (checking a portent auto-ticks its linked Progress Clock)
 */

import {
  CSS_ROOT,
  SYSTEM_ID,
  TEMPLATE_BASE,
  compareRu,
  esc,
  normName,
  refuse,
  safeImg,
  setting,
} from "../core/util.js";
import { setWorldSetting } from "../core/sockets.js";
import { callAppAction } from "../core/app-registry.js";
import { t as relationsText } from "../relations/labels.js";
import SystemAdapter from "../system-adapter.js";
import { CPR_NIGHT_CITY_WEATHER } from "../cpr-adapter-data.js";
import { readClocksStore, tickClock } from "./clocks-timers.js";
import { broadcastGmSound, playMoodPlaylist } from "./soundboard.js";
import { showArtSpotlight } from "./handouts-spotlight.js";

const { ApplicationV2, HandlebarsApplicationMixin, DialogV2 } =
  foundry.applications.api;

export const CAMPAIGN_HUB_ID = `${SYSTEM_ID}-campaign-hub`;
export const CAMPAIGN_HUB_SETTING = "campaignHub";

const NPC_STATUS_LABELS = Object.freeze({
  alive: "Жив",
  ally: "Союзник",
  hostile: "Враг",
  missing: "Пропал",
  dead: "Мёртв",
});

const ATTITUDE_LABELS = Object.freeze({
  "-2": "Враждебен (−2)",
  "-1": "Недоверчив (−1)",
  0: "Нейтрален (0)",
  1: "Дружелюбен (+1)",
  2: "Лоялен (+2)",
});

const DEFAULT_HUB_STATE = Object.freeze({
  v: 1,
  sessionNo: 1,
  sessionTitle: "Контракт в Найт-Сити",
  strongStart: "",
  beats: [],
  secrets: [],
  log: [],
  arcs: [],
});

export function readCampaignHub() {
  const raw = setting(CAMPAIGN_HUB_SETTING, null);
  if (raw && typeof raw === "object") {
    return {
      ...foundry.utils.deepClone(DEFAULT_HUB_STATE),
      ...foundry.utils.deepClone(raw),
    };
  }
  return foundry.utils.deepClone(DEFAULT_HUB_STATE);
}

export async function saveCampaignHub(state) {
  if (!game.user?.isGM) return;
  await setWorldSetting(CAMPAIGN_HUB_SETTING, {
    ...DEFAULT_HUB_STATE,
    ...state,
    v: 1,
  });
}

/** Append an entry to the session auto-chronicle (GM only). */
export async function appendSessionLog(text, kind = "note") {
  if (!game.user?.isGM) return;
  const clean = String(text ?? "").trim();
  if (!clean) return;
  const hub = readCampaignHub();
  const timeLabel = new Date().toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
  });
  hub.log = Array.isArray(hub.log) ? hub.log : [];
  hub.log.unshift({
    id: foundry.utils.randomID(8),
    time: timeLabel,
    worldDate: SystemAdapter.getDateLabel(),
    kind,
    text: clean,
  });
  if (hub.log.length > 200) hub.log.length = 200;
  await saveCampaignHub(hub);
}

/**
 * 8-step Episode Beat Launcher:
 * 1. Scene transfer, 2. Darkness (v14 environment.darknessLevel), 3. Weather,
 * 4. Playlist, 5. SFX, 6. Encounter preset spawn, 7. Art Spotlight, 8. Tick Clock.
 */
export async function launchSessionBeatById(beatId) {
  if (!game.user?.isGM) return refuse("Запуск эпизодов — только для ведущего.");
  const hub = readCampaignHub();
  const beat = (hub.beats ?? []).find((b) => b.id === beatId);
  if (!beat) return refuse("Эпизод не найден.");

  const summary = [];

  // 1. Scene activation & party transfer
  let targetScene = canvas?.scene ?? null;
  if (beat.sceneId) {
    const sc = game.scenes?.get(beat.sceneId);
    if (sc) {
      await SystemAdapter.transferPartyToScene(sc);
      targetScene = sc;
      summary.push(`сцена «${sc.name}»`);
    }
  }

  // 2. Darkness level (Foundry v14 environment.darknessLevel)
  if (
    targetScene &&
    beat.darkness !== "" &&
    beat.darkness !== null &&
    beat.darkness !== undefined &&
    Number.isFinite(Number(beat.darkness))
  ) {
    const dark = Math.clamp(Number(beat.darkness), 0, 1);
    await targetScene.update({ "environment.darknessLevel": dark });
    summary.push(`тьма ${Math.round(dark * 100)}%`);
  }

  // 3. Night City Weather
  if (beat.weatherKey) {
    const w = await SystemAdapter.setWeather(beat.weatherKey, {
      announce: true,
    });
    if (w) summary.push(`погода «${w.label}»`);
  }

  // 4. Mood Playlist
  if (beat.playlistId) {
    const pl = await playMoodPlaylist(beat.playlistId, { stopOthers: true });
    if (pl) summary.push(`музыка «${pl.name}»`);
  }

  // 5. Broadcast SFX cue
  if (beat.sfxKey) {
    broadcastGmSound(beat.sfxKey);
    summary.push(`звук ${beat.sfxKey}`);
  }

  // 6. Encounter preset spawn
  if (beat.encounterName) {
    const { spawnEncounterPresetByName } =
      await import("./encounter-builder.js");
    const spawned = await spawnEncounterPresetByName(beat.encounterName);
    if (spawned) summary.push(`отряд «${beat.encounterName}»`);
  }

  // 7. Art Spotlight
  if (beat.artImg) {
    await showArtSpotlight({
      img: beat.artImg,
      title: beat.title,
      subtitle: beat.note || "",
    });
    summary.push("арт-спотлайт");
  }

  // 8. Linked Progress Clock +1
  if (beat.clockId) {
    await tickClock(beat.clockId, 1);
    summary.push("часы +1");
  }

  beat.done = true;
  await saveCampaignHub(hub);
  await appendSessionLog(
    `Эпизод «${beat.title}»${summary.length ? ` (${summary.join(", ")})` : ""}`,
    "beat",
  );
  ui.notifications?.info(
    `Эпизод «${beat.title}» запущен${summary.length ? `: ${summary.join(" · ")}` : ""}.`,
  );
  return beat;
}

/** Build Discord-ready Markdown recap of the current session. */
export function buildSessionDiscordMarkdown(
  hub = readCampaignHub(),
  extraNote = "",
) {
  const lines = [
    `## Сессия ${hub.sessionNo}: ${hub.sessionTitle || "Хроника Найт-Сити"}`,
    `_${SystemAdapter.getDateLabel()}_`,
    "",
  ];
  if (extraNote.trim()) {
    lines.push(extraNote.trim(), "");
  }
  if (hub.strongStart?.trim()) {
    lines.push(`**Завязка:** ${hub.strongStart.trim()}`, "");
  }
  const doneBeats = (hub.beats ?? []).filter((b) => b.done);
  if (doneBeats.length) {
    lines.push("**Ключевые сцены:**");
    for (const b of doneBeats) lines.push(`- ${b.title}`);
    lines.push("");
  }
  const logs = [...(hub.log ?? [])].reverse();
  if (logs.length) {
    lines.push("**События сессии:**");
    for (const entry of logs) {
      lines.push(`- \`${entry.time}\` ${entry.text}`);
    }
    lines.push("");
  }
  const revealedSecrets = (hub.secrets ?? []).filter((s) => s.revealed);
  if (revealedSecrets.length) {
    lines.push("**Раскрытые улики:**");
    for (const s of revealedSecrets) lines.push(`- ${s.text}`);
    lines.push("");
  }
  return lines.join("\n").trim();
}

/** 30-second End-of-Session Wizard. */
export async function openEndSessionWizard() {
  if (!game.user?.isGM) {
    return refuse("Завершение сессии — только для ведущего.");
  }
  const hub = readCampaignHub();
  const clocks = readClocksStore().clocks ?? [];
  const party = SystemAdapter.getPartyActors();
  const clockChecks = clocks
    .filter((c) => c.filled < c.segments)
    .map(
      (c) => `<label class="gmc-check-row">
        <input type="checkbox" name="tickClock" value="${esc(c.id)}">
        <span>${esc(c.name)} (${c.filled}/${c.segments}) → +1</span>
      </label>`,
    )
    .join("");

  const result = await DialogV2.wait({
    window: {
      title: `Завершение сессии #${hub.sessionNo} (30 сек.)`,
      icon: "fa-solid fa-flag-checkered",
    },
    classes: ["cpr", CSS_ROOT],
    position: { width: 520 },
    content: `<div class="gmc-form">
      <div class="gmc-grid-2">
        <label>IP каждому бегущему (${party.length})
          <input type="number" name="ip" value="60" min="0" step="10">
        </label>
        <label>Евробаксы (eb, сумма на отряд)
          <input type="number" name="coins" value="0" min="0" step="100">
        </label>
      </div>
      <div class="gmc-grid-2">
        <label>Репутация (±)
          <input type="number" name="rep" value="0" min="-5" max="5">
        </label>
        <label>Название следующей сессии
          <input type="text" name="nextTitle" value="Сессия ${hub.sessionNo + 1}">
        </label>
      </div>
      <label class="gmc-check-row"><input type="checkbox" name="resetLuck" checked> Восстановить Удачу (LUCK) к следующей сессии</label>
      <label>Итоговая заметка / клиффхэнгер
        <textarea name="summary" rows="3" placeholder="Чем закончилась сессия и на чём остановился отряд..."></textarea>
      </label>
      ${clockChecks ? `<div><strong>Подвинуть Часы прогресса (+1):</strong>${clockChecks}</div>` : ""}
      <div class="gmc-grid-2">
        <label class="gmc-check-row"><input type="checkbox" name="copyDiscord" checked> Скопировать отчёт для Discord</label>
        <label class="gmc-check-row"><input type="checkbox" name="saveJournal" checked> Сохранить в Журнал мира</label>
      </div>
      <label class="gmc-check-row"><input type="checkbox" name="rollover" checked> Перейти к сессии #${hub.sessionNo + 1} (перенести нераскрытые улики)</label>
    </div>`,
    buttons: [
      {
        action: "finish",
        label: "Завершить сессию",
        icon: "fa-solid fa-flag-checkered",
        default: true,
        callback: (_ev, _btn, dlg) => {
          const root = dlg.element;
          return {
            ip: Number(root.querySelector('[name="ip"]')?.value) || 0,
            coins: Number(root.querySelector('[name="coins"]')?.value) || 0,
            rep: Number(root.querySelector('[name="rep"]')?.value) || 0,
            resetLuck: Boolean(
              root.querySelector('[name="resetLuck"]')?.checked,
            ),
            summary: root.querySelector('[name="summary"]')?.value ?? "",
            nextTitle:
              root.querySelector('[name="nextTitle"]')?.value?.trim() || "",
            tickClockIds: [
              ...root.querySelectorAll('[name="tickClock"]:checked'),
            ].map((el) => el.value),
            copyDiscord: Boolean(
              root.querySelector('[name="copyDiscord"]')?.checked,
            ),
            saveJournal: Boolean(
              root.querySelector('[name="saveJournal"]')?.checked,
            ),
            rollover: Boolean(root.querySelector('[name="rollover"]')?.checked),
          };
        },
      },
      { action: "cancel", label: "Отмена", callback: () => false },
    ],
    rejectClose: false,
  });

  if (!result) return null;

  // 1. Grant rewards
  if (
    party.length &&
    (result.ip > 0 || result.coins > 0 || result.rep !== 0 || result.resetLuck)
  ) {
    await callAppAction("grantPartyReward", party, {
      ip: result.ip,
      coins: result.coins,
      rep: result.rep,
      split: true,
      resetLuck: result.resetLuck,
      reason: `Итог сессии #${hub.sessionNo}`,
    });
  }

  // 2. Tick selected clocks
  for (const cid of result.tickClockIds) {
    await tickClock(cid, 1);
  }

  // 3. Build Markdown recap
  const freshHub = readCampaignHub();
  const md = buildSessionDiscordMarkdown(freshHub, result.summary);

  if (result.copyDiscord) {
    try {
      await navigator.clipboard.writeText(md);
      ui.notifications?.info(
        "Отчёт сессии скопирован в буфер (Discord Markdown).",
      );
    } catch {
      ui.notifications?.warn(
        "Не удалось скопировать в буфер — откройте Хронику.",
      );
    }
  }

  if (result.saveJournal) {
    const html = `<p>${esc(md).replace(/\n/g, "<br>")}</p>`;
    await game.journal.documentClass.create({
      name: `Хроника: Сессия ${freshHub.sessionNo} — ${freshHub.sessionTitle || "Найт-Сити"}`,
      pages: [
        {
          name: `Сессия ${freshHub.sessionNo}`,
          type: "text",
          text: { content: html, format: 1 },
        },
      ],
    });
    ui.notifications?.info("Хроника сессии сохранена в Журнал мира.");
  }

  // 4. Rollover to Session N + 1
  if (result.rollover) {
    freshHub.sessionNo = (Number(freshHub.sessionNo) || 1) + 1;
    freshHub.sessionTitle = result.nextTitle || `Сессия ${freshHub.sessionNo}`;
    freshHub.strongStart = result.summary.trim();
    freshHub.beats = (freshHub.beats ?? []).filter((b) => !b.done);
    freshHub.secrets = (freshHub.secrets ?? []).filter((s) => !s.revealed);
    freshHub.log = [];
    await saveCampaignHub(freshHub);
  }

  return freshHub;
}

/* -------------------------------------------------------------------------- */
/*  Campaign Hub ApplicationV2                                                */
/* -------------------------------------------------------------------------- */

export class CampaignHubApp extends HandlebarsApplicationMixin(ApplicationV2) {
  activeTab = "plan";

  npcQuery = "";

  #saveTimer = null;

  #pendingPatch = null;

  static DEFAULT_OPTIONS = {
    id: CAMPAIGN_HUB_ID,
    classes: ["cpr", CSS_ROOT],
    window: {
      title: "Пульт кампании — Cyberpunk RED / 2077",
      icon: "fa-solid fa-folder-tree",
      resizable: true,
    },
    position: { width: 880, height: 680 },
    actions: {
      switchTab: CampaignHubApp.#onSwitchTab,
      openRelations: () => callAppAction("openRelations"),
      endSession: CampaignHubApp.#onEndSession,
      addBeat: CampaignHubApp.#onAddBeat,
      editBeat: CampaignHubApp.#onEditBeat,
      launchBeat: CampaignHubApp.#onLaunchBeat,
      toggleBeat: CampaignHubApp.#onToggleBeat,
      deleteBeat: CampaignHubApp.#onDeleteBeat,
      addSecret: CampaignHubApp.#onAddSecret,
      toggleSecret: CampaignHubApp.#onToggleSecret,
      deleteSecret: CampaignHubApp.#onDeleteSecret,
      addLogEntry: CampaignHubApp.#onAddLogEntry,
      deleteLogEntry: CampaignHubApp.#onDeleteLogEntry,
      copyDiscord: CampaignHubApp.#onCopyDiscord,
      saveLogJournal: CampaignHubApp.#onSaveLogJournal,
      editNpcMeta: CampaignHubApp.#onEditNpcMeta,
      openNpcForge: CampaignHubApp.#onOpenNpcForge,
      openNpcSheet: CampaignHubApp.#onOpenNpcSheet,
      spotlightNpc: CampaignHubApp.#onSpotlightNpc,
      spawnNpcToken: CampaignHubApp.#onSpawnNpcToken,
      syncNpcAgent: CampaignHubApp.#onSyncNpcAgent,
      addArc: CampaignHubApp.#onAddArc,
      deleteArc: CampaignHubApp.#onDeleteArc,
      addPortent: CampaignHubApp.#onAddPortent,
      togglePortent: CampaignHubApp.#onTogglePortent,
      deletePortent: CampaignHubApp.#onDeletePortent,
    },
  };

  static PARTS = {
    main: {
      template: `${TEMPLATE_BASE}/apps/gm-console/campaign-hub.hbs`,
      scrollable: [".gmc-scroll"],
    },
  };

  static open(tab = null) {
    if (!game.user?.isGM) {
      refuse("Пульт кампании доступен только ведущему.");
      return null;
    }
    const existing = foundry.applications.instances?.get(CAMPAIGN_HUB_ID);
    if (existing) {
      if (tab) existing.activeTab = tab;
      existing.render({ force: true });
      existing.bringToFront();
      return existing;
    }
    const app = new this();
    if (tab) app.activeTab = tab;
    app.render({ force: true });
    return app;
  }

  async _prepareContext() {
    const hub = readCampaignHub();
    const clocks = readClocksStore().clocks ?? [];
    const clockById = new Map(clocks.map((c) => [c.id, c]));

    const beats = (hub.beats ?? []).map((b) => {
      const tags = [];
      if (b.sceneId) {
        const sc = game.scenes?.get(b.sceneId);
        if (sc) tags.push(`Сцена: ${sc.name}`);
      }
      if (b.weatherKey) tags.push(`Погода: ${b.weatherKey}`);
      if (b.playlistId) {
        const pl = game.playlists?.get(b.playlistId);
        if (pl) tags.push(`Музыка: ${pl.name}`);
      }
      if (b.sfxKey) tags.push(`SFX: ${b.sfxKey}`);
      if (b.encounterName) tags.push(`Отряд: ${b.encounterName}`);
      if (b.artImg) tags.push("Арт");
      if (b.clockId && clockById.has(b.clockId)) {
        tags.push(`Часы: ${clockById.get(b.clockId).name}`);
      }
      return { ...b, tags };
    });

    const forgeMod = feature("cpr-npc-forge");
    const agentMod = feature("cpr-agent-net");
    const canSyncAgent = Boolean(
      forgeMod?.active &&
      agentMod?.active &&
      typeof forgeMod.api?.syncToAgentPhone === "function",
    );

    const npcs = (game.actors?.contents ?? [])
      .filter((a) => SystemAdapter.isNpcOrMonster(a))
      .map((a) => {
        const meta = a.getFlag(SYSTEM_ID, "npcMeta") ?? {};
        const statusKey = meta.status || "alive";
        const attKey = String(meta.attitude ?? 0);
        return {
          id: a.id,
          name: a.name,
          img: safeImg(a.img, "icons/svg/mystery-man.svg"),
          type: a.type,
          location: meta.location || "",
          faction: meta.faction || "",
          role: meta.role || "",
          voice: meta.voice || "",
          statusLabel: NPC_STATUS_LABELS[statusKey] ?? statusKey,
          statusKey,
          attitudeLabel: ATTITUDE_LABELS[attKey] ?? attKey,
          debts: meta.debts || "",
          notes: meta.notes || "",
          search: normName(
            `${a.name} ${meta.location || ""} ${meta.faction || ""} ${meta.role || ""} ${meta.voice || ""} ${meta.notes || ""}`,
          ),
        };
      })
      .sort((a, b) => compareRu(a.name, b.name));

    const arcs = (hub.arcs ?? []).map((arc) => {
      const clk = arc.clockId ? clockById.get(arc.clockId) : null;
      return {
        ...arc,
        clockLabel: clk ? `${clk.name} (${clk.filled}/${clk.segments})` : "",
        portents: Array.isArray(arc.portents) ? arc.portents : [],
      };
    });

    return {
      activeTab: this.activeTab,
      isPlan: this.activeTab === "plan",
      isLog: this.activeTab === "log",
      isNpcs: this.activeTab === "npcs",
      relationsLabel: relationsText("links"),
      isArcs: this.activeTab === "arcs",
      hub,
      beats,
      secrets: hub.secrets ?? [],
      log: hub.log ?? [],
      npcs,
      npcQuery: this.npcQuery,
      canSyncAgent,
      arcs,
    };
  }

  _onRender() {
    const root = this.element;
    if (!root) return;

    // Bind debounced plan fields (sessionTitle, sessionNo, strongStart)
    for (const field of root.querySelectorAll("[data-hub-field]")) {
      if (field.dataset.gmcBound) continue;
      field.dataset.gmcBound = "1";
      field.addEventListener("input", () => {
        const key = field.dataset.hubField;
        const val =
          key === "sessionNo"
            ? Math.max(1, Number.parseInt(field.value, 10) || 1)
            : field.value;
        this.#pendingPatch = { ...(this.#pendingPatch ?? {}), [key]: val };
        clearTimeout(this.#saveTimer);
        this.#saveTimer = setTimeout(() => {
          this.#flushHubPatch().catch(() => {});
        }, 600);
      });
    }

    // Bind non-rerendering NPC CRM search
    const npcSearch = root.querySelector('[data-hub="npc-search"]');
    if (npcSearch && !npcSearch.dataset.gmcBound) {
      npcSearch.dataset.gmcBound = "1";
      npcSearch.addEventListener("input", () => {
        this.npcQuery = npcSearch.value;
        this.#filterNpcRows();
      });
    }
    if (this.npcQuery) this.#filterNpcRows();
  }

  async #flushHubPatch() {
    clearTimeout(this.#saveTimer);
    this.#saveTimer = null;
    const patch = this.#pendingPatch;
    this.#pendingPatch = null;
    if (!patch || !game.user?.isGM) return;
    const hub = readCampaignHub();
    Object.assign(hub, patch);
    await saveCampaignHub(hub);
  }

  async close(options = {}) {
    await this.#flushHubPatch();
    return super.close(options);
  }

  #filterNpcRows() {
    const root = this.element;
    if (!root) return;
    const q = normName(this.npcQuery);
    for (const card of root.querySelectorAll(".gmc-npc-card")) {
      const hay = card.dataset.search || "";
      card.hidden = Boolean(q && !hay.includes(q));
    }
  }

  /* ------------------------------------------------------------------------ */
  /*  Action Handlers                                                         */
  /* ------------------------------------------------------------------------ */

  static async #onSwitchTab(_ev, target) {
    const tab = target.dataset.tab;
    if (!tab || tab === this.activeTab) return;
    await this.#flushHubPatch();
    this.activeTab = tab;
    this.render();
  }

  static async #onEndSession() {
    await this.#flushHubPatch();
    await openEndSessionWizard();
  }

  static async #openBeatDialog(existing = null) {
    const scenes = [...(game.scenes ?? [])];
    const playlists = [...(game.playlists ?? [])];
    const clocks = readClocksStore().clocks ?? [];
    const presets = setting("encounterPresets", { list: [] })?.list ?? [];
    const sfxItems = SystemAdapter.getSfxGroups().flatMap((g) => g.items);

    const opt = (list, selected, getVal, getLbl) =>
      `<option value="">— не менять —</option>` +
      list
        .map(
          (item) =>
            `<option value="${esc(getVal(item))}"${getVal(item) === selected ? " selected" : ""}>${esc(getLbl(item))}</option>`,
        )
        .join("");

    const b = existing ?? {
      title: "",
      sceneId: "",
      darkness: "",
      weatherKey: "",
      playlistId: "",
      sfxKey: "",
      encounterName: "",
      artImg: "",
      clockId: "",
      note: "",
    };

    return DialogV2.wait({
      window: {
        title: existing ? "Редактировать эпизод" : "Новый эпизод / сцена",
        icon: "fa-solid fa-clapperboard",
      },
      classes: ["cpr", CSS_ROOT],
      position: { width: 520 },
      content: `<div class="gmc-form">
        <label>Название эпизода <input type="text" name="title" value="${esc(b.title)}" placeholder="Засада в доках Уотсона"></label>
        <div class="gmc-grid-2">
          <label>1. Сцена <select name="sceneId">${opt(
            scenes,
            b.sceneId,
            (s) => s.id,
            (s) => s.name,
          )}</select></label>
          <label>2. Уровень темноты (0..1) <input type="number" name="darkness" value="${esc(b.darkness)}" min="0" max="1" step="0.1" placeholder="пусто = не менять"></label>
        </div>
        <div class="gmc-grid-2">
          <label>3. Погода НС <select name="weatherKey">${opt(
            CPR_NIGHT_CITY_WEATHER,
            b.weatherKey,
            (w) => w.key,
            (w) => w.label,
          )}</select></label>
          <label>4. Плейлист <select name="playlistId">${opt(
            playlists,
            b.playlistId,
            (p) => p.id,
            (p) => p.name,
          )}</select></label>
        </div>
        <div class="gmc-grid-2">
          <label>5. Звуковой сигнал (SFX) <select name="sfxKey">${opt(
            sfxItems,
            b.sfxKey,
            (s) => s.key,
            (s) => s.label,
          )}</select></label>
          <label>6. Пресет столкновения <select name="encounterName">${opt(
            presets,
            b.encounterName,
            (p) => p.name,
            (p) => p.name,
          )}</select></label>
        </div>
        <div class="gmc-grid-2">
          <label>7. Арт-спотлайт (путь/URL) <input type="text" name="artImg" value="${esc(b.artImg)}" placeholder="icons/... или https://..."></label>
          <label>8. Подвинуть Часы (+1) <select name="clockId">${opt(
            clocks,
            b.clockId,
            (c) => c.id,
            (c) => c.name,
          )}</select></label>
        </div>
        <label>Заметка ведущему <input type="text" name="note" value="${esc(b.note)}" placeholder="Ключевые детали или подпись арта"></label>
      </div>`,
      buttons: [
        {
          action: "save",
          label: "Сохранить",
          default: true,
          callback: (_ev, _btn, dlg) => {
            const r = dlg.element;
            const title = r.querySelector('[name="title"]')?.value?.trim();
            if (!title) return false;
            return {
              id: b.id || foundry.utils.randomID(8),
              done: Boolean(b.done),
              title,
              sceneId: r.querySelector('[name="sceneId"]')?.value ?? "",
              darkness: r.querySelector('[name="darkness"]')?.value ?? "",
              weatherKey: r.querySelector('[name="weatherKey"]')?.value ?? "",
              playlistId: r.querySelector('[name="playlistId"]')?.value ?? "",
              sfxKey: r.querySelector('[name="sfxKey"]')?.value ?? "",
              encounterName:
                r.querySelector('[name="encounterName"]')?.value ?? "",
              artImg: r.querySelector('[name="artImg"]')?.value?.trim() ?? "",
              clockId: r.querySelector('[name="clockId"]')?.value ?? "",
              note: r.querySelector('[name="note"]')?.value?.trim() ?? "",
            };
          },
        },
        { action: "cancel", label: "Отмена", callback: () => false },
      ],
      rejectClose: false,
    });
  }

  static async #onAddBeat() {
    const beat = await CampaignHubApp.#openBeatDialog(null);
    if (!beat) return;
    const hub = readCampaignHub();
    hub.beats = [...(hub.beats ?? []), beat];
    await saveCampaignHub(hub);
  }

  static async #onEditBeat(_ev, target) {
    const id = target.dataset.beatId;
    const hub = readCampaignHub();
    const existing = (hub.beats ?? []).find((b) => b.id === id);
    if (!existing) return;
    const updated = await CampaignHubApp.#openBeatDialog(existing);
    if (!updated) return;
    hub.beats = hub.beats.map((b) => (b.id === id ? updated : b));
    await saveCampaignHub(hub);
  }

  static async #onLaunchBeat(_ev, target) {
    await launchSessionBeatById(target.dataset.beatId);
  }

  static async #onToggleBeat(_ev, target) {
    const id = target.dataset.beatId;
    const hub = readCampaignHub();
    const beat = (hub.beats ?? []).find((b) => b.id === id);
    if (!beat) return;
    beat.done = !beat.done;
    await saveCampaignHub(hub);
  }

  static async #onDeleteBeat(_ev, target) {
    const id = target.dataset.beatId;
    const hub = readCampaignHub();
    hub.beats = (hub.beats ?? []).filter((b) => b.id !== id);
    await saveCampaignHub(hub);
  }

  static async #onAddSecret() {
    const text = await DialogV2.wait({
      window: { title: "Добавить тайну / улику", icon: "fa-solid fa-key" },
      classes: ["cpr", CSS_ROOT],
      content: `<div class="gmc-form"><label>Текст тайны или улики <textarea name="text" rows="3"></textarea></label></div>`,
      buttons: [
        {
          action: "add",
          label: "Добавить",
          default: true,
          callback: (_ev, _btn, dlg) =>
            dlg.element.querySelector('[name="text"]')?.value?.trim() || null,
        },
        { action: "cancel", label: "Отмена", callback: () => false },
      ],
      rejectClose: false,
    });
    if (!text) return;
    const hub = readCampaignHub();
    hub.secrets = [
      ...(hub.secrets ?? []),
      { id: foundry.utils.randomID(8), text, revealed: false },
    ];
    await saveCampaignHub(hub);
  }

  static async #onToggleSecret(_ev, target) {
    const id = target.dataset.secretId;
    const hub = readCampaignHub();
    const sec = (hub.secrets ?? []).find((s) => s.id === id);
    if (!sec) return;
    sec.revealed = !sec.revealed;
    await saveCampaignHub(hub);
  }

  static async #onDeleteSecret(_ev, target) {
    const id = target.dataset.secretId;
    const hub = readCampaignHub();
    hub.secrets = (hub.secrets ?? []).filter((s) => s.id !== id);
    await saveCampaignHub(hub);
  }

  static async #onAddLogEntry() {
    const inp = this.element?.querySelector('[data-hub="new-log"]');
    const text = inp?.value?.trim() || "";
    if (!text) return;
    if (inp) inp.value = "";
    await appendSessionLog(text, "manual");
  }

  static async #onDeleteLogEntry(_ev, target) {
    const id = target.dataset.logId;
    const hub = readCampaignHub();
    hub.log = (hub.log ?? []).filter((l) => l.id !== id);
    await saveCampaignHub(hub);
  }

  static async #onCopyDiscord() {
    const md = buildSessionDiscordMarkdown();
    try {
      await navigator.clipboard.writeText(md);
      ui.notifications?.info("Хроника скопирована в буфер (Discord Markdown).");
    } catch {
      ui.notifications?.warn("Браузер запретил доступ к буферу обмена.");
    }
  }

  static async #onSaveLogJournal() {
    const hub = readCampaignHub();
    const md = buildSessionDiscordMarkdown(hub);
    await game.journal.documentClass.create({
      name: `Хроника: Сессия ${hub.sessionNo} — ${hub.sessionTitle || "Найт-Сити"}`,
      pages: [
        {
          name: `Сессия ${hub.sessionNo}`,
          type: "text",
          text: {
            content: `<p>${esc(md).replace(/\n/g, "<br>")}</p>`,
            format: 1,
          },
        },
      ],
    });
    ui.notifications?.info("Хроника сохранена в Журнал мира.");
  }

  static async #onEditNpcMeta(_ev, target) {
    const actor = game.actors?.get(target.dataset.actorId);
    if (!actor) return;
    const m = actor.getFlag(SYSTEM_ID, "npcMeta") ?? {};
    const statusOpts = Object.entries(NPC_STATUS_LABELS)
      .map(
        ([k, v]) =>
          `<option value="${k}"${(m.status || "alive") === k ? " selected" : ""}>${esc(v)}</option>`,
      )
      .join("");
    const attOpts = Object.entries(ATTITUDE_LABELS)
      .map(
        ([k, v]) =>
          `<option value="${k}"${String(m.attitude ?? 0) === k ? " selected" : ""}>${esc(v)}</option>`,
      )
      .join("");

    const next = await DialogV2.wait({
      window: {
        title: `Досье НИП: ${actor.name}`,
        icon: "fa-solid fa-id-card-clip",
      },
      classes: ["cpr", CSS_ROOT],
      position: { width: 460 },
      content: `<div class="gmc-form">
        <div class="gmc-grid-2">
          <label>Район / Локация <input type="text" name="location" value="${esc(m.location || "")}"></label>
          <label>Фракция / Банда <input type="text" name="faction" value="${esc(m.faction || "")}"></label>
        </div>
        <div class="gmc-grid-2">
          <label>Роль / Профессия <input type="text" name="role" value="${esc(m.role || "")}"></label>
          <label>Голос / Манера <input type="text" name="voice" value="${esc(m.voice || "")}"></label>
        </div>
        <div class="gmc-grid-2">
          <label>Статус <select name="status">${statusOpts}</select></label>
          <label>Отношение <select name="attitude">${attOpts}</select></label>
        </div>
        <label>Долги / Услуги <input type="text" name="debts" value="${esc(m.debts || "")}"></label>
        <label>Секреты и заметки <textarea name="notes" rows="3">${esc(m.notes || "")}</textarea></label>
      </div>`,
      buttons: [
        {
          action: "save",
          label: "Сохранить",
          default: true,
          callback: (_ev, _btn, dlg) => {
            const r = dlg.element;
            return {
              location:
                r.querySelector('[name="location"]')?.value?.trim() ?? "",
              faction: r.querySelector('[name="faction"]')?.value?.trim() ?? "",
              role: r.querySelector('[name="role"]')?.value?.trim() ?? "",
              voice: r.querySelector('[name="voice"]')?.value?.trim() ?? "",
              status: r.querySelector('[name="status"]')?.value ?? "alive",
              attitude:
                Number(r.querySelector('[name="attitude"]')?.value) || 0,
              debts: r.querySelector('[name="debts"]')?.value?.trim() ?? "",
              notes: r.querySelector('[name="notes"]')?.value?.trim() ?? "",
            };
          },
        },
        { action: "cancel", label: "Отмена", callback: () => false },
      ],
      rejectClose: false,
    });
    if (!next) return;
    await actor.setFlag(SYSTEM_ID, "npcMeta", next);
    this.render();
  }

  static async #onOpenNpcForge() {
    await callAppAction("openNpcForge");
  }

  static #onOpenNpcSheet(_ev, target) {
    game.actors?.get(target.dataset.actorId)?.sheet?.render(true);
  }

  static async #onSpotlightNpc(_ev, target) {
    const actor = game.actors?.get(target.dataset.actorId);
    if (!actor) return;
    const meta = actor.getFlag(SYSTEM_ID, "npcMeta") ?? {};
    await showArtSpotlight({
      img: actor.img,
      title: actor.name,
      subtitle: [meta.role, meta.faction].filter(Boolean).join(" · "),
    });
  }

  static async #onSpawnNpcToken(_ev, target) {
    const actor = game.actors?.get(target.dataset.actorId);
    if (!actor || !canvas?.scene) {
      refuse("Откройте сцену, чтобы выставить токен.");
      return;
    }
    await SystemAdapter.spawnActorTokenAtView(actor);
    ui.notifications?.info(`Токен «${actor.name}» выставлен на сцену.`);
  }

  static async #onSyncNpcAgent(_ev, target) {
    const actor = game.actors?.get(target.dataset.actorId);
    const forgeMod = feature("cpr-npc-forge");
    if (
      !actor ||
      !forgeMod?.active ||
      typeof forgeMod.api?.syncToAgentPhone !== "function"
    ) {
      return;
    }
    await forgeMod.api.syncToAgentPhone(actor);
    ui.notifications?.info(
      `Контакт «${actor.name}» синхронизирован с Агентом.`,
    );
  }

  static async #onAddArc() {
    const clocks = readClocksStore().clocks ?? [];
    const clkOpts =
      `<option value="">— без привязки к часам —</option>` +
      clocks
        .map(
          (c) =>
            `<option value="${esc(c.id)}">${esc(c.name)} (${c.filled}/${c.segments})</option>`,
        )
        .join("");
    const arc = await DialogV2.wait({
      window: {
        title: "Новая сюжетная арка / фронт",
        icon: "fa-solid fa-fire",
      },
      classes: ["cpr", CSS_ROOT],
      content: `<div class="gmc-form">
        <label>Название фронта <input type="text" name="title" placeholder="Передел доков Арасакой"></label>
        <label>Фракция / Антагонист <input type="text" name="faction" placeholder="Arasaka / Maelstrom"></label>
        <label>Неизбежный исход (Doom) <input type="text" name="doom" placeholder="Район переходит под полный контроль"></label>
        <label>Связанные Часы прогресса <select name="clockId">${clkOpts}</select></label>
      </div>`,
      buttons: [
        {
          action: "save",
          label: "Создать",
          default: true,
          callback: (_ev, _btn, dlg) => {
            const r = dlg.element;
            const title = r.querySelector('[name="title"]')?.value?.trim();
            if (!title) return false;
            return {
              id: foundry.utils.randomID(8),
              title,
              faction: r.querySelector('[name="faction"]')?.value?.trim() ?? "",
              doom: r.querySelector('[name="doom"]')?.value?.trim() ?? "",
              clockId: r.querySelector('[name="clockId"]')?.value ?? "",
              portents: [],
            };
          },
        },
        { action: "cancel", label: "Отмена", callback: () => false },
      ],
      rejectClose: false,
    });
    if (!arc) return;
    const hub = readCampaignHub();
    hub.arcs = [...(hub.arcs ?? []), arc];
    await saveCampaignHub(hub);
  }

  static async #onDeleteArc(_ev, target) {
    const id = target.dataset.arcId;
    const hub = readCampaignHub();
    hub.arcs = (hub.arcs ?? []).filter((a) => a.id !== id);
    await saveCampaignHub(hub);
  }

  static async #onAddPortent(_ev, target) {
    const arcId = target.dataset.arcId;
    const text = await DialogV2.wait({
      window: {
        title: "Добавить знамение / шаг фронта",
        icon: "fa-solid fa-bolt",
      },
      classes: ["cpr", CSS_ROOT],
      content: `<div class="gmc-form"><label>Событие фронта <input type="text" name="text" placeholder="Исчезновение фиксера на границе Уотсона"></label></div>`,
      buttons: [
        {
          action: "add",
          label: "Добавить",
          default: true,
          callback: (_ev, _btn, dlg) =>
            dlg.element.querySelector('[name="text"]')?.value?.trim() || null,
        },
        { action: "cancel", label: "Отмена", callback: () => false },
      ],
      rejectClose: false,
    });
    if (!text) return;
    const hub = readCampaignHub();
    const arc = (hub.arcs ?? []).find((a) => a.id === arcId);
    if (!arc) return;
    arc.portents = [
      ...(arc.portents ?? []),
      { id: foundry.utils.randomID(8), text, done: false },
    ];
    await saveCampaignHub(hub);
  }

  static async #onTogglePortent(_ev, target) {
    const arcId = target.dataset.arcId;
    const portentId = target.dataset.portentId;
    const hub = readCampaignHub();
    const arc = (hub.arcs ?? []).find((a) => a.id === arcId);
    const p = (arc?.portents ?? []).find((x) => x.id === portentId);
    if (!arc || !p) return;
    p.done = !p.done;
    await saveCampaignHub(hub);
    // Checking a portent auto-ticks linked Progress Clock +1!
    if (p.done) {
      if (arc.clockId) await tickClock(arc.clockId, 1);
      await appendSessionLog(`Фронт «${arc.title}»: ${p.text}`, "front");
    }
  }

  static async #onDeletePortent(_ev, target) {
    const arcId = target.dataset.arcId;
    const portentId = target.dataset.portentId;
    const hub = readCampaignHub();
    const arc = (hub.arcs ?? []).find((a) => a.id === arcId);
    if (!arc) return;
    arc.portents = (arc.portents ?? []).filter((x) => x.id !== portentId);
    await saveCampaignHub(hub);
  }
}

export default CampaignHubApp;
