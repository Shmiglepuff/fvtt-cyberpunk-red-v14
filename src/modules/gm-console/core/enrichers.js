/**
 * Inline Text Enrichers (`CONFIG.TextEditor.enrichers`) for Cyberpunk RED / 2077.
 * Works in Journal pages, GM Screen Scene Notes preview, Actor/Item descriptions, and Chat cards:
 *   [[/check Внимательность 15]]          — CPR skill/stat/special check (GM megaphone/Alt+click -> Live Prompt)
 *   [[/damage 3d6 body halfsp]]           — Damage via native CPR `actor._applyDamage` (head|body|brain, halfsp|ap, nonlethal)
 *   [[/status Кровотечение]]              — Toggle status effect on selected/targeted tokens
 *   [[/crit head]]                        — Roll & apply Critical Injury (head|body)
 *   [[/hum -2d6]]                         — Humanity loss/gain (rolls formula & updates EMP)
 *   [[/scene "Бар" level="Подвал" pull]]  — GM-only: open/activate scene, v14 level, optional party transfer
 *   [[/wave "Засада"]]                    — GM-only: spawn saved Encounter Builder preset
 *   [[/award 40 note="Контракт"]]         — GM-only: award Improvement Points (IP) to party/selected
 *   [[/pay 500 split note="Аванс"]]       — GM-only: award Eurobucks (eb) to party/selected
 *   [[/sound gunshot]]                    — GM-only: broadcast SFX to all clients
 *   [[/music "Combat"]]                   — GM-only: switch mood playlist
 *   [[/show "Адам Смэшер" title="Босс"]]  — GM-only: broadcast Art Spotlight
 */

import {
  CSS_ROOT,
  SYSTEM_ID,
  esc,
  formatEb,
  normName,
  partyActors,
  refuse,
  safeImg,
} from "./util.js";
import SystemAdapter from "../system-adapter.js";
import { postSimpleCard } from "./cards.js";

const { DialogV2 } = foundry.applications.api;

const LOC_ALIASES = Object.freeze({
  head: "head",
  голова: "head",
  голову: "head",
  body: "body",
  тело: "body",
  торс: "body",
  туловище: "body",
  brain: "brain",
  мозг: "brain",
  нейро: "brain",
  net: "brain",
});

/** Parse tag argument string supporting quoted values and `key=value` pairs. */
export function parseTagArgs(raw) {
  const pos = [];
  const kv = Object.create(null);
  const re =
    /([a-zA-Zа-яА-ЯёЁ_]+)=(?:"([^"]*)"|'([^']*)'|«([^»]*)»|(\S+))|"([^"]*)"|'([^']*)'|«([^»]*)»|(\S+)/g;
  let m = re.exec(String(raw ?? ""));
  while (m !== null) {
    if (m[1]) {
      kv[normName(m[1])] = m[2] ?? m[3] ?? m[4] ?? m[5] ?? "";
    } else {
      const v = m[6] ?? m[7] ?? m[8] ?? m[9] ?? "";
      if (v) pos.push(v);
    }
    m = re.exec(String(raw ?? ""));
  }
  return { pos, kv };
}

function resolveCheckFromTokens(tokens) {
  for (let len = Math.min(3, tokens.length); len >= 1; len -= 1) {
    const phrase = tokens.slice(0, len).join(" ");
    const key = SystemAdapter.resolveCheckKey(phrase);
    if (key) return { key, consumed: len };
  }
  return null;
}

function resolveStatusFromTokens(tokens) {
  const list = SystemAdapter.getQuickStatuses();
  for (let len = Math.min(3, tokens.length); len >= 1; len -= 1) {
    const q = normName(tokens.slice(0, len).join(" "));
    const hit =
      list.find((s) => normName(s.id) === q || normName(s.name) === q) ??
      (q.length >= 3
        ? list.find(
            (s) => normName(s.name).includes(q) || normName(s.id).includes(q),
          )
        : null);
    if (hit) return { status: hit, consumed: len };
  }
  return null;
}

