import { feature } from "../../night-city/registry.js";
/**
 * Unified Command Palette (`Ctrl+K`) using native `<dialog closedby="any">` in the Top Layer.
 * - GM Mode: all GM Console + CPR + companion tools, scenes, actors (with npcMeta), journals,
 *   clocks, 3D Night City Map pins, 9 base slash commands + 7 CPR slash commands + Tab autocomplete.
 * - Player Mode («Палитра Бегущего»): strict `/` block, zero GM/scene/clock leaks, only
 *   hero actions, player windows, owned actors, and OBSERVER+ journals.
 */

import {
  CSS_ROOT,
  SYSTEM_ID,
  esc,
  normName,
  refuse,
  safeImg,
} from "../core/util.js";
import SystemAdapter from "../system-adapter.js";
import { CPR_NIGHT_CITY_WEATHER } from "../cpr-adapter-data.js";
import { parseNpcCommandArgs } from "../npc-generator-data.js";
import { readClocksStore, tickClock } from "./clocks-timers.js";
import { broadcastGmSound } from "./soundboard.js";
import { showArtSpotlight } from "./handouts-spotlight.js";

const GM_SLASH_CHIPS = Object.freeze([
  "/время ",
  "/погода ",
  "/звук ",
  "/час ",
  "/проверка ",
  "/нпс ",
  "/нип ",
  "/добыча",
  "/пз ",
  "/засада ",
  "/крит ",
  "/удача",
  "/опыт ",
  "/таймер ",
  "/сеть",
]);

let dialogEl = null;
let currentItems = [];
let selectedIdx = 0;

/* -------------------------------------------------------------------------- */
/*  Matching & Scoring                                                        */
/* -------------------------------------------------------------------------- */

function matchScore(haystack, queryTokens) {
  if (!queryTokens.length) return 1;
  let score = 0;
  for (const tok of queryTokens) {
    const idx = haystack.indexOf(tok);
    if (idx === -1) return 0;
    score += idx === 0 ? 40 : 20;
  }
  return score;
}

function getPlayerHero() {
  const controlled = canvas?.tokens?.controlled?.find(
    (t) => t.actor?.isOwner && t.actor.type === "character",
  )?.actor;
  if (controlled) return controlled;
  if (game.user?.character?.isOwner) return game.user.character;
  return (
    game.actors?.contents?.find((a) => a.type === "character" && a.isOwner) ??
    null
  );
}

/* -------------------------------------------------------------------------- */
/*  GM Base Slash Commands (9 core + CPR adapter custom commands)             */
/* -------------------------------------------------------------------------- */

