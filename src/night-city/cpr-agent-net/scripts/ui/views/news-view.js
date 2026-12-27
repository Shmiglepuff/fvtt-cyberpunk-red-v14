/**
 * N54 / WNS / Dogtown Screamsheets Broadcast View.
 */

import { N54_CHANNELS, NEWS_PRIORITIES, NIGHT_CITY_DISTRICTS } from "../../data/constants.js";
import { escapeHtml, formatRelativeTime, safeMediaUrl } from "../../state/utils.js";
import { localLinks } from "../web-links.js";

function getChannel(channelId, lang) {
  const ch = N54_CHANNELS.find((c) => c.id === channelId) || N54_CHANNELS[0];
  return {
    label: lang === "ru" ? ch.labelRu : ch.labelEn,
    accent: ch.accent,
  };
}

function getDistrictLabel(districtId, lang) {
  const d = NIGHT_CITY_DISTRICTS.find((x) => x.id === districtId);
  return d ? (lang === "ru" ? d.ru : d.en) : districtId || "Night City";
}

function getPriorityLabel(priority, t) {
  switch (priority) {
    case NEWS_PRIORITIES.BREAKING:
      return t("CPR_AGENT.news.breakingBadge", "BREAKING");
    case NEWS_PRIORITIES.RUMOR:
      return t("CPR_AGENT.news.rumorBadge", "RUMOR");
    case NEWS_PRIORITIES.GIG:
      return t("CPR_AGENT.news.gigBadge", "GIG");
    default:
      return t("CPR_AGENT.news.cityBadge", "CITY");
  }
}

export function renderNewsView(ctx) {
  const { lang, t, worldState, isGM } = ctx;
  const items = [...(worldState.news ?? [])].sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0));

  return `
    <div class="cpr-app-view cpr-news-view">
      <header class="cpr-view-header">
        <div class="cpr-view-title-group">
          <h2 class="cpr-view-title"><b>N54</b> ${escapeHtml(t("CPR_AGENT.news.title", "N54 // SCREAMSHEETS").replace(/^N54\s*(?:\/\/)?\s*/, ""))}</h2>
        </div>
        ${
          isGM
            ? `<button type="button" class="cpr-primary-btn is-crimson" data-action="open-new-news">
                <i class="fa-solid fa-tower-broadcast" aria-hidden="true"></i>
                <span>${escapeHtml(t("CPR_AGENT.news.newBulletin", "+ N54").replace(/^\+\s*/, ""))}</span>
              </button>`
            : ""
        }
      </header>

      <div class="cpr-scroll-body">
        ${
          items.length === 0
            ? `<div class="cpr-empty-state"><i class="fa-solid fa-tower-broadcast"></i><p>${escapeHtml(t("CPR_AGENT.news.empty", "No broadcasts yet."))}</p></div>`
            : items
                .map((item) => {
                  const ch = getChannel(item.channelId, lang);
                  const img = safeMediaUrl(item.image);
                  const isBreaking = item.priority === NEWS_PRIORITIES.BREAKING;

                  return `
                    <article data-news-id="${escapeHtml(item.id)}" class="cpr-news-card ${isBreaking ? "is-breaking" : ""}" style="--news-accent: ${ch.accent}">
                      <div class="cpr-news-meta">
                        <span class="cpr-news-channel">${escapeHtml(ch.label)}</span>
                        <span class="cpr-news-priority is-${escapeHtml(item.priority)}">${escapeHtml(getPriorityLabel(item.priority, t))}</span>
                        <span class="cpr-news-time">${escapeHtml(formatRelativeTime(item.timestamp, Date.now(), lang))}</span>
                        <button type="button" class="cpr-micro-btn" data-mirror-news="${escapeHtml(item.id)}" title="${escapeHtml(t("CPR_AGENT.common.mirrorFoundry", "В чат Foundry"))}">
                          <i class="fa-solid fa-share-from-square" aria-hidden="true"></i>
                        </button>
                        ${
                          isGM
                            ? `<button type="button" class="cpr-micro-btn is-danger" data-delete-news="${escapeHtml(item.id)}" title="Delete">
                                <i class="fa-solid fa-trash" aria-hidden="true"></i>
                              </button>`
                            : ""
                        }
                      </div>
                      <h3 class="cpr-news-headline">${escapeHtml(item.headline)}</h3>
                      ${img ? `<img class="cpr-news-image is-zoomable" src="${escapeHtml(img)}" data-lightbox-img="${escapeHtml(img)}" alt="" loading="lazy">` : ""}
                      ${item.body ? `<p class="cpr-news-body">${localLinks(item.body)}</p>` : ""}
                      <div class="cpr-news-foot">
                        <span class="cpr-news-district">
                          <i class="fa-solid fa-city" aria-hidden="true"></i>
                          ${escapeHtml(getDistrictLabel(item.district, lang))}
                        </span>
                        ${
                          item.mapPin
                            ? `<button type="button" class="cpr-chip-btn is-cyan" data-focus-pin="${escapeHtml(item.mapPin.id)}">
                                <i class="fa-solid fa-cube" aria-hidden="true"></i>
                                <span>${escapeHtml(item.mapPin.name)}</span>
                              </button>`
                            : ""
                        }
                      </div>
                    </article>
                  `;
                })
                .join("")
        }
      </div>
    </div>
  `;
}
