import CPRChat from "../../chat/cpr-chat.js";
import CPRActorUtils from "../../utils/ActorUtils.js";
import { ablateArmor, getEquippedArmors } from "./actor-armor.js";
import {
  applyBrainDamage,
  calculateDamageReduction,
  resolveClampedHp,
  tryInterceptWithShield,
} from "./actor-damage-helpers.js";

/**
 * Damage application pipeline and damage reversal helpers for CPRActor.
 * Clamping, DR, brain damage, and shield interception live in
 * `actor-damage-helpers.js`.
 */

export { resolveClampedHp };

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
  const totalDamageReduction = calculateDamageReduction(actor, safeFormData);
  let ignoreArmorEntirely = false;
  const armors = location === "brain" ? [] : getEquippedArmors(actor, location);
  const armorData = {
    value: 0,
    equipped: armors.length > 0,
  };

  if (location === "brain") {
    await applyBrainDamage(actor, {
      targetName,
      damage,
      bonusDamage,
      location,
      baseDamageReduction: totalDamageReduction,
      armorData,
      damageLethal,
      safeFormData,
    });
    return;
  }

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

  const bypassShield = ignoreArmorEntirely || ignoreArmorPercent >= 100;
  const { intercepted, shieldAblation } = bypassShield
    ? { intercepted: false, shieldAblation: 0 }
    : await tryInterceptWithShield(actor, {
        targetName,
        damage,
        bonusDamage,
        location,
        ammoVariety,
        armorData,
        safeFormData,
      });
  if (intercepted) return;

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
