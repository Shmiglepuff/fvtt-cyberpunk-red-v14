import { SYSTEM_ID as sys, esc } from "../gm-console/core/util.js";
import { label as t } from "./npc-labels.js";
import {
  conditions,
  electronics,
  senses,
  active,
  stamp,
  smokeZones,
  barriers,
  metersPerPixel,
  master,
} from "./npc-field.js";
import { alias, check } from "./npc-actions.js";
import {
  available,
  eligible,
  battlefield,
  config,
  roleOf,
} from "./npc-board.js";
import { inSight25, suppressionRound } from "./npc-squad.js";
import { CPRSuppressiveFireRoll } from "../rolls/cpr-rolls.js";

export async function makeSmoke(c, point, scale) {
  const zone = {
    ...stamp(c.parent),
    level: c.token._source.level,
    x: point.x,
    y: point.y,
    r: 5 / scale,
  };
  await c.parent.setFlag(sys, "npcSmoke", [...smokeZones(c.parent), zone]);
  return t("smokeInfo");
}
async function chooseEMP(actor) {
  const choices = electronics(actor);
  if (choices.length <= 2) return choices;
  const values = choices.map(
    (item, i) => '<option value="' + i + '">' + esc(item.name) + "</option>",
  );
  const selection = await foundry.applications.api.DialogV2.input({
    window: { title: t("chooseEMP") },
    content:
      "<p>" +
      esc(actor.name) +
      " · " +
      t("empInfo") +
      '</p><select name="first">' +
      values.join("") +
      '</select><select name="second">' +
      values
        .map((v, i) =>
          i === 1 ? v.replace("<option ", "<option selected ") : v,
        )
        .join("") +
      "</select>",
    ok: { label: t("confirmEMP") },
    rejectClose: false,
  });
  if (!selection) return null;
  if (selection.first === selection.second) {
    ui.notifications.warn(t("chooseEMP"));
    return chooseEMP(actor);
  }
  return [choices[selection.first], choices[selection.second]];
}

export async function statusEffect(c, unit, kind) {
  const a = unit.actor;
  const vision = senses(a);
  const ear = kind === "flashbang" && !vision.ear,
    eye = kind === "flashbang" && !vision.eye;
  const items = kind === "emp" ? await chooseEMP(a) : [];
  if (!items) return t("manualEMP");
  if (!ear && !eye && !items.length) return t("protected");
  const keys = [
    ...(eye ? ["ranged", "perceptionSight"] : []),
    ...(ear ? ["perceptionHearing"] : []),
  ];
  const changes = keys.map((k) => ({
    key: "bonuses." + k,
    type: "add",
    value: "-2",
  }));
  const cats = Object.fromEntries(
    keys.map((k, i) => [i, k === "ranged" ? "combat" : "skill"]),
  );
  const ids = items.map((i) => i.id);
  const info =
    kind === "emp"
      ? items.map((i) => i.name).join(", ")
      : [eye ? t("eye") : "", ear ? t("ear") : ""].filter(Boolean).join(" · ");
  const doc = {
    name: t(kind) + " · " + info,
    img: "systems/" + sys + "/icons/compendium/ammo/grenade_" + kind + ".svg",
    system: { changes },
    // npcCondition is the only timer. A second core duration would race
    // Foundry's automatic disable against our end-of-turn cleanup.
    transfer: false,
    flags: {
      [sys]: {
        npcCondition: { ...stamp(c.parent), kind, ids, ear, eye },
        changes: { cats, situational: {} },
      },
    },
  };
  const current = kind === "flashbang" && conditions(a, kind)[0];
  if (current) await current.update(doc);
  else await a.createEmbeddedDocuments("ActiveEffect", [doc]);
  return kind === "emp" ? t("offline") + " × " + ids.length : info;
}
export async function resist(c, unit, kind, rolls) {
  const roll = check(
    unit.actor,
    kind === "emp" ? "cybertech" : "resistTortureOrDrugs",
  );
  await roll.roll();
  rolls.push(roll);
  const outcome =
    roll.resultTotal > 15 ? t("resist") : await statusEffect(c, unit, kind);
  return (
    esc(alias(unit)) +
    " · " +
    roll.resultTotal +
    " / " +
    t("dv") +
    " 15 · " +
    esc(outcome)
  );
}

