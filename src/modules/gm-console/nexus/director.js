import { SYSTEM_ID as ID, setting, esc } from "../core/util.js";
import SystemAdapter from "../system-adapter.js";
import { t, agents, record, writeRecord, route } from "./store.js";
import { arrange, environment, fractionOfDay } from "./routing.js";

const track = "district77";
const guard = "cyberpunk-red-core.nightcity_npcs";
const jobs = new Set();
export function themes() {
  return [
    [track, "District 77"],
    ...game.playlists
      .filter((p) => !p.getFlag(ID, "nexusScore"))
      .map((p) => [p.id, p.name]),
  ];
}
export function lineups() {
  const packs = setting("encounterPresets", {})?.list ?? [];
  const soldiers = game.packs
    .get(guard)
    ?.index?.find((a) => a._id === "DImbKmps1XzNUq6J");
  return [
    ...(soldiers ? [["guard", soldiers.name]] : []),
    ...packs.map((p) => ["wave." + p.name, p.name]),
    ...game.actors
      .filter((a) => SystemAdapter.isNpcOrMonster(a))
      .map((a) => ["npc." + a.id, a.name]),
  ];
}

export function ambush() {
  const crew = lineups().find(([k]) => k === "guard");
  const chat = agents()
    ?.getWorldState()
    ?.chats?.find((c) => c.id === "chat-afterlife-lobby" && c.isPublic);
  return {
    id: "ambush",
    name: t("ambush"),
    weather: "heavyRain",
    music: track,
    dark: 78,
    red: true,
    alert: 3,
    sound: "corp-alarm",
    team: crew?.[0] ?? "",
    number: 2,
    chat: chat?.id ?? "",
    message: chat ? t("ambushText") : "",
    text: "",
    headline: "",
    caller: "",
    target: "",
  };
}

export function livePresets(scene) {
  return [ambush(), ...(record(scene).presets ?? [])];
}
export function currentScene(scene) {
  if (!game.user.isGM || !scene || canvas?.scene?.id !== scene.id)
    throw Error(t("currentOnly"));
}
export function currentLight(scene) {
  return {
    "environment.darknessLevel": scene.environment.darknessLevel,
    "environment.base.hue": scene.environment.base.hue,
    "environment.base.intensity": scene.environment.base.intensity,
    "environment.dark.hue": scene.environment.dark.hue,
    "environment.dark.intensity": scene.environment.dark.intensity,
    weather: scene._source.weather,
    ["flags." + ID + ".chaseStealth.alert"]:
      scene.getFlag(ID, "chaseStealth")?.alert ?? null,
  };
}

export async function play(id) {
  if (!game.user.isGM || !id) return;
  if (id === track) {
    let list = game.playlists.find((p) => p.getFlag(ID, "nexusScore"));
    if (!list)
      list = await game.playlists.documentClass.create({
        name: "District 77",
        mode: -1,
        flags: { [ID]: { nexusScore: true } },
        sounds: [
          {
            name: "District 77",
            path: "systems/" + ID + "/sounds/district-77.ogg",
            repeat: true,
            volume: 0.22,
          },
        ],
      });
    if (!list?.sounds.size) throw Error(t("missing"));
    await list.playSound(list.sounds.contents[0]);
    return list;
  }
  const list = game.playlists.get(id);
  if (!list?.sounds.size) throw Error(t("missing"));
  await list.playAll();
  return list;
}
export async function applyLook(scene, cfg) {
  if (!game.user.isGM || !scene) throw Error(t("gm"));
  const patch = {};
  if (cfg.dark !== "" && cfg.dark != null)
    patch["environment.darknessLevel"] = Math.max(
      0,
      Math.min(1, Number(cfg.dark) / 100),
    );
  if (cfg.alert !== "" && cfg.alert != null)
    patch["flags." + ID + ".chaseStealth.alert"] = Math.max(
      0,
      Math.min(5, Number(cfg.alert)),
    );
  if (cfg.red) {
    patch["environment.base.hue"] = 0;
    patch["environment.dark.hue"] = 0;
    patch["environment.base.intensity"] = 0.69;
    patch["environment.dark.intensity"] = 0.74;
  }
  if (cfg.weather) patch.weather = environment(cfg.weather);
  if (Object.keys(patch).length) await scene.update(patch);
  if (cfg.weather)
    await SystemAdapter.setWeather(cfg.weather, { announce: false });
  if (cfg.music) await play(cfg.music);
}

export async function applyWorld(scene, cfg) {
  currentScene(scene);
  if (cfg.hour !== "" && cfg.hour != null) {
    const delta = fractionOfDay(game.time.worldTime, Number(cfg.hour));
    if (delta) await game.time.advance(delta);
  }
  await applyLook(scene, cfg);
}