function makeChip({
  cmd,
  icon,
  label,
  title,
  payload,
  gmOnly = false,
  tone = "",
  extraHtml = "",
}) {
  const a = document.createElement("a");
  a.className = `gmc-enrich${tone ? ` is-${tone}` : ""}`;
  a.dataset.gmcEnrich = cmd;
  a.dataset.gmcPayload = JSON.stringify(payload);
  if (gmOnly) a.dataset.gmOnly = "1";
  a.setAttribute("role", "button");
  a.setAttribute("tabindex", "0");
  a.dataset.tooltip = title;
  a.innerHTML = `<i class="fa-solid ${icon}" aria-hidden="true"></i><span>${esc(label)}</span>${extraHtml}`;
  return a;
}

function enrichMatch(match) {
  const cmd = String(match[1] ?? "").toLowerCase();
  const raw = String(match[2] ?? "").trim();
  if (!raw && cmd !== "crit") return null;
  const { pos, kv } = parseTagArgs(raw);
  const customLabel = kv.label || kv.подпись || "";

  if (cmd === "check") {
    const found = resolveCheckFromTokens(pos);
    if (!found) return null;
    const rest = pos.slice(found.consumed);
    let dc = kv.dv || kv.dc || kv.сл ? Number(kv.dv || kv.dc || kv.сл) : null;
    let mod = kv.mod || kv.мод ? Number(kv.mod || kv.мод) : 0;
    for (const tok of rest) {
      if (/^[+-]\d+$/.test(tok)) mod += Number(tok);
      else if (/^\d+$/.test(tok) && dc === null) dc = Number(tok);
    }
    if (!Number.isFinite(dc) || dc <= 0) dc = null;
    if (!Number.isFinite(mod)) mod = 0;

    const checkLabel = SystemAdapter.getCheckLabel(found.key);
    const parts = [checkLabel];
    if (dc) parts.push(`DV ${dc}`);
    if (mod) parts.push(mod > 0 ? `+${mod}` : String(mod));
    const gmPartyBtn = `<span class="gmc-enrich-prompt" data-gmc-enrich-party="1" data-tooltip="Запросить эту проверку в чат у всего отряда"><i class="fa-solid fa-bullhorn" aria-hidden="true"></i></span>`;

    return makeChip({
      cmd: "check",
      icon: "fa-dice-d10",
      label: customLabel || parts.join(" · "),
      title: `Проверка: ${parts.join(" ")} (Shift — быстро; ГМ: рупор или Alt+клик — запрос в чат)`,
      payload: { checkKey: found.key, dc, mod },
      extraHtml: gmPartyBtn,
    });
  }

  if (cmd === "damage") {
    const formula = pos[0] || kv.formula || "2d6";
    let location = "body";
    let ignoreArmorPercent = 0;
    let ablation = kv.ablation ? Math.max(0, Number(kv.ablation) || 0) : 1;
    let lethal = true;

    if (kv.loc || kv.зона) {
      const lk = normName(kv.loc || kv.зона);
      if (LOC_ALIASES[lk]) location = LOC_ALIASES[lk];
    }
    for (const tok of pos.slice(1)) {
      const n = normName(tok);
      if (LOC_ALIASES[n]) location = LOC_ALIASES[n];
      else if (["ap", "ignorearmor", "мимо", "игнор"].includes(n)) {
        ignoreArmorPercent = 100;
      } else if (["halfsp", "melee", "полброни", "ближний"].includes(n)) {
        ignoreArmorPercent = 50;
      } else if (["nonlethal", "нелет", "нелетальный", "rubber"].includes(n)) {
        lethal = false;
        ablation = 0;
      }
    }
    if (location === "brain") {
      ignoreArmorPercent = 100;
      ablation = 0;
    }

    const locText =
      location === "head" ? "голова" : location === "brain" ? "мозг" : "тело";
    const spText =
      ignoreArmorPercent === 100
        ? "мимо брони"
        : ignoreArmorPercent === 50
          ? "½ SP"
          : "";
    const label =
      customLabel || [formula, locText, spText].filter(Boolean).join(" · ");

    return makeChip({
      cmd: "damage",
      icon: "fa-burst",
      tone: "danger",
      label,
      title: `Нанести урон ${formula} (${locText}${spText ? `, ${spText}` : ""}) выделенным/целевым токенам`,
      payload: { formula, location, ignoreArmorPercent, ablation, lethal },
    });
  }

  if (cmd === "status") {
    const found = resolveStatusFromTokens(pos);
    if (!found) return null;
    return makeChip({
      cmd: "status",
      icon: "fa-skull-crossbones",
      tone: "danger",
      label: customLabel || found.status.name,
      title: `Переключить состояние «${found.status.name}» выделенным/целевым токенам`,
      payload: { statusId: found.status.id, name: found.status.name },
    });
  }

  if (cmd === "crit") {
    const arg = normName(pos[0] || kv.loc || "");
    const loc =
      arg === "head" || arg === "голова"
        ? "head"
        : arg === "body" || arg === "тело"
          ? "body"
          : null;
    const locText =
      loc === "head" ? "Голова" : loc === "body" ? "Тело" : "выбор";
    return makeChip({
      cmd: "crit",
      icon: "fa-bone",
      tone: "danger",
      label: customLabel || `Крит. травма (${locText})`,
      title: "Бросить и наложить критическую травму CPR на выделенный токен",
      payload: { loc },
    });
  }

  if (cmd === "hum") {
    const expr = pos[0] || "-2d6";
    return makeChip({
      cmd: "hum",
      icon: "fa-brain",
      tone: "danger",
      label: customLabel || `Человечность ${expr}`,
      title: `Изменить Человечность (${expr}) и пересчитать EMP выделенным токенам`,
      payload: { expr },
    });
  }

  if (cmd === "scene") {
    const name = pos[0] || kv.name || "";
    if (!name) return null;
    const level = kv.level || kv.этаж || "";
    const pull = pos.some((p) =>
      ["pull", "отряд", "перенос"].includes(normName(p)),
    );
    return makeChip({
      cmd: "scene",
      icon: "fa-map",
      gmOnly: true,
      label: customLabel || `Сцена: ${name}${level ? ` (${level})` : ""}`,
      title: `Открыть сцену «${name}»${pull ? " и перенести отряд" : ""} (Shift — активировать)`,
      payload: { name, level, pull },
    });
  }

  if (cmd === "wave") {
    const name = pos[0] || kv.name || "";
    if (!name) return null;
    return makeChip({
      cmd: "wave",
      icon: "fa-skull-crossbones",
      gmOnly: true,
      tone: "danger",
      label: customLabel || `Волна: ${name}`,
      title: `Выставить пресет столкновения «${name}» на сцену`,
      payload: { name },
    });
  }

  if (cmd === "award") {
    const amount = Math.max(
      1,
      Number.parseInt(pos[0] || kv.ip || "40", 10) || 40,
    );
    const note = kv.note || kv.причина || "Награда из журнала";
    return makeChip({
      cmd: "award",
      icon: "fa-award",
      gmOnly: true,
      tone: "gold",
      label: customLabel || `+${amount} IP`,
      title: `Выдать +${amount} IP выделенным токенам или всей партии`,
      payload: { amount, note },
    });
  }

  if (cmd === "pay") {
    const amount = Math.max(
      1,
      Number.parseInt(pos[0] || kv.eb || "100", 10) || 100,
    );
    const split = pos.some((p) => ["split", "поровну"].includes(normName(p)));
    const note = kv.note || kv.причина || "Выплата из журнала";
    return makeChip({
      cmd: "pay",
      icon: "fa-coins",
      gmOnly: true,
      tone: "gold",
      label: customLabel || `${formatEb(amount)}${split ? " поровну" : ""}`,
      title: `Выдать ${formatEb(amount)} выделенным токенам или партии`,
      payload: { amount, split, note },
    });
  }

  if (cmd === "sound") {
    const key = pos[0] || "";
    if (!key) return null;
    return makeChip({
      cmd: "sound",
      icon: "fa-volume-high",
      gmOnly: true,
      label: customLabel || `Звук: ${key}`,
      title: `Проиграть звуковой сигнал «${key}» всем игрокам`,
      payload: { key },
    });
  }

  if (cmd === "music") {
    const name = pos[0] || "";
    if (!name) return null;
    return makeChip({
      cmd: "music",
      icon: "fa-music",
      gmOnly: true,
      label: customLabel || `Музыка: ${name}`,
      title: `Включить плейлист «${name}»`,
      payload: { name },
    });
  }

  if (cmd === "show") {
    const target = pos[0] || kv.img || "";
    if (!target) return null;
    const title = kv.title || kv.название || "";
    return makeChip({
      cmd: "show",
      icon: "fa-eye",
      gmOnly: true,
      label: customLabel || `Показать: ${title || target}`,
      title: `Показать Арт-спотлайт «${title || target}» всем игрокам`,
      payload: { target, title },
    });
  }

  return null;
}