let drawing;
export function redrawField() {
  if (drawing && !drawing.destroyed) drawing.destroy({ children: true });
  drawing = null;
  if (!canvas?.ready || !globalThis.PIXI || !canvas.interface) return;
  const zones =
    game.combat?.scene?.id === canvas.scene?.id
      ? smokeZones().filter((z) => z.level === canvas.level?.id)
      : [];
  const walls = game.user?.isGM ? barriers() : [];
  if (!zones.length && !walls.length) return;
  const { Graphics, Container, Text } = globalThis.PIXI;
  drawing = new Container();
  drawing.eventMode = "none";
  drawing.zIndex = 950;
  canvas.interface.addChild(drawing);
  const g = new Graphics();
  drawing.addChild(g);
  const label = (s, x, y, color) => {
    const style = {
      fill: color,
      fontFamily: "monospace",
      fontSize: 15,
      fontWeight: "bold",
      stroke: { color: 0x07121b, width: 4 },
    };
    const modern = !!g.stroke;
    const title = modern
      ? new Text({ text: s, style })
      : new Text(s, { ...style, stroke: 0x07121b, strokeThickness: 4 });
    title.position.set(x, y);
    title.anchor.set(0.5);
    drawing.addChild(title);
  };
  for (const { x, y, r } of zones) {
    if (g.stroke)
      g.rect(x - r, y - r, 2 * r, 2 * r)
        .fill({ color: 0x7991a7, alpha: 0.31 })
        .stroke({ width: 2, color: 0xbbd8e9 });
    else
      g.lineStyle(2, 0xbbd8e9)
        .beginFill(0x7991a7, 0.31)
        .drawRect(x - r, y - r, r * 2, r * 2)
        .endFill();
    label(t("smoke") + " −4", x, y - r + 16, 0xd2efff);
  }
  for (const {
    c: [x, y, u, v],
    hp,
    max,
  } of walls) {
    const color = hp > 0 ? 0xffce68 : 0xff546b;
    if (!g.stroke) g.lineStyle(4, color, 0.86);
    g.moveTo(x, y).lineTo(u, v);
    if (g.stroke) g.stroke({ width: 4, color, alpha: 0.86 });
    label(hp + "/" + max + " HP", (x + u) / 2, (y + v) / 2 - 12, color);
  }
}
// Multiple combat updates can arrive while a GM is waiting for the server.
const retiring = new Set();
async function cleanup(combat, ended = false, units = combat?.combatants) {
  if (!combat || game.user !== game.users.activeGM) return;
  const actors = new Set(units.map((c) => c.actor).filter(Boolean));
  for (const a of actors) {
    const effects = a.effects.filter((e) => {
      const timer = e.getFlag(sys, "npcCondition");
      return (
        timer?.combat === combat.id &&
        (ended || !active(timer)) &&
        !retiring.has(e.uuid)
      );
    });
    if (!effects.length) continue;
    const keys = effects.map((e) => e.uuid);
    for (const uuid of keys) retiring.add(uuid);
    try {
      await a.deleteEmbeddedDocuments(
        "ActiveEffect",
        effects.map((e) => e.id),
      );
    } finally {
      for (const uuid of keys) retiring.delete(uuid);
    }
  }
}
async function onSuppression(message) {
  const flag = message.flags?.[sys]?.npcSuppressRoll;
  if (!flag || !master() || game.user !== game.users.activeGM) return;
  const combat = game.combat,
    c = combat?.combatant;
  if (
    !c ||
    !combat.started ||
    combat.id !== flag.combat ||
    combat.round !== flag.round ||
    c.id !== flag.source ||
    canvas.scene?.id !== combat.scene?.id ||
    !available(c) ||
    !config(combat).enabled ||
    !config(combat).escape ||
    !Number.isFinite(flag.total) ||
    !message.author ||
    !c.actor.testUserPermission(message.author, "OWNER") ||
    !(message.rolls?.[0] instanceof CPRSuppressiveFireRoll) ||
    c.getFlag(sys, "npcSuppressedByRoll") === combat.round
  )
    return;
  const { board, self } = battlefield(c);
  const targets = combat.turns.filter(
    (x) =>
      x !== c &&
      eligible(x) &&
      roleOf(x) !== "manual" &&
      available(x) &&
      x.token._source.level === self.level &&
      inSight25(board, self.p, { p: x.token.getMovementOrigin() }),
  );
  if (!targets.length) return;
  const round = combat.round,
    turn = combat.turn;
  await c.setFlag(sys, "npcSuppressedByRoll", round);
  const rolls = [],
    lines = [],
    updates = [];
  for (const unit of targets) {
    const defense = check(unit.actor, "concentration");
    await defense.roll();
    rolls.push(defense);
    const lost = defense.resultTotal < flag.total;
    if (lost)
      updates.push({
        _id: unit.id,
        ["flags." + sys + ".npcSuppression"]: {
          source: c.id,
          round: suppressionRound(round, turn, combat.turns.indexOf(unit)),
        },
      });
    lines.push(
      esc(alias(unit)) +
        " · " +
        defense.resultTotal +
        " / " +
        flag.total +
        " · " +
        t(lost ? "pinned" : "resist"),
    );
  }
  if (updates.length)
    await combat.updateEmbeddedDocuments("Combatant", updates, {
      turnEvents: false,
    });
  await ChatMessage.create({
    content: "<b>" + t("suppress") + "</b><br>" + lines.join("<br>"),
    rolls,
    whisper: message.whisper?.length
      ? ChatMessage.getWhisperRecipients("GM").map((u) => u.id)
      : [],
  });
}
export function registerField() {
  for (const event of [
    "canvasReady",
    "createWall",
    "updateWall",
    "deleteWall",
    "canvasLevelChange",
    "combatStart",
  ])
    Hooks.on(event, () => redrawField());
  Hooks.on("updateCombat", (combat, data) => {
    if (combat === game.combat) redrawField();
    if ("round" in data || "turn" in data) cleanup(combat).catch(console.warn);
  });
  Hooks.on("deleteCombatant", (c) => {
    if (
      c.actor &&
      !c.parent.combatants.some((other) => other.actor === c.actor)
    )
      cleanup(c.parent, true, [c]).catch(console.warn);
  });
  Hooks.on("deleteCombat", (combat) => {
    cleanup(combat, true).catch(console.warn);
    redrawField();
  });
  Hooks.on("createChatMessage", (m) => onSuppression(m).catch(console.warn));
  Hooks.on("moveToken", (token, move) => {
    const c = token.combatant,
      combat = c?.parent;
    if (
      game.user !== game.users.activeGM ||
      combat?.combatant !== c ||
      !combat?.started ||
      !conditions(token.actor, "flashbang").some(
        (e) => e.flags[sys].npcCondition.ear,
      )
    )
      return;
    const dist =
      ((move.passed.distance + move.history.distance) *
        metersPerPixel() *
        canvas.grid.size) /
      canvas.grid.distance;
    if (dist > 4.001 && c.getFlag(sys, "earLock") !== combat.round + 1)
      c.setFlag(sys, "earLock", combat.round + 1).catch(console.warn);
  });
  Hooks.on("preMoveToken", (token, move) => {
    const c = token.combatant;
    if (
      c?.parent.started &&
      c.parent.combatant === c &&
      c.getFlag(sys, "earLock") === c.parent.round &&
      move.passed.distance > 0
    ) {
      ui.notifications.warn(t("earLock"));
      if (!game.user.isGM) return false;
    }
  });
}