function buildGmSlashCommands(rawQuery) {
  const trimmed = String(rawQuery || "").trim();
  const spaceIdx = trimmed.indexOf(" ");
  const head = normName(spaceIdx === -1 ? trimmed : trimmed.slice(0, spaceIdx));
  const rest = spaceIdx === -1 ? "" : trimmed.slice(spaceIdx + 1).trim();
  const out = [];

  // 1. /время [часы/дни]
  if ("/время".startsWith(head) || "/time".startsWith(head)) {
    const num = Number.parseFloat(rest.replace(",", ".")) || 1;
    const isDays = /д|day/i.test(rest);
    const isMin = /м|min/i.test(rest);
    const secs = isDays
      ? Math.round(num * 86400)
      : isMin
        ? Math.round(num * 60)
        : Math.round(num * 3600);
    const unit = isDays ? "дн." : isMin ? "мин." : "ч.";
    out.push({
      id: "slash:time",
      cat: "Команда",
      icon: "fa-solid fa-clock",
      label: `/время ${rest || "1ч"} — перемотать время (+${num} ${unit})`,
      sub: `Сейчас: ${SystemAdapter.getDateLabel()}`,
      fill: "/время 1ч",
      score: 120,
      run: async () => {
        await SystemAdapter.advanceTime(secs);
        ui.notifications?.info(`Время: ${SystemAdapter.getDateLabel()}`);
      },
    });
  }

  // 2. /погода [ключ]
  if ("/погода".startsWith(head) || "/weather".startsWith(head)) {
    const q = normName(rest);
    const list = CPR_NIGHT_CITY_WEATHER.filter(
      (w) => !q || normName(`${w.key} ${w.label}`).includes(q),
    );
    for (const w of list.slice(0, 6)) {
      out.push({
        id: `slash:weather:${w.key}`,
        cat: "Погода",
        icon: w.icon,
        label: `/погода ${w.label}`,
        sub: "Объявить погоду Найт-Сити в чат (dlc_weather-effects)",
        fill: `/погода ${w.label}`,
        score: 115,
        run: () => SystemAdapter.setWeather(w.key, { announce: true }),
      });
    }
  }

  // 3. /звук [ключ]
  if ("/звук".startsWith(head) || "/sound".startsWith(head)) {
    const q = normName(rest);
    const items = SystemAdapter.getSfxGroups().flatMap((g) => g.items);
    const matches = items.filter(
      (s) => !q || normName(`${s.key} ${s.label}`).includes(q),
    );
    for (const s of matches.slice(0, 8)) {
      out.push({
        id: `slash:sound:${s.key}`,
        cat: "Звук",
        icon: s.icon,
        label: `/звук ${s.label}`,
        sub: `Проиграть «${s.key}» всем игрокам за столом`,
        fill: `/звук ${s.label}`,
        score: 114,
        run: () => broadcastGmSound(s.key),
      });
    }
  }

  // 4. /час [название или +1/-1]
  if ("/час".startsWith(head) || "/clock".startsWith(head)) {
    const clocks = readClocksStore().clocks ?? [];
    const q = normName(rest);
    for (const clk of clocks) {
      if (q && !normName(clk.name).includes(q)) continue;
      out.push({
        id: `slash:clock:${clk.id}`,
        cat: "Часы",
        icon: "fa-solid fa-stopwatch",
        label: `/час ${clk.name} (${clk.filled}/${clk.segments})`,
        sub: "Enter: +1 сегмент · Shift+Enter: −1 сегмент",
        fill: `/час ${clk.name}`,
        score: 113,
        run: ({ shift }) => tickClock(clk.id, shift ? -1 : 1),
      });
    }
    out.push({
      id: "slash:clock:open",
      cat: "Часы",
      icon: "fa-solid fa-plus",
      label: "/час — открыть менеджер Часов и Таймера",
      sub: "Создать новые часы прогресса или запустить отсчёт",
      fill: "/час ",
      score: 105,
      run: () =>
        import("./clocks-timers.js").then((m) => m.ClocksTimersApp.open()),
    });
  }

  // 5. /проверка [навык] [DV]
  if ("/проверка".startsWith(head) || "/check".startsWith(head)) {
    const parts = rest.split(/\s+/).filter(Boolean);
    const lastNum = parts.length > 1 ? Number.parseInt(parts.at(-1), 10) : NaN;
    const dc = Number.isFinite(lastNum) ? lastNum : 15;
    const skillPart = Number.isFinite(lastNum)
      ? parts.slice(0, -1).join(" ")
      : rest;
    const resolved = skillPart
      ? SystemAdapter.resolveCheckKey(skillPart)
      : null;
    const checkKey = resolved ?? "skill:perception";
    const label = SystemAdapter.getCheckLabel(checkKey);
    out.push({
      id: "slash:check:live",
      cat: "Проверка",
      icon: "fa-solid fa-bullhorn",
      label: `/проверка ${label} DV ${dc} — запросить в чат`,
      sub: "Enter: живой запрос игрокам · Shift+Enter: тайная проверка ГМ",
      fill: `/проверка ${skillPart || "внимательность"} ${dc}`,
      score: 118,
      run: async ({ shift }) => {
        if (shift) {
          const { groupCheck } = await import("./gm-screen.js");
          await groupCheck(SystemAdapter.getPartyActors(), checkKey, dc);
        } else {
          const { postLiveCheckPrompt } = await import("./gm-quick-actions.js");
          await postLiveCheckPrompt({ checkKey, dc });
        }
      },
    });
  }

  // 6a. /нпс [архетип/фракция/уровень] — открыть полноценный Генератор НПС
  if (
    "/нпс".startsWith(head) ||
    "/генератор".startsWith(head) ||
    "/npcgen".startsWith(head)
  ) {
    const parsed = parseNpcCommandArgs(rest);
    const hintBits = [
      parsed.archetypeId,
      parsed.factionId,
      parsed.tierId,
    ].filter(Boolean);
    out.push({
      id: "slash:npcgen",
      cat: "Генератор НПС",
      icon: "fa-solid fa-user-gear",
      label: hintBits.length
        ? `/нпс ${rest} — открыть Генератор НПС (${hintBits.join(" · ")})`
        : "/нпс — открыть Генератор НПС (архетипы, фракции, отряды)",
      sub: "Shift+Enter: сразу открыть вкладку «Генератор отряда»",
      fill: "/нпс ",
      score: 119,
      run: ({ shift }) =>
        import("./npc-forge.js").then((m) =>
          m.NpcForgeApp.open({
            ...parsed,
            ...(shift ? { tab: "squad" } : {}),
          }),
        ),
    });
  }

  // 6. /нип [роль]
  if ("/нип".startsWith(head) || "/npc".startsWith(head)) {
    out.push({
      id: "slash:npc",
      cat: "НИП",
      icon: "fa-solid fa-bolt",
      label: rest
        ? `/нип ${rest} — создать прохожего в чат`
        : "/нип — выбор роли прохожего",
      sub: "Мгновенный импровизированный НИП Найт-Сити шёпотом ведущему",
      fill: "/нип ",
      score: 116,
      run: async () => {
        const mod = await import("./gm-quick-actions.js");
        if (rest) return mod.quickImprovNpc(rest);
        return mod.openQuickNpcPicker();
      },
    });
  }

  // 7. /добыча
  if ("/добыча".startsWith(head) || "/loot".startsWith(head)) {
    out.push({
      id: "slash:loot",
      cat: "Добыча",
      icon: "fa-solid fa-coins",
      label: "/добыча — выложить добычу на стол",
      sub: "Снимает лут с выделенного трупа/контейнера или создаёт раздачу",
      fill: "/добыча",
      score: 115,
      run: () =>
        import("./gm-quick-actions.js").then((m) => m.openShareLootDialog()),
    });
  }

  // 8. /пз [±число]
  if ("/пз".startsWith(head) || "/hp".startsWith(head)) {
    const delta = Number.parseInt(rest, 10) || -5;
    out.push({
      id: "slash:hp",
      cat: "Токены",
      icon: "fa-solid fa-heart-pulse",
      label: `/пз ${delta > 0 ? `+${delta}` : delta} — изменить ПЗ выделенным токенам`,
      sub: "Применяется ко всем выделенным токенам на сцене",
      fill: "/пз -5",
      score: 114,
      run: async () => {
        const toks = canvas?.tokens?.controlled ?? [];
        if (!toks.length) return refuse("Выделите токены на сцене.");
        for (const t of toks) {
          if (t.actor) await SystemAdapter.adjustResource(t.actor, "hp", delta);
        }
        ui.notifications?.info(
          `ПЗ изменено (${delta > 0 ? `+${delta}` : delta}) для ${toks.length} токен.`,
        );
        return true;
      },
    });
  }

  // 9. /засада [пресет]
  if ("/засада".startsWith(head) || "/ambush".startsWith(head)) {
    out.push({
      id: "slash:ambush",
      cat: "Бой",
      icon: "fa-solid fa-skull-crossbones",
      label: rest
        ? `/засада ${rest} — выставить пресет столкновения`
        : "/засада — открыть Конструктор столкновений",
      sub: "Спавнит сохранённый отряд врагов на сцену",
      fill: "/засада ",
      score: 113,
      run: async () => {
        const mod = await import("./encounter-builder.js");
        if (rest) {
          const ok = await mod.spawnEncounterPresetByName(rest);
          if (ok) return ok;
        }
        return mod.EncounterBuilderApp.open();
      },
    });
  }

  // CPR Adapter custom slash commands (/крит, /удача, /опыт, /человечность, /таймер, /спас, /сеть)
  const custom = SystemAdapter.getCustomSlashCommands(head, rest) ?? [];
  out.push(...custom);

  out.sort((a, b) => (b.score || 0) - (a.score || 0));
  return out.slice(0, 20);
}

