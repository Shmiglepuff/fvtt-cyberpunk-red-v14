/**
 * Procedural Cyberpunk 2077 / RED WebAudio SFX synthesizer (18 built-in cues).
 * Zero external audio file dependencies — works offline in any world and can
 * be augmented with custom FilePicker / Playlist SFX pads in Soundboard.
 */

let sharedCtx = null;

function getCtx() {
  const AudioCtx = globalThis.AudioContext || globalThis.webkitAudioContext;
  if (!AudioCtx) return null;
  if (!sharedCtx) sharedCtx = new AudioCtx();
  if (sharedCtx.state === "suspended") {
    sharedCtx.resume().catch(() => {});
  }
  return sharedCtx;
}

function tone(freq, type, dur, vol = 0.08, slideTo = null, delayMs = 0) {
  const fire = () => {
    try {
      const ctx = getCtx();
      if (!ctx) return;
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(Math.max(20, freq), now);
      if (slideTo) {
        osc.frequency.exponentialRampToValueAtTime(
          Math.max(20, slideTo),
          now + dur,
        );
      }
      gain.gain.setValueAtTime(Math.max(0.001, vol), now);
      gain.gain.exponentialRampToValueAtTime(0.0008, now + dur);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + dur + 0.01);
    } catch {
      // Ignore autoplay policy restrictions prior to user gesture.
    }
  };
  if (delayMs > 0) setTimeout(fire, delayMs);
  else fire();
}

function noiseBurst(dur, vol = 0.1, filterFreq = 1200, delayMs = 0) {
  const fire = () => {
    try {
      const ctx = getCtx();
      if (!ctx) return;
      const frames = Math.max(1, Math.floor(ctx.sampleRate * dur));
      const buf = ctx.createBuffer(1, frames, ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < frames; i += 1) {
        data[i] = (Math.random() * 2 - 1) * Math.exp((-i / frames) * 3.5);
      }
      const src = ctx.createBufferSource();
      src.buffer = buf;
      const filter = ctx.createBiquadFilter();
      filter.type = "bandpass";
      filter.frequency.value = filterFreq;
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(vol, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + dur);
      src.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);
      src.start();
    } catch {
      // Ignore WebAudio restrictions.
    }
  };
  if (delayMs > 0) setTimeout(fire, delayMs);
  else fire();
}

export const BUILTIN_SFX_GROUPS = Object.freeze([
  {
    id: "combat",
    title: "Бой и оружие",
    items: [
      { key: "gunshot", label: "Выстрел", icon: "fa-solid fa-crosshairs" },
      { key: "autofire", label: "Очередь", icon: "fa-solid fa-burst" },
      { key: "explosion", label: "Взрыв / Граната", icon: "fa-solid fa-bomb" },
      { key: "blade", label: "Клинок / Мононить", icon: "fa-solid fa-khanda" },
      {
        key: "flatline",
        label: "Flatline (Биомонитор)",
        icon: "fa-solid fa-heart-pulse",
      },
      { key: "round-gong", label: "Сигнал раунда", icon: "fa-solid fa-bell" },
    ],
  },
  {
    id: "net",
    title: "Сеть и Хром",
    items: [
      {
        key: "net-connect",
        label: "Подключение к Сети",
        icon: "fa-solid fa-plug",
      },
      {
        key: "net-breach",
        label: "Взлом ICE (Breach)",
        icon: "fa-solid fa-unlock-keyhole",
      },
      {
        key: "quickhack",
        label: "Скрипт (Quickhack)",
        icon: "fa-solid fa-microchip",
      },
      {
        key: "cyber-glitch",
        label: "Сбой киберимпланта",
        icon: "fa-solid fa-bolt",
      },
      {
        key: "terminal-ok",
        label: "Доступ разрешён",
        icon: "fa-solid fa-check-double",
      },
      {
        key: "terminal-err",
        label: "Доступ запрещён",
        icon: "fa-solid fa-ban",
      },
    ],
  },
  {
    id: "city",
    title: "Найт-Сити и Напряжение",
    items: [
      { key: "ncpd-siren", label: "Сирена NCPD", icon: "fa-solid fa-siren-on" },
      {
        key: "corp-alarm",
        label: "Тревога корпо-охраны",
        icon: "fa-solid fa-triangle-exclamation",
      },
      {
        key: "agent-ping",
        label: "Входящее на Агент",
        icon: "fa-solid fa-mobile-screen-button",
      },
      { key: "airlock", label: "Шлюз / Лифт", icon: "fa-solid fa-door-open" },
      {
        key: "thunder",
        label: "Гром / Кислотный шторм",
        icon: "fa-solid fa-cloud-bolt",
      },
      {
        key: "clock-tick",
        label: "Тик часов / Таймер",
        icon: "fa-solid fa-stopwatch",
      },
    ],
  },
]);

