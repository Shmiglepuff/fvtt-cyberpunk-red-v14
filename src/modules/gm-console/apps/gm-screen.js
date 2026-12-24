import { mountMaster } from "../../combat/npc-panel.js";
import { mount } from "../nexus/view.js";
import {
  t as nexusText,
  title as sceneName,
  record,
  writeRecord,
} from "../nexus/store.js";
import { editCrew } from "../nexus/forms.js";
/**
 * GM Screen 2.0 (`Shift+G`) — Cyberdeck OS Unified 7-Tab Command Deck
 * for Cyberpunk RED / 2077 CEMK.
 *
 * 5 independent ApplicationV2 PARTS:
 *  - `head`: Cyberdeck OS telemetry header + 7-tab accessible tablist
 *  - `party`, `ref`, `gen`: Live 3-column GM desk (tab `desk`) — `party` refreshes
 *    independently via rAF without disturbing notes or generator search
 *  - `panel`: Full-width embedded workspaces for `npc`, `combat`, `clocks`,
 *    `audio`, `handouts`, and `campaign`
 */

import {
  CSS_ROOT,
  SYSTEM_ID,
  TEMPLATE_BASE,
  cleanHtml,
  compareRu,
  esc,
  formatEb,
  normName,
  partyActors,
  refuse,
  renderTemplate,
  safeImg,
  setting,
} from "../core/util.js";
import { registerChatAction } from "../core/chat-actions.js";
import { callAppAction } from "../core/app-registry.js";
import { setWorldSetting } from "../core/sockets.js";
import { postSimpleCard } from "../core/cards.js";
import SystemAdapter from "../system-adapter.js";
import { CPR_NIGHT_CITY_WEATHER } from "../cpr-adapter-data.js";
import {
  NPC_ARCHETYPES,
  NPC_FACTIONS,
  NPC_QUICK_PRESETS,
  NPC_STAT_KEYS,
  NPC_STAT_LABELS,
  NPC_THREAT_TIERS,
  buildSquadPlan,
  generateCprNpc,
  hydrateNpcBlueprint,
} from "../npc-generator-data.js";
import {
  QUICKHACKS_2077_CATALOG,
  getWorldEraMode,
  isEra2077,
} from "../../system/era-2077.js";
import {
  CLOCK_COLORS,
  createClock,
  deleteClock,
  readClocksStore,
  renderClockSvg,
  startCountdownTimer,
  stopCountdownTimer,
  tickClock,
  updateClockField,
} from "./clocks-timers.js";
import { broadcastGmSound, playMoodPlaylist } from "./soundboard.js";
import {
  HANDOUT_STYLES,
  readHandoutsArchive,
  showArtSpotlight,
  showGmHandout,
} from "./handouts-spotlight.js";
import {
  appendSessionLog,
  buildSessionDiscordMarkdown,
  launchSessionBeatById,
  readCampaignHub,
  saveCampaignHub,
} from "./campaign-hub.js";
import {
  spawnGeneratedNpcActor,
  whisperNpcBlueprintToGm,
} from "./npc-forge.js";
import { spawnEncounterPresetByName } from "./encounter-builder.js";

const { ApplicationV2, HandlebarsApplicationMixin, DialogV2 } =
  foundry.applications.api;

const GM_SCREEN_ID = `${SYSTEM_ID}-gm-screen`;

const PRIMARY_TABS = Object.freeze([
  {
    id: "desk",
    label: "Пульт",
    icon: "fa-solid fa-display",
    tooltip:
      "Отряд бегущих, справочник DV/дистанций, умные заметки и генераторы",
  },
  {
    id: "nexus",
    icon: "fa-solid fa-route",
    get label() {
      return nexusText("title");
    },
    get tooltip() {
      return nexusText("mapHint");
    },
  },
  {
    id: "director",
    icon: "fa-solid fa-clapperboard",
    get label() {
      return nexusText("director");
    },
    get tooltip() {
      return nexusText("directorHint");
    },
  },
  {
    id: "npc",
    label: "Генератор НПС",
    icon: "fa-solid fa-user-gear",
    tooltip:
      "Конструктор НПС по корбуку (13 архетипов × 17 фракций), 12 шаблонов и отряды",
  },
  {
    id: "combat",
    label: "Бой и Погоня",
    icon: "fa-solid fa-crosshairs",
    tooltip:
      "Молния, залпы, правка токенов, волны столкновений и розыск NCPD/MaxTac",
  },
  {
    id: "clocks",
    label: "Часы и Таймер",
    icon: "fa-solid fa-stopwatch",
    tooltip:
      "SVG-часы прогресса на канвасе и синхронный таймер обратного отсчёта",
  },
  {
    id: "audio",
    label: "Звук",
    icon: "fa-solid fa-volume-high",
    tooltip: "18 киберпанк-сигналов SFX и переключение плейлистов настроений",
  },
  {
    id: "handouts",
    label: "Раздатки",
    icon: "fa-solid fa-sd-card",
    tooltip: "Щепки данных, скримшиты N54, досье, шифры и Арт-спотлайт",
  },
  {
    id: "campaign",
    label: "Кампания",
    icon: "fa-solid fa-folder-tree",
    tooltip: "Эпизоды, тайны, авто-хроника Discord, Межсезонье и утилиты мира",
  },
]);

const CHASE_ALERT_TIERS = Object.freeze([
  {
    level: 0,
    label: "0★ Тихо",
    desc: "NCPD не в курсе. Обычный трафик Найт-Сити.",
  },
  {
    level: 1,
    label: "1★ Замечены",
    desc: "Ближайший патруль NCPD выезжает (2–3 раунда).",
  },
  {
    level: 2,
    label: "2★ Погоня",
    desc: "Патрульные машины перекрывают выезды сектора.",
  },
  {
    level: 3,
    label: "3★ Розыск",
    desc: "Броневики NCPD и дроны-разведчики в воздухе.",
  },
  {
    level: 4,
    label: "4★ Спецназ",
    desc: "Тяжёлый штурмовой отряд NCPD на зачистке.",
  },
  {
    level: 5,
    label: "5★ MAXTAC",
    desc: "АВИ MaxTac на подлёте! Киберпсихоз-группа.",
  },
]);

/* -------------------------------------------------------------------------- */
/*  Recursive RollTable draw (up to 4 levels) + GM Whisper Card               */
/* -------------------------------------------------------------------------- */

export async function drawDeep(table, depth = 0) {
  const draw = await table.roll({ recursive: false });
  const lines = [];
  for (const r of draw.results ?? []) {
    const uuid = r.documentUuid ?? "";
    if (r.type === "document" && uuid.includes("RollTable") && depth < 4) {
      const sub = await fromUuid(uuid).catch(() => null);
      if (sub) {
        lines.push({ sub: await drawDeep(sub, depth + 1) });
        continue;
      }
    }
    const rawName = r.name || r.text || "";
    const rawDesc = r.description ?? "";
    lines.push({
      name: rawName,
      description: rawDesc,
      link: r.type === "document" && uuid ? uuid : "",
    });
  }
  return {
    name: table.name,
    total: draw.roll?.total ?? "",
    lines,
  };
}

function normalizeCmpKey(str) {
  return String(str ?? "")
    .replace(/<[^>]+>/g, " ")
    .replace(/\[\[[^\]]*\]\]/g, " ")
    .replace(/[^а-яёa-z0-9]+/gi, " ")
    .trim()
    .toLowerCase();
}

function renderLinesHtml(lines) {
  const renderLine = (line) => {
    if (line.sub) {
      return `<li class="gmc-gmt-sub"><strong>${esc(line.sub.name)} <small>(${esc(line.sub.total)})</small></strong>${renderLinesHtml(line.sub.lines)}</li>`;
    }
    const cleanName = String(line.name ?? "")
      .replace(/<[^>]+>/g, "")
      .trim();
    if (line.link) {
      return `<li>@UUID[${esc(line.link)}]{${esc(cleanName || "Документ")}}</li>`;
    }
    if (!normalizeCmpKey(line.description)) {
      return `<li>${esc(cleanName)}</li>`;
    }
    const same =
      !cleanName ||
      normalizeCmpKey(line.description).startsWith(
        normalizeCmpKey(cleanName).slice(0, 16),
      );
    const safeDesc = cleanHtml(String(line.description));
    return same
      ? `<li>${safeDesc}</li>`
      : `<li><strong>${esc(cleanName)}</strong> — ${safeDesc}</li>`;
  };
  return `<ul class="gmc-gmt-lines">${lines.map(renderLine).join("")}</ul>`;
}

/** Roll a RollTable by UUID (recursively up to 4 levels) and whisper the result to the GM. */
export async function rollTableToGm(uuid) {
  if (!game.user?.isGM) {
    return refuse("Броски генераторов — только для ведущего.");
  }
  const table = await fromUuid(uuid).catch(() => null);
  if (!table) return refuse("Таблица не найдена.");
  const result = await drawDeep(table);
  const linesHtml = renderLinesHtml(result.lines);
  const content = await renderTemplate(
    `systems/${SYSTEM_ID}/templates/chat/gm-console/gm-table.hbs`,
    {
      name: result.name,
      total: result.total,
      linesHtml,
    },
  );
  await ChatMessage.create({
    content,
    whisper: ChatMessage.getWhisperRecipients("GM").map((u) => u.id),
    speaker: { alias: "Экран ведущего" },
    flags: {
      [SYSTEM_ID]: {
        gmTable: {
          name: result.name,
          total: result.total,
          linesHtml,
        },
      },
    },
  });
  return result;
}

/* -------------------------------------------------------------------------- */
/*  Secret Group Check (whispered summary card to GM)                         */
/* -------------------------------------------------------------------------- */

