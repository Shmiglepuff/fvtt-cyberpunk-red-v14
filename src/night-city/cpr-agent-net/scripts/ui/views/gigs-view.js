/**
 * Fixer Gigs / Contracts Board View:
 * Displays Night City 2077 contracts with Fixer portrait, reward (eb), 3D Map pin link,
 * status lifecycle, player "Join Gig" button, and GM 1-click crew EB auto-payout!
 */

import { GIG_STATUSES, NIGHT_CITY_DISTRICTS } from "../../data/constants.js";
import { computeGigPayoutShare } from "../../state/gigs-store.js";
import { escapeHtml, formatEb, safeMediaUrl } from "../../state/utils.js";

function districtLabel(id, lang) {
  const d = NIGHT_CITY_DISTRICTS.find((x) => x.id === id);
  return d ? (lang === "ru" ? d.ru : d.en) : id || "Night City";
}

function statusMeta(status, t) {
  switch (status) {
    case GIG_STATUSES.ACTIVE:
      return { label: t("CPR_AGENT.gigs.statusActive", "В РАБОТЕ"), cls: "is-active" };
    case GIG_STATUSES.COMPLETED:
      return { label: t("CPR_AGENT.gigs.statusDone", "ВЫПОЛНЕН"), cls: "is-done" };
    case GIG_STATUSES.FAILED:
      return { label: t("CPR_AGENT.gigs.statusFailed", "ПРОВАЛЕН"), cls: "is-failed" };
    default:
      return { label: t("CPR_AGENT.gigs.statusOpen", "НОВЫЙ"), cls: "is-open" };
  }
}

