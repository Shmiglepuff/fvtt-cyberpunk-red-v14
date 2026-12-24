/**
 * Chase & NCPD / MaxTac Alert Tracker for Cyberpunk RED / 2077.
 * State is stored per-scene in `scene.flags["cyberpunk-red-core"].chaseStealth`.
 */

import {
  CSS_ROOT,
  SYSTEM_ID,
  TEMPLATE_BASE,
  esc,
  refuse,
} from "../core/util.js";
import { postSimpleCard } from "../core/cards.js";
import { broadcastGmSound } from "./soundboard.js";

const { ApplicationV2, HandlebarsApplicationMixin } = foundry.applications.api;

export const CHASE_APP_ID = `${SYSTEM_ID}-chase-stealth`;

const CHASE_MODES = Object.freeze([
  { key: "foot", label: "Пешая (Атлетика)", skill: "skill:athletics" },
  {
    key: "drive",
    label: "Авто / Байк (Вождение)",
    skill: "skill:driveLandVehicle",
  },
  {
    key: "air",
    label: "АВИ / Дрон (Пилотирование)",
    skill: "skill:pilotAirVehicle",
  },
  {
    key: "parkour",
    label: "Крыши / Паркур (Акробатика)",
    skill: "skill:contortionist",
  },
]);

const ALERT_TIERS = Object.freeze([
  {
    level: 0,
    label: "0★ Тихо",
    desc: "NCPD не в курсе. Обычный трафик Найт-Сити.",
  },
  {
    level: 1,
    label: "1★ Замечены",
    desc: "Вызов диспетчеру. Ближайший патруль выезжает (2–3 раунда).",
  },
  {
    level: 2,
    label: "2★ Погоня",
    desc: "Патрульные машины NCPD в секторе, перекрыты выезды.",
  },
  {
    level: 3,
    label: "3★ Розыск",
    desc: "Броневики NCPD и разведывательные дроны в воздухе.",
  },
  {
    level: 4,
    label: "4★ Спецназ",
    desc: "Тяжёлый штурмовой отряд NCPD, жёсткая зачистка.",
  },
  {
    level: 5,
    label: "5★ MAXTAC",
    desc: "АВИ MaxTac на подлёте! Киберпсихоз-группа без переговоров.",
  },
]);

const CHASE_OBSTACLES = Object.freeze([
  "Пробка на эстакаде: DV 15 (Вождение/Атлетика) или −1 к отрыву.",
  "Блокпост NCPD с шипами: DV 17, провал — повреждение транспорта / 3d6 урона.",
  "Кислотный дождь заливает оптику: штраф −2 ко всем броскам до конца раунда.",
  "Узкий переулок Уотсона с толпой: DV 13 или столкновение с прохожими.",
  "Дрон-перехватчик пикирует сверху: DV 15 Уклонение или засветка на 1 раунд.",
  "Разводной мост / обрыв эстакады: DV 17 прыжок, успех даёт +2 к отрыву!",
  "Внезапная перестрелка банд по курсу: DV 15 проскочить без урона.",
  "Горящий фургон перекрывает полосу: DV 15 объезд, провал — потеря хода.",
]);

const DEFAULT_STATE = Object.freeze({
  mode: "drive",
  quarry: "Отряд бегущих",
  pursuer: "Патруль NCPD",
  gap: 3,
  alert: 0,
  lastObstacle: "",
});

let fallbackState = { ...DEFAULT_STATE };

function readChaseState() {
  const sc = canvas?.scene;
  const raw = sc?.getFlag(SYSTEM_ID, "chaseStealth");
  if (raw && typeof raw === "object") return { ...DEFAULT_STATE, ...raw };
  return { ...fallbackState };
}

async function saveChaseState(next) {
  const merged = {
    ...DEFAULT_STATE,
    ...next,
    gap: Math.clamp(Number(next.gap) || 0, 0, 8),
    alert: Math.clamp(Number(next.alert) || 0, 0, 5),
  };
  fallbackState = merged;
  if (canvas?.scene && game.user?.isGM) {
    await canvas.scene.setFlag(SYSTEM_ID, "chaseStealth", merged);
  }
  return merged;
}

export class ChaseStealthApp extends HandlebarsApplicationMixin(ApplicationV2) {
  static DEFAULT_OPTIONS = {
    id: CHASE_APP_ID,
    classes: ["cpr", CSS_ROOT],
    window: {
      title: "Погоня и Тревога NCPD / MaxTac",
      icon: "fa-solid fa-car-burst",
      resizable: true,
    },
    position: { width: 620, height: 500 },
    actions: {
      stepGap: ChaseStealthApp.#onStepGap,
      setGap: ChaseStealthApp.#onSetGap,
      setAlert: ChaseStealthApp.#onSetAlert,
      rollObstacle: ChaseStealthApp.#onRollObstacle,
      announceState: ChaseStealthApp.#onAnnounceState,
      promptChaseCheck: ChaseStealthApp.#onPromptChaseCheck,
      openChaseScene: ChaseStealthApp.#onOpenChaseScene,
      resetAll: ChaseStealthApp.#onResetAll,
    },
  };

