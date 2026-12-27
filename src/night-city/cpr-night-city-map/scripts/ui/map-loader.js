import { citySettings } from "../../../../modules/night-city/registry.js";
import { warmDecoder } from "../engine/map-packet.js";
import { MODULE_ID, MAP_ASSET_VERSION, OVERVIEW_IMAGE, SETTINGS_KEYS } from "../data/constants.js";

// Keybindings, the dock, world settings and public API share one in-flight request.
// A close/Escape while the chunk is crossing the network invalidates only that request.
let overlay, pending;
function finish(ticket, opening = false) {
  if (ticket !== pending) return false;
  pending = null;
  ticket.abort.abort();
  ticket.notice.remove();
  ticket.preload?.remove();
  if (!opening) ticket.discard?.();
  Hooks.callAll("cprNcmSyncTopBar");
  return true;
}
function close() {
  if (pending) finish(pending);
  overlay?.close();
}
function open(options = {}) {
  if (overlay) return overlay.open(options);
  if (pending) {
    if (options.focusPinId) pending.options = options;
    return pending.done;
  }
  const ru = game.i18n.lang?.startsWith("ru");
  const notice = document.createElement("button");
  notice.type = "button";
  notice.className = "ncm-map-loading";
  notice.textContent = ru ? "Найт-Сити  /  Загрузка карты…   ×" : "Night City  /  Loading map…   ×";
  notice.title = ru ? "Отменить открытие (Esc)" : "Cancel opening (Esc)";
  const ticket = (pending = { options, notice, abort: new AbortController() });
  const signal = ticket.abort.signal;
  notice.addEventListener("click", close, { signal });
  window.addEventListener(
    "keydown",
    (event) => {
      if (event.key !== "Escape") return;
      event.stopImmediatePropagation();
      event.preventDefault();
      close();
    },
    { capture: true, signal },
  );
  document.body.append(notice);
  if (!String(citySettings.get(MODULE_ID, SETTINGS_KEYS.CUSTOM_MAP_IMAGE) || "").trim()) {
    const link = (ticket.preload = document.createElement("link"));
    link.rel = "preload";
    link.as = "image";
    link.crossOrigin = "anonymous";
    link.href = OVERVIEW_IMAGE + "?v=" + MAP_ASSET_VERSION;
    document.head.append(link);
    if (!citySettings.get(MODULE_ID, SETTINGS_KEYS.ECONOMY)) ticket.discard = warmDecoder();
  }
  Hooks.callAll("cprNcmSyncTopBar");
  ticket.done = import("./map-overlay.js").then(
    ({ default: map }) => {
      if (!finish(ticket, true)) return;
      overlay = map;
      try {
        return map.open(ticket.options);
      } finally {
        ticket.discard?.();
      }
    },
    (error) => {
      if (!finish(ticket)) return;
      console.error("[cpr-night-city-map] map download", error);
      ui.notifications?.error(
        ru
          ? "Не удалось загрузить карту. Проверьте соединение и обновите страницу."
          : "Map download failed. Check the connection and reload the page.",
      );
    },
  );
  return ticket.done;
}
export default {
  open,
  close,
  get engine() {
    return overlay?.engine;
  },
  get isOpen() {
    return !!(pending || overlay?.isOpen);
  },
  toggle() {
    return this.isOpen ? close() : open();
  },
  refreshMood() {
    overlay?.refreshMood();
  },
  refreshPins() {
    overlay?.refreshPins();
  },
  openDay(day){overlay?.showDay(day)},
  refreshAtlas(){overlay?.atlas?.refresh()},
  refreshPlan() {
    overlay?.refreshPlan();
  },
  refreshDistrictPalette() {
    overlay?.refreshDistrictPalette();
  },
};
