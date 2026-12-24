/**
 * GM Console Socket RPC + ACK + serialized queues + Assistant GM world-setting
 * proxy + GM-verified broadcasts over `system.cyberpunk-red-core`.
 *
 * Uses `namespace: "gmConsole"` so it coexists cleanly with
 * `netrunning-socket.js` (`namespace: "netrunning2070"`) on the same socket.
 */

import {
  SOCKET_NAME,
  SOCKET_NAMESPACE,
  SYSTEM_ID,
  serialByKey,
} from "./util.js";

const STATE = (globalThis.__cprGmcSocketState ??= {
  handlers: Object.create(null),
  broadcasts: Object.create(null),
  locks: new Set(),
  queues: new Map(),
  pending: new Map(),
  initialized: false,
});

const {
  handlers: HANDLERS,
  broadcasts: BROADCASTS,
  locks: LOCKS,
  queues: QUEUES,
  pending: PENDING,
} = STATE;

/**
 * Whitelist of world settings that an Assistant GM (without SETTINGS_MODIFY)
 * may safely persist through the active GM socket proxy.
 */
export const SAFE_WORLD_SETTINGS = new Set([
  "gmNotes",
  "gmScreenPins",
  "progressClocks",
  "handoutsArchive",
  "combatAutoPlaylist",
  "campaignHub",
  "encounterPresets",
  "gmSoundboardPads",
  "nightCityWeather",
]);

/** Resolve an Actor from either an Actor UUID or TokenDocument UUID. */
export function resolveActor(uuid) {
  if (!uuid) return null;
  const doc = fromUuidSync(uuid);
  if (!doc) return null;
  return doc.actor ?? (doc.documentName === "Actor" ? doc : null);
}

/** Check whether an actor is represented by a non-hidden token on an active scene. */
export function actorVisibleOnScene(actor) {
  if (!actor) return false;
  if (actor.token) return !actor.token.hidden;
  for (const scene of game.scenes ?? []) {
    if (!scene.active && scene !== canvas?.scene) continue;
    if (scene.tokens.some((td) => td.actorId === actor.id && !td.hidden)) {
      return true;
    }
  }
  return false;
}

/** Safe flag key for a UUID (dots would create nested flag objects). */
export function doneKey(uuid) {
  return String(uuid ?? "").replaceAll(".", "_");
}

/** Whether `userId` is GM or has OWNER permission on at least one of `actors`. */
export function userOwnsAny(userId, ...actors) {
  const user = game.users?.get(userId);
  if (!user) return false;
  return (
    user.isGM || actors.some((a) => a?.testUserPermission?.(user, "OWNER"))
  );
}

/** Whether the current user can write world settings directly. */
export function canModifyWorldSettings() {
  if (!game.user) return false;
  if (typeof game.user.can === "function") {
    return Boolean(game.user.can("SETTINGS_MODIFY"));
  }
  return game.user.role === (CONST.USER_ROLES?.GAMEMASTER ?? 4);
}

/**
 * Safe world-setting writer: writes directly if SETTINGS_MODIFY is granted,
 * otherwise proxies whitelisted GM Console keys through `activeGM` for Assistant GMs.
 */
export async function setWorldSetting(key, value) {
  if (canModifyWorldSettings()) {
    return game.settings.set(SYSTEM_ID, key, value);
  }
  if (game.user?.isGM && SAFE_WORLD_SETTINGS.has(key)) {
    return asGM("setWorldSetting", { key, value });
  }
  console.warn(
    `cyberpunk-red-core | GM Console: missing SETTINGS_MODIFY for "${key}"`,
  );
  return null;
}

/**
 * Retry-search recent ChatMessages to absorb replication latency between
 * client socket RPC and server ChatMessage broadcast to `activeGM`.
 */
export async function findRecentMessage(
  predicate,
  { tries = 6, delayMs = 120 } = {},
) {
  for (let i = 0; i < tries; i += 1) {
    const msgs = game.messages?.contents ?? [];
    const start = Math.max(0, msgs.length - 40);
    for (let j = msgs.length - 1; j >= start; j -= 1) {
      const msg = msgs[j];
      if (predicate(msg)) return msg;
    }
    if (i + 1 < tries) {
      await new Promise((resolve) => {
        setTimeout(resolve, delayMs);
      });
    }
  }
  return null;
}