export async function spawn(scene, team, number) {
  currentScene(scene);
  if (team.startsWith("wave.")) {
    const preset = setting("encounterPresets", {})?.list?.find(
      (p) => p.name === team.slice(5),
    );
    if (!preset) throw Error(t("missing"));
    const { spawnEncounterEntries } =
      await import("../apps/encounter-builder.js");
    currentScene(scene);
    return spawnEncounterEntries(preset.entries, {
      formation: preset.formation,
    });
  }
  let actor;
  if (team === "guard") {
    const uuid = "Compendium." + guard + ".Actor.DImbKmps1XzNUq6J";
    actor = game.actors.find((a) => a.getFlag(ID, "nexusBase") === uuid);
    if (!actor) {
      const pack = game.packs.get(guard);
      const source = await pack?.getDocument("DImbKmps1XzNUq6J");
      if (!source) throw Error(t("missing"));
      const obj = source.toObject();
      delete obj._id;
      obj.folder = null;
      obj.ownership = { default: 0 };
      obj.flags ??= {};
      obj.flags[ID] ??= {};
      obj.flags[ID].nexusBase = uuid;
      actor = await Actor.create(obj, { renderSheet: false });
    }
  } else actor = game.actors.get(team.slice(4));
  if (!actor || !SystemAdapter.isNpcOrMonster(actor)) throw Error(t("missing"));
  const data = [];
  for (let i = 0; i < Math.max(1, Math.min(12, Number(number) || 1)); i++) {
    const doc = await actor.getTokenDocument(
      { actorLink: false, hidden: false },
      { parent: scene },
    );
    data.push(doc.toObject());
  }
  const g = scene.grid.size,
    d = scene.dimensions;
  const anchor = {
    x: Math.round(d.sceneX + Math.floor((d.sceneWidth * 0.7) / g) * g),
    y: Math.round(d.sceneY + Math.floor((d.sceneHeight * 0.4) / g) * g),
  };
  const group = arrange(scene, anchor, data);
  if (!group) throw Error(t("full"));
  currentScene(scene);
  return scene.createEmbeddedDocuments("Token", group);
}

export function validateCue(cfg, api = agents()) {
  if (cfg.team && !lineups().some(([id]) => id === cfg.team))
    throw Error(t("missing"));
  if (
    cfg.music &&
    cfg.music !== track &&
    !game.playlists.get(cfg.music)?.sounds.size
  )
    throw Error(t("missing"));
  if (
    (cfg.message || cfg.headline || cfg.text || cfg.caller || cfg.target) &&
    !api
  )
    throw Error(t("offline"));
  if (
    cfg.message &&
    !api?.getWorldState()?.chats?.some((c) => c.id === cfg.chat)
  )
    throw Error(t("chooseChat"));
  if (Boolean(cfg.headline) !== Boolean(cfg.text)) throw Error(t("newsFields"));
  if (
    (cfg.caller || cfg.target) &&
    (!api.getContacts().some((c) => c.kind === "npc" && c.id === cfg.caller) ||
      !api
        .getContacts()
        .some((c) => c.kind === "player" && c.id === cfg.target))
  )
    throw Error(t("chooseCall"));
}

export async function deliver(cfg, scene, api = agents()) {
  if (!game.user.isGM) throw Error(t("gm"));
  const done = async (name, body) => {
    const response = await api.dispatch(name, body);
    if (response?.ok === false) throw Error(t("deliveryFailed") + " · " + name);
  };
  if (cfg.message)
    await done("sendMessage", { chatId: cfg.chat, text: cfg.message });
  if (cfg.headline)
    await done("createNews", {
      channelId: "n54",
      authorLabel: "N54 NEWS",
      priority: "breaking",
      headline: cfg.headline,
      body: cfg.text,
      district: route(scene).districts?.[0] || "city-center",
    });
  if (cfg.caller) {
    const caller = api.getContacts().find((c) => c.id === cfg.caller);
    if (
      !caller ||
      !(await api.startHoloCall({ caller, targetPersonaId: cfg.target }))
    )
      throw Error(t("deliveryFailed"));
  }
}

export async function runCue(scene, cfg) {
  currentScene(scene);
  if (jobs.has(scene.id) || record(scene).running) throw Error(t("busy"));
  validateCue(cfg);
  jobs.add(scene.id);
  try {
    const state = {
      id: cfg.id,
      name: cfg.name,
      before: Object.entries(currentLight(scene)),
      weather: setting("nightCityWeather", "clear"),
      music: cfg.music,
      wasPlaying: game.playlists.some(
        (p) =>
          (cfg.music === track
            ? p.getFlag(ID, "nexusScore")
            : p.id === cfg.music) && p.playing,
      ),
    };
    await writeRecord(scene, { running: state });
    currentScene(scene);
    await applyLook(scene, cfg);
    if (cfg.sound) {
      const { broadcastGmSound } = await import("../apps/soundboard.js");
      broadcastGmSound(cfg.sound);
    }
    if (cfg.team) await spawn(scene, cfg.team, cfg.number);
    currentScene(scene);
    await deliver(cfg, scene);
    ui.notifications.info(t("started") + " · " + esc(cfg.name));
  } finally {
    jobs.delete(scene.id);
  }
}

export async function resetCue(scene) {
  currentScene(scene);
  const saved = record(scene).running;
  if (!saved || jobs.has(scene.id)) return;
  jobs.add(scene.id);
  try {
    // Allowlist the reversible fields. Never replay arbitrary document updates.
    const restore = {};
    const vals = Object.fromEntries(saved.before);
    for (const k of Object.keys(currentLight(scene))) {
      if (!Object.hasOwn(vals, k)) continue;
      if (k.endsWith(".alert") && vals[k] == null) {
        if (scene.getFlag(ID, "chaseStealth")?.alert != null)
          restore["flags." + ID + ".chaseStealth.-=alert"] = null;
      } else restore[k] = vals[k];
    }
    await scene.update(restore);
    if (saved.weather)
      await SystemAdapter.setWeather(saved.weather, { announce: false });
    if (saved.music && !saved.wasPlaying) {
      const p =
        saved.music === track
          ? game.playlists.find((v) => v.getFlag(ID, "nexusScore"))
          : game.playlists.get(saved.music);
      if (p?.playing) await p.stopAll();
    }
    await writeRecord(scene, { running: null });
  } finally {
    jobs.delete(scene.id);
  }
}