export async function groupCheck(
  heroes,
  checkKey,
  dc = null,
  { mod = 0, modLabel = "" } = {},
) {
  if (!game.user?.isGM) return refuse("Тайная проверка — только для ведущего.");
  const targets = (Array.isArray(heroes) ? heroes : partyActors()).filter(
    Boolean,
  );
  if (!targets.length) return refuse("Нет персонажей для групповой проверки.");

  const dcNum =
    dc !== null && dc !== undefined && dc !== "" && Number.isFinite(Number(dc))
      ? Number(dc)
      : null;
  const modNum = Number(mod) || 0;
  const rows = [];

  for (const actor of targets) {
    const res = await SystemAdapter.rollCheck(actor, checkKey, {
      dc: dcNum,
      mod: modNum,
      modLabel: modLabel || "Поправка ведущего",
      skipDialog: true,
      toChat: false,
    });
    if (!res) continue;
    const marginStr =
      res.margin === null || res.margin === undefined
        ? ""
        : `${res.margin > 0 ? "+" : ""}${res.margin}`;
    const note = [res.crit ? "КРИТ!" : res.fumble ? "ПРОВАЛ!" : "", marginStr]
      .filter(Boolean)
      .join(" ");
    rows.push({
      name: actor.name,
      img: safeImg(actor.img, "icons/svg/mystery-man.svg"),
      total: res.total,
      success: res.success,
      state: res.success === true ? "ok" : res.success === false ? "bad" : "",
      note,
    });
  }

  rows.sort((a, b) => b.total - a.total);
  const label = SystemAdapter.getCheckLabel(checkKey);
  const content = await renderTemplate(
    `systems/${SYSTEM_ID}/templates/chat/gm-console/gm-check.hbs`,
    {
      label,
      dc: dcNum,
      mod: modNum,
      modStr: modNum > 0 ? `+${modNum}` : String(modNum),
      rows,
      passed: rows.filter((r) => r.success === true).length,
      totalCount: rows.length,
    },
  );

  await ChatMessage.create({
    content,
    whisper: ChatMessage.getWhisperRecipients("GM").map((u) => u.id),
    speaker: { alias: "Экран ведущего" },
    flags: {
      [SYSTEM_ID]: {
        gmCheck: { checkKey, dc: dcNum, mod: modNum },
      },
    },
  });
  return rows;
}

/* -------------------------------------------------------------------------- */
/*  Party Reward Distribution (CPR IP Ledger + Eurobucks Ledger + Rep + Luck) */
/* -------------------------------------------------------------------------- */

export async function grantPartyReward(
  heroes,
  {
    ip = 0,
    ipByActor = null,
    coins = 0,
    split = true,
    rep = 0,
    resetLuck = false,
    reason = "",
    toChat = true,
  } = {},
) {
  if (!game.user?.isGM) {
    return refuse("Выдавать IP и награды может только ведущий.");
  }
  const targets = (Array.isArray(heroes) ? heroes : partyActors()).filter(
    (a) => a?.type === "character",
  );
  if (!targets.length) return null;

  const ipDefault = Math.max(0, Math.floor(Number(ip) || 0));
  const ipFor = (actor) => {
    if (ipByActor && Object.hasOwn(ipByActor, actor.id)) {
      return Math.max(0, Math.floor(Number(ipByActor[actor.id]) || 0));
    }
    return ipDefault;
  };
  const totalIp = targets.reduce((sum, a) => sum + ipFor(a), 0);
  const totalCoins = Math.max(0, Math.floor(Number(coins) || 0));
  const repDelta = Math.trunc(Number(rep) || 0);
  if (!totalIp && !totalCoins && !repDelta && !resetLuck) return null;

  const baseShare = split
    ? Math.floor(totalCoins / targets.length)
    : totalCoins;
  let rem = split ? totalCoins - baseShare * targets.length : 0;
  const ledgerNote = reason.trim() || "Награда ведущего";

  const rows = [];
  for (const actor of targets) {
    const share = baseShare + (rem > 0 ? 1 : 0);
    if (rem > 0) rem -= 1;
    const heroIp = ipFor(actor);
    if (heroIp > 0) {
      await SystemAdapter.grantProgression(actor, heroIp, ledgerNote);
    }
    if (share > 0) {
      await SystemAdapter.grantCurrency(actor, share, "eb", ledgerNote);
    }
    const patch = {};
    if (repDelta !== 0) {
      const curRep = Number(actor.system?.reputation?.value) || 0;
      patch["system.reputation.value"] = Math.max(0, curRep + repDelta);
    }
    if (resetLuck) {
      const maxLuck = Number(actor.system?.stats?.luck?.max) || 0;
      if (maxLuck > 0) patch["system.stats.luck.value"] = maxLuck;
    }
    if (Object.keys(patch).length) await actor.update(patch);
    rows.push({
      name: actor.name,
      ip: heroIp,
      coins: share,
      rep: repDelta,
    });
  }

  if (toChat) {
    const uniqueIps = [...new Set(rows.map((r) => r.ip))];
    const uniformIp = uniqueIps.length === 1 ? uniqueIps[0] : null;
    const summaryParts = [];
    if (totalIp > 0) {
      summaryParts.push(
        uniformIp !== null
          ? `+${uniformIp} IP каждому`
          : `IP индивидуально (всего ${totalIp})`,
      );
    }
    if (totalCoins > 0) {
      summaryParts.push(
        split
          ? `${formatEb(totalCoins)} поровну (~${formatEb(baseShare)})`
          : `+${formatEb(totalCoins)} каждому`,
      );
    }
    if (repDelta !== 0) {
      summaryParts.push(
        `Репутация ${repDelta > 0 ? `+${repDelta}` : repDelta}`,
      );
    }
    if (resetLuck) summaryParts.push("Удача восстановлена");

    const listHtml = rows
      .map((r) => {
        const gains = [
          r.ip ? `+${r.ip} IP` : "",
          r.coins ? `+${formatEb(r.coins)}` : "",
          r.rep ? `Реп ${r.rep > 0 ? `+${r.rep}` : r.rep}` : "",
        ]
          .filter(Boolean)
          .join(" · ");
        return `<div class="gmc-list-row"><strong>${esc(r.name)}</strong><span>${gains || "—"}</span></div>`;
      })
      .join("");

    await postSimpleCard(null, "Награда отряду", listHtml, {
      subtitle: reason.trim() || summaryParts.join(" · "),
      icon: "fa-solid fa-coins",
      flags: {
        [SYSTEM_ID]: {
          reward: {
            ip: uniformIp ?? ipDefault,
            totalIp,
            coins: totalCoins,
            currency: "eb",
            split,
            rep: repDelta,
            reason: reason.trim(),
          },
        },
      },
    });
  }

  return rows;
}

/* -------------------------------------------------------------------------- */
/*  Chat Actions for GM Table Cards                                           */
/* -------------------------------------------------------------------------- */

export function registerGmScreenChatActions() {
  registerChatAction("gmRevealTable", async (message) => {
    if (!game.user?.isGM) return;
    const t = message.flags?.[SYSTEM_ID]?.gmTable;
    if (!t) return;
    await postSimpleCard(null, t.name, t.linesHtml, {
      subtitle: "Показано ведущим",
      icon: "fa-solid fa-dice",
    });
  });

  registerChatAction("gmCopyToSceneNotes", async (message) => {
    if (!game.user?.isGM || !canvas?.scene) {
      ui.notifications?.warn("Нет активной сцены.");
      return;
    }
    const t = message.flags?.[SYSTEM_ID]?.gmTable;
    if (!t) return;
    const plain = String(t.linesHtml ?? "")
      .replace(/<[^>]+>/g, " ")
      .replace(/\s+/g, " ")
      .trim();
    const prev = String(
      record(canvas.scene).notes ??
        canvas.scene.getFlag(SYSTEM_ID, "sceneNotes") ??
        "",
    ).trim();
    const next = prev
      ? `${prev}\n• ${t.name}: ${plain}`
      : `• ${t.name}: ${plain}`;
    await writeRecord(canvas.scene, { notes: next });
    ui.notifications?.info(
      `Результат «${t.name}» добавлен в заметки сцены «${canvas.scene.name}».`,
    );
    foundry.applications.instances
      ?.get(GM_SCREEN_ID)
      ?.render({ parts: ["ref"] });
  });
}

registerGmScreenChatActions();

/* -------------------------------------------------------------------------- */
/*  Generator Pack Index Loader (cached per session, fast O(N) filter)        */
/* -------------------------------------------------------------------------- */

let cachedGeneratorGroups = null;