/** Produce a cycle-free, Document-free copy safe for socket ACK transmission. */
function serializeAck(val) {
  if (
    val === undefined ||
    val === null ||
    typeof val === "boolean" ||
    typeof val === "number" ||
    typeof val === "string"
  ) {
    return val ?? null;
  }
  if (
    val &&
    typeof val === "object" &&
    typeof val.uuid === "string" &&
    typeof val.documentName === "string"
  ) {
    return {
      uuid: val.uuid,
      id: val.id ?? null,
      documentName: val.documentName,
      name: val.name ?? "",
      ok: true,
    };
  }
  try {
    return JSON.parse(
      JSON.stringify(val, (_k, v) => {
        if (
          v &&
          typeof v === "object" &&
          typeof v.uuid === "string" &&
          typeof v.documentName === "string"
        ) {
          return {
            uuid: v.uuid,
            id: v.id ?? null,
            documentName: v.documentName,
          };
        }
        return typeof v === "function" ? undefined : v;
      }),
    );
  } catch (err) {
    console.warn(
      "cyberpunk-red-core | GM Console: failed to serialize ACK",
      err,
    );
    return null;
  }
}

async function runGMHandler(action, entry, data, userId) {
  const { fn, opts } = entry;
  if (opts) {
    const user = game.users?.get(userId);
    if ((opts.gmOnly || opts.auth === "gm") && !user?.isGM) {
      console.warn(
        `cyberpunk-red-core | GM Console socket "${action}" rejected (GM only): ${user?.name ?? userId}`,
      );
      return null;
    }
    if (opts.auth === "active" && !user?.active && !user?.isGM) {
      console.warn(
        `cyberpunk-red-core | GM Console socket "${action}" rejected (inactive user): ${user?.name ?? userId}`,
      );
      return null;
    }
    if (typeof opts.auth === "function" && !opts.auth(data, user, userId)) {
      console.warn(
        `cyberpunk-red-core | GM Console socket "${action}" rejected by auth check: ${user?.name ?? userId}`,
      );
      return null;
    }
  }

  const exec = async () => {
    const lKey =
      typeof opts?.lockKey === "function" ? opts.lockKey(data, userId) : null;
    if (lKey) {
      const fullKey = `${opts.lockGroup ?? action}:${lKey}`;
      if (LOCKS.has(fullKey)) return null;
      LOCKS.add(fullKey);
      try {
        return await fn(data, userId);
      } finally {
        LOCKS.delete(fullKey);
      }
    }
    return fn(data, userId);
  };

  const sKey =
    typeof opts?.serialKey === "function" ? opts.serialKey(data, userId) : null;
  if (sKey) {
    return serialByKey(QUEUES, `${opts.queueGroup ?? action}:${sKey}`, exec);
  }
  return exec();
}

/**
 * Execute an action on `activeGM` (with ACK promise for remote callers).
 * A second GM also forwards through `activeGM` so LOCKS and QUEUES stay single-writer.
 */
export async function asGM(
  action,
  data,
  { timeout = 12000, wait = true } = {},
) {
  const entry = HANDLERS[action];
  if (!entry) {
    throw new Error(
      `cyberpunk-red-core | Unknown GM Console action: ${action}`,
    );
  }
  const activeGM = game.users?.activeGM ?? null;
  if (activeGM?.isSelf || (!activeGM && game.user?.isGM)) {
    return runGMHandler(action, entry, data, game.user.id);
  }
  if (!activeGM) {
    ui.notifications?.warn(
      "Для этого действия требуется активный ведущий в игре.",
    );
    return null;
  }
  if (!wait) {
    game.socket.emit(SOCKET_NAME, {
      namespace: SOCKET_NAMESPACE,
      action,
      data,
    });
    return null;
  }
  const reqId = foundry.utils.randomID(12);
  return new Promise((resolve) => {
    const timer = setTimeout(
      () => {
        PENDING.delete(reqId);
        resolve(null);
      },
      Math.max(1000, Number(timeout) || 12000),
    );
    PENDING.set(reqId, { resolve, timer });
    game.socket.emit(SOCKET_NAME, {
      namespace: SOCKET_NAMESPACE,
      action,
      data,
      reqId,
    });
  });
}

