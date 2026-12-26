import {
  t,
  esc,
  prompt,
  select,
  line,
  serial,
  warn,
  input,
  active,
  check,
  button,
  menu,
  on,
} from "./core.js";

import { record, writeRecord } from "../gm-console/nexus/store.js";
const state = (s) =>
  record(s).opsAlert ?? {
    level: 0,
    armed: false,
    log: [],
    cue: "",
    limit: 4,
    doors: [],
  };
export const nextLevel = (current, n) => Math.max(0, Math.min(4, current + n));
export async function raise(scene, source, count = 1, manual = false) {
  if (!active() || !scene || !on("Alert")) return;
  return serial("alert" + scene.id, async () => {
    const old = state(scene);
    if (!old.armed && !manual) return;
    const level = nextLevel(old.level, count);
    const entry = { level, source, at: game.time.worldTime };
    const next = { ...old, level, log: [entry, ...old.log].slice(0, 24) };
    await writeRecord(scene, { opsAlert: next });
    ui.notifications.info(
      esc(scene.name) + " · " + level + "/4 · " + t("level" + level),
    );
    if (
      old.level < old.limit &&
      level >= old.limit &&
      canvas.scene?.id === scene.id
    )
      await trigger(scene, next);
  });
}
async function trigger(scene, cfg) {
  const { livePresets, runCue } =
    await import("../gm-console/nexus/director.js");
  const cue = livePresets(scene).find((x) => x.id === cfg.cue);
  if (!cue) return warn("noCue");
  const doors = cfg.doors
    .map((k) => scene.walls.get(k))
    .filter((w) => w?.door && w.ds !== 2);
  const effects = [
    cue.name,
    cue.team ? cue.team + " ×" + cue.number : "",
    cue.message,
    cue.headline,
    cue.caller,
    cue.music,
    cue.sound,
  ]
    .filter(Boolean)
    .join(" · ");
  const ok = await prompt(
    t("alert"),
    line(scene.name, cfg.level + "/4") +
      line(t("cue"), effects) +
      line(t("doors"), doors.length) +
      "<p>" +
      t("confirmAlert") +
      "</p>",
    "run",
  );
  if (
    !ok ||
    !active() ||
    scene !== canvas.scene ||
    state(scene).level !== cfg.level
  )
    return;
  await runCue(scene, cue);
  if (doors.length) {
    const restore = doors.map((w) => ({ _id: w.id, ds: w.ds }));
    await writeRecord(scene, { opsDoors: restore });
    await scene.updateEmbeddedDocuments(
      "Wall",
      restore.map((x) => ({ _id: x._id, ds: 2 })),
    );
  }
}
async function clear(scene) {
  if (!(await prompt(t("reset"), line(scene.name, t("resetInfo"))))) return;
  const { resetCue } = await import("../gm-console/nexus/director.js");
  await resetCue(scene);
  const saved = record(scene).opsDoors ?? [];
  const walls = saved.filter((w) => scene.walls.get(w._id)?.ds === 2);
  if (walls.length) await scene.updateEmbeddedDocuments("Wall", walls);
  await writeRecord(scene, {
    opsDoors: [],
    opsAlert: { ...state(scene), level: 0 },
  });
}
async function setup(scene) {
  const cfg = state(scene);
  const { livePresets } = await import("../gm-console/nexus/director.js");
  const doors = scene.walls.filter((w) => w.door);
  const f = await prompt(
    scene.name,
    check("armed", cfg.armed) +
      select("cue", [
        ["", "—"],
        ...livePresets(scene).map((c) => [c.id, c.name, cfg.cue === c.id]),
      ]) +
      input("limit", cfg.limit, "number", 1, 4) +
      "<details><summary>" +
      t("doors") +
      "</summary>" +
      doors
        .map((w) =>
          check(
            "door" + w.id,
            cfg.doors.includes(w.id),
            w.name || w.c.slice(0, 2).join(", "),
          ),
        )
        .join("") +
      "</details>",
  );
  if (f && active())
    await writeRecord(scene, {
      opsAlert: {
        ...state(scene),
        armed: !!f.armed,
        cue: f.cue,
        limit: Number(f.limit),
        doors: doors.filter((w) => f["door" + w.id]).map((w) => w.id),
      },
    });
}
export function consoleFor(scene) {
  if (!active() || !scene) return;
  const cfg = state(scene);
  const actions = {
    configure: () => setup(scene),
    raise: () => raise(scene, game.user.name, 1, true),
    lower: () => raise(scene, game.user.name, -1, true),
    run: () => trigger(scene, cfg),
    reset: () => clear(scene),
  };
  return menu(
    t("alert") + " · " + scene.name,
    line(t("level" + cfg.level), cfg.level + " / 4") +
      '<progress max="4" value="' +
      cfg.level +
      '"></progress>' +
      line(t("armed"), cfg.armed ? "ON" : "OFF") +
      '<div class="ops-grid">' +
      Object.keys(actions)
        .map((k) => button(k))
        .join("") +
      "</div>" +
      cfg.log.map((x) => line(x.source, x.level + "/4 · " + x.at)).join(""),
    actions,
  );
}
