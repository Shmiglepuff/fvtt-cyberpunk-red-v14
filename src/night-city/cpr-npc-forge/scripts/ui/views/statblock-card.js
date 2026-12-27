/**
 * Shared Cyberpunk 2077 Stat-Block Inspector Card for both Registry & Procedural Generator.
 */

import { STAT_KEYS } from "../../data/corebook-rules.js";
import { escapeHtml, formatEb } from "../../engine/utils.js";

export function renderStatblockCard(bp, { t, lang, mode = "registry", agentActive = false } = {}) {
  if (!bp) {
    return `<div class="cpr-f-empty"><i class="fa-solid fa-user-secret"></i><p>Выберите преген слева</p></div>`;
  }
  const d = bp.derived;
  const title = lang === "en" ? bp.nameEn || bp.nameRu : bp.nameRu;
  const factionLabel = lang === "en" ? bp.factionMeta?.en : bp.factionMeta?.ru;
  const tierLabel = lang === "en" ? bp.tierMeta?.shortEn : bp.tierMeta?.shortRu;
  const tierColor = bp.tierMeta?.color || "#38f6ff";

  const hasLifepath = Boolean(bp.appearanceRu || bp.quirkRu || bp.motivationRu || bp.hookRu || bp.lootEb);
  const cyberExtras = [
    ...(bp.cyberware || []),
    ...(bp.programs || []).map((p) => `ICE/Prog: ${p}`),
    ...(bp.drugs || []).map((dr) => `Препарат: ${dr}`),
  ];

  return `
    <div class="cpr-f-detail-shell" style="--tier-color: ${escapeHtml(tierColor)}">
      <div class="cpr-f-detail-scroll">
        <div class="cpr-f-detail">
      <div class="cpr-f-detail-head">
        <div class="cpr-f-detail-title-wrap">
          <div class="cpr-f-badges">
            <span class="cpr-f-tier-badge">${escapeHtml(tierLabel)}</span>
            <span class="cpr-f-faction-badge" style="--fac-color: ${escapeHtml(bp.factionMeta?.color || "#38f6ff")}">${escapeHtml(factionLabel)}</span>
            <span class="cpr-f-meta-pill">${escapeHtml(bp.role || "Solo")} ${bp.roleRank > 0 ? bp.roleRank : ""}</span>
            <span class="cpr-f-meta-pill is-dim">${escapeHtml(bp.sheetType === "character" ? "Character" : "Mook")}</span>
          </div>
          <h3 class="cpr-f-detail-name">${escapeHtml(title)}</h3>
          <div class="cpr-f-detail-src">${escapeHtml(bp.source || "")}</div>
        </div>
      </div>

      <div class="cpr-f-vitals">
        <div class="cpr-f-vital is-hp">
          <span>${escapeHtml(t("CPR_FORGE.stats.hp", "ОЗ"))} / ${escapeHtml(t("CPR_FORGE.stats.sw", "ТР"))}</span>
          <strong>${d.hp} <small>/ ${d.seriouslyWounded}</small></strong>
        </div>
        <div class="cpr-f-vital is-sp">
          <span>${escapeHtml(t("CPR_FORGE.stats.sp", "БРОНЯ"))} SP</span>
          <strong>${bp.armor?.sp ?? 0}</strong>
        </div>
        <div class="cpr-f-vital is-hum ${d.cyberpsychosis ? "is-psycho" : ""}">
          <span>${escapeHtml(t("CPR_FORGE.stats.hum", "ЧЛ"))}</span>
          <strong>${d.humanity}<small>/${d.humanityMax}</small></strong>
        </div>
        <div class="cpr-f-vital">
          <span>ХОД / БЕГ</span>
          <strong>${d.walk}м <small>/ ${d.run}м</small></strong>
        </div>
        ${
          d.canDodgeBullets
            ? `<div class="cpr-f-dodge-pill"><i class="fa-solid fa-bolt"></i> ${escapeHtml(t("CPR_FORGE.stats.dodge", "Уклонение от пуль"))}</div>`
            : ""
        }
      </div>

      <div class="cpr-f-stats-grid">
        ${STAT_KEYS.map((k) => {
          const val = k === "emp" ? d.empCurrent : bp.stats[k];
          const high = Number(val) >= 8;
          return `
            <div class="cpr-f-stat-cell ${high ? "is-high" : ""}">
              <span>${escapeHtml(t(`CPR_FORGE.stats.${k}`, k.toUpperCase()))}</span>
              <strong>${val}</strong>
            </div>
          `;
        }).join("")}
      </div>

      <div class="cpr-f-block">
        <div class="cpr-f-block-label">${escapeHtml(t("CPR_FORGE.sections.skills", "Ключевые базы навыков"))}</div>
        <div class="cpr-f-pills">
          ${
            bp.topSkills.length
              ? bp.topSkills
                  .map(
                    (s) =>
                      `<span class="cpr-f-skill-pill"><em>${escapeHtml(lang === "en" ? s.en : s.ru)}</em> <strong>${s.base}</strong></span>`,
                  )
                  .join("")
              : `<span class="cpr-f-muted">—</span>`
          }
        </div>
      </div>

      <div class="cpr-f-two-blocks">
        <div class="cpr-f-block">
          <div class="cpr-f-block-label">${escapeHtml(t("CPR_FORGE.sections.arsenal", "Оружие и броня"))}</div>
          <div class="cpr-f-pills">
            ${(bp.weapons || []).map((w) => `<span class="cpr-f-item-pill is-weapon"><i class="fa-solid fa-crosshairs"></i> ${escapeHtml(w)}</span>`).join("")}
            ${bp.armor?.body ? `<span class="cpr-f-item-pill is-armor"><i class="fa-solid fa-shield-halved"></i> ${escapeHtml(bp.armor.body)} (SP ${bp.armor.sp})</span>` : ""}
          </div>
        </div>
        <div class="cpr-f-block">
          <div class="cpr-f-block-label">${escapeHtml(t("CPR_FORGE.sections.cyberware", "Хром, дека и препараты"))}</div>
          <div class="cpr-f-pills">
            ${
              cyberExtras.length
                ? cyberExtras.map((c) => `<span class="cpr-f-item-pill is-cyber"><i class="fa-solid fa-microchip"></i> ${escapeHtml(c)}</span>`).join("")
                : `<span class="cpr-f-muted">Без боевого хрома</span>`
            }
          </div>
        </div>
      </div>

      ${
        bp.tacticsRu
          ? `<div class="cpr-f-tactics">
              <div class="cpr-f-block-label"><i class="fa-solid fa-chess-knight"></i> ${escapeHtml(t("CPR_FORGE.sections.tactics", "Тактика ГМа"))}</div>
              <p>${escapeHtml(bp.tacticsRu)}</p>
            </div>`
          : ""
      }

      ${
        hasLifepath
          ? `<div class="cpr-f-lifepath">
              <div class="cpr-f-block-label"><i class="fa-solid fa-id-card"></i> ${escapeHtml(t("CPR_FORGE.sections.lifepath", "Образ, крючок и лут"))}</div>
              ${bp.appearanceRu ? `<p><strong>Внешность:</strong> ${escapeHtml(bp.appearanceRu)}</p>` : ""}
              ${bp.quirkRu ? `<p><strong>Привычка:</strong> ${escapeHtml(bp.quirkRu)}</p>` : ""}
              ${bp.motivationRu ? `<p><strong>Мотивация:</strong> ${escapeHtml(bp.motivationRu)}</p>` : ""}
              ${bp.hookRu ? `<p><strong>Крючок:</strong> ${escapeHtml(bp.hookRu)}</p>` : ""}
              <p><strong>Лут:</strong> <span class="cpr-f-gold">${escapeHtml(formatEb(bp.lootEb || 0))}</span>${bp.pocketLootRu ? ` · ${escapeHtml(bp.pocketLootRu)}` : ""}</p>
            </div>`
          : ""
      }
        </div>
      </div>

      <div class="cpr-f-detail-actions">
        ${
          mode === "registry"
            ? `
              <button type="button" class="cpr-f-btn is-primary" data-spawn-pregen="${escapeHtml(bp.id)}">
                <i class="fa-solid fa-user-plus"></i>
                <span>${escapeHtml(t("CPR_FORGE.actions.spawnOne", "Создать в Foundry"))}</span>
              </button>
              <button type="button" class="cpr-f-btn is-gold" data-spawn-pregen-scene="${escapeHtml(bp.id)}">
                <i class="fa-solid fa-location-crosshairs"></i>
                <span>${escapeHtml(t("CPR_FORGE.actions.spawnScene", "На сцену"))}</span>
              </button>
              <button type="button" class="cpr-f-btn" data-spawn-pregen-squad="${escapeHtml(bp.id)}">
                <i class="fa-solid fa-users"></i>
                <span>${escapeHtml(t("CPR_FORGE.actions.spawnSquad", "Отряд ×3"))}</span>
              </button>
              <button type="button" class="cpr-f-btn" data-whisper-pregen="${escapeHtml(bp.id)}">
                <i class="fa-solid fa-comment-dots"></i>
                <span>${escapeHtml(t("CPR_FORGE.actions.whisperGm", "Карточку ГМу"))}</span>
              </button>
              ${
                agentActive
                  ? `<button type="button" class="cpr-f-btn is-cyan" data-sync-pregen-phone="${escapeHtml(bp.id)}">
                      <i class="fa-solid fa-mobile-screen-button"></i>
                      <span>${escapeHtml(t("CPR_FORGE.actions.syncPhone", "В телефон"))}</span>
                    </button>`
                  : ""
              }
            `
            : `
              <button type="button" class="cpr-f-btn is-primary" data-spawn-generated>
                <i class="fa-solid fa-hammer"></i>
                <span>${escapeHtml(t("CPR_FORGE.actions.spawnOne", "Создать в Foundry"))}</span>
              </button>
              <button type="button" class="cpr-f-btn is-gold" data-reroll-generated>
                <i class="fa-solid fa-dice"></i>
                <span>${escapeHtml(t("CPR_FORGE.actions.reroll", "Сгенерировать заново"))}</span>
              </button>
              <button type="button" class="cpr-f-btn" data-whisper-generated>
                <i class="fa-solid fa-comment-dots"></i>
                <span>${escapeHtml(t("CPR_FORGE.actions.whisperGm", "Карточку ГМу"))}</span>
              </button>
            `
        }
      </div>
    </div>
  `;
}
