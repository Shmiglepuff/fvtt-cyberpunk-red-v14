/**
 * GM Console Combat Tracker enhancements (`Hooks.on("renderCombatTracker")`):
 *  - Header toolbar: Fast Mooks («Молния»), Swarm / Volley Attack, Group Mook
 *    Initiatives, Batch Token Edit, Foundry v14 Scene Levels Auto-Follow
 *  - «Current & Next Up» strip + silent `combatNextUp` player alert + 🔔 nudge
 *  - Per-row inline HP/REZ bar + quick edit popover, SP & wound/2077 quickhack badges
 *  - Anti-spoiler name masking (`flags["cyberpunk-red-core"].hiddenName`)
 *  - Expandable inline mini-statblock (SP, stats, weapons + fast attack/damage, crit injury, statuses)
 *  - Hold Turn (`asGM("holdTurn", ..., { lockKey })`, `{ turnEvents: false }`)
 *  - Compatible with CPRCombat / CPRCombatant (including Black ICE & Demons)
 */

import { CSS_ROOT, SYSTEM_ID, esc, refuse, setting } from "../core/util.js";
import {
  asGM,
  broadcast,
  notifyUser,
  registerGMHandler,
  resolveActor,
} from "../core/sockets.js";
import { registerChatAction } from "../core/chat-actions.js";
import { postSimpleCard } from "../core/cards.js";
import SystemAdapter from "../system-adapter.js";
import { registerTactics, openTactics } from "../../combat/npc-panel.js";
import { label as npcLabel } from "../../combat/npc-labels.js";

const { DialogV2 } = foundry.applications.api;

let rerenderTimer = null;
const expandedStatblocks = new Set();

function displayActorLabel(actor, { forGM = false, token = null } = {}) {
  const real = token?.name || actor?.name || "Боец";
  const alias = String(
    actor?.getFlag?.(SYSTEM_ID, "hiddenName") ||
      token?.getFlag?.(SYSTEM_ID, "hiddenName") ||
      "",
  ).trim();
  if (!alias) return real;
  return forGM ? `${alias} (${real})` : alias;
}

/** Batch-edit selected scene tokens: ±HP/REZ, ±Humanity, ±Armor Body/Head, status, hidden. */
export async function openBatchTokenDialog() {
  if (!game.user?.isGM) {
    return refuse("Массовая правка токенов доступна только ведущему.");
  }
  const tokens = canvas?.tokens?.controlled ?? [];
  if (!tokens.length)
    return refuse("Выделите один или несколько токенов на сцене.");

  const statuses = SystemAdapter.getQuickStatuses();
  const statusOpts = statuses
    .map((s) => `<option value="${esc(s.id)}">${esc(s.name)}</option>`)
    .join("");
  const names =
    tokens
      .slice(0, 6)
      .map((tk) => esc(tk.name))
      .join(", ") + (tokens.length > 6 ? ` и ещё ${tokens.length - 6}` : "");

  const res = await DialogV2.wait({
    window: {
      title: `Массовая правка токенов (${tokens.length})`,
      icon: "fa-solid fa-sliders",
    },
    classes: ["cpr", CSS_ROOT],
    position: { width: 460 },
    content: `<div class="gmc-form">
      <p class="gmc-muted"><strong>Выделено (${tokens.length}):</strong> ${names}</p>
      <div class="gmc-form-row">
        <label>ПЗ / REZ (±) <input type="number" name="hpDelta" value="0" step="1"></label>
        <label>Человечность (±) <input type="number" name="humDelta" value="0" step="1"></label>
      </div>
      <div class="gmc-form-row">
        <label>Броня тела SP (±) <input type="number" name="spBodyDelta" value="0" step="1"></label>
        <label>Броня головы SP (±) <input type="number" name="spHeadDelta" value="0" step="1"></label>
      </div>
      <div class="gmc-form-row">
        <label>Статус <select name="statusId"><option value="">— не менять —</option>${statusOpts}</select></label>
        <label>Действие <select name="statusMode"><option value="add">Наложить</option><option value="remove">Снять</option></select></label>
      </div>
      <label class="gmc-check-row"><input type="checkbox" name="toggleHidden"> Переключить скрытость токенов</label>
    </div>`,
    buttons: [
      {
        action: "apply",
        label: "Применить ко всем",
        default: true,
        callback: (_e, btn) => {
          const f = btn.form.elements;
          return {
            hpDelta: Math.trunc(Number(f.hpDelta?.value) || 0),
            humDelta: Math.trunc(Number(f.humDelta?.value) || 0),
            spBodyDelta: Math.trunc(Number(f.spBodyDelta?.value) || 0),
            spHeadDelta: Math.trunc(Number(f.spHeadDelta?.value) || 0),
            statusId: String(f.statusId?.value || ""),
            statusMode: String(f.statusMode?.value || "add"),
            toggleHidden: Boolean(f.toggleHidden?.checked),
          };
        },
      },
      { action: "cancel", label: "Отмена" },
    ],
    rejectClose: false,
  });
  if (!res || res === "cancel") return null;

  let count = 0;
  for (const tk of tokens) {
    const a = tk.actor;
    if (a) {
      if (res.hpDelta) await SystemAdapter.adjustResource(a, "hp", res.hpDelta);
      if (res.humDelta)
        await SystemAdapter.adjustResource(a, "humanity", res.humDelta);
      if (res.spBodyDelta) {
        await SystemAdapter.adjustResource(a, "armorBody", res.spBodyDelta);
      }
      if (res.spHeadDelta) {
        await SystemAdapter.adjustResource(a, "armorHead", res.spHeadDelta);
      }
      if (res.statusId) {
        await a.toggleStatusEffect(res.statusId, {
          active: res.statusMode === "add",
        });
      }
    }
    if (res.toggleHidden) {
      await tk.document.update({ hidden: !tk.document.hidden });
    }
    count += 1;
  }
  ui.notifications?.info(`Применено к токенам: ${count}.`);
  return count;
}