async function loadGeneratorGroups() {
  const groups = [];
  const worldTables = [...(game.tables ?? [])]
    .map((tb) => ({
      uuid: tb.uuid,
      name: tb.name,
      search: normName(tb.name),
    }))
    .sort((a, b) => compareRu(a.name, b.name));
  if (worldTables.length) {
    groups.push({
      id: "world-tables",
      title: "Таблицы мира",
      open: true,
      tables: worldTables,
    });
  }

  if (!cachedGeneratorGroups) {
    const packGroups = [];
    for (const spec of SystemAdapter.getGeneratorPacks()) {
      const pack = game.packs?.get(spec.packId);
      if (!pack) continue;
      const idx = await pack.getIndex({ fields: ["folder"] });
      const hiddenFolderIds = new Set();
      if (spec.subtableFolderName && pack.folders) {
        for (const f of pack.folders) {
          if (normName(f.name) === normName(spec.subtableFolderName)) {
            hiddenFolderIds.add(f.id);
          }
        }
      }

      if (pack.folders?.size) {
        const byFolder = new Map();
        const rootList = [];
        for (const entry of idx) {
          if (entry.folder && hiddenFolderIds.has(entry.folder)) continue;
          const item = {
            uuid: entry.uuid,
            name: entry.name,
            search: normName(entry.name),
          };
          if (entry.folder && pack.folders.has(entry.folder)) {
            const fname = pack.folders.get(entry.folder).name;
            if (!byFolder.has(fname)) byFolder.set(fname, []);
            byFolder.get(fname).push(item);
          } else {
            rootList.push(item);
          }
        }
        const sortedFolders = [...byFolder.entries()].sort((a, b) =>
          compareRu(a[0], b[0]),
        );
        for (const [fname, list] of sortedFolders) {
          list.sort((a, b) => compareRu(a.name, b.name));
          packGroups.push({
            id: `${spec.packId}:${fname}`,
            title: `${pack.metadata?.label || spec.packId} · ${fname}`,
            open: false,
            tables: list,
          });
        }
        if (rootList.length) {
          rootList.sort((a, b) => compareRu(a.name, b.name));
          packGroups.push({
            id: spec.packId,
            title: pack.metadata?.label || spec.packId,
            open: false,
            tables: rootList,
          });
        }
      } else {
        const list = [...idx]
          .filter((e) => !e.folder || !hiddenFolderIds.has(e.folder))
          .map((e) => ({
            uuid: e.uuid,
            name: e.name,
            search: normName(e.name),
          }))
          .sort((a, b) => compareRu(a.name, b.name));
        if (list.length) {
          packGroups.push({
            id: spec.packId,
            title: pack.metadata?.label || spec.packId,
            open: false,
            tables: list,
          });
        }
      }
    }
    cachedGeneratorGroups = packGroups;
  }

  return [...groups, ...cachedGeneratorGroups];
}

/* -------------------------------------------------------------------------- */
/*  GM Screen ApplicationV2 — Unified 7-Tab Cyberdeck OS                      */
/* -------------------------------------------------------------------------- */

export class GmScreen extends HandlebarsApplicationMixin(ApplicationV2) {
  activeTab = "desk";

  notesTab = "scene";

  sceneNotesPreview = false;

  genQuery = "";

  selectedCheckKey = "skill:perception";

  selectedDc = 15;

  selectedMod = 0;

  // Embedded NPC Generator state
  npcSub = "builder";

  npcArchetypeId = "trooper";

  npcFactionId = "maelstrom";

  npcTierId = "hardened";

  npcEra = "2077";

  npcSheetType = "auto";

  npcSpawnCount = 1;

  npcAutoFolder = true;

  npcSpawnHidden = false;

  npcAddToCombat = false;

  npcBp = null;

  sqFactionId = "maelstrom";

  sqPartySize = 4;

  sqDifficulty = "standard";

  sqPlan = null;

  // Embedded Clocks/Timer & Campaign sub-tab state
  timerLabel = "Время на решение!";

  campSub = "plan";

  #notesTimer = null;

  #pendingNoteSave = null;

  static DEFAULT_OPTIONS = {
    id: GM_SCREEN_ID,
    classes: ["cpr", CSS_ROOT, "cpr-gmc-screen"],
    window: {
      title: "CYBERDECK OS // Пульт ведущего",
      icon: "fa-solid fa-terminal",
      resizable: true,
    },
    position: { width: 1260, height: 800 },
    actions: {
      // Header & Tabs
      selectTab: GmScreen.#onSelectTab,
      popoutTab: GmScreen.#onPopoutTab,
      toggleEra: GmScreen.#onToggleEra,
      changeWeather: GmScreen.#onChangeWeather,
      openPalette: GmScreen.#onOpenPalette,
      openQuickNpc: GmScreen.#onOpenQuickNpc,
      openShareLoot: GmScreen.#onOpenShareLoot,
      openQuickPrompt: GmScreen.#onOpenQuickPrompt,
      openEndSession: GmScreen.#onOpenEndSession,
      runDockTool: GmScreen.#onRunDockTool,

      // Desk tab (party / ref / gen)
      partyRest: GmScreen.#onPartyRest,
      configureCrew: async function () {
        await editCrew();
        await this.render({ parts: ["head", "party"] });
      },
      partyReward: GmScreen.#onPartyReward,
      partyEncounter: GmScreen.#onPartyEncounter,
      partyBulkVital: GmScreen.#onPartyBulkVital,
      secretRoll: GmScreen.#onSecretRoll,
      openActor: GmScreen.#onOpenActor,
      panActor: GmScreen.#onPanActor,
      heroPill: GmScreen.#onHeroPill,
      removeStatus: GmScreen.#onRemoveStatus,
      addStatus: GmScreen.#onAddStatus,
      runGroupCheck: GmScreen.#onRunGroupCheck,
      promptPartyCheck: GmScreen.#onPromptPartyCheck,
      pickDc: GmScreen.#onPickDc,
      pickMod: GmScreen.#onPickMod,
      resetMod: GmScreen.#onResetMod,
      quickTable: GmScreen.#onQuickTable,
      setNotesTab: GmScreen.#onSetNotesTab,
      toggleNotesPreview: GmScreen.#onToggleNotesPreview,
      pinQuick: GmScreen.#onPinQuick,
      openPin: GmScreen.#onOpenPin,
      removePin: GmScreen.#onRemovePin,
      rollGen: GmScreen.#onRollGen,
      toggleGenFav: GmScreen.#onToggleGenFav,

      // Embedded NPC tab
      setNpcSub: GmScreen.#onSetNpcSub,
      npcGenerate: GmScreen.#onNpcGenerate,
      npcRandomAll: GmScreen.#onNpcRandomAll,
      npcWhisper: GmScreen.#onNpcWhisper,
      npcCreateActor: GmScreen.#onNpcCreateActor,
      npcSpawnScene: GmScreen.#onNpcSpawnScene,
      npcPickPreset: GmScreen.#onNpcPickPreset,
      npcSpawnPreset: GmScreen.#onNpcSpawnPreset,
      npcRebuildSquad: GmScreen.#onNpcRebuildSquad,
      npcSpawnSquad: GmScreen.#onNpcSpawnSquad,

      // Embedded Combat & Chase tab
      chaseGap: GmScreen.#onChaseGap,
      chaseSetGap: GmScreen.#onChaseSetGap,
      chaseSetAlert: GmScreen.#onChaseSetAlert,
      spawnWavePreset: GmScreen.#onSpawnWavePreset,

      // Embedded Clocks & Timer tab
      timerStart: GmScreen.#onTimerStart,
      timerStop: GmScreen.#onTimerStop,
      clockCreate: GmScreen.#onClockCreate,
      clockTick: GmScreen.#onClockTick,
      clockToggle: GmScreen.#onClockToggle,
      clockDelete: GmScreen.#onClockDelete,

      // Embedded Audio tab
      audioPlaySfx: GmScreen.#onAudioPlaySfx,
      audioPlayList: GmScreen.#onAudioPlayList,
      audioStopAll: GmScreen.#onAudioStopAll,

      // Embedded Handouts & Art tab
      handoutReshow: GmScreen.#onHandoutReshow,
      artShowNow: GmScreen.#onArtShowNow,

      // Embedded Campaign tab
      setCampSub: GmScreen.#onSetCampSub,
      campLaunchBeat: GmScreen.#onCampLaunchBeat,
      campToggleSecret: GmScreen.#onCampToggleSecret,
      campAddLog: GmScreen.#onCampAddLog,
      campCopyDiscord: GmScreen.#onCampCopyDiscord,
    },
  };

  static PARTS = {
    head: { template: `${TEMPLATE_BASE}/apps/gm-console/gm-screen/head.hbs` },
    party: {
      template: `${TEMPLATE_BASE}/apps/gm-console/gm-screen/party.hbs`,
      scrollable: [".gs-scroll"],
    },
    ref: {
      template: `${TEMPLATE_BASE}/apps/gm-console/gm-screen/ref.hbs`,
      scrollable: [".gs-scroll"],
    },
    gen: {
      template: `${TEMPLATE_BASE}/apps/gm-console/gm-screen/gen.hbs`,
      scrollable: [".gs-scroll"],
    },
    panel: {
      template: `${TEMPLATE_BASE}/apps/gm-console/gm-screen/panel.hbs`,
      scrollable: [".gs-panel-body"],
    },
  };

  static open(tab = null) {
    if (!game.user?.isGM) {
      refuse("Пульт ведущего доступен только ведущему.");
      return null;
    }
    const existing = foundry.applications.instances?.get(GM_SCREEN_ID);
    const app = existing ?? new this();
    if (tab && PRIMARY_TABS.some((t) => t.id === tab)) {
      app.activeTab = tab;
    }
    app.render({ force: true });
    if (existing) existing.bringToFront();
    return app;
  }

  async _preparePartContext(partId, context) {
    if (partId === "head") return this.#prepareHeadContext(context);
    if (partId === "party") return this.#preparePartyContext(context);
    if (partId === "ref") return this.#prepareRefContext(context);
    if (partId === "gen") return this.#prepareGenContext(context);
    if (partId === "panel") return this.#preparePanelContext(context);
    return context;
  }

  #prepareHeadContext(context) {
    const weatherKey = setting("nightCityWeather", "clear");
    const weather =
      CPR_NIGHT_CITY_WEATHER.find((w) => w.key === weatherKey) ??
      CPR_NIGHT_CITY_WEATHER[0];
    const partyCount = SystemAdapter.getPartyActors().length;
    const clocksCount = (readClocksStore().clocks ?? []).length;
    const combatLive = Boolean(game.combat?.started);

    const tabs = PRIMARY_TABS.map((t) => {
      let badge = "";
      if (t.id === "desk" && partyCount > 0) badge = String(partyCount);
      else if (t.id === "clocks" && clocksCount > 0) {
        badge = String(clocksCount);
      }
      return {
        ...t,
        active: t.id === this.activeTab,
        badge,
        liveDot: t.id === "combat" && combatLive,
      };
    });