export function renderGigsView(ctx) {
  const { lang, t, worldState, activePersona, contactsById, isGM } = ctx;
  const gigs = [...(worldState.gigs ?? [])].sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));

  return `
    <div class="cpr-app-view cpr-gigs-view">
      <header class="cpr-view-header">
        <h2 class="cpr-view-title"><span>FIXERS</span> ${escapeHtml(t("CPR_AGENT.gigs.title", "ЗАКАЗЫ // КОНТРАКТЫ"))}</h2>
        ${
          isGM
            ? `<button type="button" class="cpr-primary-btn is-gold" data-action="open-new-gig">
                <i class="fa-solid fa-crosshairs" aria-hidden="true"></i>
                <span>${escapeHtml(t("CPR_AGENT.gigs.newGig", "Контракт"))}</span>
              </button>`
            : ""
        }
      </header>

      <div class="cpr-scroll-body">
        ${
          gigs.length === 0
            ? `<div class="cpr-empty-state"><i class="fa-solid fa-briefcase"></i><p>${escapeHtml(t("CPR_AGENT.gigs.empty", "Контрактов пока нет."))}</p></div>`
            : gigs
                .map((gig) => {
                  const fixer = contactsById.get(gig.fixerId);
                  const av = safeMediaUrl(fixer?.avatar);
                  const st = statusMeta(gig.status, t);
                  const assignees = (gig.assignedIds ?? []).map((id) => contactsById.get(id)).filter(Boolean);
                  const joined = (gig.assignedIds ?? []).includes(activePersona.id);
                  const isClosed =
                    gig.status === GIG_STATUSES.COMPLETED || gig.status === GIG_STATUSES.FAILED;
                  const share = computeGigPayoutShare(gig, Math.max(1, assignees.length));

                  return `
                    <article class="cpr-gig-card ${st.cls}">
                      <div class="cpr-gig-head">
                        <span class="cpr-gig-status ${st.cls}">${escapeHtml(st.label)}</span>
                        <span class="cpr-gig-reward">
                          ${escapeHtml(formatEb(gig.rewardEb))}
                          <small>${gig.splitReward ? (lang === "ru" ? "на всех" : "split") : lang === "ru" ? "каждому" : "each"}</small>
                        </span>
                        <button type="button" class="cpr-micro-btn" data-mirror-gig="${escapeHtml(gig.id)}" title="${escapeHtml(t("CPR_AGENT.common.mirrorFoundry", "В чат Foundry"))}">
                          <i class="fa-solid fa-share-from-square" aria-hidden="true"></i>
                        </button>
                        ${
                          isGM && (!gig.scene || gig.scene.archived)
                            ? `<button type="button" class="cpr-micro-btn is-danger" data-delete-gig="${escapeHtml(gig.id)}" title="Delete">
                                <i class="fa-solid fa-trash" aria-hidden="true"></i>
                              </button>`
                            : ""
                        }
                      </div>

                      <h3 class="cpr-gig-title">${escapeHtml(gig.title)}</h3>

                      <div class="cpr-gig-fixer">
                        ${av ? `<img class="cpr-avatar is-xs" src="${escapeHtml(av)}" alt="">` : ""}
                        <span>${escapeHtml(fixer?.name || "Fixer")}</span>
                        <small>· ${escapeHtml(districtLabel(gig.district, lang))}</small>
                      </div>

                      ${gig.brief ? `<p class="cpr-gig-brief">${escapeHtml(gig.brief)}</p>` : ""}

                      ${
                        gig.mapPin
                          ? `<button type="button" class="cpr-mappin-card" data-focus-pin="${escapeHtml(gig.mapPin.id)}">
                              <span class="cpr-mappin-icon"><i class="fa-solid fa-location-crosshairs"></i></span>
                              <span class="cpr-mappin-info">
                                <strong>${escapeHtml(gig.mapPin.name)}</strong>
                                <small>${escapeHtml(districtLabel(gig.mapPin.district, lang))} · ${escapeHtml(t("CPR_AGENT.chats.showOnMap", "3D Map"))}</small>
                              </span>
                              <i class="fa-solid fa-cube cpr-mappin-go" aria-hidden="true"></i>
                            </button>`
                          : ""
                      }

                      <div class="cpr-gig-crew">
                        <span class="cpr-gig-crew-label">${escapeHtml(t("CPR_AGENT.gigs.crew", "Команда"))}:</span>
                        ${
                          assignees.length
                            ? assignees
                                .map(
                                  (a) =>
                                    `<span class="cpr-crew-chip">${escapeHtml(a.name.split(" ")[0])}</span>`,
                                )
                                .join("")
                            : `<span class="cpr-crew-empty">—</span>`
                        }
                      </div>

                      <div class="cpr-gig-actions">
                        ${gig.scene && !gig.scene.archived ? `<button type="button" class="cpr-primary-btn is-gold" data-nav-route="story">Открыть сцену</button>` : ""}
                        ${
                          !isClosed && !gig.scene
                            ? `<button type="button" class="cpr-chip-btn ${joined ? "is-cyan" : ""}" data-toggle-join-gig="${escapeHtml(gig.id)}">
                                <i class="fa-solid ${joined ? "fa-check" : "fa-hand-fist"}" aria-hidden="true"></i>
                                <span>${escapeHtml(joined ? t("CPR_AGENT.gigs.leave", "В деле") : t("CPR_AGENT.gigs.join", "Взять заказ"))}</span>
                              </button>`
                            : ""
                        }
                        ${
                          isGM && !gig.scene && !gig.paidAt
                            ? `<button type="button" class="cpr-primary-btn is-gold" data-payout-gig="${escapeHtml(gig.id)}">
                                <i class="fa-solid fa-coins" aria-hidden="true"></i>
                                <span>${escapeHtml(t("CPR_AGENT.gigs.payout", "Выплатить"))} (${escapeHtml(formatEb(share))})</span>
                              </button>`
                            : ""
                        }
                        ${
                          isGM && !gig.scene && gig.status !== GIG_STATUSES.FAILED && !gig.paidAt
                            ? `<button type="button" class="cpr-chip-btn is-danger" data-fail-gig="${escapeHtml(gig.id)}" title="${escapeHtml(t("CPR_AGENT.gigs.statusFailed", "Провален"))}">
                                <i class="fa-solid fa-skull" aria-hidden="true"></i>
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
