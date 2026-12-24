/**
 * Progress Clocks (4-12 segments, SVG canvas HUD, auto-day tick) and
 * Synchronous Countdown Timer (durationSec-based broadcast immune to clock skew).
 */

import {
  CSS_ROOT,
  SYSTEM_ID,
  TEMPLATE_BASE,
  esc,
  refuse,
} from "../core/util.js";
import {
  broadcast,
  registerBroadcast,
  setWorldSetting,
} from "../core/sockets.js";
import { postCard } from "../core/cards.js";
import SystemAdapter from "../system-adapter.js";

const { ApplicationV2, HandlebarsApplicationMixin } = foundry.applications.api;

export const CLOCKS_SETTING = "progressClocks";

export const CLOCK_COLORS = Object.freeze({
  crimson: { label: "Угроза / Корпо", fill: "#ff2844", stroke: "#ff8c9e" },
  gold: { label: "Цель / Контракт", fill: "#fcee0a", stroke: "#fff680" },
  emerald: { label: "Союз / Выгода", fill: "#22f5a8", stroke: "#8efcd1" },
  violet: { label: "Сеть / Blackwall", fill: "#c84bff", stroke: "#e5a8ff" },
  steel: { label: "NCPD / Поиск", fill: "#35f4e8", stroke: "#9efaf4" },
});

export function readClocksStore() {
  try {
    const raw = game.settings.get(SYSTEM_ID, CLOCKS_SETTING);
    if (raw && Array.isArray(raw.clocks)) return foundry.utils.deepClone(raw);
  } catch {
    // Setting not yet registered.
  }
  return { v: 1, clocks: [] };
}

export async function saveClocksStore(store) {
  if (!game.user?.isGM) return;
  await setWorldSetting(CLOCKS_SETTING, { v: 1, clocks: store.clocks ?? [] });
}

/** Generate a self-contained SVG clock dial (4/6/8/10/12 segments). */
export function renderClockSvg(
  segments,
  filled,
  colorKey = "crimson",
  size = 54,
) {
  const segs = Math.max(2, Math.min(12, Number(segments) || 4));
  const fill = Math.max(0, Math.min(segs, Number(filled) || 0));
  const pal = CLOCK_COLORS[colorKey] ?? CLOCK_COLORS.crimson;
  const cx = 50;
  const cy = 50;
  const r = 44;
  const wedges = [];
  for (let i = 0; i < segs; i += 1) {
    const a0 = (-90 + (i * 360) / segs) * (Math.PI / 180);
    const a1 = (-90 + ((i + 1) * 360) / segs) * (Math.PI / 180);
    const x0 = (cx + r * Math.cos(a0)).toFixed(2);
    const y0 = (cy + r * Math.sin(a0)).toFixed(2);
    const x1 = (cx + r * Math.cos(a1)).toFixed(2);
    const y1 = (cy + r * Math.sin(a1)).toFixed(2);
    const large = 360 / segs > 180 ? 1 : 0;
    const isOn = i < fill;
    wedges.push(
      `<path d="M ${cx} ${cy} L ${x0} ${y0} A ${r} ${r} 0 ${large} 1 ${x1} ${y1} Z" fill="${isOn ? pal.fill : "#101826"}" stroke="#050911" stroke-width="2.4" opacity="${isOn ? "0.95" : "0.9"}"/>`,
    );
  }
  return `<svg class="gmc-clk-svg" viewBox="0 0 100 100" width="${size}" height="${size}" aria-hidden="true">
    <circle cx="50" cy="50" r="47" fill="#060b12" stroke="${fill >= segs ? pal.stroke : "#38506e"}" stroke-width="3"/>
    ${wedges.join("")}
    <circle cx="50" cy="50" r="9" fill="#080e1a" stroke="${pal.stroke}" stroke-width="1.6"/>
  </svg>`;
}

/** Create a new Progress Clock (GM only). */
export async function createClock({
  name = "Счётчик угрозы",
  segments = 6,
  filled = 0,
  color = "crimson",
  visibleToPlayers = true,
  pinned = true,
  autoDayTick = false,
  onFillNote = "",
  linkedPreset = "",
} = {}) {
  if (!game.user?.isGM) return refuse("Создавать часы может только ведущий.");
  const store = readClocksStore();
  const validSegs = [4, 6, 8, 10, 12].includes(Number(segments))
    ? Number(segments)
    : 6;
  const clock = {
    id: foundry.utils.randomID(),
    name: String(name || "Счётчик")
      .trim()
      .slice(0, 80),
    segments: validSegs,
    filled: Math.max(0, Math.min(validSegs, Number(filled) || 0)),
    color: CLOCK_COLORS[color] ? color : "crimson",
    visibleToPlayers: Boolean(visibleToPlayers),
    pinned: Boolean(pinned),
    autoDayTick: Boolean(autoDayTick),
    onFillNote: String(onFillNote ?? "")
      .trim()
      .slice(0, 240),
    linkedPreset: String(linkedPreset ?? "")
      .trim()
      .slice(0, 80),
  };
  store.clocks.push(clock);
  await saveClocksStore(store);
  renderClocksHud();
  return clock;
}

