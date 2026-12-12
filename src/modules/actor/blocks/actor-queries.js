import SystemUtils from "../../utils/cpr-systemUtils.js";

/**
 * Read-only query and roll-data helpers shared across CPRActor and CPRContainerActor.
 */

export function getOwnedItem(actor, itemId) {
  if (!itemId) return undefined;
  return actor.items.get(itemId) ?? actor.items.find((i) => i.uuid === itemId);
}

export function getMultipleOwnedItems(actor, itemIds) {
  const items = [];
  if (!Array.isArray(itemIds)) return items;
  for (const id of itemIds) {
    items.push(getOwnedItem(actor, id));
  }
  return items;
}

export function getSkillLevel(actor, skillName) {
  const relevantSkill = actor.itemTypes.skill.find((s) => s.name === skillName);
  return relevantSkill ? parseInt(relevantSkill.system.level, 10) || 0 : 0;
}

export function getStat(actor, statName) {
  return parseInt(actor.system.stats?.[statName]?.value, 10) || 0;
}

export function buildActorRollData(actor, baseRollData) {
  const data = { ...baseRollData };

  const refStat = (field) => {
    if (typeof field === "number") return field;
    if (field && typeof field === "object") {
      if (typeof field.max === "number") {
        return { value: field.value, total: field.max };
      }
      if (typeof field.value === "number") return field.value;
    }
    return undefined;
  };

  const buildRefs = (source) => {
    const out = {};
    for (const [name, field] of Object.entries(source ?? {})) {
      const ref = refStat(field);
      if (ref !== undefined) out[name] = ref;
    }
    return out;
  };

  const stats = buildRefs(actor.system.stats);
  const derivedStats = buildRefs(actor.system.derivedStats);

  const skills = {};
  for (const [slug, skill] of Object.entries(actor.system.skills ?? {})) {
    skills[slug] = skill.level + skill.mods;
  }

  data.stats = { ...stats, ...derivedStats };
  data.skills = skills;
  data.derivedStats = derivedStats;
  data.stat = data.stats;
  data.skill = skills;
  return data;
}

export function getUpgradeMods(actor, baseName) {
  let modValue = 0;
  const equippableItemTypes = SystemUtils.getDocTypesFromMixin("equippable");
  const upgradableItemTypes = SystemUtils.getDocTypesFromMixin("upgradable");
  const itemTypes = equippableItemTypes.filter((value) =>
    upgradableItemTypes.includes(value),
  );
  let modType = "modifier";

  for (const itemType of itemTypes) {
    const itemList = (actor.itemTypes[itemType] ?? []).filter(
      (i) => i.system.equipped === "equipped" && i.system.isUpgraded,
    );
    for (const item of itemList) {
      const upgradeData = item.getTotalUpgradeValues(baseName);
      if (modType === "override") {
        if (upgradeData.type === "override" && upgradeData.value > modValue) {
          modValue = upgradeData.value;
        }
      } else {
        modValue =
          upgradeData.type === "override"
            ? upgradeData.value
            : modValue + upgradeData.value;
        modType = upgradeData.type;
      }
    }
  }

  return modValue;
}

export function hasItemTypeEquipped(actor, itemType) {
  const list = actor.itemTypes[itemType];
  if (!list) return false;
  return list.some((i) => i.system?.equipped === "equipped");
}

export function getHands(actor) {
  return 2 + (actor.bonuses?.hands ?? 0);
}

export function getFreeHands(actor) {
  const equippedWeapons = actor.system.weapons.equipped;
  let totalHandsRequired = 0;
  for (const weapon of equippedWeapons) {
    if (weapon.system && weapon.system.handsReq !== undefined) {
      totalHandsRequired += weapon.system.handsReq;
    }
  }
  return getHands(actor) - totalHandsRequired;
}

export function canHoldWeapon(actor, weapon) {
  return weapon.system.handsReq <= getFreeHands(actor);
}

export function getEquippedCyberdeck(actor) {
  return (
    actor.itemTypes.cyberdeck?.find(
      (item) => item.system.equipped === "equipped",
    ) ?? null
  );
}
