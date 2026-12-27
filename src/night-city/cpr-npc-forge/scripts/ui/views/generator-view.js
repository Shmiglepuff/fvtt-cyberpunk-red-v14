/**
 * Tab 2: Procedural Corebook NPC Generator (13 Archetypes × 18 Factions × 5 Threat Tiers).
 */

import { ARCHETYPES, FACTIONS, THREAT_TIERS } from "../../data/corebook-rules.js";
import { escapeHtml } from "../../engine/utils.js";
import { renderStatblockCard } from "./statblock-card.js";

export function renderGeneratorView(ctx) {
  const { lang, t, genConfig, generatedBlueprint, agentActive } = ctx;

  return `
    <div class="cpr-f-split">
      <section class="cpr-f-left-col cpr-f-gen-panel">
        <div class="cpr-f-form">
          <label class="cpr-f-field">
            <span>${escapeHtml(t("CPR_FORGE.gen.archetype", "Цель / Архетип НПС"))}</span>
            <select data-gen-field="archetypeId">
              ${ARCHETYPES.map(
                (a) => `<option value="${escapeHtml(a.id)}" ${genConfig.archetypeId === a.id ? "selected" : ""}>${escapeHtml(lang === "en" ? a.en : a.ru)}</option>`,
              ).join("")}
            </select>
          </label>

          <label class="cpr-f-field">
            <span>${escapeHtml(t("CPR_FORGE.gen.faction", "Фракция"))}</span>
            <select data-gen-field="factionId">
              ${FACTIONS.filter((f) => f.id !== "core").map(
                (f) => `<option value="${escapeHtml(f.id)}" ${genConfig.factionId === f.id ? "selected" : ""}>${escapeHtml(lang === "en" ? f.en : f.ru)}</option>`,
              ).join("")}
            </select>
          </label>

          <label class="cpr-f-field">
            <span>${escapeHtml(t("CPR_FORGE.gen.tier", "Уровень угрозы (Корбук)"))}</span>
            <div class="cpr-f-tier-grid">
              ${THREAT_TIERS.map(
                (tr) => `
                  <button
                    type="button"
                    class="cpr-f-tier-btn ${genConfig.tierId === tr.id ? "is-active" : ""}"
                    style="--tier-color: ${escapeHtml(tr.color)}"
                    data-gen-tier="${escapeHtml(tr.id)}"
                  >
                    <strong>${escapeHtml(lang === "en" ? tr.shortEn : tr.shortRu)}</strong>
                    <small>База ${tr.combatBase} · SP ${tr.defaultSp}</small>
                  </button>
                `,
              ).join("")}
            </div>
          </label>

          <div class="cpr-f-two-col">
            <label class="cpr-f-field">
              <span>${escapeHtml(t("CPR_FORGE.gen.era", "Эпоха"))}</span>
              <select data-gen-field="era">
                <option value="2077" ${genConfig.era === "2077" ? "selected" : ""}>2077 (CEMK + Core)</option>
                <option value="red2045" ${genConfig.era === "red2045" ? "selected" : ""}>RED 2045 (Core)</option>
              </select>
            </label>
            <label class="cpr-f-field">
              <span>${escapeHtml(t("CPR_FORGE.gen.sheetType", "Тип чарника"))}</span>
              <select data-gen-field="sheetType">
                <option value="auto" ${genConfig.sheetType === "auto" ? "selected" : ""}>Авто</option>
                <option value="mook" ${genConfig.sheetType === "mook" ? "selected" : ""}>Mook (быстрый)</option>
                <option value="character" ${genConfig.sheetType === "character" ? "selected" : ""}>Character (полный)</option>
              </select>
            </label>
          </div>

          <div class="cpr-f-two-col">
            <label class="cpr-f-field">
              <span>${escapeHtml(t("CPR_FORGE.gen.count", "Количество"))}</span>
              <select data-gen-field="count">
                ${[1, 2, 3, 4, 5, 6]
                  .map((n) => `<option value="${n}" ${Number(genConfig.count) === n ? "selected" : ""}>×${n}</option>`)
                  .join("")}
              </select>
            </label>
            <label class="cpr-f-field">
              <span>${escapeHtml(t("CPR_FORGE.gen.customName", "Имя (опц.)"))}</span>
              <input type="text" value="${escapeHtml(genConfig.customName)}" placeholder="Случайное имя..." data-gen-name>
            </label>
          </div>

          <label class="cpr-f-check">
            <input type="checkbox" ${genConfig.includeLifepath ? "checked" : ""} data-gen-check="includeLifepath">
            <span>${escapeHtml(t("CPR_FORGE.gen.lifepath", "Генерировать внешность, характер и крючок"))}</span>
          </label>
          <label class="cpr-f-check">
            <input type="checkbox" ${genConfig.placeOnScene ? "checked" : ""} data-gen-check="placeOnScene">
            <span>${escapeHtml(t("CPR_FORGE.gen.placeTokens", "Сразу выставить токены на активную сцену"))}</span>
          </label>
          ${
            agentActive
              ? `<label class="cpr-f-check">
                  <input type="checkbox" ${genConfig.syncToAgent ? "checked" : ""} data-gen-check="syncToAgent">
                  <span>${escapeHtml(t("CPR_FORGE.gen.addPhone", "Добавить в контакты Агента (телефон)"))}</span>
                </label>`
              : ""
          }
        </div>
      </section>

      <section class="cpr-f-right-col">
        ${renderStatblockCard(generatedBlueprint, { t, lang, mode: "generator", agentActive })}
      </section>
    </div>
  `;
}
