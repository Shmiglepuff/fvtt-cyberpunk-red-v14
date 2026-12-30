import CPRChat from "../../chat/cpr-chat.js";
import { ablateArmor } from "./actor-armor.js";
import { resolveClampedHp } from "./actor-damage-helpers.js";
import { hit } from "../../ops/impact.js";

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
  return hit(
    actor,
    {
      damage,
      bonusDamage,
      location,
      ablation,
      ammoVariety,
      ignoreArmorPercent,
      ignoreBelowSP,
      damageLethal,
      ...(formData?.weaponRef ? { weaponRef: formData.weaponRef } : {}),
    },
    formData ?? {},
    null,
    (data) => CPRChat.RenderDamageApplicationCard(data),
  );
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
