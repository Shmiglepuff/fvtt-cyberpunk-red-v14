/**
 * GM Control Deck View (GM Only):
 * 1. Blackwall Signal Jammer (global or per-player communication lockdown!)
 * 2. Living Night City Rumor Generator (instant CitiNet NPC post / N54 bulletin)
 * 3. Anonymous Breach Terminal (0x4F9C)
 * 4. Scripted Drafts / Triggers (prep messages, posts, news ahead of session -> 1-click Fire!)
 */

import { NIGHT_CITY_DISTRICTS } from "../../data/constants.js";
import { normalizeJammer } from "../../state/gm-tools-store.js";
import { escapeHtml } from "../../state/utils.js";

export function renderGmDeckView(ctx) {
  const { lang, t, worldState, contacts, contactsById } = ctx;
  const jam = normalizeJammer(worldState.jammer);
  const players = contacts.filter((c) => c.kind === "player");
  const drafts = [...(worldState.gmDrafts ?? [])].sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));

  return `
    <div class="cpr-app-view cpr-gm-deck-view">
      <header class="cpr-view-header">
        <h2 class="cpr-view-title">${escapeHtml(t("CPR_AGENT.gmDeck.title", "ПУЛЬТ ГМА // NETWATCH"))}</h2>
        <button type="button" class="cpr-primary-btn is-crimson" data-action="open-new-draft">
          <i class="fa-solid fa-bolt" aria-hidden="true"></i>
          <span>${escapeHtml(t("CPR_AGENT.gmDeck.newDraft", "Заготовка"))}</span>
        </button>
      </header>

      <div class="cpr-scroll-body">
        <button type="button" class="cpr-primary-btn is-gold" data-nw-open>NETWATCH · Сценарии</button>
        <button type="button" class="cpr-primary-btn" data-dn="admin">Даркнет и чёрный рынок</button>
        <section class="cpr-gm-card ${jam.allJammed ? "is-alert" : ""}">
          <div class="cpr-gm-card-head">
            <i class="fa-solid fa-tower-cell" aria-hidden="true"></i>
            <h3>${escapeHtml(t("CPR_AGENT.gmDeck.jammerTitle", "ГЛУШИЛКА // BLACKWALL JAM"))}</h3>
          </div>
          <p class="cpr-gm-card-desc">${escapeHtml(t("CPR_AGENT.gmDeck.jammerDesc", "Блокирует отправку сообщений и звонки на Агентах игроков."))}</p>
          <button
            type="button"
            class="cpr-primary-btn is-full ${jam.allJammed ? "is-gold" : "is-crimson"}"
            data-action="toggle-jam-all"
          >
            <i class="fa-solid ${jam.allJammed ? "fa-signal" : "fa-ban"}" aria-hidden="true"></i>
            <span>${escapeHtml(jam.allJammed ? t("CPR_AGENT.gmDeck.unjamAll", "Снять глобальную глушилку") : t("CPR_AGENT.gmDeck.jamAll", "Заглушить всю группу"))}</span>
          </button>

          ${
            players.length
              ? `<div class="cpr-jam-players">
                  ${players
                    .map((p) => {
                      const jammed = jam.allJammed || jam.jammedIds.includes(p.id);
                      return `
                        <button type="button" class="cpr-jam-chip ${jammed ? "is-jammed" : ""}" data-toggle-jam-persona="${escapeHtml(p.id)}">
                          <i class="fa-solid ${jammed ? "fa-ban" : "fa-wifi"}"></i>
                          <span>${escapeHtml(p.name)}</span>
                        </button>
                      `;
                    })
                    .join("")}
                </div>`
              : ""
          }
        </section>

        <section class="cpr-gm-card">
          <div class="cpr-gm-card-head">
            <i class="fa-solid fa-city" aria-hidden="true"></i>
            <h3>${escapeHtml(t("CPR_AGENT.gmDeck.livingCityTitle", "ЖИВОЙ НАЙТ-СИТИ // СЛУХИ"))}</h3>
          </div>
          <div class="cpr-rumor-controls">
            <select class="cpr-compact-select" data-rumor-district>
              <option value="">${escapeHtml(t("CPR_AGENT.gmDeck.anyDistrict", "Любой район"))}</option>
              ${NIGHT_CITY_DISTRICTS.map((d) => `<option value="${d.id}">${escapeHtml(lang === "ru" ? d.ru : d.en)}</option>`).join("")}
            </select>
            <div class="cpr-rumor-btns">
              <button type="button" class="cpr-chip-btn is-cyan" data-spawn-rumor="post">
                <i class="fa-solid fa-globe"></i>
                <span>${escapeHtml(t("CPR_AGENT.gmDeck.spawnPost", "Пост НПС"))}</span>
              </button>
              <button type="button" class="cpr-chip-btn is-gold" data-spawn-rumor="news">
                <i class="fa-solid fa-tower-broadcast"></i>
                <span>${escapeHtml(t("CPR_AGENT.gmDeck.spawnNews", "Сводка N54"))}</span>
              </button>
            </div>
          </div>
        </section>

        <section class="cpr-gm-card">
          <div class="cpr-gm-card-head">
            <i class="fa-solid fa-skull-crossbones" aria-hidden="true"></i>
            <h3>${escapeHtml(t("CPR_AGENT.gmDeck.breachTitle", "АНОНИМНЫЙ ВЗЛОМ 0x4F9C"))}</h3>
          </div>
          <button type="button" class="cpr-chip-btn is-danger" data-action="open-breach-modal">
            <i class="fa-solid fa-terminal"></i>
            <span>${escapeHtml(t("CPR_AGENT.gmDeck.sendBreach", "Отправить взломанное сообщение"))}</span>
          </button>
        </section>

        <div class="cpr-section-label">${escapeHtml(t("CPR_AGENT.gmDeck.draftsTitle", "СЦЕНАРНЫЕ ЗАГОТОВКИ"))} (${drafts.length})</div>

        ${
          drafts.length === 0
            ? `<div class="cpr-empty-state"><p>${escapeHtml(t("CPR_AGENT.gmDeck.noDrafts", "Заготовок пока нет."))}</p></div>`
            : drafts
                .map((d) => {
                  const sender = contactsById.get(d.senderId);
                  const kindLabel =
                    d.kind === "breach"
                      ? "0x4F9C BREACH"
                      : d.kind === "news"
                        ? "N54 NEWS"
                        : d.kind === "post"
                          ? `CITINET · ${sender?.name || "NPC"}`
                          : `ЧАТ · ${sender?.name || "NPC"}`;
                  return `
                    <article class="cpr-draft-card is-${escapeHtml(d.kind)}">
                      <div class="cpr-draft-card-top">
                        <span class="cpr-draft-kind">${escapeHtml(kindLabel)}</span>
                        <button type="button" class="cpr-micro-btn is-danger" data-delete-draft="${escapeHtml(d.id)}" title="Delete">
                          <i class="fa-solid fa-trash"></i>
                        </button>
                      </div>
                      <strong class="cpr-draft-title">${escapeHtml(d.label)}</strong>
                      <p class="cpr-draft-body">${escapeHtml(d.text)}</p>
                      <button type="button" class="cpr-primary-btn is-full" data-fire-draft="${escapeHtml(d.id)}">
                        <i class="fa-solid fa-play" aria-hidden="true"></i>
                        <span>${escapeHtml(t("CPR_AGENT.gmDeck.fireNow", "Запустить сейчас"))}</span>
                      </button>
                    </article>
                  `;
                })
                .join("")
        }
      </div>
    </div>
  `;
}
