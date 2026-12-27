import { citySettings } from "../../../../modules/night-city/registry.js";
/**
 * Top-Bar HUD Launcher inside Foundry v14 `#ui-top`:
 * Sits cleanly side-by-side next to `cpr-night-city-map` (if active) and displays
 * a live glowing unread counter badge for messages, subscribed CitiNet posts, and N54 alerts.
 */

import { MODULE_ID, SETTINGS_KEYS } from "../data/constants.js";
import { getUnreadSummary } from "../state/socket-sync.js";

const BTN_SELECTOR = "[data-cpr-agent-topbar-btn]";
const OWN_DOCK_SELECTOR = "[data-cpr-agent-topbar-dock]";
const MAP_DOCK_SELECTOR = "[data-cpr-ncm-topbar]";

let toggleHandler = null;
let isPhoneOpenFn = () => false;

export function configureTopBar({ onToggle, isOpen }) {
  toggleHandler = onToggle;
  isPhoneOpenFn = isOpen;
}

function createAgentButton() {
  const btn = document.createElement("button");
  btn.type = "button";
  btn.className = "cpr-agent-topbar-btn";
  btn.dataset.cprAgentTopbarBtn = "true";
  btn.title =
    globalThis.game?.i18n?.localize("CPR_AGENT.controls.topBarTooltip") ||
    "Agent OS / CitiNet (Shift + P)";

  const icon = document.createElement("i");
  icon.className = "fa-solid fa-mobile-screen-button";
  icon.setAttribute("aria-hidden", "true");

  const label = document.createElement("span");
  label.className = "cpr-agent-topbar-label";
  label.textContent =
    globalThis.game?.i18n?.localize("CPR_AGENT.controls.openAgent") || "Agent";

  const badge = document.createElement("span");
  badge.className = "cpr-agent-topbar-badge";
  badge.hidden = true;

  btn.append(icon, label, badge);
  btn.addEventListener("click", () => {
    toggleHandler?.();
  });
  return btn;
}

export function syncTopBarButton() {
  const uiTop = document.getElementById("ui-top");
  if (!uiTop) return;

  let showTopBar = true;
  try {
    showTopBar = Boolean(
      citySettings.get(MODULE_ID, SETTINGS_KEYS.SHOW_TOP_BAR_BUTTON),
    );
  } catch {
    showTopBar = true;
  }

  const existingBtn = uiTop.querySelector(BTN_SELECTOR);
  const ownDock = uiTop.querySelector(OWN_DOCK_SELECTOR);

  if (!showTopBar) {
    existingBtn?.remove();
    ownDock?.remove();
    return;
  }

  const mapDock = uiTop.querySelector(MAP_DOCK_SELECTOR);
  let btn = existingBtn;

  if (!btn) {
    btn = createAgentButton();
  }

  // Pair cleanly beside the Night City 3D Map button when present so both sit in a single horizontal row
  if (mapDock) {
    mapDock.classList.add("cpr-agent-shared-row");
    if (btn.parentElement !== mapDock) {
      mapDock.append(btn);
    }
    ownDock?.remove();
  } else {
    let dock = ownDock;
    if (!dock) {
      dock = document.createElement("div");
      dock.className = "cpr-agent-topbar-dock";
      dock.dataset.cprAgentTopbarDock = "true";
      uiTop.prepend(dock);
    }
    if (btn.parentElement !== dock) {
      dock.append(btn);
    }
  }

  const open = Boolean(isPhoneOpenFn());
  btn.classList.toggle("is-active", open);
  btn.setAttribute("aria-pressed", open ? "true" : "false");

  const summary = getUnreadSummary();
  const badge = btn.querySelector(".cpr-agent-topbar-badge");
  if (badge) {
    const count = summary.total;
    badge.hidden = count <= 0;
    badge.textContent = count > 99 ? "99+" : String(count);
    btn.classList.toggle("has-unread", count > 0);
  }
}
