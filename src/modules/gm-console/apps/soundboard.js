/**
 * GM Soundboard & Combat Auto-Music for Cyberpunk RED / 2077:
 * 1) 18 built-in procedural Cyberpunk WebAudio SFX cues (broadcast to all clients);
 * 2) Custom SFX pads (FilePicker / audio path stored in `gmSoundboardPads`);
 * 3) 1-click Mood Playlists switcher;
 * 4) Automatic combat/calm playlist switching on `combatStart` / `deleteCombat`.
 */

import {
  CSS_ROOT,
  SYSTEM_ID,
  TEMPLATE_BASE,
  refuse,
  setting,
} from "../core/util.js";
import { broadcast, setWorldSetting } from "../core/sockets.js";
import SystemAdapter from "../system-adapter.js";

const { ApplicationV2, HandlebarsApplicationMixin } = foundry.applications.api;

export const AUTO_PLAYLIST_SETTING = "combatAutoPlaylist";
export const CUSTOM_PADS_SETTING = "gmSoundboardPads";

export function readAutoPlaylistConfig() {
  const raw = setting(AUTO_PLAYLIST_SETTING, null);
  if (raw && typeof raw === "object") return foundry.utils.deepClone(raw);
  return { enabled: false, combatPlaylistId: "", calmPlaylistId: "" };
}

export function readCustomPads() {
  const raw = setting(CUSTOM_PADS_SETTING, null);
  if (raw && Array.isArray(raw.pads)) return foundry.utils.deepClone(raw.pads);
  return [];
}

/** Play an SFX locally (invoked by GM directly or via verified `gmSound` broadcast). */
export function playLocalSfx(key) {
  return SystemAdapter.playSfx(key);
}

/** Broadcast an SFX to all connected clients (GM only). */
export function broadcastGmSound(key, { local = true } = {}) {
  if (!game.user?.isGM || !key) return false;
  if (local) playLocalSfx(key);
  broadcast("gmSound", { key: String(key) });
  return true;
}

/** Start a mood playlist by id or fuzzy name, optionally stopping others. */
export async function playMoodPlaylist(idOrName, { stopOthers = true } = {}) {
  if (!game.user?.isGM) return null;
  const query = String(idOrName ?? "").trim();
  if (!query) return null;
  const low = query.toLowerCase();
  const pls = [...(game.playlists ?? [])];
  const target =
    pls.find((p) => p.id === query) ??
    pls.find((p) => p.name.toLowerCase() === low) ??
    pls.find((p) => p.name.toLowerCase().includes(low));
  if (!target) return null;
  if (stopOthers) {
    for (const p of pls) {
      if (p.id !== target.id && p.playing) {
        await p.stopAll().catch(() => {});
      }
    }
  }
  await target.playAll().catch(() => {});
  return target;
}

let audioHooksBound = false;
export function registerCombatAudioHooks() {
  if (audioHooksBound) return false;
  audioHooksBound = true;
  Hooks.on("combatStart", async () => {
    if (!game.users?.activeGM?.isSelf) return;
    const cfg = readAutoPlaylistConfig();
    if (!cfg.enabled || !cfg.combatPlaylistId) return;
    await playMoodPlaylist(cfg.combatPlaylistId);
  });
  Hooks.on("deleteCombat", async () => {
    if (!game.users?.activeGM?.isSelf) return;
    const cfg = readAutoPlaylistConfig();
    if (!cfg.enabled) return;
    if (cfg.calmPlaylistId) {
      await playMoodPlaylist(cfg.calmPlaylistId);
    } else if (cfg.combatPlaylistId) {
      const pl = game.playlists?.get(cfg.combatPlaylistId);
      if (pl?.playing) await pl.stopAll().catch(() => {});
    }
  });
  return true;
}

export class SoundboardApp extends HandlebarsApplicationMixin(ApplicationV2) {
  static DEFAULT_OPTIONS = {
    id: `${SYSTEM_ID}-soundboard`,
    classes: ["cpr", CSS_ROOT, "gmc-soundboard"],
    window: {
      title: "Аудиопульт ведущего",
      icon: "fa-solid fa-music",
      resizable: true,
    },
    position: { width: 780, height: 640 },
    actions: {
      playSfx: SoundboardApp.#onPlaySfx,
      addCustomPad: SoundboardApp.#onAddCustomPad,
      removeCustomPad: SoundboardApp.#onRemoveCustomPad,
      togglePlaylist: SoundboardApp.#onTogglePlaylist,
      stopAllPlaylists: SoundboardApp.#onStopAllPlaylists,
      saveAutoConfig: SoundboardApp.#onSaveAutoConfig,
    },
  };

  static PARTS = {
    body: {
      template: `${TEMPLATE_BASE}/apps/gm-console/soundboard.hbs`,
      scrollable: [".gmc-tool-body"],
    },
  };

  static open() {
    if (!game.user?.isGM) return refuse("Аудиопульт доступен только ведущему.");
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
    const cfg = readAutoPlaylistConfig();
    const playlists = [...(game.playlists ?? [])].map((p) => ({
      id: p.id,
      name: p.name,
      playing: Boolean(p.playing),
      count: p.sounds?.size ?? 0,
      isCombat: p.id === cfg.combatPlaylistId,
      isCalm: p.id === cfg.calmPlaylistId,
    }));
    const groups = SystemAdapter.getSfxGroups();
    return { playlists, groups, autoCfg: cfg };
  }

  static #onPlaySfx(_ev, target) {
    const key = target.dataset.key;
    if (key) broadcastGmSound(key);
  }

  static async #onAddCustomPad() {
    const root = this.element;
    const label = String(
      root?.querySelector('input[name="padLabel"]')?.value ?? "",
    ).trim();
    const src = String(
      root?.querySelector('input[name="padSrc"]')?.value ?? "",
    ).trim();
    if (!label || !src) {
      return refuse(
        "Укажите название и путь к аудиофайлу (например, sounds/alarm.ogg).",
      );
    }
    const pads = readCustomPads();
    pads.push({
      id: foundry.utils.randomID(8),
      label: label.slice(0, 48),
      src,
      volume: 0.75,
    });
    await setWorldSetting(CUSTOM_PADS_SETTING, { v: 1, pads });
    this.render();
    return true;
  }

  static async #onRemoveCustomPad(_ev, target) {
    const id = target.dataset.padId;
    if (!id) return;
    const pads = readCustomPads().filter((p) => p.id !== id);
    await setWorldSetting(CUSTOM_PADS_SETTING, { v: 1, pads });
    this.render();
  }

  static async #onTogglePlaylist(_ev, target) {
    const pl = game.playlists?.get(target.dataset.id);
    if (!pl) return;
    if (pl.playing) await pl.stopAll();
    else await playMoodPlaylist(pl.id);
    this.render();
  }

  static async #onStopAllPlaylists() {
    for (const p of game.playlists ?? []) {
      if (p.playing) await p.stopAll().catch(() => {});
    }
    this.render();
  }

  static async #onSaveAutoConfig() {
    const root = this.element;
    const next = {
      enabled: Boolean(
        root?.querySelector('input[name="autoEnabled"]')?.checked,
      ),
      combatPlaylistId: String(
        root?.querySelector('select[name="combatPl"]')?.value ?? "",
      ),
      calmPlaylistId: String(
        root?.querySelector('select[name="calmPl"]')?.value ?? "",
      ),
    };
    await setWorldSetting(AUTO_PLAYLIST_SETTING, next);
    registerCombatAudioHooks();
    ui.notifications?.info("Настройки автомузыки боя сохранены.");
    this.render();
  }
}