/** Register an eager GM RPC handler with optional middleware (`gmOnly`, `auth`, `lockKey`, `serialKey`). */
export function registerGMHandler(action, fn, opts = null) {
  HANDLERS[action] = { fn, opts: opts ?? null };
}

/** Register a lazy GM RPC handler that loads its module on first call. */
export function registerLazyGMHandler(action, loader) {
  if (HANDLERS[action]) return;
  const wrapper = async (data, userId) => {
    await loader();
    const next = HANDLERS[action];
    if (!next || next.fn === wrapper) return null;
    return runGMHandler(action, next, data, userId);
  };
  HANDLERS[action] = { fn: wrapper, opts: null };
}

registerGMHandler(
  "setWorldSetting",
  async ({ key, value } = {}) => {
    if (typeof key !== "string" || !SAFE_WORLD_SETTINGS.has(key)) return null;
    if (!canModifyWorldSettings()) return null;
    return game.settings.set(SYSTEM_ID, key, value);
  },
  {
    gmOnly: true,
    queueGroup: "worldSetting",
    serialKey: ({ key } = {}) => key || null,
  },
);

/** Emit a broadcast packet to all other connected clients. */
export function broadcast(action, data) {
  game.socket?.emit(SOCKET_NAME, {
    namespace: SOCKET_NAMESPACE,
    action,
    data,
    all: true,
  });
}

/** Register a broadcast handler `(data, senderId) => void`. */
export function registerBroadcast(action, fn) {
  BROADCASTS[action] = fn;
}

/** Show a notification to a specific user (locally or via GM-verified broadcast). */
export function notifyUser(userId, message, level = "warn") {
  if (!message) return;
  if (!userId || userId === game.user?.id) {
    ui.notifications?.[level]?.(message);
    return;
  }
  broadcast("userNotify", {
    targetUserId: userId,
    level,
    message: String(message),
  });
}

registerBroadcast("userNotify", (payload, senderId) => {
  if (!game.users?.get(senderId)?.isGM) return;
  const { targetUserId, level, message } = payload ?? {};
  if (targetUserId && targetUserId !== game.user?.id) return;
  const fn = level === "info" || level === "error" ? level : "warn";
  ui.notifications?.[fn]?.(message);
});

/** Attach the GM Console socket listener once on `Hooks.once("ready")`. */
export function initSocket() {
  if (STATE.initialized || !game?.socket) return;
  STATE.initialized = true;

  // Server supplies `userId` as the 2nd callback argument (unforgeable by clients).
  game.socket.on(SOCKET_NAME, async (msg, userId) => {
    if (!msg || typeof msg !== "object" || msg.namespace !== SOCKET_NAMESPACE) {
      return;
    }

    if (msg.ack) {
      if (msg.targetUserId && msg.targetUserId !== game.user?.id) return;
      if (!game.users?.get(userId)?.isGM) return;
      const pending = PENDING.get(msg.ack);
      if (!pending) return;
      clearTimeout(pending.timer);
      PENDING.delete(msg.ack);
      pending.resolve(msg.result ?? null);
      return;
    }

    const { action, data, all, reqId } = msg;
    if (all) {
      try {
        await BROADCASTS[action]?.(data, userId);
      } catch (err) {
        console.error(
          `cyberpunk-red-core | GM Console broadcast "${action}" error`,
          err,
        );
      }
      return;
    }

    if (!game.users?.activeGM?.isSelf) return;
    const entry = HANDLERS[action];
    if (!entry) {
      if (reqId) {
        game.socket.emit(SOCKET_NAME, {
          namespace: SOCKET_NAMESPACE,
          ack: reqId,
          targetUserId: userId,
          result: null,
        });
      }
      return;
    }

    let result = null;
    try {
      result = await runGMHandler(action, entry, data, userId);
    } catch (err) {
      console.error(
        `cyberpunk-red-core | GM Console socket "${action}" error`,
        err,
      );
    }

    if (reqId) {
      game.socket.emit(SOCKET_NAME, {
        namespace: SOCKET_NAMESPACE,
        ack: reqId,
        targetUserId: userId,
        result: serializeAck(result),
      });
    }
  });
}
