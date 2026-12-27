// VOLT stereo cues as [offset, duration] in milliseconds.
export const UI_CUES = {
  hover: [20, 68],
  tap: [130, 72],
  "tap-alt": [245, 72],
  tab: [360, 465],
  "tab-alt": [870, 465],
  enable: [1380, 160],
  disable: [1585, 180],
  open: [1810, 980],
  close: [2835, 650],
  theme: [3530, 1130],
  press: [4705, 110],
};

const RATES = new Map(
  Object.entries({
    silverhand: 0.86,
    blackwall: 0.8,
    afterlife: 1.04,
    aldecaldos: 0.93,
    valentinos: 0.96,
    trauma: 1.08,
    arasaka: 0.91,
    militech: 0.88,
    kiroshi: 1.12,
    street: 1.06,
    dark: 0.97,
    light: 1.03,
  }),
);

const SURFACES = [
  ".cpr",
  ".cpr-deck",
  ".cpr-theme-launch",
  ".cpr-theme-menu",
  ".cpr-ncm-topbar-btn",
  ".cpr-agent-topbar-btn",
  ".cpr-agent-phone",
  ".ncm3d-overlay",
  ".ncm-shop",
  "#sidebar-tabs",
].join(",");
const CONTROL = [
  "button",
  "a[data-tab]",
  ".tab-label[data-tab]",
  "[role=tab]",
  "[role=button]",
  "[role=switch]",
  "input[type=checkbox]",
  "input[type=radio]",
  "input[type=submit]",
  "input[type=button]",
  "a[data-action]",
  "[data-nav-route]",
  "[data-roll-type]",
].join(",");
const TAB = "[data-tab], [data-view], [data-wd-tab], [role=tab]";
const SKIP = [
  ".cpr-netrunning-deck-app",
  ".gmc-soundboard",
  ".ns-editor",
  ".cpr-holocall-hud",
  "[inert]",
  "[aria-disabled=true]",
  "[contenteditable=true]",
  ".disabled",
].join(",");

export function interfaceCue(target) {
  const button = target?.closest?.(CONTROL);
  if (
    !button ||
    !button.closest(SURFACES) ||
    button.matches(":disabled") ||
    button.closest(SKIP)
  )
    return null;

  const active = button.matches(
    ".active, .is-active, [aria-selected=true], [aria-pressed=true]",
  );
  if (button.matches(".cpr-theme-card")) return active ? null : "theme";
  if (
    button.matches(
      ".cpr-ncm-topbar-btn, .cpr-agent-topbar-btn, [data-backpack]",
    )
  )
    return active ? "close" : "open";
  if (
    button.matches(
      ".cpr-theme-close, [data-pack-close], [data-return], [data-action=close], [data-action=close-phone], [data-action=go-back], [data-ncm-act=close]",
    )
  )
    return "close";
  if (
    button.matches(
      ".cpr-theme-launch, [data-library], [data-open-wizard], [data-portrait], [data-action^=open], [data-nav-route], [aria-haspopup=dialog]",
    )
  )
    return "open";
  if (button.matches(TAB)) return active ? null : "tab";
  if (
    button.matches(
      "[type=submit], [data-action=confirm], [data-action=purchaseCart], [data-action^=save]",
    )
  )
    return "press";
  // A native checkbox already has its new state during click capture.
  if (button.matches("input[type=checkbox]"))
    return button.checked ? "enable" : "disable";
  if (button.matches("input[type=radio]")) return "tap";
  if (button.hasAttribute("aria-expanded"))
    return button.getAttribute("aria-expanded") === "true" ? "close" : "open";
  if (button.matches("[aria-pressed], [role=switch]"))
    return active || button.getAttribute("aria-checked") === "true"
      ? "disable"
      : "enable";
  return "tap";
}

export function interfaceVolume() {
  return Math.min(
    1,
    Math.max(
      0,
      game.settings.get(game.system.id, "interfaceSoundVolume") / 100,
    ),
  );
}

export function interfaceRate(theme) {
  return 1 + ((RATES.get(theme) ?? 1) - 1) * 0.2;
}

let bank;
let retryAfter = 0;
let lastRequest = -Infinity;
let lastHover = -Infinity;
let voice;
const variants = new Set();

export function loadInterfaceBank() {
  // Loading is local only. AudioHelper.preload would ask every client to preload.
  if (performance.now() < retryAfter) return null;
  bank ??= Promise.all([
    fetch(
      new URL("../../../../sounds/ui-stereo.ogg?v=3", import.meta.url),
    ).then((response) => {
      if (!response.ok) throw new Error("Missing UI sound bank");
      return response.arrayBuffer();
    }),
    game.audio.unlock,
  ])
    .then(([bytes]) => game.audio.interface?.decodeAudioData(bytes))
    .catch(() => {
      // A slow VPN may reconnect mid-session. Don't request a missing file on every click.
      bank = null;
      retryAfter = performance.now() + 15000;
      return null;
    });
  return bank;
}

