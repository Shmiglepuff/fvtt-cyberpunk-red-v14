import { card as profileId } from "../automation/rules.js";
import { threshold } from "../automation/c93/dv.js";
import { enabled as enabled93 } from "../automation/c93/profiles.js";
import { has as fitted } from "../automation/c93/profiles.js";
import {
  state as sixState,
  has as sixHas,
  gear as sixGear,
} from "../automation/rules.js";
import { SYSTEM_ID as sys, esc } from "../gm-console/core/util.js";
import { skillName } from "../apps/netrunning/site-turret.js";
import { rollTypes, CPRSkillRoll, CPRDamageRoll } from "../rolls/cpr-rolls.js";
import CPRMod from "../rolls/cpr-modifiers.js";
import { label as t } from "./npc-labels.js";
import { battlefield, weaponList, available } from "./npc-board.js";
import { burstDV, multiplier } from "./npc-squad.js";
import { difficulty } from "./npc-planner.js";

const query = sys + ".npcDodge";
export function registerReactions() {
  CONFIG.queries[query] = async (
    { actorId, tokenId, combatId, turn, round, dv, blast },
    { user } = {},
  ) => {
    const combat = game.combat,
      target = combat?.combatants.get(tokenId);
    if (
      user !== game.users.activeGM ||
      combat?.id !== combatId ||
      turn !== combat.turn ||
      round !== combat.round ||
      target?.actor?.id !== actorId ||
      !target.actor.isOwner
    )
      return false;
    let timer;
    try {
      return await foundry.applications.api.DialogV2.wait({
        window: { title: t(blast ? "blastDodge" : "react") },
        content:
          "<p>" +
          esc(target.token.name) +
          " · " +
          t("dv") +
          " " +
          Number(dv) +
          "</p>",
        buttons: [
          { action: "yes", label: t("dodge"), callback: () => true },
          {
            action: "no",
            label: t(blast ? "decline" : "noDodge"),
            default: true,
            callback: () => false,
          },
        ],
        render: (_ev, dlg) => {
          timer = setTimeout(() => dlg.close(), 12000);
        },
        rejectClose: false,
      });
    } finally {
      clearTimeout(timer);
    }
  };
}

export function check(actor, skill, context = {}) {
  const name = skillName(actor, skill);
  const found = actor.itemTypes.skill.find((x) => x.name === name);
  if (found) return found.createRoll(rollTypes.SKILL, actor, context);
  const stat = ["cybertech", "firstAid", "paramedic", "basicTech"].includes(
    skill,
  )
    ? "tech"
    : ["concentration", "resistTortureOrDrugs"].includes(skill)
      ? "will"
      : "dex";
  const roll = CPRSkillRoll.create(
    stat.toUpperCase(),
    actor.getStat(stat),
    name,
    0,
  );
  const mods = CPRMod.getRelevantMods(
    CPRMod.getAllModifiers(actor.allApplicableEffects()),
    [skill, "allActions", "allActionsHands"],
  );
  for (const role of actor.itemTypes.role ?? [])
    mods.push(...role.getRoleMods(name));
  roll.addMod(mods.filter((m) => !m.isSituational || m.onByDefault));
  roll.addMod([
    {
      value:
        (stat === "dex" ? actor.getArmorPenaltyMods(stat) : 0) +
        actor.getWoundStateMods(),
      source: name,
    },
  ]);
  return roll;
}
export async function dodge(c, dv, mode, blast = false) {
  const a = c.actor;
  if (
    (a.getStat("ref") + a.getArmorPenaltyMods("ref") < 8 && !fitted(a, 66)) ||
    mode === "fixed"
  )
    return false;
  const player = game.users.find(
    (u) => u.active && !u.isGM && a.testUserPermission(u, "OWNER"),
  );
  if (mode === "ask" && player) {
    const combat = c.parent;
    try {
      return (
        (await player.query(
          query,
          {
            actorId: a.id,
            tokenId: c.id,
            combatId: combat.id,
            turn: combat.turn,
            round: combat.round,
            dv,
            blast,
          },
          { timeout: 14000 },
        )) === true
      );
    } catch {
      return false;
    }
  }
  if (mode === "ask" && a.hasPlayerOwner) return false;
  if (blast) return true;
  return (
    a.getStat("dex") +
      a.getSkillLevel(skillName(a, "evasion")) +
      a.getArmorPenaltyMods("dex") +
      a.getWoundStateMods() +
      5.5 >
    dv
  );
}
export function line(c, target, id, burst = false) {
  if (!available(c) || !available(target)) return null;
  const { self, targets, board } = battlefield(c);
  const enemy = targets.find((x) => x.id === target.id);
  const w = weaponList(c.actor, board.squad?.options).find(
    (x) => x.id === id && !x.service,
  );
  if (!w || !enemy || !board.clear(self.p, enemy.p)) return null;
  if (burst && (!w.burst || !board.squad?.options.burst)) return null;
  const d = board.distance(self.p, enemy.p),
    gun = c.actor.items.get(id),
    dv =
      gun && enabled93(gun) && w.row >= 0
        ? (threshold(gun.system.dvTable + (burst ? " (Autofire)" : ""), d) ??
          (burst ? burstDV(w.row, d) : difficulty(w.row, d)))
        : burst
          ? burstDV(w.row, d)
          : difficulty(w.row, d);
  return dv === null ? null : { dv, d, w };
}
export const alias = (c) =>
  c.actor.getFlag(sys, "hiddenName") ||
  c.token.getFlag(sys, "hiddenName") ||
  c.token.name;