  static PARTS = {
    main: {
      template: `${TEMPLATE_BASE}/apps/gm-console/chase-stealth.hbs`,
      scrollable: [".gmc-scroll"],
    },
  };

  static open() {
    if (!game.user?.isGM) return refuse("Трекер погони — только для ведущего.");
    const existing = foundry.applications.instances?.get(CHASE_APP_ID);
    if (existing) {
      existing.render({ force: true });
      existing.bringToFront();
      return existing;
    }
    const app = new this();
    app.render({ force: true });
    return app;
  }

  async _prepareContext() {
    this.chaseState = readChaseState();
    const st = this.chaseState;
    const cells = Array.from({ length: 9 }, (_, i) => ({
      idx: i,
      label: i === 0 ? "Перехват" : i === 8 ? "Отрыв!" : `${i}`,
      active: i === st.gap,
    }));
    const tiers = ALERT_TIERS.map((t) => ({
      ...t,
      lit: t.level <= st.alert && st.alert > 0,
      max: t.level === 5 && st.alert === 5,
    }));
    const currentTier = ALERT_TIERS[st.alert] ?? ALERT_TIERS[0];
    const hasChaseScene = Boolean(
      game.scenes?.find((s) => /chase|погон/i.test(s.name)),
    );
    return {
      st,
      modes: CHASE_MODES.map((m) => ({ ...m, selected: m.key === st.mode })),
      cells,
      tiers,
      currentTier,
      hasChaseScene,
      sceneName: canvas?.scene?.name ?? "Без сцены",
    };
  }

  _onRender() {
    const root = this.element;
    if (!root) return;
    for (const el of root.querySelectorAll("[data-chase-field]")) {
      if (el.dataset.gmcBound) continue;
      el.dataset.gmcBound = "1";
      el.addEventListener("change", async () => {
        const st = readChaseState();
        st[el.dataset.chaseField] = el.value;
        await saveChaseState(st);
      });
    }
  }

  static async #onStepGap(_ev, target) {
    const st = readChaseState();
    st.gap = Math.clamp(st.gap + (Number(target.dataset.delta) || 0), 0, 8);
    await saveChaseState(st);
    this.render();
  }

  static async #onSetGap(_ev, target) {
    const st = readChaseState();
    st.gap = Math.clamp(Number(target.dataset.gap) || 0, 0, 8);
    await saveChaseState(st);
    this.render();
  }

  static async #onSetAlert(_ev, target) {
    const lvl = Math.clamp(Number(target.dataset.level) || 0, 0, 5);
    const st = readChaseState();
    const prev = st.alert;
    st.alert = lvl;
    await saveChaseState(st);
    if (lvl > prev && lvl >= 2) {
      broadcastGmSound(lvl >= 4 ? "alarm" : "siren");
    }
    this.render();
  }

  static async #onRollObstacle() {
    const pick =
      CHASE_OBSTACLES[Math.floor(Math.random() * CHASE_OBSTACLES.length)];
    const st = readChaseState();
    st.lastObstacle = pick;
    await saveChaseState(st);
    await postSimpleCard(null, "Препятствие в погоне", `<p>${esc(pick)}</p>`, {
      subtitle: `${st.quarry} vs ${st.pursuer} · Отрыв ${st.gap}/8`,
      icon: "fa-solid fa-triangle-exclamation",
    });
    this.render();
  }

  static async #onAnnounceState() {
    const st = readChaseState();
    const tier = ALERT_TIERS[st.alert] ?? ALERT_TIERS[0];
    const modeLbl =
      CHASE_MODES.find((m) => m.key === st.mode)?.label ?? st.mode;
    await postSimpleCard(
      null,
      `Погоня · ${tier.label}`,
      `<p><strong>${esc(st.quarry)}</strong> уходит от <strong>${esc(st.pursuer)}</strong> (${esc(modeLbl)}).</p>
       <p>Дистанция отрыва: <strong>${st.gap} / 8</strong> · ${esc(tier.desc)}</p>`,
      { icon: "fa-solid fa-car-burst" },
    );
  }

  static async #onPromptChaseCheck() {
    const st = readChaseState();
    const mode = CHASE_MODES.find((m) => m.key === st.mode) ?? CHASE_MODES[0];
    const { postLiveCheckPrompt } = await import("./gm-quick-actions.js");
    await postLiveCheckPrompt({
      checkKey: mode.skill,
      dc: 15,
      note: `Погоня: ${st.quarry} vs ${st.pursuer} (отрыв ${st.gap}/8)`,
    });
  }

  static async #onOpenChaseScene() {
    const sc = game.scenes?.find((s) => /chase|погон/i.test(s.name));
    if (sc) await sc.view();
  }

  static async #onResetAll() {
    await saveChaseState({ ...DEFAULT_STATE });
    this.render();
  }
}

export default ChaseStealthApp;