/** Tick a clock by `delta` (±1). Posts chat card and optionally triggers encounter preset on fill. */
export async function tickClock(id, delta = 1) {
  if (!game.user?.isGM) return null;
  const store = readClocksStore();
  const c = store.clocks.find((x) => x.id === id);
  if (!c) return null;
  const prev = Number(c.filled) || 0;
  const next = Math.max(0, Math.min(c.segments, prev + (Number(delta) || 0)));
  if (next === prev) return c;
  c.filled = next;
  await saveClocksStore(store);
  SystemAdapter.playSfx(delta > 0 ? "clock-tick" : "terminal-ok");

  if (next >= c.segments && prev < c.segments) {
    SystemAdapter.playSfx("corp-alarm");
    await postCard(
      null,
      `${c.name} — заполнено!`,
      c.onFillNote ? `<p>${esc(c.onFillNote)}</p>` : "",
      {
        subtitle: `${c.filled} / ${c.segments} сегментов`,
        icon: "fa-solid fa-clock",
        speaker: { alias: "Часы Найт-Сити" },
        messageMode: c.visibleToPlayers ? "public" : "gm",
      },
    );
    if (c.linkedPreset && canvas?.scene) {
      import("./encounter-builder.js")
        .then((m) => m.spawnEncounterPresetByName?.(c.linkedPreset))
        .catch(() => {});
    }
  }
  renderClocksHud();
  return c;
}

export async function deleteClock(id) {
  if (!game.user?.isGM) return false;
  const store = readClocksStore();
  const next = store.clocks.filter((c) => c.id !== id);
  if (next.length === store.clocks.length) return false;
  store.clocks = next;
  await saveClocksStore(store);
  renderClocksHud();
  return true;
}

export async function updateClockField(id, patch) {
  if (!game.user?.isGM) return null;
  const store = readClocksStore();
  const c = store.clocks.find((x) => x.id === id);
  if (!c) return null;
  Object.assign(c, patch);
  c.filled = Math.max(0, Math.min(c.segments, Number(c.filled) || 0));
  await saveClocksStore(store);
  renderClocksHud();
  return c;
}

/* -------------------------------------------------------------------------- */
/*  Compact Canvas Progress Clocks HUD (#gmc-clocks-hud, z-index: 65)         */
/* -------------------------------------------------------------------------- */

export function renderClocksHud() {
  if (!game?.ready) return;
  const gm = Boolean(game.user?.isGM);
  const clocks = readClocksStore().clocks.filter(
    (c) => c.pinned && (gm || c.visibleToPlayers),
  );
  const existing = document.getElementById("gmc-clocks-hud");
  if (!clocks.length) {
    existing?.remove();
    return;
  }

  const host =
    existing ??
    Object.assign(document.createElement("aside"), {
      id: "gmc-clocks-hud",
    });

  host.innerHTML = clocks
    .map(
      (c) => `
      <div class="gmc-clk-hud-item${c.filled >= c.segments ? " full" : ""}${!c.visibleToPlayers ? " secret" : ""}"
           data-clock-id="${esc(c.id)}"
           data-tooltip="${esc(c.name)}: ${c.filled}/${c.segments}${gm ? " (ЛКМ +1, ПКМ −1)" : ""}">
        ${renderClockSvg(c.segments, c.filled, c.color, 40)}
        <div class="gmc-clk-hud-meta">
          <span class="gmc-clk-hud-name">${esc(c.name)}</span>
          <span class="gmc-clk-hud-sub">${c.filled} / ${c.segments}${!c.visibleToPlayers ? " · тайно" : ""}</span>
        </div>
      </div>`,
    )
    .join("");

  if (gm && !host.dataset.bound) {
    host.dataset.bound = "1";
    host.addEventListener("click", (ev) => {
      const it = ev.target.closest("[data-clock-id]");
      if (it) tickClock(it.dataset.clockId, 1);
    });
    host.addEventListener("contextmenu", (ev) => {
      const it = ev.target.closest("[data-clock-id]");
      if (!it) return;
      ev.preventDefault();
      tickClock(it.dataset.clockId, -1);
    });
  }

  if (!existing) document.body.append(host);
}

