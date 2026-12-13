import CPRChat from "../../chat/cpr-chat.js";
import CPRActorUtils from "../../utils/ActorUtils.js";
import { ablateArmor, getEquippedArmors } from "./actor-armor.js";

/**
 * Damage calculation, shield interception, DR, lethal/non-lethal HP clamping,
 * and damage reversal helpers for CPRActor.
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

export async function applyActorDamage(
  actor,
  damage,
  bonusDamage,
  location,
  ablation,
  ammoVariety,
  ignoreArmorPercent,
  ignoreBelowSP,
  damageLethal,
  formData = {},
) {
  const safeFormData = formData ?? {};
  const targetName = actor.token?.name ?? actor.name;
  let rawDamageDealt = 0;
  let totalDamageDealt = 0;
  let totalDamageReduction = 0;
  let ignoreArmorEntirely = false;
  const armors = location === "brain" ? [] : getEquippedArmors(actor, location);
  const armorData = {
    value: 0,
    equipped: armors.length > 0,
  };

  if (safeFormData.damageReductionRole) {
    let universalBonusDamageReduction = 0;
    for (const r of actor.itemTypes.role ?? []) {
      if (r.system.universalBonuses?.includes("damageReduction")) {
        const ratio = r.system.bonusRatio > 0 ? r.system.bonusRatio : 1;
        universalBonusDamageReduction += Math.floor(r.system.rank / ratio);
      }
      for (const ability of r.system.abilities ?? []) {
        if (ability.universalBonuses?.includes("damageReduction")) {
          const subRatio = ability.bonusRatio > 0 ? ability.bonusRatio : 1;
          universalBonusDamageReduction += Math.floor(ability.rank / subRatio);
        }
      }
    }
    totalDamageReduction += universalBonusDamageReduction;
  }

  if (safeFormData.damageReductionAE) {
    totalDamageReduction += actor.bonuses?.universalDamageReduction ?? 0;
  }

  if (location === "brain") {
    const currentHp = actor.system.derivedStats.hp.value;
    totalDamageDealt = damage;
    if (safeFormData.brainDamageReduction) {
      totalDamageReduction += actor.bonuses?.brainDamageReduction ?? 0;
    }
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
    return;
  }

  const shields = getEquippedArmors(actor, "shield");
  if (location === "head" || location === "body") {
    for (const armor of armors) {
      const newValue = await CPRActorUtils.calculateArmorSP(
        armor,
        location,
        true,
      );
      if (newValue > armorData.value) {
        armorData.value = newValue;
      }
    }
  }

  if (armorData.value < ignoreBelowSP) {
    ignoreArmorEntirely = true;
  }

  if (ignoreArmorPercent !== 0 && !ignoreArmorEntirely) {
    armorData.value = Math.round(
      armorData.value - armorData.value * (ignoreArmorPercent / 100),
    );
  }

  let shieldAblation = 0;
  if (shields.length > 0) {
    const shield = shields.reduce((best, curr) =>
      curr.system.shieldHitPoints.value > best.system.shieldHitPoints.value
        ? curr
        : best,
    );
    if (safeFormData.useShield && shield.system.shieldHitPoints.value > 0) {
      shieldAblation = Math.min(
        damage + bonusDamage,
        shield.system.shieldHitPoints.value,
      );
      // Ablate only the selected highest-HP shield rather than every equipped shield.
      await ablateArmor(actor, "shield", shieldAblation, {
        targetArmorId: shield.id,
      });
      if (ammoVariety !== "grenade" && ammoVariety !== "rocket") {
        await CPRChat.RenderDamageApplicationCard({
          actor,
          name: targetName,
          damage,
          bonusDamage,
          hpReduction: 0,
          totalDamageDealt,
          location,
          armorData,
          ablation: 0,
          shieldAblation,
        });
        return;
      }
      if (shield.system.shieldHitPoints.value > 0) {
        await CPRChat.RenderDamageApplicationCard({
          actor,
          name: targetName,
          damage,
          bonusDamage,
          hpReduction: 0,
          totalDamageDealt,
          location,
          armorData,
          ablation: 0,
          shieldAblation,
        });
        return;
      }
    }
  }

  totalDamageDealt += bonusDamage;

  if (damage <= armorData.value && !ignoreArmorEntirely) {
    const currentHp = actor.system.derivedStats.hp.value;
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
      rawDamageDealt,
      totalDamageDealt,
      location,
      totalDamageReduction,
      armorData,
      ablation: 0,
      shieldAblation,
      damageLethal,
    });
    return;
  }

  const armorSPRef = ignoreArmorEntirely ? 0 : armorData.value;
  rawDamageDealt =
    location === "head" ? 2 * (damage - armorSPRef) : damage - armorSPRef;
  totalDamageDealt += rawDamageDealt;

  const currentHp = actor.system.derivedStats.hp.value;
  const { newHp, hpReduction } = resolveClampedHp(
    currentHp,
    totalDamageDealt - totalDamageReduction,
    damageLethal,
  );
  await actor.update({ "system.derivedStats.hp.value": newHp });

  if (armors.length > 0) {
    await ablateArmor(actor, location, ablation);
  }
  const cardDisplayAblation = armors.length > 0 ? ablation : 0;

  await CPRChat.RenderDamageApplicationCard({
    actor,
    name: targetName,
    damage,
    bonusDamage,
    hpReduction,
    rawDamageDealt,
    totalDamageDealt,
    location,
    totalDamageReduction,
    armorData,
    ignoreArmorPercent,
    ignoreArmorEntirely,
    ignoreBelowSP,
    ablation: cardDisplayAblation,
    shieldAblation,
    damageLethal,
  });
}

export async function reverseActorDamage(
  actor,
  hpReduction,
  location,
  ablation,
  shieldAblation,
) {
  const currentHp = actor.system.derivedStats.hp.value;
  const maxHp = actor.system.derivedStats.hp.max;
  const restoredHp = Math.min(currentHp + (hpReduction || 0), maxHp);
  await actor.update({ "system.derivedStats.hp.value": restoredHp });
  if (location && location !== "brain" && ablation) {
    await ablateArmor(actor, location, -ablation);
  }
  if (shieldAblation) {
    await ablateArmor(actor, "shield", -shieldAblation);
  }
}
