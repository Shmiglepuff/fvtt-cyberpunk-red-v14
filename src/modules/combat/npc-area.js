import { card as corgo, applies as allowed } from "../automation/rules.js";
import { resist, makeSmoke } from "./npc-effects.js";
import { blastWalls, hitCover } from "./npc-cover.js";
import { SYSTEM_ID as sys, esc } from "../gm-console/core/util.js";
import { rollTypes, CPRDamageRoll } from "../rolls/cpr-rolls.js";
import { label as t } from "./npc-labels.js";
import { alias, check, dodge } from "./npc-actions.js";
import { battlefield, weaponList, available } from "./npc-board.js";
import {
  inSight25,
  inBlast,
  blastTargets,
  blastDV,
  suppressionRound,
} from "./npc-squad.js";

const who = (c) => esc(alias(c));
const fail = () => {
  throw Error(t("pauseReason"));
};
function post(c, content, rolls) {
  return ChatMessage.create({
    speaker: { scene: c.parent.scene.id, token: c.token.id, alias: alias(c) },
    content,
    rolls,
  });
}
function matching(plan, victims) {
  if (
    !victims.length ||
    victims.length !== plan.area.length ||
    victims.some((v) => !plan.area.includes(v.id))
  )
    fail();
}

async function fire(c, item, type, to) {
  const roll = item.createRoll(type, c.actor, {
    npcAim: { from: c.token, to },
  });
  if (
    !item.hasAmmo(roll) ||
    item.bulletConsumption(roll) !== (type === rollTypes.SUPPRESSIVE ? 10 : 1)
  )
    fail();
  await item.confirmRoll(roll);
  await roll.roll();
  const jam =
    (item.system.quality === "poor" ||
      item?.flags?.["cyberpunk-red-core"]?.krUnreliable) &&
    item.system.critFailEffect === "jammed" &&
    roll.wasCritFail();
  if (jam) await item.setFlag(sys, "npcJam", true);
  return { roll, jam };
}
async function suppress(c, plan, { board, self, targets }) {
  const group = board.squad;
  if (
    !weaponList(c.actor, group.options).some(
      (w) => w.id === plan.weapon.id && w.suppress && !w.service,
    )
  )
    fail();
  if (group.others.some((u) => inSight25(board, self.p, u))) fail();
  const victims = targets.filter((u) => inSight25(board, self.p, u));
  matching(plan, victims);
  const combat = c.parent,
    round = combat.round,
    turn = combat.turn;
  const checks = victims.map((u) => {
    const unit = combat.combatants.get(u.id);
    return {
      unit,
      defense: check(unit.actor, "concentration"),
      due: suppressionRound(round, turn, combat.turns.indexOf(unit)),
    };
  });
  const { roll, jam } = await fire(
    c,
    c.actor.items.get(plan.weapon.id),
    rollTypes.SUPPRESSIVE,
  );
  const lines = [],
    updates = [];
  for (const { unit, defense, due } of checks) {
    await defense.roll();
    const pinned = roll.resultTotal > defense.resultTotal;
    if (pinned)
      updates.push({
        _id: unit.id,
        ["flags." + sys + ".npcSuppression"]: { round: due, source: c.id },
      });
    lines.push(
      who(unit) +
        " · " +
        t("concentration") +
        " " +
        defense.resultTotal +
        " · " +
        t(pinned ? "pinned" : "resist"),
    );
  }
  if (updates.length)
    await combat.updateEmbeddedDocuments("Combatant", updates, {
      turnEvents: false,
    });
  const title =
    t("suppress") +
    " · −10 · " +
    roll.resultTotal +
    (jam ? " · " + t("jam") : "");
  await post(
    c,
    [
      "<b>" + who(c) + " · " + title + "</b>",
      ...lines,
      updates.length ? t("seek") : "",
    ].join("<br>"),
    [roll, ...checks.map((x) => x.defense)],
  );
  return (
    title + " · " + t("pinned") + " " + updates.length + "/" + checks.length
  );
}

