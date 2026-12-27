import { citySettings } from "../../../../modules/night-city/registry.js";
/**
 * GM Launchers for Night City NPC Forge (`cpr-npc-forge`):
 * 1. Compact `НПС` button in `#ui-top` cleanly paired inside the shared row beside
 *    Night City 3D Map (`cpr-night-city-map`) and Agent OS (`cpr-agent-net`).
 * 2. Prominent `Кузница НПС` button injected into Foundry's Actors Directory header!
 */

import { MODULE_ID, SETTINGS_KEYS } from "../data/corebook-rules.js";

let onToggleCb = null;

export function configureForgeLaunchers({ onToggle }) {
  onToggleCb = onToggle;
}

export function syncForgeTopBarButton() {
  const existing = document.getElementById("cpr-forge-topbar-btn");
  if (!globalThis.game?.user?.isGM) {
    existing?.remove();
    return;
  }

  let enabled = true;
  try {
    enabled = Boolean(citySettings.get(MODULE_ID, SETTINGS_KEYS.SHOW_TOP_BAR));
  } catch {
    enabled = true;
  }
  if (!enabled) {
    existing?.remove();
    return;
  }

  const uiTop = document.getElementById("ui-top");
  if (!uiTop) return;

  let btn = existing;
  if (!btn) {
    btn = document.createElement("button");
    btn.id = "cpr-forge-topbar-btn";
    btn.type = "button";
    btn.className = "cpr-forge-topbar-btn";
    btn.innerHTML = `<i class="fa-solid fa-hammer" aria-hidden="true"></i><span>${
      globalThis.game?.i18n?.localize("CPR_FORGE.shortBtn") || "НПС"
    }</span>`;
    btn.addEventListener("click", (e) => {
      e.preventDefault();
      e.stopPropagation();
      onToggleCb?.();
    });
  }

  // Prefer attaching inside the existing shared horizontal row with Map & Agent
  const sharedRow = uiTop.querySelector(".cpr-agent-shared-row") || uiTop.querySelector('[data-cpr-ncm-topbar="true"]');
  if (sharedRow) {
    if (btn.parentElement !== sharedRow) {
      sharedRow.append(btn);
    }
    return;
  }

  let dock = uiTop.querySelector(".cpr-forge-topbar-dock");
  if (!dock) {
    dock = document.createElement("div");
    dock.className = "cpr-forge-topbar-dock";
    uiTop.prepend(dock);
  }
  if (btn.parentElement !== dock) dock.append(btn);
}

export function injectActorDirectoryButton(htmlEl) {
  if (!globalThis.game?.user?.isGM || !htmlEl) return;
  const root = htmlEl instanceof HTMLElement ? htmlEl : htmlEl[0];
  if (!root || root.querySelector(".cpr-forge-dir-btn")) return;

  const actions =
    root.querySelector(".directory-header .action-buttons") ||
    root.querySelector("header .action-buttons") ||
    root.querySelector(".header-actions");
  if (!actions) return;

  const btn = document.createElement("button");
  btn.type = "button";
  btn.className = "cpr-forge-dir-btn";
  btn.innerHTML = `<i class="fa-solid fa-hammer" aria-hidden="true"></i><span>${
    globalThis.game?.i18n?.localize("CPR_FORGE.actorDirBtn") || "Кузница НПС"
  }</span>`;
  btn.addEventListener("click", (e) => {
    e.preventDefault();
    onToggleCb?.();
  });
  actions.append(btn);
}