    return {
      ...context,
      era: getWorldEraMode(),
      nxScene: sceneName(canvas?.scene),
      dateLabel: SystemAdapter.getDateLabel(),
      weather,
      tabs,
    };
  }

  #preparePartyContext(context) {
    const actors = SystemAdapter.getPartyActors();
    const heroes = actors.map((actor) => {
      const summary = SystemAdapter.getHeroSummary(actor);
      const owners = [...(game.users ?? [])]
        .filter((u) => !u.isGM && actor.testUserPermission(u, "OWNER"))
        .map((u) => u.name)
        .join(", ");
      const statuses = [...(actor.effects ?? [])]
        .filter((ef) => !ef.disabled && ef.statuses?.size)
        .map((ef) => ({
          id: [...ef.statuses][0],
          name: ef.name,
          img: safeImg(ef.img, "icons/svg/aura.svg"),
        }));
      return {
        id: actor.id,
        uuid: actor.uuid,
        name: actor.name,
        img: safeImg(actor.img, "icons/svg/mystery-man.svg"),
        owners: owners || "Без игрока",
        dying: summary.dying,
        bars: summary.bars,
        facts: summary.facts,
        pills: summary.pills,
        statuses,
      };
    });

    const catalog = SystemAdapter.getCheckCatalog();
    return {
      ...context,
      heroes,
      hasHeroes: heroes.length > 0,
      skills: catalog.skills.map((s) => ({
        ...s,
        selected: s.key === this.selectedCheckKey,
      })),
      stats: catalog.stats.map((s) => ({
        ...s,
        selected: s.key === this.selectedCheckKey,
      })),
      specials: catalog.specials.map((s) => ({
        ...s,
        selected: s.key === this.selectedCheckKey,
      })),
      selectedDc: this.selectedDc ?? "",
      selectedMod: this.selectedMod ?? 0,
    };
  }

  async #prepareRefContext(context) {
    const catalog = SystemAdapter.getCheckCatalog();
    const scene = canvas?.scene ?? null;
    const sceneNotes = scene
      ? String(
          record(scene).notes ?? scene.getFlag(SYSTEM_ID, "sceneNotes") ?? "",
        )
      : "";
    const worldNotes = String(setting("gmNotes", ""));
    const pins = setting("gmScreenPins", { list: [] })?.list ?? [];

    let enrichedSceneNotes = "";
    if (this.notesTab === "scene" && this.sceneNotesPreview) {
      const impl =
        foundry.applications.ux?.TextEditor?.implementation ?? TextEditor;
      enrichedSceneNotes = await impl.enrichHTML(sceneNotes || "_Пусто_", {
        async: true,
        secrets: true,
      });
    }

    const era2077 = isEra2077();
    const quickhacks = era2077
      ? QUICKHACKS_2077_CATALOG.map((q) => ({
          id: q.id,
          name: game.i18n?.localize?.(q.nameKey) ?? q.id,
          dv: q.dv,
          minRank: q.minRank,
          dmg: q.directDamage || "Эффект",
        }))
      : [];

    return {
      ...context,
      difficulties: catalog.difficulties,
      modGroups: catalog.modGroups,
      rangeDvBands: catalog.rangeDvBands,
      rangeDvRows: catalog.rangeDvRows,
      era2077,
      quickhacks,
      notesTab: this.notesTab,
      isSceneTab: this.notesTab === "scene",
      isPinsTab: this.notesTab === "pins",
      isWorldTab: this.notesTab === "world",
      sceneName: scene?.name ?? "Нет активной сцены",
      hasScene: Boolean(scene),
      sceneNotes,
      sceneNotesPreview: this.sceneNotesPreview,
      enrichedSceneNotes,
      worldNotes,
      pins: pins.map((p) => ({
        ...p,
        img: safeImg(p.img, "icons/svg/book.svg"),
      })),
    };
  }

  async #prepareGenContext(context) {
    const groups = await loadGeneratorGroups();
    const favSet = new Set(setting("gmGenFavorites", []) ?? []);
    const allTables = groups.flatMap((g) => g.tables);
    const favTables = allTables
      .filter((tb) => favSet.has(tb.uuid))
      .map((tb) => ({ ...tb, fav: true }));

    const decorated = groups.map((g) => ({
      ...g,
      tables: g.tables.map((tb) => ({ ...tb, fav: favSet.has(tb.uuid) })),
    }));

    if (favTables.length) {
      decorated.unshift({
        id: "favorites",
        title: `★ Избранное (${favTables.length})`,
        open: true,
        tables: favTables,
      });
    }

    return {
      ...context,
      genQuery: this.genQuery,
      groups: decorated,
    };
  }

  #preparePanelContext(context) {
    const tab = this.activeTab;
    const out = {
      ...context,
      activeTab: tab,
      isNexusTab: ["nexus", "director"].includes(tab),
      isNpcTab: tab === "npc",
      isCombatTab: tab === "combat",
      isClocksTab: tab === "clocks",
      isAudioTab: tab === "audio",
      isHandoutsTab: tab === "handouts",
      isCampaignTab: tab === "campaign",
    };

    if (tab === "npc") {
      if (!this.npcBp) {
        this.npcEra = getWorldEraMode();
        this.npcBp = generateCprNpc({
          archetypeId: this.npcArchetypeId,
          factionId: this.npcFactionId,
          tierId: this.npcTierId,
          era: this.npcEra,
          sheetType: this.npcSheetType,
          location: canvas?.scene?.name || "",
        });
      } else {
        this.npcBp = hydrateNpcBlueprint(this.npcBp);
      }
      if (!this.sqPlan) {
        const pLen = partyActors().length;
        if (pLen > 0) this.sqPartySize = Math.clamp(pLen, 1, 8);
        this.sqPlan = buildSquadPlan({
          factionId: this.sqFactionId,
          partySize: this.sqPartySize,
          difficulty: this.sqDifficulty,
          era: this.npcEra,
        });
      }
      const bp = this.npcBp;
      out.npc = {
        isBuilder: this.npcSub === "builder",
        isPresets: this.npcSub === "presets",
        isSquad: this.npcSub === "squad",
        archetypes: NPC_ARCHETYPES.map((a) => ({
          ...a,
          selected: a.id === this.npcArchetypeId,
        })),
        factions: NPC_FACTIONS.map((f) => ({
          ...f,
          selected: f.id === this.npcFactionId,
        })),
        squadFactions: NPC_FACTIONS.map((f) => ({
          ...f,
          selected: f.id === this.sqFactionId,
        })),
        tiers: NPC_THREAT_TIERS.map((t) => ({
          ...t,
          selected: t.id === this.npcTierId,
        })),
        era: this.npcEra,
        sheetType: this.npcSheetType,
        spawnCount: this.npcSpawnCount,
        autoFolder: this.npcAutoFolder,
        spawnHidden: this.npcSpawnHidden,
        addToCombat: this.npcAddToCombat,
        bp,
        statCells: NPC_STAT_KEYS.map((k) => ({
          key: k,
          label: NPC_STAT_LABELS[k],
          value: k === "emp" ? bp.derived.empCurrent : bp.stats[k],
        })),
        weaponsText: (bp.weapons || []).join(", "),
        cyberwareText: (bp.cyberware || []).join(", "),
        coinsText: formatEb(bp.coins),
        presets: NPC_QUICK_PRESETS,
        squadPartySize: this.sqPartySize,
        squadDifficulty: this.sqDifficulty,
        squadPlan: this.sqPlan,
      };
    }

    if (tab === "combat") {
      const dock = SystemAdapter.getDockTools().filter(
        (t) =>
          t.mode === "combat" &&
          t.id !== "npcGeneratorCombat" &&
          (typeof t.visible !== "function" || t.visible()),
      );
      const rawChase = canvas?.scene?.getFlag(SYSTEM_ID, "chaseStealth") ?? {};
      const gap = Math.clamp(Number(rawChase.gap ?? 3), 0, 8);
      const alert = Math.clamp(Number(rawChase.alert ?? 0), 0, 5);
      const curTier = CHASE_ALERT_TIERS[alert] ?? CHASE_ALERT_TIERS[0];
      out.combat = {
        tiles: dock,
        presets: setting("encounterPresets", { list: [] })?.list ?? [],
        chase: {
          gap,
          alert,
          sceneName: canvas?.scene?.name ?? "Без сцены",
          tierLabel: curTier.label,
          tierDesc: curTier.desc,
          cells: Array.from({ length: 9 }, (_, i) => ({
            idx: i,
            label: i === 0 ? "Перехват" : i === 8 ? "Отрыв" : String(i),
            active: i === gap,
          })),
          tiers: CHASE_ALERT_TIERS.map((t) => ({
            ...t,
            lit: t.level <= alert && alert > 0,
            max: t.level === 5 && alert === 5,
          })),
        },
      };
    }

    if (tab === "clocks") {
      const list = (readClocksStore().clocks ?? []).map((c) => ({
        ...c,
        svg: renderClockSvg(c.segments, c.filled, c.color, 52),
      }));
      out.clocks = {
        timerLabel: this.timerLabel,
        list,
      };
    }

    if (tab === "audio") {
      out.audio = {
        sfxGroups: SystemAdapter.getSfxGroups(),
        playlists: [...(game.playlists ?? [])].map((p) => ({
          id: p.id,
          name: p.name,
          playing: Boolean(p.playing),
        })),
      };
    }

    if (tab === "handouts") {
      const archive = (readHandoutsArchive().items ?? []).map((it) => ({
        ...it,
        styleLabel: HANDOUT_STYLES[it.style]?.label ?? it.style,
        hasSecret: Boolean(it.secretBody),
      }));
      out.handouts = { archive };
    }

    if (tab === "campaign") {
      const hub = readCampaignHub();
      const worldTiles = SystemAdapter.getDockTools().filter(
        (t) =>
          ["travel", "city", "prep"].includes(t.mode) &&
          t.id !== "npcForge" &&
          t.id !== "eraToggle" &&
          (typeof t.visible !== "function" || t.visible()),
      );
      out.campaign = {
        isPlan: this.campSub === "plan",
        isLog: this.campSub === "log",
        isWorld: this.campSub === "world",
        hub,
        beats: hub.beats ?? [],
        secrets: hub.secrets ?? [],
        log: (hub.log ?? []).slice(0, 40),
        worldTiles,
      };
    }

    return out;
  }

  _onRender() {
    const root = this.element;
    if (!root) return;

    mountMaster(root.querySelector("[data-npc-master]"));
    root.classList.toggle("is-panel-tab", this.activeTab !== "desk");
    if (["nexus", "director"].includes(this.activeTab)) {
      mount(root.querySelector(".gs-panel .nx-root"), this.activeTab, this);
    }

    // Accessible roving keyboard navigation for primary tablist (Modern Web Guidance)
    const tablist = root.querySelector('[data-gs="tablist"]');
    if (tablist && !tablist.dataset.gmcBound) {
      tablist.dataset.gmcBound = "1";
      tablist.addEventListener("keydown", (ev) => {
        const tabs = [...tablist.querySelectorAll('[role="tab"]')];
        if (!tabs.length) return;
        const curIdx = tabs.indexOf(document.activeElement);
        if (curIdx === -1) return;
        let nextIdx = -1;
        if (ev.key === "ArrowRight") nextIdx = (curIdx + 1) % tabs.length;
        else if (ev.key === "ArrowLeft") {
          nextIdx = (curIdx - 1 + tabs.length) % tabs.length;
        } else if (ev.key === "Home") nextIdx = 0;
        else if (ev.key === "End") nextIdx = tabs.length - 1;
        if (nextIdx === -1) return;
        ev.preventDefault();
        const nextBtn = tabs[nextIdx];
        nextBtn.focus();
        nextBtn.scrollIntoView({ block: "nearest", inline: "nearest" });
        const nextTab = nextBtn.dataset.tab;
        if (nextTab && nextTab !== this.activeTab) {
          this.#switchPrimaryTab(nextTab);
        }
      });
    }

    // Bind Desk inputs
    const bind = (sel, event, fn) => {
      const el = root.querySelector(sel);
      if (el && !el.dataset.gmcBound) {
        el.dataset.gmcBound = "1";
        el.addEventListener(event, () => fn(el));
      }
    };

    bind('[data-gs="check-key"]', "change", (el) => {
      this.selectedCheckKey = el.value;
    });
    bind('[data-gs="check-dc"]', "input", (el) => {
      this.selectedDc = el.value === "" ? "" : Number(el.value);
    });
    bind('[data-gs="check-mod"]', "input", (el) => {
      this.selectedMod = Number(el.value) || 0;
    });
    bind("[data-gs-notes]", "input", (el) => {
      this.#scheduleNotesSave(el.dataset.gsNotes, el.value);
    });
    bind('[data-gs="gen-search"]', "input", (el) => {
      this.genQuery = el.value;
      this.#filterGeneratorsDom();
    });
    if (this.genQuery) this.#filterGeneratorsDom();

    // Bind embedded NPC tab inputs
    bind('[data-gs-npc="archetype"]', "change", (el) => {
      this.npcArchetypeId = el.value;
      this.#regenEmbeddedNpc();
    });
    bind('[data-gs-npc="faction"]', "change", (el) => {
      this.npcFactionId = el.value;
      this.#regenEmbeddedNpc();
    });
    bind('[data-gs-npc="tier"]', "change", (el) => {
      this.npcTierId = el.value;
      this.#regenEmbeddedNpc();
    });
    bind('[data-gs-npc="era"]', "change", (el) => {
      this.npcEra = el.value;
      this.#regenEmbeddedNpc();
    });
    bind('[data-gs-npc="sheetType"]', "change", (el) => {
      this.npcSheetType = el.value;
      if (this.npcBp) {
        this.npcBp.sheetType =
          el.value === "auto"
            ? this.npcBp.tierMeta?.sheetType || "mook"
            : el.value;
      }
    });
    bind('[data-gs-npc="spawnCount"]', "change", (el) => {
      this.npcSpawnCount = Math.clamp(Number(el.value) || 1, 1, 8);
    });
    bind('[data-gs-npc="autoFolder"]', "change", (el) => {
      this.npcAutoFolder = el.checked;
    });
    bind('[data-gs-npc="spawnHidden"]', "change", (el) => {
      this.npcSpawnHidden = el.checked;
    });
    bind('[data-gs-npc="addToCombat"]', "change", (el) => {
      this.npcAddToCombat = el.checked;
    });

    for (const inp of root.querySelectorAll("[data-gs-npc-field]")) {
      if (inp.dataset.gmcBound) continue;
      inp.dataset.gmcBound = "1";
      inp.addEventListener("input", () => {
        if (!this.npcBp) return;
        const f = inp.dataset.gsNpcField;
        if (f === "weapons") {
          this.npcBp.weapons = inp.value
            .split(",")
            .map((s) => s.trim())
            .filter(Boolean);
        } else if (f === "cyberware") {
          this.npcBp.cyberware = inp.value
            .split(",")
            .map((s) => s.trim())
            .filter(Boolean);
        } else {
          this.npcBp[f] = inp.value;
        }
      });
    }

    for (const inp of root.querySelectorAll("[data-gs-npc-stat]")) {
      if (inp.dataset.gmcBound) continue;
      inp.dataset.gmcBound = "1";
      inp.addEventListener("change", () => {
        if (!this.npcBp) return;
        const k = inp.dataset.gsNpcStat;
        const val = Math.clamp(Number(inp.value) || 1, 0, 14);
        this.npcBp.stats[k] = val;
        if (k === "emp") {
          this.npcBp.stats.empMax = Math.max(
            val,
            this.npcBp.stats.empMax || val,
          );
          this.npcBp.cyberwareHL = Math.max(
            0,
            (this.npcBp.stats.empMax - val) * 10,
          );
        }
        this.npcBp = hydrateNpcBlueprint(this.npcBp);
        this.render({ parts: ["panel"] });
      });
    }

    bind('[data-gs-sq="faction"]', "change", (el) => {
      this.sqFactionId = el.value;
      this.#rebuildEmbeddedSquad();
    });
    bind('[data-gs-sq="partySize"]', "change", (el) => {
      this.sqPartySize = Math.clamp(Number(el.value) || 4, 1, 8);
      this.#rebuildEmbeddedSquad();
    });
    bind('[data-gs-sq="difficulty"]', "change", (el) => {
      this.sqDifficulty = el.value;
      this.#rebuildEmbeddedSquad();
    });

    bind('[data-gs-timer="label"]', "input", (el) => {
      this.timerLabel = el.value;
    });
  }

  async #switchPrimaryTab(tabId) {
    if (!PRIMARY_TABS.some((t) => t.id === tabId) || tabId === this.activeTab) {
      return;
    }
    await this.#flushNotesSave();
    this.activeTab = tabId;
    if (tabId === "desk") {
      await this.render({ parts: ["head", "party", "ref", "gen"] });
    } else {
      await this.render({ parts: ["head", "panel"] });
    }
    this.element
      ?.querySelector(`#gs-tab-${tabId}`)
      ?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }

  #regenEmbeddedNpc() {
    this.npcBp = generateCprNpc({
      archetypeId: this.npcArchetypeId,
      factionId: this.npcFactionId,
      tierId: this.npcTierId,
      era: this.npcEra,
      sheetType: this.npcSheetType,
      location: canvas?.scene?.name || "",
    });
    this.render({ parts: ["panel"] });
  }

  #rebuildEmbeddedSquad() {
    this.sqPlan = buildSquadPlan({
      factionId: this.sqFactionId,
      partySize: this.sqPartySize,
      difficulty: this.sqDifficulty,
      era: this.npcEra,
    });
    this.render({ parts: ["panel"] });
  }

  #scheduleNotesSave(kind, value) {
    const sceneId = canvas?.scene?.id ?? null;
    this.#pendingNoteSave = { kind, value, sceneId };
    clearTimeout(this.#notesTimer);
    this.#notesTimer = setTimeout(() => {
      this.#flushNotesSave().catch(() => {});
    }, 600);
  }

  async #flushNotesSave() {
    clearTimeout(this.#notesTimer);
    this.#notesTimer = null;
    const pending = this.#pendingNoteSave;
    this.#pendingNoteSave = null;
    if (!pending || !game.user?.isGM) return;
    if (pending.kind === "world") {
      await setWorldSetting("gmNotes", pending.value);
    } else if (pending.kind === "scene") {
      const sc = pending.sceneId
        ? game.scenes?.get(pending.sceneId)
        : canvas?.scene;
      if (sc) await writeRecord(sc, { notes: pending.value });
    }
  }

  async close(options = {}) {
    await this.#flushNotesSave();
    return super.close(options);
  }

  #filterGeneratorsDom() {
    const root = this.element;
    if (!root) return;
    const q = normName(this.genQuery);
    const groups = root.querySelectorAll(".gs-gen-group");
    for (const grp of groups) {
      let visible = 0;
      for (const row of grp.querySelectorAll(".gs-gen")) {
        const hay = row.dataset.search || "";
        const match = !q || hay.includes(q);
        row.hidden = !match;
        if (match) visible += 1;
      }
      grp.hidden = visible === 0;
      if (q && visible > 0) grp.open = true;
    }
  }

  #flashInput(selector) {
    const el = this.element?.querySelector(selector);
    if (!el) return;
    el.classList.remove("gs-flash");
    void el.offsetWidth;
    el.classList.add("gs-flash");
  }

  /* ------------------------------------------------------------------------ */
  /*  Header & Tab Actions                                                    */
  /* ------------------------------------------------------------------------ */

  static async #onSelectTab(_ev, target) {
    await this.#switchPrimaryTab(target.dataset.tab);
  }

  static async #onPopoutTab(_ev, target) {
    const map = {
      npc: "openNpcForge",
      encounter: "openEncounterBuilder",
      chase: "openChaseStealth",
      clocks: "openClocksTimers",
      audio: "openSoundboard",
      handouts: "openHandouts",
      campaign: "openCampaignHub",
    };
    const act = map[target.dataset.tab];
    if (act) await callAppAction(act);
  }

  static async #onToggleEra() {
    const cur = getWorldEraMode();
    const next = cur === "2077" ? "2045" : "2077";
    await game.settings.set(SYSTEM_ID, "eraMode", next);
    this.npcEra = next;
    ui.notifications?.info(`Режим эпохи переключён на ${next}.`);
    this.render({ parts: ["head", "ref", "panel"] });
  }

  static async #onChangeWeather() {
    await SystemAdapter.openWeatherPickerDialog();
  }

  static async #onOpenPalette() {
    await callAppAction("openCommandPalette");
  }

  static async #onOpenQuickNpc() {
    await callAppAction("openQuickNpcPicker");
  }

  static async #onOpenShareLoot() {
    await callAppAction("openShareLootDialog");
  }

  static async #onOpenQuickPrompt() {
    await callAppAction("openQuickCheckPrompt");
  }

  static async #onOpenEndSession() {
    await callAppAction("openEndSessionWizard");
  }

  static async #onRunDockTool(_ev, target) {
    const id = target.dataset.toolId;
    const tool = SystemAdapter.getDockTools().find((t) => t.id === id);
    if (!tool) return;
    await tool.run?.();
    if (id === "fastMooks" || id === "eraToggle") {
      this.render({ parts: ["head", "panel"] });
    }
  }

  /* ------------------------------------------------------------------------ */
  /*  Desk Tab Handlers (Party / Reference / Generators)                      */
  /* ------------------------------------------------------------------------ */

  static async #onPartyRest() {
    await SystemAdapter.openPartyRestDialog();
  }

  static async #onPartyReward() {
    const party = SystemAdapter.getPartyActors();
    if (!party.length) return refuse("В мире нет активных персонажей игроков.");

    const perHeroRows = party
      .map(
        (a) => `<div class="gmc-list-row">
          <label for="gmc-ip-${esc(a.id)}"><strong>${esc(a.name)}</strong></label>
          <input id="gmc-ip-${esc(a.id)}" type="number" class="gmc-hero-ip" data-actor-id="${esc(a.id)}" value="50" min="0" step="10" style="width: 5rem;">
        </div>`,
      )
      .join("");

    const result = await DialogV2.wait({
      window: {
        title: "Награда отряду (IP / eb / Репутация)",
        icon: "fa-solid fa-coins",
      },
      classes: ["cpr", CSS_ROOT],
      position: { width: 460 },
      content: `<div class="gmc-form">
        <div class="gmc-grid-2">
          <label>Базовые IP каждому <input type="number" name="baseIp" value="50" min="0" step="10"></label>
          <label>Евробаксы (eb) <input type="number" name="coins" value="500" min="0" step="50"></label>
        </div>
        <div class="gmc-grid-2">
          <label>Репутация (±) <input type="number" name="rep" value="0" min="-10" max="10"></label>
          <label>Причина (в журнал) <input type="text" name="reason" placeholder="Контракт / сессия"></label>
        </div>
        <label class="gmc-check-row"><input type="checkbox" name="split" checked> Делить евробаксы поровну между героями</label>
        <label class="gmc-check-row"><input type="checkbox" name="resetLuck"> Заодно восстановить Удачу (LUCK) до макс.</label>
        <details>
          <summary>Индивидуальные IP по персонажам</summary>
          <div style="margin-top: 0.4rem;">${perHeroRows}</div>
        </details>
      </div>`,
      render: (_ev, app) => {
        const baseInp = app.element?.querySelector('[name="baseIp"]');
        if (!baseInp || baseInp.dataset.gmcBound) return;
        baseInp.dataset.gmcBound = "1";
        let prevBase = baseInp.value;
        baseInp.addEventListener("input", () => {
          const next = baseInp.value;
          for (const inp of app.element.querySelectorAll(".gmc-hero-ip")) {
            if (inp.value === prevBase) inp.value = next;
          }
          prevBase = next;
        });
      },
      buttons: [
        {
          action: "grant",
          label: "Выдать награду",
          icon: "fa-solid fa-coins",
          default: true,
          callback: (_ev, _btn, dlg) => {
            const r = dlg.element;
            const ipByActor = {};
            for (const inp of r.querySelectorAll(".gmc-hero-ip")) {
              ipByActor[inp.dataset.actorId] = Number(inp.value) || 0;
            }
            return {
              ip: Number(r.querySelector('[name="baseIp"]')?.value) || 0,
              ipByActor,
              coins: Number(r.querySelector('[name="coins"]')?.value) || 0,
              rep: Number(r.querySelector('[name="rep"]')?.value) || 0,
              split: Boolean(r.querySelector('[name="split"]')?.checked),
              resetLuck: Boolean(
                r.querySelector('[name="resetLuck"]')?.checked,
              ),
              reason: r.querySelector('[name="reason"]')?.value ?? "",
            };
          },
        },
        { action: "cancel", label: "Отмена", callback: () => null },
      ],
      rejectClose: false,
    });
    if (!result) return null;
    return grantPartyReward(party, result);
  }

  static async #onPartyEncounter() {
    await SystemAdapter.openDistrictEncounterDialog();
  }

  static async #onPartyBulkVital() {
    const party = SystemAdapter.getPartyActors();
    if (!party.length) return refuse("Нет активных персонажей игроков.");
    const resOpts = SystemAdapter.getEditableResources()
      .map((r) => `<option value="${esc(r.key)}">${esc(r.label)}</option>`)
      .join("");
    const res = await DialogV2.wait({
      window: {
        title: "Массовая правка ресурсов отряда",
        icon: "fa-solid fa-heart-pulse",
      },
      classes: ["cpr", CSS_ROOT],
      content: `<div class="gmc-form">
        <label>Ресурс <select name="resKey">${resOpts}</select></label>
        <label>Изменение (например, -5 или +10) <input type="number" name="delta" value="-5" step="1"></label>
      </div>`,
      buttons: [
        {
          action: "apply",
          label: "Применить ко всей партии",
          default: true,
          callback: (_ev, _btn, dlg) => ({
            resKey: dlg.element.querySelector('[name="resKey"]')?.value ?? "hp",
            delta:
              Number(dlg.element.querySelector('[name="delta"]')?.value) || 0,
          }),
        },
        { action: "cancel", label: "Отмена", callback: () => null },
      ],
      rejectClose: false,
    });
    if (!res || !res.delta) return null;
    for (const actor of party) {
      await SystemAdapter.adjustResource(actor, res.resKey, res.delta);
    }
    ui.notifications?.info(
      `Ресурс «${res.resKey}» изменён (${res.delta > 0 ? `+${res.delta}` : res.delta}) для ${party.length} перс.`,
    );
    return true;
  }

  static async #onSecretRoll() {
    const formula = await DialogV2.wait({
      window: {
        title: "Тайный бросок ведущего",
        icon: "fa-solid fa-user-secret",
      },
      classes: ["cpr", CSS_ROOT],
      content: `<div class="gmc-form">
        <label>Формула броска <input type="text" name="formula" value="1d10" placeholder="1d10, 2d6+4, 1d100"></label>
      </div>`,
      buttons: [
        {
          action: "roll",
          label: "Бросить (шёпот ГМ)",
          default: true,
          callback: (_ev, _btn, dlg) =>
            dlg.element.querySelector('[name="formula"]')?.value?.trim() ||
            "1d10",
        },
        { action: "cancel", label: "Отмена", callback: () => null },
      ],
      rejectClose: false,
    });
    if (!formula) return null;
    try {
      const r = await new foundry.dice.Roll(formula).evaluate();
      await r.toMessage({
        speaker: { alias: "Экран ведущего" },
        whisper: ChatMessage.getWhisperRecipients("GM").map((u) => u.id),
        flavor: `Тайный бросок (${formula})`,
      });
      return r;
    } catch {
      return refuse(`Некорректная формула: ${formula}`);
    }
  }

  static #onOpenActor(_ev, target) {
    game.actors?.get(target.dataset.actorId)?.sheet?.render(true);
  }

  static #onPanActor(_ev, target) {
    const actor = game.actors?.get(target.dataset.actorId);
    const tok = actor?.getActiveTokens?.()?.[0];
    if (!tok) {
      ui.notifications?.warn("Токен этого героя отсутствует на текущей сцене.");
      return;
    }
    tok.control({ releaseOthers: true });
    canvas?.animatePan?.({ x: tok.center.x, y: tok.center.y, duration: 250 });
  }

  static async #onHeroPill(_ev, target) {
    const actor = game.actors?.get(target.dataset.actorId);
    const payload = target.dataset.payload;
    if (!actor || !payload) return;
    await SystemAdapter.triggerHeroPill(actor, payload);
  }

  static async #onRemoveStatus(_ev, target) {
    const actor = game.actors?.get(target.dataset.actorId);
    const statusId = target.dataset.statusId;
    if (!actor || !statusId) return;
    await actor.toggleStatusEffect(statusId, { active: false });
  }

  static async #onAddStatus(_ev, target) {
    const actor = game.actors?.get(target.dataset.actorId);
    if (!actor) return;
    const statuses = SystemAdapter.getQuickStatuses();
    const opts = statuses
      .map((s) => `<option value="${esc(s.id)}">${esc(s.name)}</option>`)
      .join("");
    const statusId = await DialogV2.wait({
      window: {
        title: `Состояние: ${actor.name}`,
        icon: "fa-solid fa-sparkles",
      },
      classes: ["cpr", CSS_ROOT],
      content: `<div class="gmc-form"><label>Эффект <select name="statusId">${opts}</select></label></div>`,
      buttons: [
        {
          action: "toggle",
          label: "Переключить",
          default: true,
          callback: (_ev, _btn, dlg) =>
            dlg.element.querySelector('[name="statusId"]')?.value ?? null,
        },
        { action: "cancel", label: "Отмена", callback: () => null },
      ],
      rejectClose: false,
    });
    if (statusId) await actor.toggleStatusEffect(statusId);
  }

  static async #onRunGroupCheck() {
    const dcVal =
      this.selectedDc === "" || this.selectedDc === null
        ? null
        : Number(this.selectedDc);
    await groupCheck(
      SystemAdapter.getPartyActors(),
      this.selectedCheckKey,
      dcVal,
      { mod: Number(this.selectedMod) || 0 },
    );
  }

  static async #onPromptPartyCheck() {
    const dcVal =
      this.selectedDc === "" || this.selectedDc === null
        ? null
        : Number(this.selectedDc);
    await callAppAction("postLiveCheckPrompt", {
      checkKey: this.selectedCheckKey,
      dc: dcVal,
      mod: Number(this.selectedMod) || 0,
    });
  }

  static #onPickDc(_ev, target) {
    const dv = Number(target.dataset.dv);
    if (!Number.isFinite(dv)) return;
    this.selectedDc = dv;
    const inp = this.element?.querySelector('[data-gs="check-dc"]');
    if (inp) inp.value = String(dv);
    this.#flashInput('[data-gs="check-dc"]');
  }

  static #onPickMod(_ev, target) {
    const delta = Number(target.dataset.mod);
    if (!Number.isFinite(delta)) return;
    this.selectedMod = (Number(this.selectedMod) || 0) + delta;
    const inp = this.element?.querySelector('[data-gs="check-mod"]');
    if (inp) inp.value = String(this.selectedMod);
    this.#flashInput('[data-gs="check-mod"]');
  }

  static #onResetMod() {
    this.selectedMod = 0;
    const inp = this.element?.querySelector('[data-gs="check-mod"]');
    if (inp) inp.value = "0";
    this.#flashInput('[data-gs="check-mod"]');
  }

  static async #onQuickTable(_ev, target) {
    const kind = target.dataset.kind;
    if (kind === "critHead") {
      await SystemAdapter.rollCriticalInjuryForSelected("head");
    } else if (kind === "critBody") {
      await SystemAdapter.rollCriticalInjuryForSelected("body");
    } else if (kind === "weather") {
      const list = CPR_NIGHT_CITY_WEATHER;
      const pick = list[Math.floor(Math.random() * list.length)];
      await SystemAdapter.setWeather(pick.key, { announce: true });
    } else if (kind === "district") {
      await SystemAdapter.openDistrictEncounterDialog();
    }
  }

  static async #onSetNotesTab(_ev, target) {
    const tab = target.dataset.tab;
    if (!["scene", "pins", "world"].includes(tab) || this.notesTab === tab) {
      return;
    }
    await this.#flushNotesSave();
    this.notesTab = tab;
    this.render({ parts: ["ref"] });
  }

  static async #onToggleNotesPreview() {
    await this.#flushNotesSave();
    this.sceneNotesPreview = !this.sceneNotesPreview;
    this.render({ parts: ["ref"] });
  }

  static async #onPinQuick() {
    if (!game.user?.isGM) return;
    const list = foundry.utils.deepClone(
      setting("gmScreenPins", { list: [] })?.list ?? [],
    );
    const tok = canvas?.tokens?.controlled?.[0];
    let doc = tok?.actor ?? null;

    if (!doc) {
      const options = [
        ...(canvas?.scene
          ? [{ uuid: canvas.scene.uuid, name: `Сцена: ${canvas.scene.name}` }]
          : []),
        ...(game.actors?.contents ?? []).slice(0, 50).map((a) => ({
          uuid: a.uuid,
          name: `Актёр: ${a.name}`,
        })),
        ...(game.journal?.contents ?? []).slice(0, 40).map((j) => ({
          uuid: j.uuid,
          name: `Журнал: ${j.name}`,
        })),
      ];
      if (!options.length) {
        ui.notifications?.warn("Нет документов для закрепления.");
        return;
      }
      const picked = await DialogV2.wait({
        window: {
          title: "Закрепить на Экране ГМ",
          icon: "fa-solid fa-thumbtack",
        },
        classes: ["cpr", CSS_ROOT],
        content: `<div class="gmc-form"><label>Документ <select name="uuid">${options.map((o) => `<option value="${esc(o.uuid)}">${esc(o.name)}</option>`).join("")}</select></label></div>`,
        buttons: [
          {
            action: "pin",
            label: "Закрепить",
            default: true,
            callback: (_ev, _btn, dlg) =>
              dlg.element.querySelector('[name="uuid"]')?.value ?? null,
          },
          { action: "cancel", label: "Отмена", callback: () => null },
        ],
        rejectClose: false,
      });
      if (!picked) return;
      doc = await fromUuid(picked).catch(() => null);
    }

    if (!doc) return;
    if (!list.some((p) => p.uuid === doc.uuid)) {
      list.unshift({
        uuid: doc.uuid,
        name: doc.name,
        img: safeImg(doc.img || doc.thumb, "icons/svg/book.svg"),
        type: doc.documentName,
      });
      await setWorldSetting("gmScreenPins", { list: list.slice(0, 30) });
      ui.notifications?.info(`Закреплено: «${doc.name}».`);
    }
    this.render({ parts: ["ref"] });
  }

  static async #onOpenPin(_ev, target) {
    const doc = await fromUuid(target.dataset.uuid).catch(() => null);
    if (!doc) {
      ui.notifications?.warn("Закреплённый документ удалён.");
      return;
    }
    if (doc.documentName === "Scene") {
      doc.view();
      return;
    }
    doc.sheet?.render(true);
  }

  static async #onRemovePin(_ev, target) {
    const uuid = target.dataset.uuid;
    const list = (setting("gmScreenPins", { list: [] })?.list ?? []).filter(
      (p) => p.uuid !== uuid,
    );
    await setWorldSetting("gmScreenPins", { list });
    this.render({ parts: ["ref"] });
  }

  static async #onRollGen(_ev, target) {
    const uuid = target.dataset.uuid;
    if (uuid) await rollTableToGm(uuid);
  }

  static async #onToggleGenFav(_ev, target) {
    const uuid = target.dataset.uuid;
    if (!uuid) return;
    const favs = new Set(setting("gmGenFavorites", []) ?? []);
    if (favs.has(uuid)) favs.delete(uuid);
    else favs.add(uuid);
    await game.settings.set(SYSTEM_ID, "gmGenFavorites", [...favs]);
    this.render({ parts: ["gen"] });
  }

  /* ------------------------------------------------------------------------ */
  /*  Embedded Tab Handlers (NPC / Combat / Clocks / Audio / Handouts / Camp) */
  /* ------------------------------------------------------------------------ */

  static #onSetNpcSub(_ev, target) {
    const sub = target.dataset.sub;
    if (!sub || sub === this.npcSub) return;
    this.npcSub = sub;
    this.render({ parts: ["panel"] });
  }

  static #onNpcGenerate() {
    this.#regenEmbeddedNpc();
  }

  static #onNpcRandomAll() {
    const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
    this.npcArchetypeId = pick(NPC_ARCHETYPES).id;
    this.npcFactionId = pick(NPC_FACTIONS).id;
    this.npcTierId = pick(NPC_THREAT_TIERS).id;
    this.#regenEmbeddedNpc();
  }

  static async #onNpcWhisper() {
    if (this.npcBp) await whisperNpcBlueprintToGm(this.npcBp);
  }

  static async #onNpcCreateActor() {
    if (!this.npcBp) return;
    const actor = await spawnGeneratedNpcActor(this.npcBp, {
      autoFolder: this.npcAutoFolder,
      spawnOnScene: false,
      openSheet: true,
    });
    if (actor) {
      ui.notifications?.info(`Создан готовый НПС «${actor.name}».`);
    }
  }

  static async #onNpcSpawnScene() {
    if (!this.npcBp) return;
    if (!canvas?.scene)
      return refuse("Откройте сцену, чтобы выставить токены.");
    const count = Math.clamp(Number(this.npcSpawnCount) || 1, 1, 8);
    let spawned = 0;
    for (let i = 0; i < count; i += 1) {
      const nameOverride =
        count > 1 ? `${this.npcBp.name} #${i + 1}` : this.npcBp.name;
      const actor = await spawnGeneratedNpcActor(this.npcBp, {
        nameOverride,
        autoFolder: this.npcAutoFolder,
        spawnOnScene: true,
        hidden: this.npcSpawnHidden,
        addToCombat: this.npcAddToCombat,
      });
      if (actor) spawned += 1;
    }
    ui.notifications?.info(`Выставлено на сцену: ${spawned} НПС.`);
    return spawned;
  }

  static #onNpcPickPreset(_ev, target) {
    const preset = NPC_QUICK_PRESETS.find(
      (p) => p.id === target.dataset.presetId,
    );
    if (!preset) return;
    this.npcArchetypeId = preset.archetypeId;
    this.npcFactionId = preset.factionId;
    this.npcTierId = preset.tierId;
    this.npcSub = "builder";
    this.npcBp = generateCprNpc({
      archetypeId: preset.archetypeId,
      factionId: preset.factionId,
      tierId: preset.tierId,
      era: this.npcEra,
      sheetType: this.npcSheetType,
      customName: preset.name,
      location: canvas?.scene?.name || "",
    });
    this.render({ parts: ["panel"] });
  }

  static async #onNpcSpawnPreset(_ev, target) {
    const preset = NPC_QUICK_PRESETS.find(
      (p) => p.id === target.dataset.presetId,
    );
    if (!preset) return;
    const bp = generateCprNpc({
      archetypeId: preset.archetypeId,
      factionId: preset.factionId,
      tierId: preset.tierId,
      era: this.npcEra,
      customName: preset.name,
      location: canvas?.scene?.name || "",
    });
    const actor = await spawnGeneratedNpcActor(bp, {
      autoFolder: this.npcAutoFolder,
      spawnOnScene: Boolean(canvas?.scene),
      hidden: this.npcSpawnHidden,
      addToCombat: this.npcAddToCombat,
      openSheet: !canvas?.scene,
    });
    if (actor) ui.notifications?.info(`Шаблон «${actor.name}» создан.`);
  }

  static #onNpcRebuildSquad() {
    this.#rebuildEmbeddedSquad();
  }

  static async #onNpcSpawnSquad() {
    if (!this.sqPlan?.members?.length) return;
    if (!canvas?.scene) return refuse("Откройте сцену, чтобы выставить отряд.");
    let total = 0;
    for (const grp of this.sqPlan.members) {
      for (let i = 0; i < grp.count; i += 1) {
        const nameOverride =
          grp.count > 1 ? `${grp.bp.name} #${i + 1}` : grp.bp.name;
        const actor = await spawnGeneratedNpcActor(grp.bp, {
          nameOverride,
          autoFolder: this.npcAutoFolder,
          spawnOnScene: true,
          hidden: this.npcSpawnHidden,
          addToCombat: this.npcAddToCombat,
        });
        if (actor) total += 1;
      }
    }
    ui.notifications?.info(`Выставлен отряд: ${total} бойцов.`);
  }

  static async #onChaseGap(_ev, target) {
    if (!canvas?.scene) return refuse("Нет активной сцены.");
    const st = foundry.utils.deepClone(
      canvas.scene.getFlag(SYSTEM_ID, "chaseStealth") ?? { gap: 3, alert: 0 },
    );
    st.gap = Math.clamp(
      (Number(st.gap) || 0) + (Number(target.dataset.delta) || 0),
      0,
      8,
    );
    await canvas.scene.setFlag(SYSTEM_ID, "chaseStealth", st);
    this.render({ parts: ["panel"] });
    return st;
  }

  static async #onChaseSetGap(_ev, target) {
    if (!canvas?.scene) return refuse("Нет активной сцены.");
    const st = foundry.utils.deepClone(
      canvas.scene.getFlag(SYSTEM_ID, "chaseStealth") ?? { gap: 3, alert: 0 },
    );
    st.gap = Math.clamp(Number(target.dataset.gap) || 0, 0, 8);
    await canvas.scene.setFlag(SYSTEM_ID, "chaseStealth", st);
    this.render({ parts: ["panel"] });
    return st;
  }

  static async #onChaseSetAlert(_ev, target) {
    if (!canvas?.scene) return refuse("Нет активной сцены.");
    const lvl = Math.clamp(Number(target.dataset.level) || 0, 0, 5);
    const st = foundry.utils.deepClone(
      canvas.scene.getFlag(SYSTEM_ID, "chaseStealth") ?? { gap: 3, alert: 0 },
    );
    const prev = Number(st.alert) || 0;
    st.alert = lvl;
    await canvas.scene.setFlag(SYSTEM_ID, "chaseStealth", st);
    if (lvl > prev && lvl >= 2) {
      broadcastGmSound(lvl >= 4 ? "alarm" : "siren");
    }
    this.render({ parts: ["panel"] });
    return st;
  }

  static async #onSpawnWavePreset(_ev, target) {
    await spawnEncounterPresetByName(target.dataset.name);
  }

  static #onTimerStart(_ev, target) {
    const sec = Number(target.dataset.sec) || 60;
    startCountdownTimer(sec, this.timerLabel || "Время на решение!");
  }

  static #onTimerStop() {
    stopCountdownTimer();
  }

  static async #onClockCreate() {
    const colorOpts = Object.entries(CLOCK_COLORS)
      .map(([k, v]) => `<option value="${k}">${esc(v.label)}</option>`)
      .join("");
    const res = await DialogV2.wait({
      window: { title: "Новые Часы прогресса", icon: "fa-solid fa-stopwatch" },
      classes: ["cpr", CSS_ROOT],
      content: `<div class="gmc-form">
        <label>Название <input type="text" name="name" placeholder="Прибытие NCPD / Взлом узла"></label>
        <div class="gmc-grid-2">
          <label>Сегментов <select name="segments"><option value="4">4</option><option value="6" selected>6</option><option value="8">8</option><option value="10">10</option><option value="12">12</option></select></label>
          <label>Цвет <select name="color">${colorOpts}</select></label>
        </div>
        <label class="gmc-check-row"><input type="checkbox" name="pinned" checked> Закрепить на канвасе (HUD)</label>
        <label class="gmc-check-row"><input type="checkbox" name="visible"> Видно игрокам</label>
      </div>`,
      buttons: [
        {
          action: "create",
          label: "Создать",
          default: true,
          callback: (_ev, _btn, dlg) => {
            const r = dlg.element;
            const name = r.querySelector('[name="name"]')?.value?.trim();
            if (!name) return null;
            return {
              name,
              segments:
                Number(r.querySelector('[name="segments"]')?.value) || 6,
              color: r.querySelector('[name="color"]')?.value || "crimson",
              pinned: Boolean(r.querySelector('[name="pinned"]')?.checked),
              visibleToPlayers: Boolean(
                r.querySelector('[name="visible"]')?.checked,
              ),
            };
          },
        },
        { action: "cancel", label: "Отмена", callback: () => null },
      ],
      rejectClose: false,
    });
    if (!res) return;
    await createClock(res);
    this.render({ parts: ["head", "panel"] });
  }

  static async #onClockTick(_ev, target) {
    await tickClock(target.dataset.id, Number(target.dataset.delta) || 1);
    this.render({ parts: ["head", "panel"] });
  }

  static async #onClockToggle(_ev, target) {
    const id = target.dataset.id;
    const field = target.dataset.field;
    const clk = (readClocksStore().clocks ?? []).find((c) => c.id === id);
    if (!clk || !field) return;
    await updateClockField(id, { [field]: !clk[field] });
    this.render({ parts: ["panel"] });
  }

  static async #onClockDelete(_ev, target) {
    await deleteClock(target.dataset.id);
    this.render({ parts: ["head", "panel"] });
  }

  static #onAudioPlaySfx(_ev, target) {
    broadcastGmSound(target.dataset.key);
  }

  static async #onAudioPlayList(_ev, target) {
    const pl = game.playlists?.get(target.dataset.id);
    if (!pl) return;
    if (pl.playing) await pl.stopAll();
    else await playMoodPlaylist(pl.id, { stopOthers: true });
    this.render({ parts: ["panel"] });
  }

  static async #onAudioStopAll() {
    for (const pl of game.playlists ?? []) {
      if (pl.playing) await pl.stopAll();
    }
    this.render({ parts: ["panel"] });
  }

  static async #onHandoutReshow(_ev, target) {
    const item = (readHandoutsArchive().items ?? []).find(
      (i) => i.id === target.dataset.id,
    );
    if (!item) return;
    await showGmHandout({ ...item, saveArchive: false });
  }

  static async #onArtShowNow() {
    const root = this.element;
    const img = root?.querySelector('[data-gs-art="img"]')?.value?.trim() ?? "";
    const title =
      root?.querySelector('[data-gs-art="title"]')?.value?.trim() ?? "";
    const subtitle =
      root?.querySelector('[data-gs-art="subtitle"]')?.value?.trim() ?? "";
    if (!img) return refuse("Укажите путь или URL изображения.");
    await showArtSpotlight({ img, title, subtitle });
    return true;
  }

  static #onSetCampSub(_ev, target) {
    const sub = target.dataset.sub;
    if (!sub || sub === this.campSub) return;
    this.campSub = sub;
    this.render({ parts: ["panel"] });
  }

  static async #onCampLaunchBeat(_ev, target) {
    await launchSessionBeatById(target.dataset.id);
    this.render({ parts: ["panel"] });
  }

  static async #onCampToggleSecret(_ev, target) {
    const hub = readCampaignHub();
    const sec = (hub.secrets ?? []).find((s) => s.id === target.dataset.id);
    if (!sec) return;
    sec.revealed = !sec.revealed;
    await saveCampaignHub(hub);
    this.render({ parts: ["panel"] });
  }

  static async #onCampAddLog() {
    const inp = this.element?.querySelector('[data-gs-camp="newLog"]');
    const text = inp?.value?.trim() || "";
    if (!text) return;
    if (inp) inp.value = "";
    await appendSessionLog(text, "manual");
    this.render({ parts: ["panel"] });
  }

  static async #onCampCopyDiscord() {
    const md = buildSessionDiscordMarkdown();
    try {
      await navigator.clipboard.writeText(md);
      ui.notifications?.info("Хроника скопирована в буфер (Discord Markdown).");
    } catch {
      ui.notifications?.warn("Браузер запретил доступ к буферу обмена.");
    }
  }
}

export default GmScreen;