/* -------------------------------------------------------------------------- */
/*  Enricher Click Execution                                                  */
/* -------------------------------------------------------------------------- */

function getTargetActorsForEnricher({ fallbackToParty = false } = {}) {
  const controlled = (canvas?.tokens?.controlled ?? [])
    .map((t) => t.actor)
    .filter(Boolean);
  if (controlled.length) return controlled;
  const targeted = [...(game.user?.targets ?? [])]
    .map((t) => t.actor)
    .filter(Boolean);
  if (targeted.length) return targeted;
  if (game.user?.character) return [game.user.character];
  if (fallbackToParty && game.user?.isGM) return partyActors();
  return [];
}

async function handleEnricherClick(chip, ev) {
  const cmd = chip.dataset.gmcEnrich;
  const gmOnly = chip.dataset.gmOnly === "1";
  if (gmOnly && !game.user?.isGM) {
    return refuse("Это действие доступно только ведущему.");
  }

  let payload;
  try {
    payload = JSON.parse(chip.dataset.gmcPayload || "{}");
  } catch {
    return null;
  }

  if (cmd === "check") {
    const clickedPrompt = Boolean(
      ev.target.closest?.("[data-gmc-enrich-party]"),
    );
    if (game.user?.isGM && (clickedPrompt || ev.altKey)) {
      const { postLiveCheckPrompt } =
        await import("../apps/gm-quick-actions.js");
      return postLiveCheckPrompt({
        checkKey: payload.checkKey,
        dc: payload.dc ?? null,
        mod: payload.mod ?? 0,
      });
    }
    const actors = getTargetActorsForEnricher();
    const actor = actors.find((a) => a.isOwner) ?? actors[0];
    if (!actor) return refuse("Выделите свой токен или назначьте персонажа.");
    return SystemAdapter.rollCheck(actor, payload.checkKey, {
      dc: payload.dc ?? null,
      mod: payload.mod ?? 0,
      skipDialog: Boolean(ev.shiftKey),
      toChat: true,
    });
  }

  if (cmd === "damage") {
    const targets = getTargetActorsForEnricher();
    if (!targets.length) return refuse("Выделите или возьмите в цель токен.");
    const roll = await new foundry.dice.Roll(
      payload.formula || "2d6",
    ).evaluate();
    const total = Math.max(0, Number(roll.total) || 0);
    for (const actor of targets) {
      if (!actor.isOwner && !game.user?.isGM) continue;
      if (typeof actor._applyDamage === "function") {
        await actor._applyDamage(
          total,
          0,
          payload.location || "body",
          payload.ablation ?? 1,
          payload.ignoreArmorPercent >= 100 ? "armorPiercing" : "basic",
          payload.ignoreArmorPercent ?? 0,
          0,
          payload.lethal !== false,
        );
      } else {
        await SystemAdapter.adjustResource(actor, "hp", -total);
      }
    }
    await postSimpleCard(
      null,
      `Урон: ${total} (${payload.formula})`,
      `<p>Цели: <strong>${targets.map((a) => esc(a.name)).join(", ")}</strong> · Зона: ${esc(payload.location || "body")}</p>`,
      { icon: "fa-solid fa-burst", rolls: [roll] },
    );
    return roll;
  }

  if (cmd === "status") {
    const targets = getTargetActorsForEnricher();
    if (!targets.length) return refuse("Выделите или возьмите в цель токен.");
    for (const actor of targets) {
      if (actor.isOwner || game.user?.isGM) {
        await actor.toggleStatusEffect(payload.statusId);
      }
    }
    ui.notifications?.info(
      `Состояние «${payload.name}» переключено (${targets.length}).`,
    );
    return true;
  }

  if (cmd === "crit") {
    return SystemAdapter.rollCriticalInjuryForSelected(payload.loc ?? null);
  }

  if (cmd === "hum") {
    const targets = getTargetActorsForEnricher();
    if (!targets.length) return refuse("Выделите токен на сцене.");
    const expr = String(payload.expr || "-2d6").trim();
    const neg = expr.startsWith("-");
    const cleanExpr = expr.replace(/^[+-]/, "");
    const roll = await new foundry.dice.Roll(cleanExpr).evaluate();
    const delta = (neg ? -1 : 1) * Math.abs(Number(roll.total) || 0);
    for (const actor of targets) {
      if (actor.isOwner || game.user?.isGM) {
        await SystemAdapter.adjustResource(actor, "humanity", delta);
      }
    }
    await postSimpleCard(
      null,
      `Человечность: ${delta > 0 ? `+${delta}` : delta}`,
      `<p>Применено к: <strong>${targets.map((a) => esc(a.name)).join(", ")}</strong> (EMP пересчитан).</p>`,
      { icon: "fa-solid fa-brain", rolls: [roll] },
    );
    return roll;
  }

  if (cmd === "scene") {
    const q = normName(payload.name);
    const sc =
      game.scenes?.find((s) => normName(s.name) === q) ??
      game.scenes?.find((s) => normName(s.name).includes(q));
    if (!sc) return refuse(`Сцена «${payload.name}» не найдена.`);
    if (payload.pull) {
      await SystemAdapter.transferPartyToScene(sc);
    } else if (ev.shiftKey) {
      await sc.activate();
    } else {
      await sc.view();
    }
    if (payload.level && sc.levels?.size) {
      const lq = normName(payload.level);
      const lvl = [...sc.levels].find((l) => normName(l.name).includes(lq));
      if (lvl && typeof canvas?.scene?.view === "function") {
        await canvas?.scene?.update?.({ activeLevel: lvl.id }).catch(() => {});
      }
    }
    return sc;
  }

  if (cmd === "wave") {
    const { spawnEncounterPresetByName } =
      await import("../apps/encounter-builder.js");
    return spawnEncounterPresetByName(payload.name);
  }

  if (cmd === "award") {
    const targets = getTargetActorsForEnricher({ fallbackToParty: true });
    if (!targets.length) return refuse("Нет получателей IP.");
    const { grantPartyReward } = await import("../apps/gm-screen.js");
    return grantPartyReward(targets, {
      ip: payload.amount,
      reason: payload.note || "Награда из журнала",
    });
  }

  if (cmd === "pay") {
    const targets = getTargetActorsForEnricher({ fallbackToParty: true });
    if (!targets.length) return refuse("Нет получателей евробаксов.");
    const { grantPartyReward } = await import("../apps/gm-screen.js");
    return grantPartyReward(targets, {
      coins: payload.amount,
      split: Boolean(payload.split),
      reason: payload.note || "Выплата из журнала",
    });
  }

  if (cmd === "sound") {
    const { broadcastGmSound } = await import("../apps/soundboard.js");
    broadcastGmSound(payload.key);
    return true;
  }

  if (cmd === "music") {
    const { playMoodPlaylist } = await import("../apps/soundboard.js");
    const pl = await playMoodPlaylist(payload.name);
    if (!pl) return refuse(`Плейлист «${payload.name}» не найден.`);
    return pl;
  }

  if (cmd === "show") {
    const { showArtSpotlight } = await import("../apps/handouts-spotlight.js");
    const t = String(payload.target || "");
    const actor =
      game.actors?.find((a) => normName(a.name) === normName(t)) ?? null;
    const img = actor ? actor.img : safeImg(t, "");
    if (!img) return refuse(`Актёр или изображение «${t}» не найдены.`);
    return showArtSpotlight({
      img,
      title: payload.title || actor?.name || "",
    });
  }

  return null;
}