/* -------------------------------------------------------------------------- */
/*  GM Tool Entries & Universal Search                                        */
/* -------------------------------------------------------------------------- */

function buildGmToolEntries() {
  const core = [
    {
      id: "tool:gmScreen",
      cat: "Пульт ГМ",
      icon: "fa-solid fa-display",
      label: "Экран ведущего (Shift+G)",
      sub: "Отряд, DV/дистанции, умные заметки и 100+ таблиц",
      searchText: normName("экран ведущего пульт gm screen shift g"),
      baseScore: 100,
      run: () => import("./gm-screen.js").then((m) => m.GmScreen.open()),
    },
    {
      id: "tool:campaignHub",
      cat: "Пульт ГМ",
      icon: "fa-solid fa-folder-tree",
      label: "Пульт кампании (План, Хроника, НИП, Фронты)",
      sub: "8-шаговый запуск эпизодов, Discord MD, CRM НИП",
      searchText: normName(
        "пульт кампании план хроника нип фронты campaign hub",
      ),
      baseScore: 98,
      run: () =>
        import("./campaign-hub.js").then((m) => m.CampaignHubApp.open()),
    },
    {
      id: "tool:clocks",
      cat: "Пульт ГМ",
      icon: "fa-solid fa-stopwatch",
      label: "Часы прогресса и Таймер",
      sub: "SVG-часы на канвасе и синхронный обратный отсчёт",
      searchText: normName("часы прогресса таймер отсчет clocks timers"),
      baseScore: 96,
      run: () =>
        import("./clocks-timers.js").then((m) => m.ClocksTimersApp.open()),
    },
    {
      id: "tool:soundboard",
      cat: "Пульт ГМ",
      icon: "fa-solid fa-volume-high",
      label: "Звуковая панель и Авто-музыка боя",
      sub: "18 киберпанк-сигналов SFX, свои пэды и плейлисты",
      searchText: normName(
        "звуковая панель звуки музыка плейлисты soundboard sfx",
      ),
      baseScore: 95,
      run: () => import("./soundboard.js").then((m) => m.SoundboardApp.open()),
    },
    {
      id: "tool:handouts",
      cat: "Пульт ГМ",
      icon: "fa-solid fa-sd-card",
      label: "Раздатки Найт-Сити и Арт-спотлайт",
      sub: "Щепки, скримшиты, досье, шифры с проверкой и портреты",
      searchText: normName(
        "раздатки щепка скримшит досье арт спотлайт handouts spotlight",
      ),
      baseScore: 94,
      run: () =>
        import("./handouts-spotlight.js").then((m) =>
          m.HandoutsSpotlightApp.open(),
        ),
    },
    {
      id: "tool:npcGenerator",
      cat: "Пульт ГМ",
      icon: "fa-solid fa-user-gear",
      label: "Генератор НПС (Архетипы, Фракции, Отряды)",
      sub: "Боеготовые актёры по корбуку RED/2077 с 66 навыками и реальным лутом",
      searchText: normName(
        "генератор нпс нип кузница отряд банды фракции архетипы npc forge generator squad",
      ),
      baseScore: 97,
      run: () => import("./npc-forge.js").then((m) => m.NpcForgeApp.open()),
    },
    {
      id: "tool:quickNpc",
      cat: "Действие",
      icon: "fa-solid fa-bolt",
      label: "Прохожий на коленке (1 клик)",
      sub: "Мгновенный НИП Найт-Сити в шёпот ГМ",
      searchText: normName("прохожий на коленке быстрый нип improv npc"),
      baseScore: 93,
      run: () =>
        import("./gm-quick-actions.js").then((m) => m.openQuickNpcPicker()),
    },
    {
      id: "tool:shareLoot",
      cat: "Действие",
      icon: "fa-solid fa-coins",
      label: "Добыча на стол",
      sub: "Интерактивный лут в чат с защитой от дублей",
      searchText: normName("добыча лут трофеи деньги loot share"),
      baseScore: 92,
      run: () =>
        import("./gm-quick-actions.js").then((m) => m.openShareLootDialog()),
    },
    {
      id: "tool:liveCheck",
      cat: "Действие",
      icon: "fa-solid fa-dice-d10",
      label: "Живой запрос проверки отряду",
      sub: "Интерактивная карточка проверки в чат с античитом",
      searchText: normName("живой запрос проверки check prompt"),
      baseScore: 91,
      run: () =>
        import("./gm-quick-actions.js").then((m) => m.openQuickCheckPrompt()),
    },
  ];

  const dock = SystemAdapter.getDockTools()
    .filter((t) => typeof t.visible !== "function" || t.visible())
    .map((t) => ({
      id: `dock:${t.id}`,
      cat: "Инструмент",
      icon: t.icon,
      label: t.label,
      sub: t.tooltip || "",
      searchText: normName(`${t.label} ${t.tooltip || ""} ${t.id} ${t.mode}`),
      baseScore: 86,
      run: () => t.run?.(),
    }));

  return [...core, ...dock];
}