// The location of a miss belongs to the GM. Rows and columns represent 2 m squares.
async function scatter(plan, scale, total, preview) {
  const choices = [];
  for (let y = -2; y <= 2; y++)
    for (let x = -2; x <= 2; x++) {
      const point = {
        x: plan.center.x + (x * 2) / scale,
        y: plan.center.y + (y * 2) / scale,
      };
      choices.push({
        point,
        label: x === 0 && y === 0 ? "◎" : x * 2 + ", " + y * 2,
      });
    }
  const html = choices
    .map(
      ({ label }, i) =>
        '<label style="display:grid;text-align:center;padding:4px;cursor:pointer;font-size:12px;border:1px solid #397f8a"><input style="margin:auto" type="radio" name="impact" value="' +
        i +
        '" ' +
        (i === 12 ? "checked" : "") +
        ">" +
        label +
        "</label>",
    )
    .join("");
  const value = await foundry.applications.api.DialogV2.input({
    window: { title: t("scatter") },
    position: {
      left: Math.max(10, innerWidth - 475),
      top: Math.max(15, Math.min(innerHeight - 520, 260)),
    },
    content:
      "<b>" +
      total +
      " / " +
      t("dv") +
      " " +
      plan.dv +
      "</b><p>" +
      t("scatterHelp") +
      '</p><div style="display:grid;grid-template-columns:repeat(5,1fr);gap:3px">' +
      html +
      "</div>",
    ok: { label: t("resolve") },
    render: (_ev, dlg) =>
      dlg.element.addEventListener("change", (ev) => {
        const choice = choices[Number(ev.target.value)];
        if (choice) preview(choice.point);
      }),
    rejectClose: false,
  });
  return value ? choices[Number(value.impact)]?.point : null;
}
async function blast(c, plan, mode, { board, self, targets }, preview) {
  const { others, grenades } = board.squad;
  const w = grenades.find((entry) => entry.id === plan.weapon.id);
  if (
    !w ||
    w.kind !== plan.weapon.kind ||
    blastDV(board.distance(self.p, plan.center), w.launcher) !== plan.dv
  )
    fail();
  matching(plan, blastTargets(board, self.p, plan.center, targets, others));
  const item = c.actor.items.get(w.id);
  let attack,
    jammed = false;
  if (w.launcher) {
    const shot = await fire(c, item, rollTypes.ATTACK, plan.center);
    attack = shot.roll;
    jammed = shot.jam;
  } else {
    attack = check(c.actor, "athletics");
    const smoke = board.smoke(self.p, plan.center);
    if (smoke) attack.addMod([{ value: smoke, source: t("smoke") }]);
    await item.update({ "system.amount": item.system.amount - 1 });
    await attack.roll();
  }
  const total = attack.resultTotal;
  const title =
    t("grenade") +
    " · " +
    esc(w.name) +
    " · " +
    total +
    " / " +
    t("dv") +
    " " +
    plan.dv +
    " · " +
    t(total > plan.dv ? "hit" : "miss") +
    (jammed ? " · " + t("jam") : "");
  await post(c, "<b>" + who(c) + " · " + title + "</b>", [attack]);
  const point =
    total > plan.dv
      ? plan.center
      : await scatter(plan, board.scale, total, preview);
  if (!point || canvas.scene !== c.token.parent) {
    throw Error(t("manualBlast"));
  }
  preview(point);
  if (w.kind === "smoke") {
    const info = await makeSmoke(c, point, board.scale);
    await post(c, info, []);
    return info;
  }
  const special = w.kind === "emp" || w.kind === "flashbang";
  const damage = special
    ? null
    : w.launcher
      ? item.createRoll(rollTypes.DAMAGE, c.actor)
      : CPRDamageRoll.create(w.name, "6d6", "grenade");
  const rolls = damage ? [damage] : [],
    lines = [],
    hits = [];
  let manual = false;
  if (damage) {
    await damage.roll();
    if (board.squad.options.breach) {
      const loss = await hitCover(
        c.token.parent,
        blastWalls(
          point,
          board.scale,
          corgo(item) === 31 && allowed(31) ? 3 : 5,
        ),
        damage.resultTotal,
      );
      if (loss.length)
        lines.push(t("walls") + " · " + loss.map((v) => v + " HP").join(", "));
    }
  }
  const current = battlefield(c).board;
  const level = c.token._source.level;
  const victims = c.token.parent.tokens.filter(
    (token) =>
      token.actor &&
      token._source.level === level &&
      inBlast(
        point,
        token.getMovementOrigin(token._source),
        board.scale,
        corgo(item) === 31 && allowed(31) ? 3 : 5,
      ),
  );
  for (const token of victims) {
    const unit = c.parent.combatants.find((v) => v.token?.id === token.id);
    const p = token.getMovementOrigin(token._source);
    if (!available(unit)) {
      manual = true;
      continue;
    }
    if (!current.clear(point, p)) {
      lines.push(who(unit) + " · " + t("protected"));
      continue;
    }
    if (await dodge(unit, total, mode, true)) {
      const defense = check(unit.actor, "evasion");
      await defense.roll();
      rolls.push(defense);
      const evaded = defense.resultTotal > total;
      lines.push(
        who(unit) +
          " · " +
          t("dodge") +
          " " +
          defense.resultTotal +
          " · " +
          t(evaded ? "exitBlast" : "hit"),
      );
      if (evaded) continue;
    } else if (!special) lines.push(who(unit) + " · " + t("hit"));
    if (special) lines.push(await resist(c, unit, w.kind, rolls));
    else hits.push(unit.actor);
  }
  if (special) {
    const info =
      t(w.kind) + " · " + t(w.kind === "emp" ? "empInfo" : "flashInfo");
    await post(
      c,
      ["<b>" + info + "</b>", ...lines, manual ? t("manualBlast") : ""]
        .filter(Boolean)
        .join("<br>"),
      rolls,
    );
    return info;
  }
  const bonus = damage.wasCritical() ? Number(damage.bonusDamage ?? 5) : 0;
  const summary =
    t("grenade") +
    " · " +
    t("damage") +
    " " +
    damage.resultTotal +
    (bonus ? " + " + bonus : "");
  await post(
    c,
    [
      "<b>" + summary + "</b>",
      ...lines,
      bonus ? t("crit") : "",
      manual ? t("manualBlast") : "",
      board.squad.options.breach ? t("unmarked") : t("terrain"),
    ]
      .filter(Boolean)
      .join("<br>"),
    rolls,
  );
  for (const actor of hits) {
    await actor._applyDamage(
      damage.resultTotal,
      bonus,
      "body",
      damage.rollCardExtraArgs?.ablationValue ?? 2,
      "grenade",
      0,
      0,
      true,
      {
        damageReductionRole: true,
        damageReductionAE: true,
        useShield: true,
        ranged: true,
        weaponRef: item?.uuid,
      },
    );
  }
  if (manual) ui.notifications.warn(t("manualBlast"));
  return summary + " · " + t("hit") + " " + hits.length;
}
export async function resolveArea(c, plan, mode, preview) {
  const field = battlefield(c);
  if (!field.board.squad?.options[plan.action]) fail();
  if (plan.action === "suppress") return suppress(c, plan, field);
  return blast(c, plan, mode, field, preview);
}
