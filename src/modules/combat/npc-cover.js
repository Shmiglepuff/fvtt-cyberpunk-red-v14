import { SYSTEM_ID as sys, esc } from "../gm-console/core/util.js";
import { rollTypes } from "../rolls/cpr-rolls.js";
import { label as t } from "./npc-labels.js";
import { metersPerPixel, barriers } from "./npc-field.js";
import { crosses } from "./npc-doctrine.js";
import { battlefield, weaponList } from "./npc-board.js";
import { difficulty, barrierBetween } from "./npc-planner.js";
import { alias } from "./npc-actions.js";
const flag = "flags." + sys + ".npcCover";
const data = (w) => w.getFlag(sys, "npcCover");
const state = (w) => ({
  move: w.move,
  sight: w.sight,
  light: w.light,
  sound: w.sound,
});
function pieceCount(w) {
  const [x, y, u, v] = w.c;
  return Math.max(
    1,
    Math.ceil(((Math.hypot(u - x, v - y) - 1) * metersPerPixel()) / 2),
  );
}
export async function prepareCover(walls, hp) {
  if (
    !game.user.isGM ||
    !canvas.ready ||
    !Number.isInteger(hp) ||
    hp < 1 ||
    hp > 1000
  )
    return;
  const scene = canvas.scene;
  const changes = [],
    extra = [];
  for (const w of walls) {
    if (w.parent !== scene || w.door || (!w.move && !data(w))) continue;
    const saved = data(w)?.saved ?? state(w);
    const mark = { hp, max: hp, saved };
    const n = pieceCount(w),
      [x, y, u, v] = w.c;
    const point = (i) => [
      Math.round(x + ((u - x) * i) / n),
      Math.round(y + ((v - y) * i) / n),
    ];
    for (let i = 0; i < n; i++) {
      const c = [...point(i), ...point(i + 1)];
      if (i === 0) changes.push({ _id: w.id, c, ...saved, [flag]: mark });
      else {
        const clone = w.toObject();
        delete clone._id;
        clone.flags[sys] = { ...clone.flags[sys], npcCover: mark };
        extra.push({ ...clone, ...saved, c });
      }
    }
  }
  if (!changes.length) throw Error(t("selectWalls"));
  if (extra.length) await scene.createEmbeddedDocuments("Wall", extra);
  await scene.updateEmbeddedDocuments("Wall", changes);
  return changes.length + extra.length;
}
export async function hitCover(scene, walls, amount) {
  if (!game.user.isGM || scene !== canvas.scene || !(amount > 0)) return [];
  const changes = [],
    left = [];
  for (const wall of walls) {
    const w = scene.walls.get(wall.id),
      old = w && data(w);
    if (!old?.hp || w.door) continue;
    const hp = Math.max(0, old.hp - amount);
    changes.push({
      _id: w.id,
      [flag + ".hp"]: hp,
      ...(hp ? {} : { move: 0, sight: 0, light: 0, sound: 0 }),
    });
    left.push(hp);
  }
  if (changes.length) await scene.updateEmbeddedDocuments("Wall", changes);
  return left;
}
export async function manageCover() {
  if (!game.user.isGM || !canvas.ready) return;
  const scene = canvas.scene;
  const walls = (canvas.walls?.controlled ?? [])
    .map((o) => o.document)
    .filter((w) => !w.door);
  const marked = walls.filter((w) => data(w));
  const count = walls.reduce((s, w) => s + pieceCount(w), 0);
  const preset = [
    ["wood", 5, 20],
    ["concrete", 10, 25],
    ["glass", 15, 30],
    ["stone", 20, 40],
    ["steel", 25, 50],
    ["plastic", 0, 15],
  ]
    .flatMap(([k, a, b]) =>
      [a, b].map((hp, i) =>
        hp
          ? '<option value="' +
            hp +
            '">' +
            t(k) +
            " · " +
            t(i ? "thick" : "thin") +
            " · " +
            hp +
            " HP</option>"
          : "",
      ),
    )
    .join("");
  const dialog = await foundry.applications.api.DialogV2.wait({
    window: { title: t("walls") },
    content:
      "<p>" +
      t("selectWalls") +
      "</p><p>" +
      t("sections") +
      " " +
      walls.length +
      " → " +
      count +
      " · " +
      t("marked") +
      " " +
      barriers().length +
      "</p><label>" +
      t("material") +
      '<select name="strength">' +
      preset +
      "</select></label><p>" +
      t("split") +
      "</p><label>" +
      t("manualLoss") +
      ' <input type="number" min="1" step="1" name="loss" value="10"></label>',
    buttons: [
      {
        action: "mark",
        label: t("markWalls"),
        callback: (_e, b) => ({ hp: Number(b.form.elements.strength.value) }),
      },
      { action: "restore", label: t("restore"), callback: () => "restore" },
      {
        action: "damage",
        label: t("damage"),
        callback: (_e, b) => ({ loss: Number(b.form.elements.loss.value) }),
      },
    ],
  });
  if (!dialog || canvas.scene !== scene) return;
  if (dialog.hp) await prepareCover(walls, dialog.hp);
  else if (!marked.length) ui.notifications.warn(t("selectWalls"));
  else if (dialog === "restore")
    await scene.updateEmbeddedDocuments(
      "Wall",
      marked.map((w) => ({
        _id: w.id,
        ...data(w).saved,
        [flag + ".hp"]: data(w).max,
      })),
    );
  else if (Number.isInteger(dialog.loss) && dialog.loss > 0)
    await hitCover(scene, marked, dialog.loss);
}
export function blastWalls(point, scale, radius = 5) {
  return barriers().filter(
    (w) =>
      w.hp > 0 &&
      crosses(
        { x: w.c[0], y: w.c[1] },
        { x: w.c[2], y: w.c[3] },
        { ...point, r: radius / scale },
      ),
  );
}
export async function breakCover(c, plan) {
  const { board, self, targets } = battlefield(c);
  const enemy = targets.find((a) => a.id === plan.target);
  const target = enemy && barrierBetween(board, self.p, enemy.p);
  const gun = weaponList(c.actor, board.squad?.options).find(
    (w) => w.id === plan.weapon.id && !w.service && w.row >= 0,
  );
  if (
    !target ||
    target.wall.id !== plan.wall ||
    !gun ||
    difficulty(gun.row, board.distance(self.p, target.point)) !== plan.dv
  )
    throw Error(t("pauseReason"));
  const item = c.actor.items.get(gun.id);
  const roll = item.createRoll(rollTypes.ATTACK, c.actor, {
    npcAim: { from: c.token, to: target.point },
  });
  if (!item.hasAmmo(roll)) throw Error(t("pauseReason"));
  await item.confirmRoll(roll);
  await roll.roll();
  const rolls = [roll];
  let result =
    t("breach") + " · " + roll.resultTotal + " / " + t("dv") + " " + plan.dv;
  let stop = false;
  if (roll.resultTotal > plan.dv) {
    const damage = item.createRoll(rollTypes.DAMAGE, c.actor);
    await damage.roll();
    rolls.push(damage);
    const [left] = await hitCover(
      c.token.parent,
      [target.wall],
      damage.resultTotal,
    );
    result +=
      " · " +
      t("damage") +
      " " +
      damage.resultTotal +
      " · " +
      (left ? left + " HP" : t("broken"));
    stop = !left;
  } else result += " · " + t("miss");
  if (
    (item.system.quality === "poor" ||
      item?.flags?.["cyberpunk-red-core"]?.krUnreliable) &&
    item.system.critFailEffect === "jammed" &&
    roll.wasCritFail()
  ) {
    await item.setFlag(sys, "npcJam", true);
    stop = true;
    result += " · " + t("jam");
  }
  await ChatMessage.create({
    speaker: { scene: c.parent.scene.id, token: c.token.id, alias: alias(c) },
    content: "<b>" + esc(alias(c)) + " · " + result + "</b>",
    rolls,
  });
  return { result, stop };
}
