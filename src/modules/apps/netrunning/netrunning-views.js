import { t } from "./site-strings.js";
import {
  NETRUNNING_ARCH_PRESETS,
  NETRUNNING_GM_PRESETS,
  NETRUNNING_QUICKHACKS,
  NET_CONNECTION_STATUS,
  getLockoutRemainingMinutes,
} from "./netrunning-engine.js";

/**
 * Pure HTML view renderers for CPRNetrunningDeckApp (ApplicationV2).
 * Separated into discrete region builders so the 2D `<canvas>` stays mounted
 * at 60 FPS while Header, Target Ribbon, Architecture Graph, Dock, and Modals
 * patch independently.
 */

function esc(value) {
  if (typeof foundry?.utils?.escapeHTML === "function") {
    return foundry.utils.escapeHTML(String(value ?? ""));
  }
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function isRussian() {
  return String(game?.i18n?.lang || "ru")
    .toLowerCase()
    .startsWith("ru");
}

function loc(key, fallbackRu, fallbackEn) {
  const localized = game?.i18n?.localize?.(key);
  if (localized && localized !== key) return localized;
  return isRussian() ? fallbackRu : fallbackEn;
}

function getFloorIconSvg(type) {
  if (type === "passwall") {
    return `<svg class="cpr-nd-node-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true">
      <rect x="3" y="11" width="18" height="11" rx="2"/>
      <path d="M7 11V7a5 5 0 0 1 10 0v4"/>
    </svg>`;
  }
  if (type === "black_ice") {
    return `<svg class="cpr-nd-node-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true">
      <path d="M12 2L4 6v6c0 5.5 3.4 9.5 8 11 4.6-1.5 8-5.5 8-11V6l-8-4z"/>
      <circle cx="9.5" cy="11" r="1" fill="currentColor"/>
      <circle cx="14.5" cy="11" r="1" fill="currentColor"/>
    </svg>`;
  }
  return `<svg class="cpr-nd-node-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true">
    <circle cx="12" cy="12" r="3"/>
    <path d="M12 2v3m0 14v3M2 12h3m14 0h3M4.9 4.9l2.1 2.1m10 10l2.1 2.1M19.1 4.9L17 7M7 17l-2.1 2.1"/>
  </svg>`;
}

export function renderDeckShellHtml(vm) {
  return `
    <div class="cpr-nd-root" data-net-theme="${esc(vm.theme)}" data-net-view="${esc(vm.viewMode)}">
      <div class="cpr-nd-crt" aria-hidden="true"></div>
      <div class="cpr-nd-app" data-nd-glitch-target>
        <header class="cpr-nd-header" data-nd-part="header">${renderHeaderHtml(vm)}</header>
        <section class="cpr-nd-ribbon" data-nd-part="ribbon">${renderRibbonHtml(vm)}</section>
        <main class="cpr-nd-stage">
          <section class="ns ns-site" data-nd-part="site"></section>
          <div class="cpr-nd-canvas-wrap${vm.viewMode === "duel" ? "" : " is-hidden"}" data-nd-canvas-wrap>
            <canvas class="cpr-nd-canvas" data-nd-canvas></canvas>
            <div class="cpr-nd-canvas-hint">${esc(loc("CPR.cp2077.netDeck.canvasHint", "КЛИК ПО СТЕНЕ = ВЗЛОМ • КЛИК ПО ЦЕЛИ = ПОДКЛЮЧЕНИЕ", "CLICK WALL = BREACH • CLICK TARGET = JACK IN"))}</div>
            <div class="cpr-nd-hover-pill is-hidden" data-nd-hover-hint></div>
          </div>
          <div class="cpr-nd-arch-wrap${vm.viewMode === "arch" ? "" : " is-hidden"}" data-nd-part="arch">${renderArchitectureHtml(vm)}</div>
        </main>
        <section class="cpr-nd-dock" data-nd-part="dock">${renderDockHtml(vm)}</section>
      </div>
      <div class="cpr-nd-modals" data-nd-part="modals">${renderModalsHtml(vm)}</div>
      <div class="cpr-nd-toast is-hidden" data-nd-toast></div>
    </div>
  `;
}

export function renderHeaderHtml(vm) {
  const ru = isRussian();
  const actionPips = [];
  for (let i = 0; i < vm.maxNetActions; i += 1) {
    const filled = i < vm.netActions;
    actionPips.push(
      `<span class="cpr-nd-pip${filled ? " is-filled" : ""}" aria-hidden="true"></span>`,
    );
  }

  return `
    <div class="cpr-nd-brand">
      <div class="cpr-nd-badge-2d">${vm.viewMode === "duel" ? "2D" : "NET"}</div>
      <div class="cpr-nd-brand-text">
        <div class="cpr-nd-brand-row">
          <span class="cpr-nd-title">CYBERDECK OS // NETRUNNING 2070s</span>
          <span class="cpr-nd-pill">${ru ? "РАУНД" : "ROUND"} <b>${vm.round}</b></span>
          <span class="cpr-nd-pill is-subtle">${esc(vm.callsign)}</span>
          <span class="cpr-nd-pill is-subtle">${vm.quickhackRange}m</span>
        </div>
        <div class="cpr-nd-subtitle">
          ${vm.hasCyberdeck ? esc(vm.equippedDeckName || "NEUROPORT CYBERDECK") : `<span class="cpr-nd-warn-text">${ru ? "⚠ НЕТ ЭКИПИРОВАННОЙ КИБЕРДЕКИ" : "⚠ NO EQUIPPED CYBERDECK"}</span>`}
          ${vm.megadriveCount >= 2 ? ` · ${ru ? "МЕГАДИСК ×" : "MEGADRIVE ×"}${vm.megadriveCount}` : ""}
          ${vm.checkMod !== 0 ? ` · ${ru ? "МОД" : "MOD"} ${vm.checkMod > 0 ? `+${vm.checkMod}` : vm.checkMod}` : ""}
        </div>
      </div>
    </div>

    <div class="cpr-nd-controls-mid">
      <div class="cpr-nd-seg-group" role="group" aria-label="View Mode">
        <button type="button" class="cpr-nd-btn${vm.viewMode === "duel" ? " is-active" : ""}" data-action="setView" data-view="duel">
          <i class="fa-solid fa-crosshairs" aria-hidden="true"></i> ${ru ? "2D ДУЭЛЬ" : "2D DUEL"}
        </button>
        <button type="button" class="cpr-nd-btn${vm.viewMode === "arch" ? " is-active" : ""}" data-action="setView" data-view="arch">
          <i class="fa-solid fa-diagram-project" aria-hidden="true"></i> ${t("netport")}
        </button>
        <button type="button" class="cpr-nd-btn${vm.viewMode === "site" ? " is-active" : ""}" data-action="setView" data-view="site">
         <i class="fa-solid fa-network-wired" aria-hidden="true"></i> ${t("site")}
        </button>
      </div>

      <div class="cpr-nd-stat-box">
        <span class="cpr-nd-label">${ru ? "ИНТ-ФЕЙС:" : "INTERFACE:"}</span>
        <strong class="cpr-nd-val">${vm.interfaceRank}</strong>
      </div>

      <div class="cpr-nd-stat-box">
        <span class="cpr-nd-label">${ru ? "СЕТ:" : "NET:"}</span>
        <span class="cpr-nd-pips">${actionPips.join("")}</span>
        <strong class="cpr-nd-val">${vm.netActions}/${vm.maxNetActions}</strong>
      </div>

      <label class="cpr-nd-toggle-box" title="${ru ? "+1 СЕТ-действие и обход Заслонов при дистанции ≤ 2м (или +2 с Мегадиском ×2)" : "+1 NET Action & bypass Passwalls within 2m (+2 with MegaDrive x2)"}">
        <input class="cpr-nd-checkbox" type="checkbox" data-change="directConnection" ${vm.directLocked ? "disabled" : ""} ${vm.directConnection ? "checked" : ""} />
        <span>${ru ? "ПРЯМОЕ 2М" : "DIRECT 2M"} (+${vm.megadriveCount >= 2 ? 2 : 1})</span>
      </label>

      <div class="cpr-nd-stat-box">
        <span class="cpr-nd-label">${ru ? "УДЧ:" : "LUCK:"}</span>
        <strong class="cpr-nd-val">${vm.luckCurrent}/${vm.luckMax}</strong>
        <button type="button" class="cpr-nd-mini-btn" data-action="luckMinus" ${vm.luckSpend <= 0 ? "disabled" : ""}>-</button>
        <span class="cpr-nd-luck-spend">+${vm.luckSpend}</span>
        <button type="button" class="cpr-nd-mini-btn" data-action="luckPlus" ${vm.luckSpend >= vm.luckCurrent ? "disabled" : ""}>+</button>
        <button type="button" class="cpr-nd-mini-btn" data-action="luckRestore" ${vm.inCombat && !vm.isGM ? "disabled" : ""} title="${ru ? "Восстановить Удачу" : "Restore Luck"}" ${vm.luckCurrent >= vm.luckMax ? "disabled" : ""}>↺</button>
      </div>
    </div>

    <div class="cpr-nd-controls-right">
      <button type="button" class="cpr-nd-btn" data-action="toggleTheme" title="${ru ? "Сменить палитру (Blackwall Red / Blueprint Cyan)" : "Toggle palette (Blackwall Red / Blueprint Cyan)"}">
        <i class="fa-solid fa-palette" aria-hidden="true"></i> ${vm.theme === "red" ? "RED" : "CYAN"}
      </button>
      <button type="button" class="cpr-nd-btn${vm.manualDice ? " is-active" : ""}" data-action="toggleDiceMode">
        ${vm.manualDice ? (ru ? "[РУЧНОЙ d10]" : "[MANUAL d10]") : ru ? "[АВТО d10]" : "[AUTO d10]"}
      </button>
      <button type="button" class="cpr-nd-btn is-primary" data-action="newTurn" ${vm.inCombat ? "disabled" : ""}>
        ► ${ru ? "НОВЫЙ ХОД" : "NEW TURN"}
      </button>
      <button type="button" class="cpr-nd-btn" data-action="toggleSound" title="Audio">
        <i class="fa-solid ${vm.soundEnabled ? "fa-volume-high" : "fa-volume-xmark"}" aria-hidden="true"></i>
      </button>
      <button type="button" class="cpr-nd-btn" data-action="copyJson" title="Export JSON">JSON</button>
      ${
        vm.isGM
          ? `<button type="button" class="cpr-nd-btn is-gm" data-action="openGm" title="GM Panel (Shift+G)">[${ru ? "ГМ" : "GM"}]</button>`
          : ""
      }
    </div>
  `;
}

export function renderRibbonHtml(vm) {
  const ru = isRussian();
  const chips =
    vm.targets.length > 0
      ? vm.targets
          .map((t) => {
            const active = t.id === vm.activeTargetId;
            const statusClass =
              t.status === NET_CONNECTION_STATUS.STEALTH
                ? "is-stealth"
                : t.status === NET_CONNECTION_STATUS.DETECTED
                  ? "is-detected"
                  : t.status === NET_CONNECTION_STATUS.LOCKED
                    ? "is-locked"
                    : "";
            const distTag =
              t.distanceMeters !== null && t.distanceMeters !== undefined
                ? `${t.distanceMeters}m`
                : t.isVirtual
                  ? "SIM"
                  : "";
            const npWarn = !t.hasNeuroport
              ? `<span class="cpr-nd-chip-tag is-warn">NO NP</span>`
              : "";
            const losWarn =
              !t.hasLoS && !t.isVirtual
                ? `<span class="cpr-nd-chip-tag is-warn">NO LoS</span>`
                : "";
            const iceTag =
              t.intraIce > 0
                ? `<span class="cpr-nd-chip-tag">ICE:${t.intraIce}</span>`
                : "";
            const biTag = t.blackIce
              ? `<span class="cpr-nd-chip-tag is-danger" title="Black ICE"><i class="fa-solid fa-skull" aria-hidden="true"></i></span>`
              : "";
            const lockMin =
              t.status === NET_CONNECTION_STATUS.LOCKED
                ? getLockoutRemainingMinutes(t.lockedUntil, vm.worldTime)
                : 0;
            const statusLabel =
              t.status === NET_CONNECTION_STATUS.LOCKED
                ? `LOCK ${lockMin}m`
                : t.status;
            return `
              <button type="button"
                      class="cpr-nd-target-chip ${statusClass}${active ? " is-selected" : ""}"
                      data-action="selectTarget"
                      data-target-id="${esc(t.id)}">
                <span class="cpr-nd-chip-dot" aria-hidden="true"></span>
                <span class="cpr-nd-chip-name">${esc(t.name)}</span>
                ${distTag ? `<span class="cpr-nd-chip-dist">${esc(distTag)}</span>` : ""}
                ${iceTag}${biTag}${npWarn}${losWarn}
                <span class="cpr-nd-chip-status">${esc(statusLabel)}</span>
              </button>
            `;
          })
          .join("")
      : `<span class="cpr-nd-empty-ribbon">${
          ru
            ? "Нет целей в радиусе сканера. Разместите токены на сцене или добавьте цель через [ГМ]."
            : "No targets in scanner range. Place tokens on the scene or add a target via [GM]."
        }</span>`;

  return `
    <div class="cpr-nd-ribbon-label">
      <i class="fa-solid fa-satellite-dish" aria-hidden="true"></i>
      <span>${ru ? `ЦЕЛИ (${vm.quickhackRange}М):` : `TARGETS (${vm.quickhackRange}M):`}</span>
    </div>
    <div class="cpr-nd-ribbon-list">${chips}</div>
    <button type="button" class="cpr-nd-mini-btn" data-action="rescanTargets" title="${ru ? "Пересканировать сцену" : "Rescan scene"}">
      <i class="fa-solid fa-rotate" aria-hidden="true"></i>
    </button>
  `;
}

export function renderArchitectureHtml(vm) {
  const ru = isRussian();
  const target = vm.activeTarget;
  if (!target) {
    return `<div class="cpr-nd-arch-empty">${ru ? "Выберите цель в верхней ленте сканера." : "Select a target from the scanner ribbon."}</div>`;
  }

  const connected =
    target.status === NET_CONNECTION_STATUS.STEALTH ||
    target.status === NET_CONNECTION_STATUS.DETECTED;
  const direct = Boolean(target.isDirectConnection);
  const passwalls = (target.floors ?? []).filter((f) => f.type === "passwall");
  const allCleared = direct || passwalls.every((p) => p.breached);
  const nextLockedIdx = direct
    ? -1
    : (target.floors ?? []).findIndex(
        (f) => f.type === "passwall" && !f.breached,
      );
  const activeFloorIndex = !connected
    ? -1
    : nextLockedIdx !== -1
      ? nextLockedIdx
      : (target.floors?.length ?? 1) - 1;

  const lockMin =
    target.status === NET_CONNECTION_STATUS.LOCKED
      ? getLockoutRemainingMinutes(target.lockedUntil, vm.worldTime)
      : 0;

  const statusText =
    target.status === NET_CONNECTION_STATUS.STEALTH
      ? ru
        ? "ПОДКЛЮЧЕН (СКРЫТНО)"
        : "CONNECTED (STEALTH)"
      : target.status === NET_CONNECTION_STATUS.DETECTED
        ? ru
          ? "ОБНАРУЖЕН!"
          : "DETECTED!"
        : target.status === NET_CONNECTION_STATUS.LOCKED
          ? ru
            ? `БЛОКИРОВКА ${lockMin} МИН`
            : `LOCKED ${lockMin} MIN`
          : ru
            ? "ОТКЛЮЧЕН"
            : "OFFLINE";

  const fwText =
    vm.interfaceRank >= 3
      ? ru
        ? "Фаервол СЛ 6: Авто-обход (Ранг 3+)"
        : "Firewall DV 6: Auto-Bypass (Rank 3+)"
      : ru
        ? "Фаервол СЛ 6: Требуется проверка (Ранг 1–2)"
        : "Firewall DV 6: Check Required (Rank 1–2)";

  const presetBar =
    vm.isGM && target.isVirtual
      ? `
        <div class="cpr-nd-arch-presets">
          <span class="cpr-nd-arch-preset-lbl">${ru ? "ПРЕСЕТЫ:" : "PRESETS:"}</span>
          ${Object.values(NETRUNNING_ARCH_PRESETS)
            .map(
              (p) => `
                <button type="button"
                        class="cpr-nd-mini-pill${target.preset === p.id ? " is-active" : ""}"
                        data-action="applyArchPreset"
                        data-preset="${p.id}">
                  ${esc(ru ? p.labelRu : p.labelEn)}
                </button>
              `,
            )
            .join("")}
        </div>
      `
      : "";

  const nodesHtml = (target.floors ?? [])
    .map((floor, idx) => {
      const floorNum = String(idx + 1).padStart(2, "0");
      const isCurrent = connected && activeFloorIndex === idx;
      const bypassed = floor.type === "passwall" && direct;
      let nodeTone;
      let statusTag;
      let clickable = false;

      if (floor.type === "passwall") {
        if (floor.breached || bypassed) {
          nodeTone = "is-green";
          statusTag = bypassed
            ? ru
              ? "ОБОЙДЕН (ПРЯМОЕ)"
              : "BYPASSED (DIRECT)"
            : ru
              ? "ВЗЛОМАН ✓"
              : "BREACHED ✓";
        } else {
          nodeTone = "is-amber";
          statusTag = ru
            ? `СЛ ${floor.dv} • Клик для взлома`
            : `DV ${floor.dv} • Click to Breach`;
          clickable = connected;
        }
      } else if (floor.type === "black_ice") {
        nodeTone = "is-red";
        statusTag = ru
          ? `АКТИВНАЯ ЗАЩИТА ДЕКИ (ATK +${floor.atk} · ${floor.damage})`
          : `LINKED DECK DEFENSE (ATK +${floor.atk} · ${floor.damage})`;
      } else {
        nodeTone =
          target.holophoneHijacked || target.virusPlanted
            ? "is-green"
            : "is-cyan";
        const tags = [
          `СЛ 10`,
          target.holophoneHijacked ? (ru ? "ПЕРЕХВАЧЕН" : "HIJACKED") : "",
          target.virusPlanted ? (ru ? "ВИРУС" : "VIRUS") : "",
        ].filter(Boolean);
        statusTag = tags.join(" · ");
      }

      const floorTitle =
        floor.type === "passwall"
          ? ru
            ? "ЗАСЛОН (Интра-ЛЁД)"
            : "PASSWALL (Self-ICE)"
          : floor.type === "black_ice"
            ? `${ru ? "Ч. ЛЁД:" : "BLACK ICE:"} ${floor.name || "Hellhound"}`
            : ru
              ? "УЗЕЛ УПРАВЛЕНИЯ (Голофон)"
              : "CONTROL NODE (Holophone)";

      const connector =
        idx < target.floors.length - 1
          ? `
            <div class="cpr-nd-arch-arrow${connected ? " is-live" : ""}" aria-hidden="true">
              <svg viewBox="0 0 32 28">
                <line x1="16" y1="0" x2="16" y2="24" stroke="currentColor" stroke-width="2.2" />
                <polygon points="16,27 11,19 21,19" fill="currentColor" />
              </svg>
            </div>
          `
          : "";

      return `
        <div class="cpr-nd-arch-row">
          <div class="cpr-nd-arch-side is-left">
            ${
              isCurrent
                ? `<div class="cpr-nd-token-badge is-runner">
                     <span class="cpr-nd-token-ring">${esc((vm.callsign || "NR").slice(0, 2).toUpperCase())}</span>
                     <span class="cpr-nd-token-lbl">${esc(vm.callsign.slice(0, 10))}</span>
                   </div>`
                : ""
            }
          </div>

          <div class="cpr-nd-arch-node ${nodeTone}${clickable ? " is-clickable" : ""}"
               ${clickable ? `data-action="breachFloor" data-floor-id="${esc(floor.id)}" data-floor-index="${idx}"` : ""}>
            <div class="cpr-nd-arch-node-main">
              <div class="cpr-nd-arch-icon">${getFloorIconSvg(floor.type)}</div>
              <div class="cpr-nd-arch-body">
                <div class="cpr-nd-arch-meta">
                  <span>${ru ? "ЭТАЖ" : "FLOOR"} ${floorNum}</span>
                  <span class="cpr-nd-arch-dv">${floor.dv ? `${ru ? "СЛ" : "DV"} ${floor.dv}` : ru ? "Ч. ЛЁД" : "B-ICE"}</span>
                </div>
                <div class="cpr-nd-arch-title">${esc(floorTitle)}</div>
                <div class="cpr-nd-arch-sub">${esc(statusTag)}</div>
              </div>
            </div>
            ${
              floor.type === "control" && connected && allCleared
                ? `<div class="cpr-nd-arch-node-actions">
                     <button type="button" class="cpr-nd-btn is-sm" data-action="controlHolophone" ${vm.netActions <= 0 ? "disabled" : ""}>
                       ${ru ? "Перехват Голофона (СЛ 10)" : "Hijack Holophone (DV 10)"}
                     </button>
                     <button type="button" class="cpr-nd-btn is-sm is-purple" data-action="plantVirus" ${vm.netActions <= 0 ? "disabled" : ""}>
                       ${ru ? "Оставить Вирус" : "Plant Virus"}
                     </button>
                   </div>`
                : ""
            }
          </div>

          <div class="cpr-nd-arch-side is-right">
            ${
              floor.type === "black_ice"
                ? `<div class="cpr-nd-token-badge is-ice">
                     <span class="cpr-nd-token-ring"><i class="fa-solid fa-skull" aria-hidden="true"></i></span>
                     <span class="cpr-nd-token-lbl">${esc((floor.name || "ICE").slice(0, 18))}</span>
                   </div>`
                : ""
            }
          </div>
        </div>
        ${connector}
      `;
    })
    .join("");

  return `
    <div class="cpr-nd-arch-topbar">
      <div class="cpr-nd-arch-status-group">
        <span class="cpr-nd-arch-status is-${target.status.toLowerCase()}">${esc(statusText)}</span>
        <span class="cpr-nd-arch-fw">${esc(fwText)}</span>
      </div>
      <div class="cpr-nd-arch-target-meta">
        <span><b>${esc(target.name)}</b></span>
        <span>HP ${target.hp}/${target.maxHp}</span>
        <span>${ru ? "ВОЛЯ" : "WILL"} ${target.will}</span>
        <span>${ru ? "КОНЦ" : "CONC"} ${target.conc}</span>
      </div>
    </div>
    ${presetBar}
    <div class="cpr-nd-arch-canvas">
      <div class="cpr-nd-arch-heading">
        ${ru ? "СЕТЕВАЯ АРХИТЕКТУРА НЕЙРОПОРТА" : "NEUROPORT NET ARCHITECTURE"} — ${target.intraIce} ${ru ? "ИНТРА-ЛЁД" : "SELF-ICE"}${target.blackIce ? (ru ? " + ПОДКЛ. ДЕКА" : " + LINKED DECK") : ""}
      </div>
      <div class="cpr-nd-arch-stack">${nodesHtml}</div>
    </div>
  `;
}

export function renderDockHtml(vm) {
  const ru = isRussian();
  const target = vm.activeTarget;
  const connected = Boolean(
    target &&
    (target.status === NET_CONNECTION_STATUS.STEALTH ||
      target.status === NET_CONNECTION_STATUS.DETECTED),
  );
  const direct = Boolean(target?.isDirectConnection);
  const passwalls = (target?.floors ?? []).filter((f) => f.type === "passwall");
  const allCleared =
    Boolean(target) && (direct || passwalls.every((p) => p.breached));
  const canJackIn =
    Boolean(target) &&
    target.hasNeuroport &&
    target.status === NET_CONNECTION_STATUS.OFFLINE &&
    vm.netActions > 0 &&
    vm.hasCyberdeck;
  const canBreach = connected && !allCleared && vm.netActions > 0;
  const canJackOut = connected && vm.netActions > 0;
  const canRunAnyQh =
    connected &&
    allCleared &&
    !target.quickhackUsedThisTurn &&
    vm.netActions > 0;

  const qhCards = NETRUNNING_QUICKHACKS.map((qh) => {
    const unlocked = vm.interfaceRank >= qh.minRank;
    const lureBlocked =
      qh.stealthOnly && target?.status === NET_CONNECTION_STATUS.DETECTED;
    const disabled = !unlocked || !canRunAnyQh || lureBlocked;
    const qhName = loc(qh.nameKey, qh.id, qh.id);
    const qhEffect = loc(qh.effectKey, "", "");
    const tag = ru ? qh.tagRu : qh.tagEn;

    return `
      <button type="button"
              class="cpr-nd-qh-card is-tier-${qh.tier}${!unlocked ? " is-locked" : ""}${lureBlocked ? " is-alert-blocked" : ""}"
              data-action="runQuickhack"
              data-quickhack-id="${qh.id}"
              ${disabled ? "disabled" : ""}
              title="${esc(qhEffect)}">
        <div class="cpr-nd-qh-top">
          <span class="cpr-nd-qh-name"><i class="fa-solid ${qh.icon}" aria-hidden="true"></i> ${esc(qhName)}</span>
          <span class="cpr-nd-qh-dv">${ru ? "СЛ" : "DV"} ${qh.dv}</span>
        </div>
        <div class="cpr-nd-qh-tag">${esc(tag)}${!unlocked ? ` · R${qh.minRank}+` : ""}</div>
      </button>
    `;
  }).join("");

  const effectPills = (target?.effects ?? [])
    .map(
      (ef) =>
        `<span class="cpr-nd-eff-pill${ef.isFire ? " is-fire" : ""}">${esc(ef.label)}${ef.remaining ? ` (${esc(ef.remaining)})` : ""}</span>`,
    )
    .join("");

  const logEntries =
    vm.logs.length > 0
      ? vm.logs
          .slice(0, 30)
          .map(
            (entry) => `
              <div class="cpr-nd-log-item is-${esc(entry.status || "info")}">
                <div class="cpr-nd-log-head">
                  <strong>${esc(entry.title)}</strong>
                  <span>${esc(entry.time)}</span>
                </div>
                <div class="cpr-nd-log-body">${entry.bodyHtml}</div>
              </div>
            `,
          )
          .join("")
      : `<div class="cpr-nd-log-empty">${ru ? "Готов к подключению. Выберите цель и нажмите «Подключиться»." : "Ready. Select a target and click Jack In."}</div>`;

  return `
    <div class="cpr-nd-dock-left">
      <div class="cpr-nd-actions-bar">
        <div class="cpr-nd-actions-btns">
          <button type="button" class="cpr-nd-btn is-primary" data-action="jackIn" ${canJackIn ? "" : "disabled"}>
            ⚡ ${ru ? "ПОДКЛЮЧИТЬСЯ" : "JACK IN"}
          </button>
          <button type="button" class="cpr-nd-btn is-amber" data-action="breachNext" ${canBreach ? "" : "disabled"}>
            🔓 ${ru ? "ВЗЛОМ ЗАСЛОНА" : "BREACH PASSWALL"}
          </button>
          <button type="button" class="cpr-nd-btn is-safe" data-action="jackOut" ${canJackOut ? "" : "disabled"}>
            ⏏ ${ru ? "ОТКЛЮЧИТЬСЯ" : "JACK OUT"}
          </button>
          ${
            vm.isGM && connected
              ? `<button type="button" class="cpr-nd-btn is-danger" data-action="gmEject">
                   ⚠ ${ru ? "ВЫТЕСНИТЬ (ЦЕЛЬ)" : "EJECT (TARGET)"}
                 </button>`
              : ""
          }
        </div>
        <div class="cpr-nd-limit-badge">
          ${ru ? "СКРИПТ:" : "HACK:"} ${target?.quickhackUsedThisTurn ? "1/1" : "0/1"}
        </div>
      </div>

      <div class="cpr-nd-qh-grid">${qhCards}</div>
    </div>

    <div class="cpr-nd-dock-right">
      <div class="cpr-nd-log-header">
        <span>&gt;_ ${ru ? "ЖУРНАЛ СЕТИ // RED_DUEL.LOG" : "NET LOG // RED_DUEL.LOG"}</span>
        <button type="button" class="cpr-nd-link-btn" data-action="clearLog">${ru ? "ОЧИСТИТЬ" : "CLEAR"}</button>
      </div>
      ${effectPills ? `<div class="cpr-nd-eff-strip">${effectPills}</div>` : ""}
      <div class="cpr-nd-log-feed">${logEntries}</div>
    </div>
  `;
}

export function renderModalsHtml(vm) {
  const ru = isRussian();
  let html = "";

  // 1. Manual 1d10 Modal
  if (vm.manualDicePrompt) {
    const p = vm.manualDicePrompt;
    const nums = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]
      .map(
        (n) =>
          `<button type="button" class="cpr-nd-dice-btn${n === 10 ? " is-crit" : n === 1 ? " is-fumble" : ""}" data-action="manualDiePick" data-die="${n}">${n}</button>`,
      )
      .join("");
    html += `
      <div class="cpr-nd-modal-backdrop">
        <div class="cpr-nd-modal is-sm">
          <div class="cpr-nd-modal-kicker">${esc(p.stageLabel)}</div>
          <h3 class="cpr-nd-modal-title">${esc(p.title)}</h3>
          <p class="cpr-nd-modal-desc">${esc(p.desc)}</p>
          ${
            p.allowLuck
              ? `<div class="cpr-nd-modal-luck-row">
                   <span>${ru ? "УДАЧА" : "LUCK"} (<b>${vm.luckCurrent}/${vm.luckMax}</b>):</span>
                   <div class="cpr-nd-modal-luck-ctrl">
                     <button type="button" class="cpr-nd-mini-btn" data-action="luckMinus" ${vm.luckSpend <= 0 ? "disabled" : ""}>-</button>
                     <span class="cpr-nd-luck-spend">+${vm.luckSpend}</span>
                     <button type="button" class="cpr-nd-mini-btn" data-action="luckPlus" ${vm.luckSpend >= vm.luckCurrent ? "disabled" : ""}>+</button>
                   </div>
                 </div>`
              : ""
          }
          <div class="cpr-nd-dice-grid">${nums}</div>
          <div class="cpr-nd-modal-foot">
            <button type="button" class="cpr-nd-btn" data-action="manualDieCancel">${ru ? "ОТМЕНА" : "CANCEL"}</button>
          </div>
        </div>
      </div>
    `;
  }

  // 2. GM Override Modal (STRICTLY GM ONLY)
  if (vm.isGM && vm.gmModalOpen) {
    const target = vm.activeTarget;
    const presetsHtml = NETRUNNING_GM_PRESETS.map(
      (pr) => `
        <button type="button" class="cpr-nd-btn is-sm" data-action="gmSpawnPreset" data-preset-id="${pr.id}">
          + ${esc(ru ? pr.labelRu : pr.labelEn)}
        </button>
      `,
    ).join("");

    html += `
      <div class="cpr-nd-modal-backdrop" data-action="closeGmBackdrop">
        <div class="cpr-nd-modal is-lg">
          <div class="cpr-nd-modal-head">
            <div>
              <h3 class="cpr-nd-modal-title">${ru ? "ПАНЕЛЬ ГЕЙММАСТЕРА // GM_OVERRIDE" : "GAMEMASTER PANEL // GM_OVERRIDE"}</h3>
              <p class="cpr-nd-modal-desc">${ru ? "ВЫТЕСНЕНИЕ, АТАКА ЧЁРНОГО ЛЬДА И ВИРТУАЛЬНЫЕ ЦЕЛИ" : "EJECT, BLACK ICE ATTACKS & VIRTUAL TARGETS"}</p>
            </div>
            <button type="button" class="cpr-nd-btn" data-action="closeGm">${ru ? "ЗАКРЫТЬ [ESC]" : "CLOSE [ESC]"}</button>
          </div>

          <div class="cpr-nd-gm-box">
            <div class="cpr-nd-gm-lbl">${ru ? "АКТИВНАЯ ЦЕЛЬ:" : "ACTIVE TARGET:"} <b>${esc(target?.name || "—")}</b></div>
            <div class="cpr-nd-gm-actions">
              <button type="button" class="cpr-nd-btn is-primary" data-action="gmEject" ${target ? "" : "disabled"}>
                ⚡ ${ru ? "ВЫТЕСНИТЬ (ВОЛЯ+КОНЦ+1d10)" : "EJECT (WILL+CONC+1d10)"}
              </button>
              <button type="button" class="cpr-nd-btn is-danger" data-action="gmBlackIceAttack" ${target?.blackIce ? "" : "disabled"}>
                <i class="fa-solid fa-skull" aria-hidden="true"></i> ${ru ? "АТАКА ЧЁРНОГО ЛЬДА" : "BLACK ICE ATTACK"}
              </button>
              <button type="button" class="cpr-nd-btn" data-action="gmClearLockout" ${target?.status === NET_CONNECTION_STATUS.LOCKED ? "" : "disabled"}>
                ${ru ? "Снять блок 60м" : "Clear 60m Lock"}
              </button>
              <button type="button" class="cpr-nd-btn" data-action="gmToggleShardCover" ${target ? "" : "disabled"}>
                ${target?.shardSlotCovered ? (ru ? "Крышка щепок: ЗАКР" : "Shard Cover: ON") : ru ? "Крышка щепок: ОТКР" : "Shard Cover: OFF"}
              </button>
              ${
                target?.isVirtual
                  ? `<button type="button" class="cpr-nd-btn is-danger" data-action="gmDeleteVirtual">${ru ? "Удалить цель" : "Delete Target"}</button>`
                  : ""
              }
            </div>
          </div>

          <div class="cpr-nd-gm-section">
            <div class="cpr-nd-gm-lbl">${ru ? "ПРЕСЕТЫ ВРАГОВ (ТЕАТР РАЗУМА):" : "ENEMY PRESETS (THEATER OF THE MIND):"}</div>
            <div class="cpr-nd-gm-presets">${presetsHtml}</div>
          </div>

          <form class="cpr-nd-gm-box cpr-nd-gm-form" data-gm-custom-form>
            <div class="cpr-nd-gm-lbl">${ru ? "СОЗДАТЬ СВОЮ ВИРТУАЛЬНУЮ ЦЕЛЬ:" : "CREATE CUSTOM VIRTUAL TARGET:"}</div>
            <div class="cpr-nd-gm-grid">
              <label><span>${ru ? "ИМЯ" : "NAME"}</span><input type="text" name="name" placeholder="${ru ? "Боец Мальстрёма" : "Maelstrom Ganger"}" /></label>
              <label><span>HP</span><input type="number" name="hp" min="5" max="100" value="35" /></label>
              <label><span>${ru ? "ВОЛЯ" : "WILL"}</span><input type="number" name="will" min="1" max="10" value="6" /></label>
              <label><span>${ru ? "КОНЦ." : "CONC"}</span><input type="number" name="conc" min="0" max="10" value="3" /></label>
              <label><span>${ru ? "ИНТРА-ЛЁД" : "SELF-ICE"}</span>
                <select name="intraIce">
                  <option value="0">0</option>
                  <option value="1">1 (DV 6)</option>
                  <option value="2" selected>2 (DV 8)</option>
                  <option value="3">3 (DV 10)</option>
                </select>
              </label>
              <label class="cpr-nd-gm-chk"><input class="cpr-nd-checkbox" type="checkbox" name="blackIce" /><span>${ru ? "Чёрный ЛЁД" : "Black ICE"}</span></label>
            </div>
            <button type="button" class="cpr-nd-btn is-primary" data-action="gmCreateCustom">+ ${ru ? "ДОБАВИТЬ НА АРЕНУ" : "ADD TO ARENA"}</button>
          </form>
        </div>
      </div>
    `;
  }

  return html;
}
