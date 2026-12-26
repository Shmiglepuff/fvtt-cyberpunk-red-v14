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