/* -------------------------------------------------------------------------- */
/*  Unified Query Engine (GM vs Player strict separation)                     */
/* -------------------------------------------------------------------------- */

export function queryCommandPalette(rawQuery = "") {
  const isGM = Boolean(game.user?.isGM);
  const trimmed = String(rawQuery ?? "").trim();

  // SECURITY: Non-GMs MUST get empty list on `/` — zero GM command leakage!
  if (!isGM && trimmed.startsWith("/")) {
    return [];
  }

  if (isGM && trimmed.startsWith("/")) {
    return buildGmSlashCommands(trimmed);
  }

  const tokens = normName(trimmed).split(/\s+/).filter(Boolean);
  const results = [];

  if (!isGM) {
    // --- PLAYER MODE («Палитра Бегущего») ---
    const hero = getPlayerHero();
    const quick = SystemAdapter.getPlayerQuickActions(hero);
    const wins = SystemAdapter.getPlayerWindows(hero);

    for (const item of [...quick, ...wins]) {
      const hay =
        item.searchText || normName(`${item.label} ${item.sub || ""}`);
      const ms = matchScore(hay, tokens);
      if (ms > 0) {
        results.push({ ...item, _score: (item.score || 70) + ms });
      }
    }

    for (const actor of game.actors ?? []) {
      if (!actor.isOwner) continue;
      const hay = normName(actor.name);
      const ms = matchScore(hay, tokens);
      if (ms > 0) {
        results.push({
          id: `actor:${actor.id}`,
          cat: "Мой актёр",
          img: safeImg(actor.img, "icons/svg/mystery-man.svg"),
          label: actor.name,
          sub: "Открыть лист",
          _score: 60 + ms,
          run: () => actor.sheet?.render(true),
        });
      }
    }

    for (const j of game.journal ?? []) {
      if (!j.testUserPermission(game.user, "OBSERVER")) continue;
      const hay = normName(j.name);
      const ms = matchScore(hay, tokens);
      if (ms > 0) {
        results.push({
          id: `journal:${j.id}`,
          cat: "Журнал",
          icon: "fa-solid fa-book-open",
          label: j.name,
          sub: "Открыть запись журнала",
          _score: 50 + ms,
          run: () => j.sheet?.render(true),
        });
      }
    }

    results.sort((a, b) => b._score - a._score);
    return results.slice(0, 28);
  }

  // --- GM MODE ---
  for (const tool of buildGmToolEntries()) {
    const ms = matchScore(tool.searchText, tokens);
    if (ms > 0) {
      results.push({ ...tool, _score: tool.baseScore + ms });
    }
  }

  // Only add documents/clocks/pins when searching OR top few on empty query
  for (const sc of game.scenes ?? []) {
    const hay = normName(`сцена scene ${sc.name}`);
    const ms = tokens.length ? matchScore(hay, tokens) : 1;
    if (ms > 0 && (tokens.length || sc.active)) {
      results.push({
        id: `scene:${sc.id}`,
        cat: "Сцена",
        icon: "fa-solid fa-map",
        label: sc.name,
        sub: sc.active
          ? "Активная сцена · Enter: перейти"
          : "Enter: просмотр · Shift+Enter: активировать",
        _score: (sc.active ? 72 : 65) + ms,
        run: ({ shift }) => (shift ? sc.activate() : sc.view()),
      });
    }
  }

  if (tokens.length) {
    for (const actor of game.actors ?? []) {
      const meta = actor.getFlag(SYSTEM_ID, "npcMeta") ?? {};
      const hay = normName(
        `${actor.name} ${actor.type} ${meta.location || ""} ${meta.faction || ""} ${meta.role || ""} ${meta.voice || ""}`,
      );
      const ms = matchScore(hay, tokens);
      if (ms > 0) {
        const subBits = [meta.role, meta.faction, meta.location].filter(
          Boolean,
        );
        results.push({
          id: `actor:${actor.id}`,
          cat: actor.hasPlayerOwner ? "Герой" : "НИП / Актёр",
          img: safeImg(actor.img, "icons/svg/mystery-man.svg"),
          label: actor.name,
          sub: `${subBits.length ? `${subBits.join(" · ")} · ` : ""}Enter: лист · Shift+Enter: арт-спотлайт`,
          _score: 68 + ms,
          run: ({ shift }) =>
            shift
              ? showArtSpotlight({
                  img: actor.img,
                  title: actor.name,
                  subtitle: subBits.join(" · "),
                })
              : actor.sheet?.render(true),
        });
      }
    }

    for (const j of game.journal ?? []) {
      const hay = normName(`журнал journal ${j.name}`);
      const ms = matchScore(hay, tokens);
      if (ms > 0) {
        results.push({
          id: `journal:${j.id}`,
          cat: "Журнал",
          icon: "fa-solid fa-book-open",
          label: j.name,
          sub: "Открыть запись журнала",
          _score: 58 + ms,
          run: () => j.sheet?.render(true),
        });
      }
    }

    // Companion module: 3D Night City Map pins
    const mapMod = feature("cpr-night-city-map");
    if (mapMod?.active && typeof mapMod.api?.getPins === "function") {
      const pins = mapMod.api.getPins() ?? [];
      for (const pin of pins) {
        const hay = normName(
          `карта метка pin ${pin.name || pin.title || ""} ${pin.district || ""} ${pin.category || ""}`,
        );
        const ms = matchScore(hay, tokens);
        if (ms > 0) {
          results.push({
            id: `ncpin:${pin.id}`,
            cat: "3D-карта НС",
            icon: "fa-solid fa-location-dot",
            label: pin.name || pin.title || pin.id,
            sub: `${pin.district || "Найт-Сити"} · Enter: фокус · Shift+Enter: пинг`,
            _score: 64 + ms,
            run: ({ shift }) =>
              shift ? mapMod.api.ping?.(pin.id) : mapMod.api.focusPin?.(pin.id),
          });
        }
      }
    }
  }

  for (const clk of readClocksStore().clocks ?? []) {
    const hay = normName(`часы clock ${clk.name}`);
    const ms = tokens.length ? matchScore(hay, tokens) : 1;
    if (ms > 0 && (tokens.length || clk.pinned)) {
      results.push({
        id: `clock:${clk.id}`,
        cat: "Часы",
        icon: "fa-solid fa-stopwatch",
        label: `${clk.name} (${clk.filled}/${clk.segments})`,
        sub: "Enter: +1 сегмент · Shift+Enter: −1 сегмент",
        _score: 66 + ms,
        run: ({ shift }) => tickClock(clk.id, shift ? -1 : 1),
      });
    }
  }

  results.sort((a, b) => b._score - a._score);
  return results.slice(0, 28);
}

