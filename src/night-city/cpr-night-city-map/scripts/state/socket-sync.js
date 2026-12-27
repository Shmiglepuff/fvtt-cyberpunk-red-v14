import { citySocket, citySettings } from "../../../../modules/night-city/registry.js";
/**
 * Multiplayer socket sync for live 3D radar pings and player-to-GM marker edits.
 */

import { MODULE_ID, SETTINGS_KEYS, SOCKET_CHANNEL } from "../data/constants.js";
import {
  canUserCreatePin,
  canUserModifyPin,
  getStoredPins,
  normalizePin,
  removePinFromList,
  saveAllPinsAsGM,
  upsertPinInList,
} from "./pin-store.js";

const pingListeners = new Set();

export function onMapPing(handler) {
  pingListeners.add(handler);
  return () => pingListeners.delete(handler);
}

export function broadcastPing({ x, y, label = "", color = "#00f0ff", focus = false }) {
  const msg = {
    type: "ping",
    x: Number.isFinite(Number(x)) ? Number(x) : 1344,
    y: Number.isFinite(Number(y)) ? Number(y) : 756,
    label: String(label).slice(0, 120),
    color,
    focus: Boolean(focus),
    senderId: game.user?.id ?? "",
    senderName: game.user?.name ?? "Netrunner",
  };
  for (const fn of pingListeners) fn(msg);
  citySocket.emit(SOCKET_CHANNEL, msg);
}

export async function savePin(rawPin) {
  const user = game.user;
  const allowPlayers = Boolean(citySettings.get(MODULE_ID, SETTINGS_KEYS.ALLOW_PLAYER_PINS));
  const pins = getStoredPins();
  const existing = rawPin?.id ? pins.find((p) => p.id === rawPin.id) : null;

  if (existing) {
    if (!canUserModifyPin(user, existing, allowPlayers)) {
      return { ok: false, reason: "permission" };
    }
  } else if (!canUserCreatePin(user, allowPlayers)) {
    return { ok: false, reason: "permission" };
  }

  const normalized = normalizePin(rawPin, {
    userId: existing?.authorId || user?.id,
    userName: existing?.authorName || user?.name,
    isGM: Boolean(user?.isGM),
  });

  if (user?.isGM) {
    await saveAllPinsAsGM(upsertPinInList(pins, normalized));
    return { ok: true, pin: normalized };
  }

  if (!game.users?.activeGM) {
    return { ok: false, reason: "no-gm" };
  }

  citySocket.emit(SOCKET_CHANNEL, {
    type: "mutatePin",
    action: "upsert",
    senderId: user.id,
    pin: normalized,
  });
  return { ok: true, pin: normalized };
}

export async function deletePin(pinId) {
  const user = game.user;
  const allowPlayers = Boolean(citySettings.get(MODULE_ID, SETTINGS_KEYS.ALLOW_PLAYER_PINS));
  const pins = getStoredPins();
  const existing = pins.find((p) => p.id === pinId);
  if (!existing) return { ok: false, reason: "not-found" };

  if (!canUserModifyPin(user, existing, allowPlayers)) {
    return { ok: false, reason: "permission" };
  }

  if (user?.isGM) {
    await saveAllPinsAsGM(removePinFromList(pins, pinId));
    return { ok: true };
  }

  if (!game.users?.activeGM) {
    return { ok: false, reason: "no-gm" };
  }

  citySocket.emit(SOCKET_CHANNEL, {
    type: "mutatePin",
    action: "delete",
    senderId: user.id,
    pinId,
  });
  return { ok: true };
}

async function handleRelayedMutation(data) {
  if (game.users.activeGM !== game.user) return;
  const allowPlayers = Boolean(citySettings.get(MODULE_ID, SETTINGS_KEYS.ALLOW_PLAYER_PINS));
  const sender = game.users.get(data.senderId);
  if (!sender) return;

  const pins = getStoredPins();
  if (data.action === "upsert" && data.pin) {
    const existing = pins.find((p) => p.id === data.pin.id);
    if (existing) {
      if (!canUserModifyPin(sender, existing, allowPlayers)) return;
    } else if (!canUserCreatePin(sender, allowPlayers)) {
      return;
    }
    const clean = normalizePin(data.pin, {
      userId: existing?.authorId || sender.id,
      userName: existing?.authorName || sender.name,
      isGM: Boolean(sender.isGM),
    });
    await saveAllPinsAsGM(upsertPinInList(pins, clean));
    return;
  }

  if (data.action === "delete" && typeof data.pinId === "string") {
    const existing = pins.find((p) => p.id === data.pinId);
    if (!existing || !canUserModifyPin(sender, existing, allowPlayers)) return;
    await saveAllPinsAsGM(removePinFromList(pins, data.pinId));
  }
}

export function registerSocketListener() {
  citySocket.on(SOCKET_CHANNEL, async (data) => {
    if (!data || typeof data !== "object") return;
    if (data.type === "ping") {
      for (const fn of pingListeners) fn(data);
      if (data.senderId !== game.user?.id && data.label) {
        ui.notifications?.info(
          game.i18n.format("CPR_NCM.toast.remotePing", {
            user: data.senderName || "Netrunner",
            label: data.label,
          }),
        );
      }
      return;
    }
    if (data.type === "mutatePin") {
      await handleRelayedMutation(data);
    }
  });
}