/** One quiet local voice. A fast second gesture fades the preceding tail. */
export async function playInterfaceCue(cue, theme) {
  try {
    const requested = performance.now();
    const hover = cue === "hover";
    if (!interfaceVolume() || !game.audio || requested - lastRequest < 45)
      return;
    // A hover may never interrupt another cue or consume the click cooldown.
    if (hover && (voice || requested - lastHover < 125)) return;
    // Some browsers leave a newly unlocked context suspended until the
    // first actual interaction. Resume inside that gesture, before decoding.
    const ctx = game.audio.interface;
    if (!ctx || game.audio.locked || !ctx.gainNode?.gain.value) return;
    if (hover) {
      if (ctx.state !== "running" || !bank) return;
      lastHover = requested;
    } else {
      lastRequest = requested;
      if (ctx.state === "suspended") await ctx.resume();
    }
    const buffer = await loadInterfaceBank();
    if (
      !buffer ||
      (hover
        ? lastHover !== requested || lastRequest >= requested || voice
        : lastRequest !== requested) ||
      performance.now() - requested > 100 ||
      ctx.state !== "running" ||
      !ctx.gainNode?.gain.value
    )
      return;
    const level = interfaceVolume();
    if (!level) return;
    const now = ctx.currentTime;
    if (voice) {
      voice.gain.gain.setValueAtTime(voice.gain.gain.value, now);
      voice.gain.gain.linearRampToValueAtTime(0, now + 0.016);
      voice.source.stop(now + 0.017);
    }
    const source = ctx.createBufferSource();
    const gain = ctx.createGain();
    source.buffer = buffer;
    // Keep the scanner and the low tab pulse in the same register across themes.
    source.playbackRate.value = interfaceRate(theme);
    gain.gain.setValueAtTime(level, now);
    source.connect(gain);
    gain.connect(ctx.gainNode);
    source.onended = () => {
      if (voice?.source === source) voice = null;
      source.disconnect();
      gain.disconnect();
    };
    const [offset, duration] = UI_CUES[variants.has(cue) ? cue + "-alt" : cue];
    source.start(now, offset / 1000, duration / 1000);
    voice = { source, gain };
    if (cue === "tap" || cue === "tab") {
      if (variants.has(cue)) variants.delete(cue);
      else variants.add(cue);
    }
  } catch {
    // A locked, missing or closed audio device must not interrupt a sheet action.
  }
}

function onClick(event) {
  if (!event.isTrusted || event.button !== 0 || event.currentTarget.hidden)
    return;
  cancelHover(event);
  const cue = interfaceCue(event.target);
  if (!cue) return;
  const theme =
    cue === "theme"
      ? event.target.closest(".cpr-theme-card").dataset.preview
      : event.currentTarget.documentElement.dataset.cprTheme;
  playInterfaceCue(cue, theme);
}

const pendingHover = new WeakMap();

function cancelHover({ currentTarget: doc }) {
  clearTimeout(pendingHover.get(doc));
  pendingHover.delete(doc);
}

function onPointerOver(event) {
  const { currentTarget: doc, target, relatedTarget } = event;
  if (
    !event.isTrusted ||
    event.pointerType !== "mouse" ||
    event.buttons ||
    doc.hidden
  )
    return;
  const tab = target.closest?.(TAB);
  if (!tab || tab.contains(relatedTarget) || interfaceCue(tab) !== "tab")
    return;
  cancelHover(event);
  // A small dwell filters out passing over a row en route to another control.
  pendingHover.set(
    doc,
    setTimeout(() => {
      pendingHover.delete(doc);
      if (
        !doc.hidden &&
        tab.isConnected &&
        tab.matches(":hover") &&
        interfaceCue(tab) === "tab"
      )
        playInterfaceCue("hover", doc.documentElement.dataset.cprTheme);
    }, 65),
  );
}

function onPointerOut(event) {
  if (!pendingHover.has(event.currentTarget)) return;
  if (!event.target.closest?.(TAB)?.contains(event.relatedTarget))
    cancelHover(event);
}

function bind(doc) {
  const options = { capture: true, passive: true };
  doc?.addEventListener("click", onClick, options);
  doc?.addEventListener("pointerover", onPointerOver, options);
  doc?.addEventListener("pointerout", onPointerOut, options);
  doc?.addEventListener("pointerdown", cancelHover, options);
}

export default function registerInterfaceSounds() {
  Hooks.once("ready", () => {
    bind(document);
    if (game.audio && interfaceVolume()) loadInterfaceBank();
  });
  Hooks.on("openDetachedWindow", (_id, win) => bind(win.document));
  Hooks.on("PopOut:loaded", (_app, node) => bind(node?.ownerDocument));
}