/* -------------------------------------------------------------------------- */
/*  Enricher Cheatsheet Dialog                                                */
/* -------------------------------------------------------------------------- */

export function openEnricherCheatsheet() {
  const rows = [
    [
      "[[/check Внимательность 15]]",
      "Проверка навыка/стата (ГМ: рупор или Alt+клик → запрос в чат)",
    ],
    [
      "[[/check facedown 17]]",
      "Особая проверка CPR (facedown, deathsave, luck, interface, comedown)",
    ],
    [
      "[[/damage 3d6 body halfsp]]",
      "Урон через CPR _applyDamage (head|body|brain, halfsp|ap, nonlethal)",
    ],
    [
      "[[/status Кровотечение]]",
      "Переключить состояние на выделенных/целевых токенах",
    ],
    ["[[/crit head]]", "Бросить и наложить критическую травму CPR (head|body)"],
    ["[[/hum -2d6]]", "Потеря/восстановление Человечности с пересчётом EMP"],
    [
      '[[/scene "Бар" pull]]',
      "ГМ: открыть сцену и перенести токены отряда (Shift — активировать)",
    ],
    [
      '[[/wave "Патруль NCPD"]]',
      "ГМ: выставить пресет из Конструктора столкновений",
    ],
    [
      '[[/award 50 note="Гиг"]]',
      "ГМ: выдать Очки улучшения (IP) партии или выделенным",
    ],
    [
      '[[/pay 1000 split note="Аванс"]]',
      "ГМ: выдать евробаксы (eb) в журнал CPR",
    ],
    ["[[/sound gunshot]]", "ГМ: проиграть киберпанк-звук SFX всем игрокам"],
    ['[[/music "Combat"]]', "ГМ: переключить плейлист настроения"],
    [
      '[[/show "Адам Смэшер"]]',
      "ГМ: показать портрет актёра или картинку в Арт-спотлайте",
    ],
  ];

  const html = `<div class="gmc-form">
    <p class="gmc-muted">Вставляйте теги в журналы, заметки сцен Экрана ведущего и описания предметов. Клик по примеру копирует тег.</p>
    <table class="gmc-cheatsheet-table">
      <thead><tr><th>Тег</th><th>Действие</th></tr></thead>
      <tbody>
        ${rows
          .map(
            ([code, desc]) =>
              `<tr><td><code class="gmc-copy-tag" data-copy="${esc(code)}" style="cursor: pointer;" data-tooltip="Клик: скопировать">${esc(code)}</code></td><td>${esc(desc)}</td></tr>`,
          )
          .join("")}
      </tbody>
    </table>
  </div>`;

  const dlg = new DialogV2({
    window: {
      title: "Шпаргалка инлайн-тегов (Enrichers)",
      icon: "fa-solid fa-tags",
    },
    classes: ["cpr", CSS_ROOT],
    position: { width: 680 },
    content: html,
    buttons: [{ action: "close", label: "Закрыть" }],
    render: (_ev, app) => {
      if (!app.element || app.element.dataset.gmcCheatBound) return;
      app.element.dataset.gmcCheatBound = "1";
      app.element.addEventListener("click", (ev) => {
        const el = ev.target.closest?.(".gmc-copy-tag");
        if (!el) return;
        navigator.clipboard
          ?.writeText(el.dataset.copy || "")
          .then(() => ui.notifications?.info(`Скопировано: ${el.dataset.copy}`))
          .catch(() => {});
      });
    },
  });
  dlg.render({ force: true });
  return dlg;
}

