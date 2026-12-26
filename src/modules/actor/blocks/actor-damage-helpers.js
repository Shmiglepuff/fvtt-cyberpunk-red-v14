import { shieldReduction, enabled } from "../../system/corgo/rules.js";
import CPRChat from "../../chat/cpr-chat.js";
import { ablateArmor, getEquippedArmors } from "./actor-armor.js";

/**
 * Pure HP clamping, DR calculation, brain-damage application, and shield
 * interception helpers for `actor-damage.js`.
 */

/**
 * Clamp HP reduction against DataModel min (0) and non-lethal rule (min 1 HP).
 *
 * @param {number} currentHp
 * @param {number} rawTaken
 * @param {boolean} damageLethal
 * @returns {{ newHp: number, hpReduction: number }}
 */
export function resolveClampedHp(currentHp, rawTaken, damageLethal) {
  let taken = Math.max(rawTaken, 0);
  if (!damageLethal) {
    if (currentHp <= 1) {
      taken = 0;
    } else if (taken >= currentHp) {
      taken = currentHp - 1;
    }
  }
  const newHp = Math.max(0, currentHp - taken);
  const hpReduction = Math.max(0, currentHp - newHp);
  return { newHp, hpReduction };
}

export function calculateDamageReduction(actor, safeFormData) {
  let totalDamageReduction = 0;

  if (safeFormData.damageReductionRole) {
    for (const r of actor.itemTypes.role ?? []) {
      if (r.system.universalBonuses?.includes("damageReduction")) {
        const ratio = r.system.bonusRatio > 0 ? r.system.bonusRatio : 1;
        totalDamageReduction += Math.floor(r.system.rank / ratio);
      }
      for (const ability of r.system.abilities ?? []) {
        if (ability.universalBonuses?.includes("damageReduction")) {
          const subRatio = ability.bonusRatio > 0 ? ability.bonusRatio : 1;
          totalDamageReduction += Math.floor(ability.rank / subRatio);
        }
      }
    }
  }

  if (safeFormData.damageReductionAE) {
    totalDamageReduction += actor.bonuses?.universalDamageReduction ?? 0;
  }

  return totalDamageReduction;
}

export async function applyBrainDamage(
  actor,
  {
    targetName,
    damage,
    bonusDamage,
    location,
    baseDamageReduction,
    armorData,
    damageLethal,
    safeFormData,
  },
) {
  const currentHp = actor.system.derivedStats.hp.value;
  const totalDamageDealt = damage;
  const totalDamageReduction =
    baseDamageReduction +
    (safeFormData.brainDamageReduction
      ? (actor.bonuses?.brainDamageReduction ?? 0)
      : 0);
  const { newHp, hpReduction } = resolveClampedHp(
    currentHp,
    totalDamageDealt - totalDamageReduction,
    damageLethal,
  );
  await actor.update({ "system.derivedStats.hp.value": newHp });
  await CPRChat.RenderDamageApplicationCard({
    actor,
    name: targetName,
    damage,
    bonusDamage,
    hpReduction,
    totalDamageDealt,
    location,
    totalDamageReduction,
    armorData,
    brainDamage: true,
    damageLethal,
  });
}

/**
 * Attempt to intercept incoming damage with the highest-HP equipped shield.
 * Returns `{ intercepted: boolean, shieldAblation: number }`.
 */
export async function tryInterceptWithShield(
  actor,
  {
    targetName,
    damage,
    bonusDamage,
    location,
    ammoVariety,
    armorData,
    safeFormData,
  },
) {
  const shields = getEquippedArmors(actor, "shield");
  if (shields.length === 0 || !safeFormData.useShield) {
    return { intercepted: false, shieldAblation: 0 };
  }

  const shield = shields.reduce((best, curr) =>
    curr.system.shieldHitPoints.value > best.system.shieldHitPoints.value
      ? curr
      : best,
  );
  if (shield.system.shieldHitPoints.value <= 0) {
    return { intercepted: false, shieldAblation: 0 };
  }

  const protection =
    safeFormData.damageReductionRole && enabled("shield")
      ? shieldReduction(actor)
      : 0;
  const shieldAblation = Math.min(
    Math.max(0, damage + bonusDamage - protection),
    shield.system.shieldHitPoints.value,
  );
  // Ablate only the selected highest-HP shield rather than every equipped shield.
  await ablateArmor(actor, "shield", shieldAblation, {
    targetArmorId: shield.id,
  });

  const blocksAttack =
    (ammoVariety !== "grenade" && ammoVariety !== "rocket") ||
    shield.system.shieldHitPoints.value > 0;
  if (blocksAttack) {
    await CPRChat.RenderDamageApplicationCard({
      actor,
      name: targetName,
      damage,
      bonusDamage,
      hpReduction: 0,
      totalDamageDealt: 0,
      location,
      armorData,
      ablation: 0,
      totalDamageReduction: protection,
      shieldAblation,
    });
    return { intercepted: true, shieldAblation };
  }

  return { intercepted: false, shieldAblation };
}