/* -------------------------------------------------------------------------- */
/*  Top-Layer Native <dialog closedby="any"> UI                               */
/* -------------------------------------------------------------------------- */

function renderPaletteList() {
  if (!dialogEl) return;
  const listEl = dialogEl.querySelector(".gmc-cp-list");
  if (!listEl) return;

  if (!currentItems.length) {
    listEl.innerHTML = `<div class="gmc-empty">Ничего не найдено.</div>`;
    return;
  }

  selectedIdx = Math.clamp(selectedIdx, 0, currentItems.length - 1);
  listEl.innerHTML = currentItems
    .map((item, idx) => {
      const visual = item.img
        ? `<img class="gmc-cp-item-img" src="${esc(safeImg(item.img))}" alt="">`
        : `<span class="gmc-cp-item-icon"><i class="${esc(item.icon || "fa-solid fa-bolt")}" aria-hidden="true"></i></span>`;
      return `<button type="button" class="gmc-cp-item${idx === selectedIdx ? " sel" : ""}" data-idx="${idx}">
        ${visual}
        <span class="gmc-cp-item-main">
          <span class="gmc-cp-item-label">${esc(item.label)}</span>
          ${item.sub ? `<span class="gmc-cp-item-sub">${esc(item.sub)}</span>` : ""}
        </span>
        <span class="gmc-cp-item-cat">${esc(item.cat || "")}</span>
      </button>`;
    })
    .join("");

  listEl
    .querySelector(".gmc-cp-item.sel")
    ?.scrollIntoView({ block: "nearest" });
}

