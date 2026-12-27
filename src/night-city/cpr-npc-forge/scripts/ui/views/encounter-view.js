/**
 * Tab 3: Encounter & Squad Builder (10 Night City / Dogtown Scenarios scaled to Party Size & Difficulty).
 */

import { FACTION_MAP, THREAT_TIER_MAP } from "../../data/corebook-rules.js";
import { buildScaledEncounter, ENCOUNTER_PRESETS } from "../../data/encounters.js";
import { hydrateNpcBlueprint } from "../../engine/npc-generator.js";
import { escapeHtml } from "../../engine/utils.js";

export function renderEncounterView(ctx) {
  const { lang, t, encConfig } = ctx;
  const scaled = buildScaledEncounter(encConfig.presetId, {
    partySize: encConfig.partySize,
    difficulty: encConfig.difficulty,
  });

  const diffs = [
    { id: "easy", label: t("CPR_FORGE.enc.easy", "Лёгкая") },
    { id: "standard", label: t("CPR_FORGE.enc.standard", "Стандартная") },
    { id: "hard", label: t("CPR_FORGE.enc.hard", "Опасная") },
    { id: "deadly", label: t("CPR_FORGE.enc.deadly", "Смертельная") },
  ];

  return `
    <div class="cpr-f-split">
      <section class="cpr-f-left-col">
        <div class="cpr-f-filter-bar">
          <div class="cpr-f-two-col">
            <label class="cpr-f-field">
              <span>${escapeHtml(t("CPR_FORGE.enc.partySize", "Игроков в группе"))}</span>
              <select data-enc-party>
                ${[2, 3, 4, 5, 6]
                  .map((n) => `<option value="${n}" ${Number(encConfig.partySize) === n ? "selected" : ""}>${n} игроков</option>`)
                  .join("")}
              </select>
            </label>
            <label class="cpr-f-field">
              <span>${escapeHtml(t("CPR_FORGE.enc.difficulty", "Сложность сцены"))}</span>
              <select data-enc-diff>
                ${diffs
                  .map((d) => `<option value="${d.id}" ${encConfig.difficulty === d.id ? "selected" : ""}>${escapeHtml(d.label)}</option>`)
                  .join("")}
              </select>
            </label>
          </div>
        </div>

        <div class="cpr-f-list">
          ${ENCOUNTER_PRESETS.map((p) => {
            const fac = FACTION_MAP[p.faction] || FACTION_MAP.street;
            const active = p.id === scaled.preset.id;
            return `
              <button
                type="button"
                class="cpr-f-row ${active ? "is-selected" : ""}"
                style="--tier-color: ${escapeHtml(fac.color)}"
                data-select-enc="${escapeHtml(p.id)}"
              >
                <div class="cpr-f-row-top">
                  <strong class="cpr-f-row-name">${escapeHtml(lang === "en" ? p.nameEn : p.nameRu)}</strong>
                  <span class="cpr-f-row-tier">${escapeHtml(fac.tag)}</span>
                </div>
                <div class="cpr-f-row-sub">${escapeHtml(p.districtRu)}</div>
              </button>
            `;
          }).join("")}
        </div>
      </section>

      <section class="cpr-f-right-col">
        <div class="cpr-f-detail-shell" style="--tier-color: #fcee0a">
          <div class="cpr-f-detail-scroll">
            <div class="cpr-f-detail">
          <div class="cpr-f-detail-head">
            <div class="cpr-f-detail-title-wrap">
              <div class="cpr-f-badges">
                <span class="cpr-f-tier-badge">${escapeHtml(scaled.preset.districtRu)}</span>
                <span class="cpr-f-meta-pill">${scaled.totalCount} врагов</span>
                <span class="cpr-f-meta-pill is-dim">${scaled.partySize} PC</span>
              </div>
              <h3 class="cpr-f-detail-name">${escapeHtml(lang === "en" ? scaled.preset.nameEn : scaled.preset.nameRu)}</h3>
              <p class="cpr-f-enc-summary">${escapeHtml(scaled.preset.summaryRu)}</p>
            </div>
          </div>

          <div class="cpr-f-block">
            <div class="cpr-f-block-label">${escapeHtml(t("CPR_FORGE.enc.roster", "Состав отряда"))}</div>
            <div class="cpr-f-roster-list">
              ${scaled.units
                .map(({ pregen, count }) => {
                  const bp = hydrateNpcBlueprint(pregen);
                  const tier = THREAT_TIER_MAP[bp.tier];
                  return `
                    <div class="cpr-f-roster-row" style="--tier-color: ${escapeHtml(tier?.color || "#38f6ff")}">
                      <span class="cpr-f-roster-count">×${count}</span>
                      <div class="cpr-f-roster-info">
                        <strong>${escapeHtml(lang === "en" ? bp.nameEn : bp.nameRu)}</strong>
                        <small>${escapeHtml(tier?.shortRu || "")} · ОЗ ${bp.derived.hp} · SP ${bp.armor?.sp ?? 0} · ${escapeHtml((bp.weapons || [])[0] || "—")}</small>
                      </div>
                      <button type="button" class="cpr-f-mini-btn" data-jump-pregen="${escapeHtml(bp.id)}" title="Статблок">
                        <i class="fa-solid fa-eye"></i>
                      </button>
                    </div>
                  `;
                })
                .join("")}
            </div>
          </div>
            </div>
          </div>

          <div class="cpr-f-detail-actions">
            <button type="button" class="cpr-f-btn is-primary" data-spawn-encounter="folder">
              <i class="fa-solid fa-users-gear"></i>
              <span>${escapeHtml(t("CPR_FORGE.actions.spawnEncounter", "Заспавнить весь отряд"))}</span>
            </button>
            <button type="button" class="cpr-f-btn is-gold" data-spawn-encounter="scene">
              <i class="fa-solid fa-location-crosshairs"></i>
              <span>${escapeHtml(t("CPR_FORGE.actions.spawnEncounterScene", "Весь отряд на сцену"))}</span>
            </button>
          </div>
        </div>
      </section>
    </div>
  `;
}