export const BUILTIN_SFX_SYNONYMS = Object.freeze({
  gunshot: "выстрел пистолет пуля shot gun pistol",
  autofire: "очередь автомат стрельба burst smg rifle",
  explosion: "взрыв граната ракета boom grenade",
  blade: "клинок катана мононить меч slash sword mantis",
  flatline: "пульс биомонитор смерть труп flatline death ecg",
  "round-gong": "раунд гонг колокол ход turn gong bell",
  "net-connect": "сеть подключение кибердека джек net jack connect",
  "net-breach": "взлом лед файрвол breach ice hack shatter",
  quickhack: "скрипт квикхак хакинг quickhack daemon",
  "cyber-glitch": "глюк сбой имплант киберпсихоз glitch chrome emp",
  "terminal-ok": "доступ ок подтверждение терминал ok access granted",
  "terminal-err": "ошибка запрет отказ error denied fail",
  "ncpd-siren": "сирена полиция копы ncpd police maxtac",
  "corp-alarm": "тревога охрана сирена красная alarm red alert",
  "agent-ping": "агент телефон сообщение звонок звонить phone ping message",
  airlock: "дверь лифт шлюз ворота door elevator airlock",
  thunder: "гром дождь буря шторм thunder storm rain",
  "clock-tick": "час тик таймер отсчет clock timer tick",
});

/** Play one of the 18 built-in procedural Cyberpunk SFX locally. Returns true if recognized. */
export function playProceduralSfx(key) {
  switch (key) {
    case "gunshot":
      noiseBurst(0.14, 0.22, 900);
      tone(170, "sawtooth", 0.09, 0.14, 42);
      return true;
    case "autofire":
      for (let i = 0; i < 4; i += 1) {
        noiseBurst(0.08, 0.18, 1050, i * 85);
        tone(190, "sawtooth", 0.06, 0.1, 55, i * 85);
      }
      return true;
    case "explosion":
      noiseBurst(0.55, 0.28, 280);
      tone(95, "sawtooth", 0.45, 0.22, 24);
      tone(60, "sine", 0.55, 0.18, 22, 40);
      return true;
    case "blade":
      noiseBurst(0.14, 0.12, 3400);
      tone(1600, "triangle", 0.12, 0.09, 420);
      return true;
    case "flatline":
      tone(880, "sine", 0.1, 0.1);
      tone(880, "sine", 0.1, 0.1, null, 240);
      tone(880, "sine", 1.15, 0.12, 875, 500);
      return true;
    case "round-gong":
      tone(523.25, "triangle", 0.28, 0.09);
      tone(783.99, "sine", 0.38, 0.08, null, 90);
      return true;
    case "net-connect":
      tone(300, "sine", 0.09, 0.08, 620);
      tone(620, "triangle", 0.14, 0.08, 980, 80);
      tone(1180, "sine", 0.16, 0.07, 1480, 180);
      return true;
    case "net-breach":
      tone(1200, "triangle", 0.08, 0.09, 420);
      tone(1680, "sine", 0.14, 0.08, 640, 55);
      tone(980, "square", 0.11, 0.06, 300, 110);
      return true;
    case "quickhack":
      tone(145, "sawtooth", 0.3, 0.11, 45);
      tone(520, "square", 0.14, 0.07, 1220, 55);
      return true;
    case "cyber-glitch":
      noiseBurst(0.08, 0.12, 2400);
      tone(420, "square", 0.06, 0.08, 120, 40);
      tone(1400, "sawtooth", 0.07, 0.08, 220, 110);
      noiseBurst(0.11, 0.1, 1800, 160);
      return true;
    case "terminal-ok":
      tone(660, "sine", 0.08, 0.08);
      tone(990, "sine", 0.16, 0.09, null, 85);
      return true;
    case "terminal-err":
      tone(220, "sawtooth", 0.14, 0.1, 165);
      tone(165, "sawtooth", 0.2, 0.1, 120, 145);
      return true;
    case "ncpd-siren":
      tone(620, "sawtooth", 0.35, 0.09, 1080);
      tone(1080, "sawtooth", 0.35, 0.09, 620, 350);
      tone(620, "sawtooth", 0.35, 0.08, 1080, 700);
      return true;
    case "corp-alarm":
      for (let i = 0; i < 3; i += 1) {
        tone(440, "square", 0.18, 0.09, 310, i * 260);
      }
      return true;
    case "agent-ping":
      tone(1046, "sine", 0.07, 0.08);
      tone(1318, "sine", 0.09, 0.08, null, 80);
      tone(1568, "sine", 0.15, 0.07, null, 165);
      return true;
    case "airlock":
      noiseBurst(0.32, 0.11, 1600);
      tone(150, "triangle", 0.35, 0.1, 75, 40);
      return true;
    case "thunder":
      noiseBurst(0.85, 0.2, 220);
      tone(68, "sawtooth", 0.75, 0.14, 26, 60);
      return true;
    case "clock-tick":
      tone(920, "triangle", 0.04, 0.08, 520);
      tone(620, "sine", 0.05, 0.05, 420, 75);
      return true;
    default:
      return false;
  }
}

/** Play an audio file URL locally via Foundry's AudioHelper (v14 safe). */
export function playAudioFileLocal(src, volume = 0.75) {
  if (!src) return false;
  const helper = foundry?.audio?.AudioHelper ?? globalThis.AudioHelper;
  if (typeof helper?.play === "function") {
    helper.play({ src, volume, autoplay: true, loop: false }, false);
    return true;
  }
  return false;
}