/* -------------------------------------------------------------------------- */
/*  Synchronous Countdown Timer (#gmc-countdown-hud, z-index: 98)             */
/* -------------------------------------------------------------------------- */

let activeTimer = null;
let timerInterval = null;

function renderTimerHud() {
  const existing = document.getElementById("gmc-countdown-hud");
  if (!activeTimer) {
    existing?.remove();
    return;
  }
  const leftMs = Math.max(0, activeTimer.endAt - Date.now());
  const leftSec = Math.ceil(leftMs / 1000);
  const mm = String(Math.floor(leftSec / 60)).padStart(2, "0");
  const ss = String(leftSec % 60).padStart(2, "0");
  const urgent = leftSec <= 10 && leftSec > 0;
  const done = leftSec <= 0;

  const el =
    existing ??
    Object.assign(document.createElement("aside"), {
      id: "gmc-countdown-hud",
    });

  el.classList.toggle("urgent", urgent);
  el.classList.toggle("done", done);
  el.innerHTML = `
    <i class="fa-solid fa-stopwatch" aria-hidden="true"></i>
    <span class="gmc-timer-label">${esc(activeTimer.label || "Время пошло!")}</span>
    <span class="gmc-timer-clock">${done ? "00:00" : `${mm}:${ss}`}</span>
    ${game.user?.isGM ? `<button type="button" class="gmc-mini-btn danger" data-act="stop" title="Остановить"><i class="fa-solid fa-xmark"></i></button>` : ""}`;

  if (game.user?.isGM) {
    el.querySelector('[data-act="stop"]')?.addEventListener("click", () => {
      stopCountdownTimer();
    });
  }

  if (!existing) document.body.append(el);

  if (done && !activeTimer.chimed) {
    activeTimer.chimed = true;
    SystemAdapter.playSfx("corp-alarm");
    setTimeout(() => {
      if (activeTimer?.chimed) {
        activeTimer = null;
        if (timerInterval) {
          clearInterval(timerInterval);
          timerInterval = null;
        }
        renderTimerHud();
      }
    }, 4500);
  }
}

export function handleTimerBroadcast(data, senderId = null) {
  if (senderId && !game.users?.get(senderId)?.isGM) return;
  if (!data || data.action === "stop") {
    activeTimer = null;
    if (timerInterval) {
      clearInterval(timerInterval);
      timerInterval = null;
    }
    renderTimerHud();
    return;
  }
  if (data.action === "start") {
    const durationSec = Math.max(
      1,
      Math.min(3600, Number(data.durationSec ?? data.seconds) || 60),
    );
    activeTimer = {
      label: String(data.label || "Время на решение!").slice(0, 80),
      durationSec,
      // Always computed locally from durationSec to prevent client clock skew.
      endAt: Date.now() + durationSec * 1000,
      chimed: false,
    };
    SystemAdapter.playSfx("clock-tick");
    if (timerInterval) clearInterval(timerInterval);
    timerInterval = setInterval(renderTimerHud, 250);
    renderTimerHud();
  }
}

export function startCountdownTimer(seconds = 30, label = "Время на решение!") {
  if (!game.user?.isGM) return refuse("Запускать таймер может только ведущий.");
  const sec = Math.max(5, Math.min(3600, Number(seconds) || 30));
  const payload = {
    action: "start",
    seconds: sec,
    durationSec: sec,
    label: String(label || "Время на решение!"),
  };
  handleTimerBroadcast(payload);
  broadcast("gmTimer", payload);
  return { ...payload, endAt: activeTimer?.endAt ?? Date.now() + sec * 1000 };
}

export function stopCountdownTimer() {
  if (!game.user?.isGM) return;
  const payload = { action: "stop" };
  handleTimerBroadcast(payload);
  broadcast("gmTimer", payload);
}

let clocksHooksBound = false;
export function registerClocksHooks() {
  if (clocksHooksBound) return;
  clocksHooksBound = true;
  registerBroadcast("gmTimer", (data, senderId) =>
    handleTimerBroadcast(data, senderId),
  );
  Hooks.once("ready", () => renderClocksHud());
}

/* -------------------------------------------------------------------------- */
/*  Clocks & Timers ApplicationV2                                             */
/* -------------------------------------------------------------------------- */

export class ClocksTimersApp extends HandlebarsApplicationMixin(ApplicationV2) {
  static DEFAULT_OPTIONS = {
    id: `${SYSTEM_ID}-clocks-timers`,
    classes: ["cpr", CSS_ROOT, "gmc-clocks-app"],
    window: {
      title: "Часы прогресса и Таймер",
      icon: "fa-solid fa-clock",
      resizable: true,
    },
    position: { width: 720, height: 600 },
    actions: {
      createClock: ClocksTimersApp.#onCreateClock,
      tickUp: ClocksTimersApp.#onTickUp,
      tickDown: ClocksTimersApp.#onTickDown,
      toggleVisible: ClocksTimersApp.#onToggleVisible,
      togglePin: ClocksTimersApp.#onTogglePin,
      deleteClock: ClocksTimersApp.#onDeleteClock,
      startPresetTimer: ClocksTimersApp.#onStartPresetTimer,
      startCustomTimer: ClocksTimersApp.#onStartCustomTimer,
      stopTimer: ClocksTimersApp.#onStopTimer,
    },
  };

