/**
 * Tab 1: Canon Cyberpunk RED Corebook + 2077 Pregen Registry (30 Pregens).
 */

import { FACTIONS, PURPOSE_CATEGORIES, THREAT_TIERS } from "../../data/corebook-rules.js";
import { ALL_PREGENS } from "../../data/encounters.js";
import { hydrateNpcBlueprint } from "../../engine/npc-generator.js";
import { escapeHtml } from "../../engine/utils.js";
import { renderStatblockCard } from "./statblock-card.js";

export function filterPregens({ search = "", purpose = "all", faction = "all", tier = "all" } = {}) {
  const q = String(search || "").trim().toLowerCase();
  return ALL_PREGENS.filter((p) => {
    if (purpose !== "all" && p.purpose !== purpose) return false;
    if (faction !== "all" && p.faction !== faction) return false;
    if (tier !== "all" && p.tier !== tier) return false;
    if (!q) return true;
    const hay = [
      p.nameRu,
      p.nameEn,
      p.role,
      p.source,
      p.tacticsRu,
      ...(p.weapons || []),
      ...(p.cyberware || []),
    ]
      .join(" ")
      .toLowerCase();
    return hay.includes(q);
  }).map((p) => hydrateNpcBlueprint(p));
}

export function renderRegistryView(ctx) {
  const { lang, t, filters, selectedPregenId, agentActive } = ctx;
  const list = filterPregens(filters);
  const selected = list.find((p) => p.id === selectedPregenId) || list[0] || null;

  return `
    <div class="cpr-f-split">
      <section class="cpr-f-left-col">
        <div class="cpr-f-filter-bar">
          <div class="cpr-f-search-wrap">
            <i class="fa-solid fa-magnifying-glass"></i>
            <input
              type="search"
              value="${escapeHtml(filters.search)}"
              placeholder="${escapeHtml(t("CPR_FORGE.filters.search", "Поиск..."))}"
              data-reg-search
            >
          </div>

          <div class="cpr-f-purpose-pills">
            ${PURPOSE_CATEGORIES.map(
              (c) => `
                <button type="button" class="cpr-f-pill ${filters.purpose === c.id ? "is-active" : ""}" data-reg-purpose="${escapeHtml(c.id)}">
                  ${escapeHtml(lang === "en" ? c.en : c.ru)}
                </button>
              `,
            ).join("")}
          </div>

          <div class="cpr-f-select-row">
            <select data-reg-faction>
              <option value="all">${escapeHtml(t("CPR_FORGE.filters.allFactions", "Все фракции"))}</option>
              ${FACTIONS.map(
                (f) => `<option value="${escapeHtml(f.id)}" ${filters.faction === f.id ? "selected" : ""}>${escapeHtml(lang === "en" ? f.en : f.ru)}</option>`,
              ).join("")}
            </select>
            <select data-reg-tier>
              <option value="all">${escapeHtml(t("CPR_FORGE.filters.allTiers", "Все уровни"))}</option>
              ${THREAT_TIERS.map(
                (tr) => `<option value="${escapeHtml(tr.id)}" ${filters.tier === tr.id ? "selected" : ""}>${escapeHtml(lang === "en" ? tr.en : tr.ru)}</option>`,
              ).join("")}
            </select>
          </div>
        </div>

        <div class="cpr-f-count-line">
          <span>Найдено прегенов: <strong>${list.length}</strong> из ${ALL_PREGENS.length}</span>
        </div>

        <div class="cpr-f-list">
          ${
            list.length === 0
              ? `<div class="cpr-f-empty"><i class="fa-solid fa-filter-circle-xmark"></i><p>Нет прегенов по фильтру</p></div>`
              : list
                  .map((p) => {
                    const active = selected && p.id === selected.id;
                    const primaryW = (p.weapons || [])[0] || "—";
                    return `
                      <button
                        type="button"
                        class="cpr-f-row ${active ? "is-selected" : ""}"
                        style="--tier-color: ${escapeHtml(p.tierMeta.color)}"
                        data-select-pregen="${escapeHtml(p.id)}"
                      >
                        <div class="cpr-f-row-top">
                          <strong class="cpr-f-row-name">${escapeHtml(lang === "en" ? p.nameEn : p.nameRu)}</strong>
                          <span class="cpr-f-row-tier">${escapeHtml(lang === "en" ? p.tierMeta.shortEn : p.tierMeta.shortRu)}</span>
                        </div>
                        <div class="cpr-f-row-meta">
                          <span>${escapeHtml(lang === "en" ? p.factionMeta.en : p.factionMeta.ru)}</span>
                          <span>ОЗ ${p.derived.hp} · SP ${p.armor?.sp ?? 0}${p.derived.canDodgeBullets ? " · ⚡" : ""}</span>
                        </div>
                        <div class="cpr-f-row-sub">${escapeHtml(primaryW)} · ${escapeHtml(p.role)} ${p.roleRank || ""}</div>
                      </button>
                    `;
                  })
                  .join("")
          }
        </div>
      </section>

      <section class="cpr-f-right-col">
        ${renderStatblockCard(selected, { t, lang, mode: "registry", agentActive })}
      </section>
    </div>
  `;
}