/* -------------------------------------------------------------------------- */
/*  Registration                                                              */
/* -------------------------------------------------------------------------- */

let enrichersRegistered = false;

export function bindEnricherListeners() {
  if (!document.body || document.body.dataset.gmcEnrichBound) return;
  document.body.dataset.gmcEnrichBound = "1";
  document.body.addEventListener("click", (ev) => {
    const chip = ev.target.closest?.("a.gmc-enrich[data-gmc-enrich]");
    if (!chip) return;
    ev.preventDefault();
    handleEnricherClick(chip, ev).catch((err) => {
      console.error(`[${SYSTEM_ID}] Enricher error:`, err);
    });
  });
  document.body.addEventListener("keydown", (ev) => {
    if (ev.key !== "Enter" && ev.key !== " ") return;
    const chip = ev.target.closest?.("a.gmc-enrich[data-gmc-enrich]");
    if (!chip) return;
    ev.preventDefault();
    handleEnricherClick(chip, ev).catch(() => {});
  });
}

export function registerEnrichers() {
  if (enrichersRegistered) return;
  enrichersRegistered = true;

  CONFIG.TextEditor.enrichers.push({
    pattern:
      /\[\[\/(check|damage|status|crit|hum|scene|wave|award|pay|sound|music|show)(?:\s+([^\]]*))?\]\]/gi,
    enricher: (match) => enrichMatch(match),
  });

  bindEnricherListeners();
}

export default { parseTagArgs, openEnricherCheatsheet, registerEnrichers };