export async function strike(
  c,
  target,
  weapon,
  mode,
  assertCurrent,
  interrupted,
  burst = false,
) {
  const aim = line(c, target, weapon.id, burst);
  if (!aim) throw Error(t("pauseReason"));
  const evade =
    !sixState(target.actor).ko &&
    !sixState(target.actor).hold?.shield &&
    !sixHas(target.actor, "Dismembered Leg") &&
    (weapon.row < 0 ||
      (await Promise.race([dodge(target, aim.dv, mode), interrupted])));
  assertCurrent();
  const live = line(c, target, weapon.id, burst);
  if (!live || live.dv !== aim.dv) throw Error(t("pauseReason"));
  const actor = c.actor,
    defender = target.actor;
  const item = actor.items.get(weapon.id);
  const attack = item
    ? item.createRoll(burst ? rollTypes.AUTOFIRE : rollTypes.ATTACK, actor, {
        corgoTarget: target.token,
        corgoMeters: live.d,
        npcAim: { from: c.token, to: target.token.getMovementOrigin() },
      })
    : check(actor, "brawling");
  const defense = evade
    ? check(defender, "evasion", {
        c93Melee: weapon.row < 0,
        corgoTarget: c.token,
        corgoMeters: live.d,
      })
    : null;
  if (defense && attack.rollCardExtraArgs?.c93Evade)
    defense.addMod([
      { value: attack.rollCardExtraArgs.c93Evade, source: "HVAP" },
    ]);
  const rolls = [attack];
  if (defense) rolls.push(defense);
  // Once a shot is committed, resolve its damage and ammunition as one action.
  // Interruptions cancel subsequent shots and movement, never reroll a committed hit.
  if (
    burst &&
    (!item?.hasAmmo(attack) || item.bulletConsumption(attack) !== 10)
  )
    throw Error(t("pauseReason"));
  if (item) await item.confirmRoll(attack);
  await attack.roll();
  if (defense) await defense.roll();
  const dv = defense ? defense.resultTotal : aim.dv;
  const total = attack.resultTotal;
  const hit = total > dv;
  const jam =
    !(
      item &&
      enabled93(item) &&
      [28, 30, 36, 37, 38].includes(profileId(item))
    ) &&
    (item?.system.quality === "poor" ||
      item?.flags?.["cyberpunk-red-core"]?.krUnreliable) &&
    item.system.critFailEffect === "jammed" &&
    weapon.row >= 0 &&
    attack.wasCritFail();
  if (jam) await item.setFlag(sys, "npcJam", true);
  let result = t(hit ? "hit" : "miss"),
    damage = null,
    bonus = 0;
  if (hit) {
    damage = item
      ? item.createRoll(
          rollTypes.DAMAGE,
          actor,
          burst ? { damageType: rollTypes.AUTOFIRE } : {},
        )
      : CPRDamageRoll.create(weapon.name, weapon.power + "d6", "unarmed", {
          count: 2,
          bonus: 5,
        });
    if (burst) {
      damage.autofireMultiplier = multiplier(
        total,
        dv,
        damage.autofireMultiplierMax,
      );
      result += " · 2d6 × " + damage.autofireMultiplier;
    }
    await damage.roll();
    rolls.push(damage);
    bonus = damage.wasCritical() ? Number(damage.bonusDamage ?? 5) : 0;
    result +=
      " · " +
      t("damage") +
      " " +
      damage.resultTotal +
      (bonus ? " + " + bonus : "");
  }
  if (jam) result += " · " + t("jam");
  const details =
    (burst ? t("burst") + " · −10 · " : "") +
    esc(alias(c)) +
    " → " +
    esc(alias(target)) +
    " · " +
    esc(weapon.name);
  const contest =
    total +
    " / " +
    t(evade ? "dodge" : "dv") +
    " " +
    dv +
    " · " +
    live.d.toFixed(1) +
    " " +
    t("meter");
  const message =
    "<b>" +
    details +
    "</b><br>" +
    contest +
    "<br><strong>" +
    result +
    "</strong>" +
    (damage?.wasCritical() ? "<br>" + t("crit") : "");
  await ChatMessage.create({
    speaker: { scene: c.parent.scene.id, token: c.token.id, alias: alias(c) },
    content: message,
    rolls,
  });
  if (damage) {
    const extra = damage.rollCardExtraArgs ?? {};
    const half =
      weapon.row < 0 &&
      item &&
      item.system.weaponType !== "unarmed" &&
      !/brawling|драка/i.test(item.system.weaponSkill);
    if (weapon.row < 0 && sixGear(actor, 88)) {
      const { put } = await import("../automation/actions.js");
      await put(defender, { offBalance: true });
    }
    if (
      weapon.row >= 0 &&
      sixState(defender).hold?.lead &&
      sixState(defender).hold.shield
    ) {
      const { fight } = await import("../automation/actions.js");
      await fight(defender, null, "intercept", damage.resultTotal + bonus);
      return { hit, jam, result, total, dv };
    }
    await defender._applyDamage(
      damage.resultTotal,
      bonus,
      "body",
      extra.ablationValue ?? 1,
      extra.ammoVariety ?? "basic",
      Math.max(half ? 50 : 0, extra.ignoreArmorPercent ?? 0),
      extra.ignoreBelowSP ?? 0,
      true,
      {
        damageReductionRole: true,
        damageReductionAE: true,
        useShield: true,
        weaponRef: item?.uuid,
        distance: live.d,
        ranged: weapon.row >= 0,
      },
    );
  }
  return { hit, jam, result, total, dv };
}