/** Group identical non-player mooks' initiatives sequentially without disturbing Black ICE / Demons. */
export async function groupMookInitiatives(combat = game.combat) {
  if (!game.user?.isGM) {
    return refuse("Группировка инициативы доступна только ведущему.");
  }
  if (!combat?.combatants?.size) return refuse("Нет активного боя.");

  const normBase = (s) =>
    String(s ?? "")
      .replace(/\s*(?:\(\d+\)|#\d+|\d+)$/, "")
      .trim()
      .toLowerCase();

  const buckets = new Map();
  for (const c of combat.combatants) {
    const a = c.actor;
    if (
      c.isDefeated ||
      !a ||
      a.hasPlayerOwner ||
      a.type === "blackIce" ||
      a.type === "demon"
    ) {
      continue;
    }
    if (!Number.isFinite(c.initiative)) continue;
    const key = normBase(c.name || a.name);
    if (!key) continue;
    if (!buckets.has(key)) buckets.set(key, []);
    buckets.get(key).push(c);
  }

  const updates = [];
  let groups = 0;
  for (const list of buckets.values()) {
    if (list.length < 2) continue;
    list.sort((a, b) => (b.initiative ?? 0) - (a.initiative ?? 0));
    const leadInit = list[0].initiative;
    groups += 1;
    for (let i = 1; i < list.length; i += 1) {
      const targetInit = Number((leadInit - i * 0.01).toFixed(2));
      if (list[i].initiative !== targetInit) {
        updates.push({ _id: list[i].id, initiative: targetInit });
      }
    }
  }

  if (!updates.length) {
    ui.notifications?.info("Нет однотипных врагов с разрозненной инициативой.");
    return 0;
  }
  await combat.updateEmbeddedDocuments("Combatant", updates, {
    turnEvents: false,
  });
  ui.notifications?.info(
    `Сгруппировано отрядов: ${groups} (обновлено бойцов: ${updates.length}).`,
  );
  return groups;
}

/** Swarm / Volley Attack dialog for 2+ enemies. */
export async function openSwarmAttackDialog() {
  if (!game.user?.isGM) return refuse("Атака сворой доступна только ведущему.");
  let attackers = (canvas?.tokens?.controlled ?? [])
    .filter(
      (tk) =>
        tk.actor && (tk.actor.type === "mook" || tk.actor.type === "character"),
    )
    .map((tk) => tk.actor);
  if (attackers.length < 2 && game.combat?.combatants?.size) {
    attackers = [...game.combat.combatants]
      .filter(
        (c) =>
          !c.isDefeated &&
          c.actor &&
          !c.actor.hasPlayerOwner &&
          (c.actor.type === "mook" || c.actor.type === "character"),
      )
      .map((c) => c.actor);
  }
  if (attackers.length < 2) {
    return refuse(
      "Выделите минимум 2 токена врагов (или начните бой с 2+ врагами).",
    );
  }

  const targets = [];
  const addTarget = (actor, tokenDoc) => {
    if (!actor || targets.some((x) => x.actorUuid === actor.uuid)) return;
    targets.push({
      actorUuid: actor.uuid,
      tokenUuid: tokenDoc?.uuid ?? null,
      name: displayActorLabel(actor, { forGM: true, token: tokenDoc }),
    });
  };
  for (const tk of game.user?.targets ?? []) addTarget(tk.actor, tk.document);
  for (const c of game.combat?.combatants ?? []) {
    if (!c.isDefeated && c.actor?.hasPlayerOwner) addTarget(c.actor, c.token);
  }
  for (const c of game.combat?.combatants ?? []) {
    if (!c.isDefeated && c.actor) addTarget(c.actor, c.token);
  }

  const tOpts = targets
    .map((tg, idx) => `<option value="${idx}">${esc(tg.name)}</option>`)
    .join("");
  const gangBonus = Math.min(4, attackers.length - 1);

  const cfg = await DialogV2.wait({
    window: {
      title: `Атака сворой / Залп (${attackers.length})`,
      icon: "fa-solid fa-users-rays",
    },
    classes: ["cpr", CSS_ROOT],
    position: { width: 470 },
    content: `<div class="gmc-form">
      <p class="gmc-muted"><strong>Атакующие (${attackers.length}):</strong> ${attackers
        .slice(0, 6)
        .map((a) => esc(a.name))
        .join(
          ", ",
        )}${attackers.length > 6 ? ` и ещё ${attackers.length - 6}` : ""}</p>
      <label>Цель
        <select name="targetIdx">${tOpts || `<option value="-1">— без цели —</option>`}</select>
      </label>
      <label>Режим
        <select name="mode">
          <option value="volley">Пакетный залп (бросок каждого из ${attackers.length} врагов одной карточкой)</option>
          <option value="gang">Натиск группой (1 бросок лидера с бонусом +${gangBonus})</option>
        </select>
      </label>
      <label>Доп. поправка к атаке (±)
        <input type="number" name="mod" value="0" step="1">
      </label>
    </div>`,
    buttons: [
      {
        action: "go",
        label: "Атаковать",
        default: true,
        callback: (_e, btn) => {
          const f = btn.form.elements;
          return {
            targetIdx: Number(f.targetIdx?.value ?? -1),
            mode: String(f.mode?.value || "volley"),
            mod: Math.trunc(Number(f.mod?.value) || 0),
          };
        },
      },
      { action: "cancel", label: "Отмена" },
    ],
    rejectClose: false,
  });
  if (!cfg || cfg === "cancel") return null;

  const targetRef = cfg.targetIdx >= 0 ? targets[cfg.targetIdx] : null;
  return SystemAdapter.rollSwarmAttack(attackers, targetRef, {
    mode: cfg.mode,
    mod: cfg.mod,
  });
}

async function handleSwarmDefend(message, button, event) {
  const volley = message?.flags?.[SYSTEM_ID]?.swarmVolley;
  const rowIdx = Number(button?.dataset?.row);
  const row = Number.isInteger(rowIdx) ? volley?.rows?.[rowIdx] : null;
  if (!row) return refuse("Строка залпа не найдена.");
  const target =
    resolveActor(volley.targetActorUuid) ??
    canvas?.tokens?.controlled?.[0]?.actor ??
    game.user?.character;
  if (!target) return refuse("Выделите токен защищающегося.");
  return SystemAdapter.rollCheck(target, "skill:evasion", {
    dc: row.total,
    skipDialog: Boolean(event?.shiftKey),
    toChat: true,
    subtitle: `Уклонение от ${row.attackerName} (${row.total})`,
  });
}

async function handleSwarmDamage(message, button) {
  const volley = message?.flags?.[SYSTEM_ID]?.swarmVolley;
  const rowIdx = Number(button?.dataset?.row);
  const row = Number.isInteger(rowIdx) ? volley?.rows?.[rowIdx] : null;
  if (!row) return refuse("Строка залпа не найдена.");
  const attacker = resolveActor(row.attackerUuid);
  if (!game.user?.isGM && !attacker?.isOwner) {
    return refuse("Бросить урон может атакующий или ведущий.");
  }
  if (!attacker || !row.weaponId)
    return refuse("Оружие атакующего не найдено.");
  return SystemAdapter.triggerQuickAttack(attacker, row.weaponId, {
    skipDialog: true,
    rollDamageOnly: true,
  });
}

/* -------------------------------------------------------------------------- */
/*  Next-Up Alert & Hold Turn                                                 */
/* -------------------------------------------------------------------------- */

function findNextCombatant(combat) {
  const turns = combat?.turns ?? [];
  if (!combat?.started || turns.length < 2) return null;
  const curIdx = combat.turn ?? 0;
  for (let off = 1; off < turns.length; off += 1) {
    const c = turns[(curIdx + off) % turns.length];
    if (c && !c.isDefeated && c.id !== combat.combatant?.id) return c;
  }
  return null;
}

function notifyCombatantOwners(combatant, { nudge = false } = {}) {
  const actor = combatant?.actor;
  if (!actor || combatant.hidden || combatant.token?.hidden) return false;
  const curOwners = new Set(
    (game.users?.contents ?? [])
      .filter(
        (u) =>
          !u.isGM &&
          combatant !== game.combat?.combatant &&
          game.combat?.combatant?.actor?.testUserPermission?.(u, "OWNER"),
      )
      .map((u) => u.id),
  );
  const targets = (game.users?.contents ?? [])
    .filter(
      (u) =>
        u.active &&
        !u.isGM &&
        actor.testUserPermission?.(u, "OWNER") &&
        (nudge || !curOwners.has(u.id)),
    )
    .map((u) => u.id);
  if (!targets.length) return false;
  broadcast("combatNextUp", { userIds: targets, name: combatant.name, nudge });
  return true;
}

async function performHoldTurn(combat, combatant, userId = game.user?.id) {
  if (!combat?.started || !combatant || combatant.isDefeated) return false;
  if (combat.combatant?.id !== combatant.id) return false;

  const prevHeld = combatant.getFlag(SYSTEM_ID, "heldFrom");
  const heldRound = combatant.getFlag(SYSTEM_ID, "heldRound");
  if (heldRound === combat.round || prevHeld?.round === combat.round) {
    notifyUser(
      userId,
      `${combatant.name} уже откладывал ход в этом раунде.`,
      "warn",
    );
    return false;
  }

  const turns = combat.turns ?? [];
  const curIdx = combat.turn ?? 0;
  const nextCombatant = turns
    .slice(curIdx + 1)
    .find((c) => !c.isDefeated && Number.isFinite(c.initiative));
  if (!nextCombatant) {
    notifyUser(
      userId,
      `${combatant.name} уже ходит последним в раунде.`,
      "info",
    );
    return false;
  }

  const inits = turns.map((c) => c.initiative).filter(Number.isFinite);
  const minInit = inits.length
    ? Math.min(...inits)
    : Number(combatant.initiative) || 0;
  const heldInit = Number((minInit - 0.1).toFixed(2));
  const origInit = Number.isFinite(Number(prevHeld?.initiative))
    ? Number(prevHeld.initiative)
    : combatant.initiative;

  await postSimpleCard(
    combatant.actor,
    "Ход отложен",
    `<p><strong>${esc(combatant.name)}</strong> откладывает ход в конец раунда (инициатива ${origInit ?? "—"} → ${heldInit}).</p>`,
    {
      subtitle: `Раунд ${combat.round}`,
      icon: "fa-solid fa-hourglass-half",
    },
  );

  await combat.updateEmbeddedDocuments(
    "Combatant",
    [
      {
        _id: combatant.id,
        initiative: heldInit,
        [`flags.${SYSTEM_ID}.heldFrom`]: {
          initiative: origInit,
          round: combat.round,
        },
        [`flags.${SYSTEM_ID}.heldRound`]: combat.round,
      },
    ],
    { turnEvents: false },
  );

  const nextIdx = combat.turns.findIndex((c) => c.id === nextCombatant.id);
  if (nextIdx >= 0) {
    await combat.update({ turn: nextIdx });
  }
  notifyUser(userId, `${combatant.name}: ход отложен в конец раунда.`, "info");
  return true;
}

async function restoreHeldInitiatives(combat) {
  if (!game.users?.activeGM?.isSelf || !combat) return;
  const updates = [];
  for (const c of combat.combatants) {
    const held = c.getFlag(SYSTEM_ID, "heldFrom");
    if (
      held &&
      held.round < combat.round &&
      Number.isFinite(Number(held.initiative))
    ) {
      updates.push({
        _id: c.id,
        initiative: Number(held.initiative),
        [`flags.${SYSTEM_ID}.-=heldFrom`]: null,
      });
    }
  }
  if (updates.length) {
    await combat.updateEmbeddedDocuments("Combatant", updates, {
      turnEvents: false,
    });
  }
}

/* -------------------------------------------------------------------------- */
/*  Combat Tracker DOM Enhancement                                            */
/* -------------------------------------------------------------------------- */

function buildInlineStatblockHtml(actor, combatantId) {
  const qd = SystemAdapter.getCombatQuickData(actor);
  const factsHtml = qd.facts.length
    ? `<div class="gmc-ct-sb-facts">${qd.facts.map((f) => `<span>${esc(f)}</span>`).join(" · ")}</div>`
    : "";
  const attacksHtml = qd.attacks.length
    ? qd.attacks
        .map(
          (atk) => `
          <span class="gmc-chips">
            <button type="button" class="gmc-mini-btn primary" data-gmc-ct="quickAttack" data-combatant-id="${esc(combatantId)}" data-item-id="${esc(atk.id)}" data-tooltip="${esc(atk.tooltip)}">
              <i class="fa-solid fa-crosshairs"></i> ${esc(atk.name)} <small>${esc(atk.damage)}</small>
            </button>
            ${
              !atk.id.startsWith("__")
                ? `<button type="button" class="gmc-mini-btn danger" data-gmc-ct="quickDamage" data-combatant-id="${esc(combatantId)}" data-item-id="${esc(atk.id)}" data-tooltip="Бросить урон (${esc(atk.damage)})">
                    <i class="fa-solid fa-burst"></i>
                  </button>`
                : ""
            }
          </span>`,
        )
        .join("")
    : `<span class="gmc-muted">Нет оружия</span>`;

  const critBtn =
    actor.type === "character" || actor.type === "mook"
      ? `<button type="button" class="gmc-mini-btn danger" data-gmc-ct="critInjury" data-combatant-id="${esc(combatantId)}" data-tooltip="Наложить критическую травму (Голова/Тело)"><i class="fa-solid fa-bone"></i> Крит. травма</button>`
      : "";

  const statusHtml = qd.statuses
    .slice(0, 12)
    .map((st) => {
      const on = actor.statuses?.has(st.id);
      return `<button type="button" class="gmc-ct-status-btn${on ? " active" : ""}" data-gmc-ct="toggleStatus" data-combatant-id="${esc(combatantId)}" data-status-id="${esc(st.id)}" data-tooltip="${esc(st.name)}">
        <img src="${esc(st.img)}" alt="${esc(st.name)}">
      </button>`;
    })
    .join("");

  return `<div class="gmc-ct-statblock">
    ${factsHtml}
    <div class="gmc-ct-sb-attacks">${attacksHtml}${critBtn}</div>
    <div class="gmc-ct-sb-statuses">${statusHtml}</div>
  </div>`;
}

function enhanceCombatTracker(app, html) {
  const root = html instanceof HTMLElement ? html : html?.[0];
  if (!root) return;
  const combat = app?.viewed ?? game.combat;
  if (!combat) return;

  const multiLevel = (combat.scene?.levels?.size ?? 0) > 1;

  // 1. Header GM toolbar
  root.querySelector(".gmc-ct-toolbar")?.remove();
  const headerAnchor =
    root.querySelector(".combat-tracker-header") ??
    root.querySelector("header");
  if (headerAnchor && (game.user?.isGM || multiLevel)) {
    const bar = document.createElement("div");
    bar.className = "gmc-ct-toolbar";
    if (game.user?.isGM) {
      const fastOn = Boolean(setting("combatFastMooks", false));
      bar.innerHTML += `
        <button type="button" class="gmc-mini-btn" data-ct-tool="tactics" data-tooltip="${npcLabel("title")}"><i class="fa-solid fa-chess-knight"></i> ${npcLabel("ai")}</button>
        <button type="button" class="gmc-mini-btn${fastOn ? " on" : ""}" data-ct-tool="fast" data-tooltip="Режим «Молния»: атаки мобов из трекера без диалога">
          <i class="fa-solid fa-bolt"></i> Молния
        </button>
        <button type="button" class="gmc-mini-btn" data-ct-tool="swarm" data-tooltip="Атака сворой / Пакетный залп группы врагов">
          <i class="fa-solid fa-users-rays"></i> Залп
        </button>
        <button type="button" class="gmc-mini-btn" data-ct-tool="groupInit" data-tooltip="Сгруппировать инициативу одинаковых мобов">
          <i class="fa-solid fa-layer-group"></i> Группы
        </button>
        <button type="button" class="gmc-mini-btn" data-ct-tool="batch" data-tooltip="Массовая правка выделенных токенов (±ПЗ, ±Чел, ±Броня, статусы)">
          <i class="fa-solid fa-sliders"></i> Токены
        </button>`;
    }
    if (multiLevel) {
      const followOn = Boolean(setting("combatFollowLevel", true));
      bar.innerHTML += `
        <button type="button" class="gmc-mini-btn${followOn ? " on" : ""}" data-ct-tool="followLevel" data-tooltip="Следовать за этажом активного бойца (Foundry v14 Levels)">
          <i class="fa-solid fa-elevator"></i>
        </button>`;
    }
    bar.addEventListener("click", (ev) => {
      const btn = ev.target.closest("[data-ct-tool]");
      if (!btn) return;
      ev.preventDefault();
      ev.stopPropagation();
      const tool = btn.dataset.ctTool;
      if (tool === "tactics") openTactics(combat);
      else if (tool === "fast") {
        game.settings.set(
          SYSTEM_ID,
          "combatFastMooks",
          !setting("combatFastMooks", false),
        );
      } else if (tool === "swarm") {
        openSwarmAttackDialog();
      } else if (tool === "groupInit") {
        groupMookInitiatives(combat);
      } else if (tool === "batch") {
        openBatchTokenDialog();
      } else if (tool === "followLevel") {
        game.settings.set(
          SYSTEM_ID,
          "combatFollowLevel",
          !setting("combatFollowLevel", true),
        );
      }
    });
    headerAnchor.after(bar);
  }

  // 2. «Current & Next Up» strip
  root.querySelector(".gmc-ct-nextup")?.remove();
  if (combat.started && combat.combatant) {
    const curC = combat.combatant;
    const nextC = findNextCombatant(combat);
    const curVis = game.user?.isGM || (!curC.hidden && !curC.token?.hidden);
    const nextVis =
      nextC && (game.user?.isGM || (!nextC.hidden && !nextC.token?.hidden));
    const curLbl = curVis
      ? displayActorLabel(curC.actor, {
          forGM: game.user?.isGM,
          token: curC.token,
        })
      : "Скрытый боец";
    const nextLbl = nextVis
      ? displayActorLabel(nextC.actor, {
          forGM: game.user?.isGM,
          token: nextC.token,
        })
      : nextC
        ? "Скрытый боец"
        : "—";

    const strip = document.createElement("div");
    strip.className = "gmc-ct-nextup";
    strip.innerHTML = `<span><i class="fa-solid fa-play"></i> <strong>${esc(curLbl)}</strong></span><span>Далее: <strong>${esc(nextLbl)}</strong></span>`;
    const listAnchor = root.querySelector("ol.combat-tracker, .directory-list");
    if (listAnchor) listAnchor.before(strip);
  }

  // 3. Per-combatant row enhancements
  const turns = combat.turns ?? [];
  const curIdx = combat.turn ?? 0;
  const hasLaterInRound =
    combat.started &&
    turns
      .slice(curIdx + 1)
      .some((c) => !c.isDefeated && Number.isFinite(c.initiative));

  for (const li of root.querySelectorAll("li.combatant[data-combatant-id]")) {
    li.querySelector(".gmc-ct-extras")?.remove();
    const combatant = combat.combatants.get(li.dataset.combatantId);
    const actor = combatant?.actor;
    if (!actor || actor.type === "container") continue;

    // Anti-spoiler name masking
    const alias = String(
      actor.getFlag(SYSTEM_ID, "hiddenName") ||
        combatant.token?.getFlag?.(SYSTEM_ID, "hiddenName") ||
        "",
    ).trim();
    const nameEl = li.querySelector(".token-name .name, .token-name h4");
    if (nameEl && alias) {
      nameEl.textContent = displayActorLabel(actor, {
        forGM: game.user?.isGM,
        token: combatant.token,
      });
    }

    const canSee =
      game.user?.isGM || actor.testUserPermission?.(game.user, "OBSERVER");
    if (!canSee) continue;

    const summary = SystemAdapter.getHeroSummary(actor);
    const hpBar = summary.bars[0];
    if (!hpBar) continue;

    const heldRound = combatant.getFlag(SYSTEM_ID, "heldRound");
    const isHeld = combat.started && heldRound === combat.round;
    const canHold =
      combat.started &&
      combat.combatant?.id === combatant.id &&
      !combatant.isDefeated &&
      !isHeld &&
      hasLaterInRound &&
      (game.user?.isGM || combatant.isOwner);

    const pills = [];
    const spFact = summary.facts.find((f) => f.label.startsWith("SP"));
    if (spFact)
      pills.push(`<span class="gmc-tag">SP ${esc(spFact.value)}</span>`);
    for (const p of summary.pills.slice(0, 3)) {
      if (p.id === "facedown") continue;
      pills.push(
        `<span class="gmc-tag ${esc(p.tone)}" data-tooltip="${esc(p.tooltip)}">${esc(p.text)}</span>`,
      );
    }
    if (isHeld) pills.push(`<span class="gmc-tag cyan">Отложен</span>`);

    const btns = [];
    if (canHold) {
      btns.push(
        `<button type="button" class="gmc-mini-btn" data-gmc-ct="holdTurn" data-tooltip="Отложить ход в конец раунда">⏳</button>`,
      );
    }
    if (game.user?.isGM) {
      if (
        combat.started &&
        combat.combatant?.id === combatant.id &&
        actor.hasPlayerOwner
      ) {
        btns.push(
          `<button type="button" class="gmc-mini-btn" data-gmc-ct="nudge" data-tooltip="Напомнить игроку о ходе"><i class="fa-solid fa-bell"></i></button>`,
        );
      }
      btns.push(
        `<button type="button" class="gmc-mini-btn${alias ? " on" : ""}" data-gmc-ct="maskName" data-tooltip="${alias ? `Скрыто как «${esc(alias)}». Клик — раскрыть, Shift+клик — сменить` : "Скрыть имя (анти-спойлер; Shift+клик — свой псевдоним)"}"><i class="fa-solid ${alias ? "fa-eye-slash" : "fa-eye"}"></i></button>`,
      );
      const isExp = expandedStatblocks.has(combatant.id);
      btns.push(
        `<button type="button" class="gmc-mini-btn${isExp ? " on" : ""}" data-gmc-ct="toggleSb" data-tooltip="Мини-статблок: атаки, броня, травмы и статусы"><i class="fa-solid fa-chevron-${isExp ? "up" : "down"}"></i></button>`,
      );
    }

    const extras = document.createElement("div");
    extras.className = "gmc-ct-extras";
    extras.innerHTML = `
      <div class="gmc-ct-bar-row">
        <div class="gmc-ct-bar ${esc(hpBar.tone)}${game.user?.isGM ? " editable" : ""}" data-gmc-ct="editHp" style="--p:${hpBar.pct}%" data-tooltip="${esc(hpBar.label)}: ${hpBar.value}/${hpBar.max}${game.user?.isGM ? " (клик — быстро изменить)" : ""}">
          <span class="gmc-ct-bar-fill"></span>
          <span class="gmc-ct-bar-txt"><span>${esc(hpBar.label)}</span><span>${hpBar.value}/${hpBar.max}</span></span>
        </div>
        ${btns.join("")}
      </div>
      ${pills.length ? `<div class="gmc-chips">${pills.join("")}</div>` : ""}
      ${game.user?.isGM && expandedStatblocks.has(combatant.id) ? buildInlineStatblockHtml(actor, combatant.id) : ""}
    `;

    extras.addEventListener("click", async (ev) => {
      const trg = ev.target.closest("[data-gmc-ct]");
      if (!trg) return;
      ev.preventDefault();
      ev.stopPropagation();
      const act = trg.dataset.gmcCt;

      if (act === "holdTurn") {
        await asGM("holdTurn", {
          combatId: combat.id,
          combatantId: combatant.id,
        });
        return;
      }
      if (!game.user?.isGM) return;

      if (act === "editHp") {
        const prev = extras.querySelector(".gmc-ct-qpop");
        if (prev) {
          prev.remove();
          return;
        }
        const pop = document.createElement("div");
        pop.className = "gmc-ct-qpop";
        pop.innerHTML = `
          <button type="button" class="gmc-mini-btn danger" data-d="-10">−10</button>
          <button type="button" class="gmc-mini-btn danger" data-d="-5">−5</button>
          <button type="button" class="gmc-mini-btn" data-d="-1">−1</button>
          <input type="text" placeholder="±N" aria-label="Изменение ПЗ">
          <button type="button" class="gmc-mini-btn" data-d="1">+1</button>
          <button type="button" class="gmc-mini-btn primary" data-d="5">+5</button>`;
        pop.addEventListener("click", (e) => {
          e.stopPropagation();
          const b = e.target.closest("[data-d]");
          if (b) SystemAdapter.adjustResource(actor, "hp", Number(b.dataset.d));
        });
        const inp = pop.querySelector("input");
        inp?.addEventListener("keydown", (e) => {
          e.stopPropagation();
          if (e.key === "Enter") {
            const v = Number.parseInt(inp.value.trim(), 10);
            if (Number.isFinite(v) && v !== 0) {
              SystemAdapter.adjustResource(actor, "hp", v);
            }
            pop.remove();
          } else if (e.key === "Escape") {
            pop.remove();
          }
        });
        extras.querySelector(".gmc-ct-bar-row")?.after(pop);
        inp?.focus();
      } else if (act === "maskName") {
        if (ev.shiftKey) {
          const cur = alias || "Неизвестный боевик";
          const next = await DialogV2.prompt({
            window: {
              title: `Псевдоним: ${actor.name}`,
              icon: "fa-solid fa-eye-slash",
            },
            classes: ["cpr", CSS_ROOT],
            content: `<div class="gmc-form"><label>Как видят игроки (пусто — раскрыть)<input type="text" name="alias" value="${esc(cur)}" autofocus></label></div>`,
            ok: {
              label: "Сохранить",
              callback: (_e, btn) =>
                String(btn.form.elements.alias?.value ?? "").trim(),
            },
            rejectClose: false,
          });
          if (next === null || next === undefined) return;
          if (next) await actor.setFlag(SYSTEM_ID, "hiddenName", next);
          else await actor.unsetFlag(SYSTEM_ID, "hiddenName");
        } else if (alias) {
          await actor.unsetFlag(SYSTEM_ID, "hiddenName");
        } else {
          const defAlias =
            actor.type === "blackIce"
              ? "Неизвестный ЛЁД"
              : actor.type === "demon"
                ? "Неизвестный Демон"
                : "Неизвестный боевик";
          await actor.setFlag(SYSTEM_ID, "hiddenName", defAlias);
        }
        ui.combat?.render();
      } else if (act === "toggleSb") {
        if (expandedStatblocks.has(combatant.id)) {
          expandedStatblocks.delete(combatant.id);
        } else {
          expandedStatblocks.add(combatant.id);
        }
        ui.combat?.render();
      } else if (act === "nudge") {
        const sent = notifyCombatantOwners(combatant, { nudge: true });
        ui.notifications?.info(
          sent
            ? `Напоминание отправлено: ${combatant.name}.`
            : `У «${combatant.name}» нет активного игрока онлайн.`,
        );
      } else if (act === "quickAttack" || act === "quickDamage") {
        const skipDialog = Boolean(
          ev.shiftKey ||
          (!actor.hasPlayerOwner && setting("combatFastMooks", false)),
        );
        await SystemAdapter.triggerQuickAttack(actor, trg.dataset.itemId, {
          skipDialog,
          rollDamageOnly: act === "quickDamage",
        });
      } else if (act === "critInjury") {
        const { rollCriticalInjury } =
          await import("../../actor/sheet/blocks/sheet-critical-injuries.js");
        await rollCriticalInjury({ actor, token: combatant.token ?? null });
      } else if (act === "toggleStatus") {
        const stId = trg.dataset.statusId;
        if (stId) {
          await actor.toggleStatusEffect(stId, {
            active: !actor.statuses?.has(stId),
          });
          ui.combat?.render();
        }
      }
    });

    li.append(extras);
  }
}

/* -------------------------------------------------------------------------- */
/*  Smart Debounced Refresh & Hook Registration                               */
/* -------------------------------------------------------------------------- */

const TRACKER_SYS_KEYS = new Set(["derivedStats", "externalData", "stats"]);

function trackerRelevantChanges(changes) {
  if (!changes || typeof changes !== "object") return true;
  if ("ownership" in changes) return true;
  if (changes.system && typeof changes.system === "object") {
    for (const k of Object.keys(changes.system)) {
      if (TRACKER_SYS_KEYS.has(k)) return true;
    }
  }
  const sf = changes.flags?.[SYSTEM_ID];
  if (sf && typeof sf === "object" && "hiddenName" in sf) return true;
  for (const k of Object.keys(changes)) {
    if (k.startsWith("system.") && TRACKER_SYS_KEYS.has(k.split(".")[1])) {
      return true;
    }
    if (k.includes("hiddenName")) return true;
  }
  return false;
}

function scheduleTrackerRefresh(actor) {
  const combat = game.combat;
  if (!combat?.combatants?.size || !ui.combat?.rendered) return;
  const inFight = combat.combatants.some(
    (c) => c.actor?.uuid === actor?.uuid || c.actorId === actor?.id,
  );
  if (!inFight) return;
  clearTimeout(rerenderTimer);
  rerenderTimer = setTimeout(() => {
    rerenderTimer = null;
    if (ui.combat?.rendered) ui.combat.render();
  }, 80);
}

let trackerRegistered = false;
export function registerCombatTracker() {
  if (trackerRegistered) return;
  trackerRegistered = true;
  registerTactics();

  registerChatAction("swarmDefend", handleSwarmDefend);
  registerChatAction("swarmDamage", handleSwarmDamage);

  registerGMHandler(
    "holdTurn",
    async ({ combatId, combatantId } = {}, userId) => {
      const combat = game.combats?.get(combatId) ?? game.combat;
      const combatant = combat?.combatants?.get(combatantId);
      if (!combat || !combatant) return false;
      const user = game.users?.get(userId);
      if (
        !user?.isGM &&
        !combatant.actor?.testUserPermission?.(user, "OWNER")
      ) {
        return false;
      }
      return performHoldTurn(combat, combatant, userId);
    },
    { lockKey: ({ combatId } = {}) => combatId || null },
  );

  Hooks.on("renderCombatTracker", enhanceCombatTracker);

  Hooks.on("combatRound", (combat) => {
    restoreHeldInitiatives(combat).catch(() => {});
  });

  Hooks.on("combatTurnChange", async (combat) => {
    if (combat?.started && game.users?.activeGM?.isSelf) {
      const nextC = findNextCombatant(combat);
      if (nextC?.actor?.hasPlayerOwner) {
        notifyCombatantOwners(nextC, { nudge: false });
      }
    }
    // Foundry v14 Scene Levels auto-follow
    if (!combat?.started || !setting("combatFollowLevel", true)) return;
    if (
      !canvas?.ready ||
      !canvas.scene ||
      combat.scene?.id !== canvas.scene.id
    ) {
      return;
    }
    if ((canvas.scene.levels?.size ?? 0) <= 1) return;
    const c = combat.combatant;
    const tok = c?.token;
    if (!tok || (tok.hidden && !game.user?.isGM)) return;
    if (
      !game.user?.isGM &&
      setting("combatFollowLevelMode", "all") === "own" &&
      !c.isOwner
    ) {
      return;
    }
    const lvlId = tok.level ?? tok._source?.level ?? null;
    if (!lvlId || lvlId === canvas.level?.id) return;
    if (typeof canvas.scene.view === "function") {
      await canvas.scene.view({ level: lvlId }).catch(() => {});
    }
  });

  Hooks.on("updateActor", (actor, changes) => {
    if (trackerRelevantChanges(changes)) scheduleTrackerRefresh(actor);
  });
  for (const h of ["createItem", "deleteItem"]) {
    Hooks.on(h, (item) => {
      if (
        item?.parent?.documentName === "Actor" &&
        (item.type === "criticalInjury" ||
          item.type === "weapon" ||
          item.type === "armor")
      ) {
        scheduleTrackerRefresh(item.parent);
      }
    });
  }
  for (const h of [
    "createActiveEffect",
    "deleteActiveEffect",
    "updateActiveEffect",
  ]) {
    Hooks.on(h, (eff) => {
      const actor = eff?.parent?.documentName === "Actor" ? eff.parent : null;
      if (actor) scheduleTrackerRefresh(actor);
    });
  }
}