  static PARTS = {
    body: {
      template: `${TEMPLATE_BASE}/apps/gm-console/clocks-timers.hbs`,
      scrollable: [".gmc-tool-body"],
    },
  };

  static open() {
    if (!game.user?.isGM) {
      return refuse("Управление часами и таймером доступно только ведущему.");
    }
    const existing = foundry.applications.instances?.get(
      this.DEFAULT_OPTIONS.id,
    );
    if (existing) {
      existing.render({ force: true });
      existing.bringToFront?.();
      return existing;
    }
    const app = new this();
    app.render({ force: true });
    return app;
  }

  // eslint-disable-next-line class-methods-use-this
  async _prepareContext() {
    const store = readClocksStore();
    return {
      clocks: store.clocks.map((c) => ({
        ...c,
        svg: renderClockSvg(c.segments, c.filled, c.color, 52),
        full: c.filled >= c.segments,
        colorLabel: CLOCK_COLORS[c.color]?.label ?? c.color,
      })),
      colors: Object.entries(CLOCK_COLORS).map(([key, v]) => ({
        key,
        label: v.label,
      })),
      segmentsList: [4, 6, 8, 10, 12],
      timerActive: Boolean(activeTimer),
      timerPresets: [
        { sec: 15, label: "15 сек" },
        { sec: 30, label: "30 сек" },
        { sec: 60, label: "1 мин" },
        { sec: 120, label: "2 мин" },
        { sec: 300, label: "5 мин" },
      ],
    };
  }

  static async #onCreateClock() {
    const root = this.element;
    const name =
      String(
        root?.querySelector('input[name="clkName"]')?.value ?? "",
      ).trim() || "Новый счётчик";
    const segments =
      Number(root?.querySelector('select[name="clkSegs"]')?.value) || 6;
    const color =
      root?.querySelector('select[name="clkColor"]')?.value || "crimson";
    const visibleToPlayers = Boolean(
      root?.querySelector('input[name="clkPublic"]')?.checked,
    );
    const autoDayTick = Boolean(
      root?.querySelector('input[name="clkAutoDay"]')?.checked,
    );
    const onFillNote = String(
      root?.querySelector('input[name="clkNote"]')?.value ?? "",
    ).trim();
    const linkedPreset = String(
      root?.querySelector('input[name="clkPreset"]')?.value ?? "",
    ).trim();
    await createClock({
      name,
      segments,
      color,
      visibleToPlayers,
      autoDayTick,
      onFillNote,
      linkedPreset,
      pinned: true,
    });
    this.render();
  }

  static async #onTickUp(_ev, target) {
    await tickClock(target.dataset.id, 1);
    this.render();
  }

  static async #onTickDown(_ev, target) {
    await tickClock(target.dataset.id, -1);
    this.render();
  }

  static async #onToggleVisible(_ev, target) {
    const c = readClocksStore().clocks.find((x) => x.id === target.dataset.id);
    if (!c) return;
    await updateClockField(c.id, { visibleToPlayers: !c.visibleToPlayers });
    this.render();
  }

  static async #onTogglePin(_ev, target) {
    const c = readClocksStore().clocks.find((x) => x.id === target.dataset.id);
    if (!c) return;
    await updateClockField(c.id, { pinned: !c.pinned });
    this.render();
  }

  static async #onDeleteClock(_ev, target) {
    await deleteClock(target.dataset.id);
    this.render();
  }

  static #onStartPresetTimer(_ev, target) {
    const sec = Number(target.dataset.sec) || 30;
    const lbl =
      String(
        this.element?.querySelector('input[name="tmrLabel"]')?.value ?? "",
      ).trim() || "Время на решение!";
    startCountdownTimer(sec, lbl);
    this.render();
  }

  static #onStartCustomTimer() {
    const sec =
      Number(this.element?.querySelector('input[name="tmrSec"]')?.value) || 45;
    const lbl =
      String(
        this.element?.querySelector('input[name="tmrLabel"]')?.value ?? "",
      ).trim() || "Время на решение!";
    startCountdownTimer(sec, lbl);
    this.render();
  }

  static #onStopTimer() {
    stopCountdownTimer();
    this.render();
  }
}
