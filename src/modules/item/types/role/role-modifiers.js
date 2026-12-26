import { enabled, roleKey } from "../../../system/corgo/rules.js";
import SystemUtils from "../../../utils/cpr-systemUtils.js";

/**
 * Role bonus modifier extraction for CPRRoleItem#getRoleMods.
 */

function hasMatchingBonus(bonusList, bonusName) {
  return Boolean(
    bonusList?.some((b) => b.name === bonusName || b === bonusName),
  );
}

function buildRoleBonusEntry({
  id,
  rank,
  bonusRatio,
  source,
  key,
  category,
  isSituational,
  onByDefault,
}) {
  const ratio = bonusRatio > 0 ? bonusRatio : 1;
  return {
    id,
    value: Math.floor(rank / ratio),
    source,
    key,
    category,
    isSituational,
    onByDefault,
    changeType: "add",
    changeMode: 2,
  };
}

export function collectRoleMods(roleItem, bonusName, isUniversalBonus = false) {
  let key = `bonuses.${SystemUtils.slugify(bonusName)}`;
  let category = "skill";
  if (isUniversalBonus) {
    category = "combat";
    if (bonusName !== "initiative") {
      const capitalizedBonus =
        bonusName.charAt(0).toUpperCase() + bonusName.slice(1);
      key = `bonuses.universal${capitalizedBonus}`;
    }
  }

  const roleBonusKey = isUniversalBonus ? "universalBonuses" : "bonuses";
  const roleBonusArray = [];

  if (hasMatchingBonus(roleItem.system[roleBonusKey], bonusName)) {
    roleBonusArray.push(
      buildRoleBonusEntry({
        id: `${roleItem.name}-${key}-${roleItem.id}-main`,
        rank: roleItem.system.rank,
        bonusRatio: roleItem.system.bonusRatio,
        source: roleItem.system.mainRoleAbility,
        key,
        category,
        isSituational: roleItem.system.isSituational,
        onByDefault: roleItem.system.onByDefault,
      }),
    );
  }

  (roleItem.system.abilities ?? []).forEach((ability, index) => {
    if (hasMatchingBonus(ability?.[roleBonusKey], bonusName)) {
      roleBonusArray.push(
        buildRoleBonusEntry({
          id: `${ability.name}-${key}-${roleItem.id}-${index}`,
          rank: ability.rank,
          bonusRatio:
            isUniversalBonus &&
            bonusName === "fumbleRecovery" &&
            enabled("recovery") &&
            roleKey(roleItem) === "solo"
              ? 3
              : ability.bonusRatio,
          source: ability.name,
          key,
          category,
          isSituational: ability.isSituational,
          onByDefault: ability.onByDefault,
        }),
      );
    }
  });

  return roleBonusArray;
}
