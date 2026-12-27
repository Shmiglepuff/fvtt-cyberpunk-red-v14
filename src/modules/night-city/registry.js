// Public access for the system and macros. A separately enabled package owns
// its own hooks and data until the GM disables it and reloads the world.
const builtIn = new Map();
const system = "cyberpunk-red-core";
const channel = "system." + system;
const namespaces = {
  "cpr-agent-net": "phone",
  "cpr-night-city-map": "city",
  "cpr-npc-forge": "forge",
  "cpr-battlemaps": "volt",
  "cpr-night-city-2077": "chrome",
};

export function feature(id) {
  const installed = globalThis.game?.modules?.get?.(id);
  if (installed?.active) return installed;
  return builtIn.get(id) ?? installed;
}

export function installFeature(id, setup) {
  if (feature(id)?.active) return;
  const entry = { id, active: true };
  builtIn.set(id, entry);
  try {
    setup();
  } catch (error) {
    builtIn.delete(id);
    console.error("Night City | " + id, error);
    Hooks.once("ready", () =>
      ui.notifications.error(id + " · " + error.message),
    );
  }
}

export function exposeFeatures() {
  const api = {};
  for (const [id, key] of Object.entries(namespaces)) {
    Object.defineProperty(api, key, {
      enumerable: true,
      get: () => feature(id)?.api,
    });
  }
  game.cpr.nightCity = Object.freeze(api);
}

// Configurable options belong under the system tab. Reuse an existing module
// preference as the initial value. Keep the actual phone, map and calendar
// records at their existing keys so switching versions never forks a world.
const preferences = new Map();
export const citySettings = {
  register(id, key, config) {
    if (!config.config) return game.settings.register(id, key, config);
    const localKey = "nightCity_" + namespaces[id] + "_" + key;
    preferences.set(id + "." + key, localKey);
    const { scope, type, default: initial } = config;
    game.settings.register(id, key, {
      type,
      scope,
      config: false,
      default: initial,
    });
    const previous = game.settings.get(id, key);
    return game.settings.register(system, localKey, {
      ...config,
      default: previous,
    });
  },
  get(id, key, ...args) {
    const localKey = preferences.get(id + "." + key);
    return localKey
      ? game.settings.get(system, localKey, ...args)
      : game.settings.get(id, key, ...args);
  },
  set(id, key, value, ...args) {
    const localKey = preferences.get(id + "." + key);
    return localKey
      ? game.settings.set(system, localKey, value, ...args)
      : game.settings.set(id, key, value, ...args);
  },
};

// The system owns one Foundry socket. Envelope the original protocols so the
// phone, city pings and the core system cannot consume one another's messages.
export const citySocket = {
  emit(topic, payload) {
    return game.socket.emit(channel, { type: "nightCity", topic, payload });
  },
  on(topic, listener) {
    return game.socket.on(channel, (message, ...args) => {
      if (
        message?.type !== "nightCity" ||
        message.topic !== topic ||
        !message.payload
      )
        return;
      return listener(message.payload, ...args);
    });
  },
};

// Retain existing document paths. Foundry getFlag/setFlag only accept active
// packages. Normal document updates enforce ownership and preserve sibling flags.
export function updateFeatureFlag(doc, scope, key, value) {
  if (!Object.hasOwn(namespaces, scope) || !/^[\w-]+$/.test(key))
    throw new Error("Invalid Night City flag");
  return doc.update({
    ["flags." + scope + "." + (value == null ? "-=" : "") + key]: value ?? null,
  });
}

export function withFeature(id, fn) {
  return (...args) => {
    if (builtIn.has(id)) return fn(...args);
  };
}

// Resolve old macro selections without rewriting the GM's saved setting.
export function distancePack() {
  const selected = game.settings.get(system, "dvRollTableCompendium");
  if (
    selected === "cpr-night-city-2077.dv-tables" &&
    !game.modules?.get?.("cpr-night-city-2077")?.active
  ) {
    return system + ".nightcity_dv-tables";
  }
  return selected;
}