async function runSelectedItem(shift = false) {
  const item = currentItems[selectedIdx];
  if (!item) return;
  closeCommandPalette();
  try {
    await item.run?.({ shift });
  } catch (err) {
    console.error(`[${SYSTEM_ID}] Command palette action failed:`, err);
    ui.notifications?.error("Ошибка выполнения команды.");
  }
}

function ensurePaletteDialog() {
  if (dialogEl && document.body.contains(dialogEl)) return dialogEl;

  const dlg = document.createElement("dialog");
  dlg.id = "cpr-gmc-command-palette";
  dlg.className = `${CSS_ROOT} gmc-cp-dialog`;
  dlg.setAttribute("closedby", "any");
  dlg.setAttribute("aria-label", game.i18n.localize("CPR.interface.commands"));

  const isGM = Boolean(game.user?.isGM);
  const slashChipsHtml = isGM
    ? `<div class="gmc-cp-slashbar">${GM_SLASH_CHIPS.map(
        (c) =>
          `<button type="button" class="gmc-cp-chip" data-fill="${esc(c)}">${esc(c.trim())}</button>`,
      ).join("")}</div>`
    : "";

  dlg.innerHTML = `
    <div class="gmc-cp-head">
      <i class="fa-solid fa-bolt" aria-hidden="true"></i>
      <input
        type="text"
        class="gmc-cp-input"
        aria-label="${esc(game.i18n.localize("CPR.interface.commands"))}"
        aria-controls="cpr-command-results"
        placeholder="${isGM ? "Поиск инструментов, сцен, НИП, меток или /команда..." : "Поиск оружия, навыков, скриптов, окон..."}"
        autocomplete="off"
        spellcheck="false"
      >
      <span class="gmc-cp-mode-badge">${isGM ? "Пульт ГМ" : "Бегущий"}</span>
    </div>
    ${slashChipsHtml}
    <div class="gmc-cp-list" id="cpr-command-results"></div>
    <div class="gmc-cp-foot">
      <span>↑↓ выбор · Enter выполнить · Shift+Enter альт.${isGM ? " · Tab дополнить" : ""}</span>
      <span>Esc закрыть</span>
    </div>
  `;

  // Backdrop click fallback (pointerdown + pointerup on dialog itself)
  let pointerDownOnBackdrop = false;
  dlg.addEventListener("pointerdown", (ev) => {
    pointerDownOnBackdrop = ev.target === dlg;
  });
  dlg.addEventListener("pointerup", (ev) => {
    if (pointerDownOnBackdrop && ev.target === dlg) closeCommandPalette();
    pointerDownOnBackdrop = false;
  });

  dlg.addEventListener("close", () => {
    dlg.returnValue = "";
  });

  const input = dlg.querySelector(".gmc-cp-input");
  input.addEventListener("input", () => {
    currentItems = queryCommandPalette(input.value);
    selectedIdx = 0;
    renderPaletteList();
  });

  input.addEventListener("keydown", (ev) => {
    if (ev.key === "ArrowDown") {
      ev.preventDefault();
      if (currentItems.length) {
        selectedIdx = (selectedIdx + 1) % currentItems.length;
        renderPaletteList();
      }
    } else if (ev.key === "ArrowUp") {
      ev.preventDefault();
      if (currentItems.length) {
        selectedIdx =
          (selectedIdx - 1 + currentItems.length) % currentItems.length;
        renderPaletteList();
      }
    } else if (ev.key === "Tab") {
      const item = currentItems[selectedIdx];
      if (item?.fill) {
        ev.preventDefault();
        input.value = item.fill;
        currentItems = queryCommandPalette(input.value);
        selectedIdx = 0;
        renderPaletteList();
      }
    } else if (ev.key === "Enter") {
      ev.preventDefault();
      runSelectedItem(ev.shiftKey);
    } else if (ev.key === "Escape") {
      ev.preventDefault();
      closeCommandPalette();
    }
  });

  dlg.addEventListener("click", (ev) => {
    const chip = ev.target.closest?.(".gmc-cp-chip");
    if (chip) {
      input.value = chip.dataset.fill || "";
      input.focus();
      currentItems = queryCommandPalette(input.value);
      selectedIdx = 0;
      renderPaletteList();
      return;
    }
    const row = ev.target.closest?.(".gmc-cp-item");
    if (row) {
      selectedIdx = Number(row.dataset.idx) || 0;
      runSelectedItem(ev.shiftKey);
    }
  });

  document.body.appendChild(dlg);
  dialogEl = dlg;
  return dlg;
}

export function openCommandPalette(initialQuery = "") {
  // Recreate if user role switched or dialog detached
  if (dialogEl && !document.body.contains(dialogEl)) dialogEl = null;
  const dlg = ensurePaletteDialog();
  const input = dlg.querySelector(".gmc-cp-input");
  if (!dlg.open) dlg.showModal();
  input.value = String(initialQuery ?? "");
  currentItems = queryCommandPalette(input.value);
  selectedIdx = 0;
  renderPaletteList();
  requestAnimationFrame(() => {
    input.focus();
    input.setSelectionRange(input.value.length, input.value.length);
  });
  return dlg;
}

export function closeCommandPalette() {
  if (dialogEl?.open) {
    dialogEl.close();
    dialogEl.returnValue = "";
  }
}

export function toggleCommandPalette() {
  if (dialogEl?.open) closeCommandPalette();
  else openCommandPalette();
}

export default {
  queryCommandPalette,
  openCommandPalette,
  closeCommandPalette,
  toggleCommandPalette,
};
