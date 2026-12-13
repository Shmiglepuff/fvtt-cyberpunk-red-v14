import CPRChat from "../../chat/cpr-chat.js";
import CPRActorUtils from "../../utils/ActorUtils.js";
import TextUtils from "../../utils/TextUtils.js";

/**
 * Armor SP/penalty lookup, tracked-armor sync, damage application,
 * armor ablation, and damage reversal helpers for CPRActor.
 */

export function getEquippedArmors(actor, location) {
  const equipped = (actor.itemTypes.armor ?? []).filter(
    (item) => item.system.equipped === "equipped",
  );

  if (location === "body") {
    return equipped.filter((item) => item.system.isBodyLocation);
  }
  if (location === "head") {
    return equipped.filter((item) => item.system.isHeadLocation);
  }
  if (location === "shield") {
    return equipped.filter((item) => item.system.isShield);
  }
  throw new Error(`Bad location given: ${location}`);
}

export function getArmorValue(actor, valueType, location) {
  const armors = getEquippedArmors(actor, location);
  let sps = [];

  if (location === "body") {
    sps = armors.map((a) => a.system.bodyLocation.sp);
  } else if (location === "head") {
    sps = armors.map((a) => a.system.headLocation.sp);
  } else if (location === "shield") {
    sps = armors.map((a) => a.system.shieldHitPoints?.value ?? 0);
  }

  const penalties = armors.map((a) => Math.abs(a.system.penalty ?? 0));
  penalties.push(0);
  sps.push(0);

  if (valueType === "sp") return Math.max(...sps);
  if (valueType === "penalty") return Math.max(...penalties);
  return 0;
}

export function getArmorPenaltyMods(actor, stat) {
  const penaltyStats = ["ref", "dex", "move"];
  const penaltyMods = [0];
  if (penaltyStats.includes(stat)) {
    for (const location of ["head", "body"]) {
      const penaltyValue = Number(getArmorValue(actor, "penalty", location));
      if (penaltyValue > 0) {
        penaltyMods.push(-penaltyValue);
      }
    }
  }
  return Math.min(...penaltyMods);
}

export async function updateTrackedArmor(actor, location, id = null) {
  const targetArmor = actor.getOwnedItem(id);
  const armorLocation = TextUtils.toTitleCase(location);
  const currentArmor =
    actor.system.externalData[`currentArmor${armorLocation}`];
  const armorPath = `system.externalData.currentArmor${armorLocation}`;

  let value = 0;
  let max = 0;
  if (targetArmor) {
    if (location === "shield") {
      value = targetArmor.system.shieldHitPoints?.value ?? 0;
      max = targetArmor.system.shieldHitPoints?.max ?? 0;
    } else {
      const locationKey = `${location}Location`;
      const baseSp = targetArmor.system[locationKey]?.sp ?? 0;
      const upgradeData =
        typeof targetArmor.getTotalUpgradeValues === "function"
          ? targetArmor.getTotalUpgradeValues(`${location}Sp`)
          : { type: "modifier", value: 0 };
      const effectiveSp =
        upgradeData.type === "override"
          ? upgradeData.value
          : baseSp + upgradeData.value;
      const ablation = targetArmor.system[locationKey]?.ablation ?? 0;
      max = Math.max(effectiveSp, 0);
      value = Math.max(effectiveSp - ablation, 0);
    }
  }

  // Batch id, value, and max into one single actor update with loop guard.
  const updateData = {
    [`${armorPath}.value`]: value,
    [`${armorPath}.max`]: max,
  };
  if (currentArmor?.id !== id) {
    updateData[`${armorPath}.id`] = id;
  }

  await actor.update(updateData, { cprSkipArmorSync: true });
  return true;
}

export async function ablateArmor(actor, location, ablation) {
  if (!ablation) return;
  const armorList = getEquippedArmors(actor, location);
  const updateList = [];
  const config = {
    head: {
      path: "system.headLocation.ablation",
      spPath: "system.headLocation.sp",
      upgradeKey: "headSp",
      externalPath: "system.externalData.currentArmorHead.value",
      externalMax: actor.system.externalData.currentArmorHead.max,
      externalValue: actor.system.externalData.currentArmorHead.value,
    },
    body: {
      path: "system.bodyLocation.ablation",
      spPath: "system.bodyLocation.sp",
      upgradeKey: "bodySp",
      externalPath: "system.externalData.currentArmorBody.value",
      externalMax: actor.system.externalData.currentArmorBody.max,
      externalValue: actor.system.externalData.currentArmorBody.value,
    },
    shield: {
      path: "system.shieldHitPoints.value",
      spPath: "system.shieldHitPoints.max",
      upgradeKey: null,
      externalPath: "system.externalData.currentArmorShield.value",
      externalMax: actor.system.externalData.currentArmorShield.max,
      externalValue: actor.system.externalData.currentArmorShield.value,
    },
  };

  const cfg = config[location];
  if (!cfg) return;
  const change = location === "shield" ? -ablation : ablation;

  for (const armor of armorList) {
    const sp = Number(foundry.utils.getProperty(armor, cfg.spPath)) || 0;
    const ablationValue =
      Number(foundry.utils.getProperty(armor, cfg.path)) || 0;

    let armorSp = sp;
    if (cfg.upgradeKey) {
      const upgradeData = armor.getTotalUpgradeValues(cfg.upgradeKey);
      armorSp =
        upgradeData.type === "override"
          ? upgradeData.value
          : sp + upgradeData.value;
    }

    const newAblation =
      change < 0
        ? Math.max(ablationValue + change, 0)
        : Math.min(ablationValue + change, armorSp);

    updateList.push({
      _id: armor.id,
      [cfg.path]: newAblation,
    });
  }

  if (updateList.length > 0) {
    await actor.updateEmbeddedDocuments("Item", updateList, {
      cprSkipArmorSync: true,
    });
  }

  const currentArmorValue =
    ablation < 0
      ? Math.min(cfg.externalValue - ablation, cfg.externalMax)
      : Math.max(cfg.externalValue - ablation, 0);

  await actor.update(
    { [cfg.externalPath]: currentArmorValue },
    { cprSkipArmorSync: true },
  );
}

/**
 * Clamp HP reduction against DataModel min (0) and non-lethal rule (min 1 HP).
 *
 * @param {number} currentHp
 * @param {number} rawTaken
 * @param {boolean} damageLethal
 * @returns {{ newHp: number, hpReduction: number }}
 */
function resolveClampedHp(currentHp, rawTaken, damageLethal) {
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
  formData,
) {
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

  if (formData.damageReductionRole) {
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

  if (formData.damageReductionAE) {
    totalDamageReduction += actor.bonuses?.universalDamageReduction ?? 0;
  }

  if (location === "brain") {
    const currentHp = actor.system.derivedStats.hp.value;
    totalDamageDealt = damage;
    if (formData.brainDamageReduction) {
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
    if (formData.useShield && shield.system.shieldHitPoints.value > 0) {
      shieldAblation = Math.min(
        damage + bonusDamage,
        shield.system.shieldHitPoints.value,
      );
      await ablateArmor(actor, "shield", shieldAblation);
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
