import BaseMigrationScript from "../base-migration-script.js";

/**
 * For all entries: Set multiplier to "0.5"
 * If name = "Medical Tech", set it to "Medical Tech Skill"
 * If name = "Surgery", set it to "Surgery Skill", and set multiplier to "0.25"
 * ToDo ↴
 * Create new ability named Surgery, set multiplier to "0.5", and rank to 0.5 * Surgery Skill
 */
export default class UpdateMedtechRole extends BaseMigrationScript {
  static version = 38;

  static name = "Reconfigure: Medtech role abilities";

  static documentFilters = {
    Item: { types: ["role"], mixins: [] },
  };

  async updateItem(doc) {
    const roleName = doc.flags?.babele?.originalName ?? doc.name;
    if (roleName !== "Medtech" || doc.type !== "role") return;

    const abilities = Array.isArray(doc.system?.abilities)
      ? doc.system.abilities
      : [];
    // Idempotency guard: skip if Medtech was already migrated to v38 format.
    if (abilities.some((a) => a?.name === "Surgery Skill")) return;

    const migratedData = [];
    for (const ability of abilities) {
      const abilityRank = Number(ability?.rank) || 0;
      const abilityTemplate = {
        bonusRatio: 1,
        bonuses: [],
        hasRoll: false,
        isSituational: false,
        multiplier: 0.5,
        onByDefault: false,
        rank: abilityRank,
        skill: "--",
        stat: "--",
        universalBonuses: [],
      };

      if (ability?.name === "Medical Tech") {
        abilityTemplate.name = "Medical Tech Skill";
        abilityTemplate.stat = "tech";
        abilityTemplate.hasRoll = true;
        migratedData.push(abilityTemplate);
      } else if (ability?.name === "Medical Tech (Cryosystem Operation)") {
        abilityTemplate.name = "Medical Tech (Cryosystem Operation)";
        migratedData.push(abilityTemplate);
      } else if (ability?.name === "Medical Tech (Pharmaceuticals)") {
        abilityTemplate.name = "Medical Tech (Pharmaceuticals)";
        migratedData.push(abilityTemplate);
      } else if (ability?.name === "Surgery") {
        abilityTemplate.name = "Surgery Skill";
        abilityTemplate.multiplier = 0.25;
        abilityTemplate.stat = "tech";
        abilityTemplate.hasRoll = true;
        migratedData.push(abilityTemplate);
      } else if (ability) {
        // Preserve unrecognized/custom abilities untouched instead of erasing their name.
        migratedData.push(ability);
      }
    }

    const oldSurgeryRank =
      abilities.find((oa) => oa?.name === "Surgery")?.rank ?? 0;
    const newSurgery = {
      bonusRatio: 1,
      bonuses: [],
      hasRoll: false,
      isSituational: false,
      multiplier: 0.5,
      onByDefault: false,
      rank: Math.floor((Number(oldSurgeryRank) || 0) / 2),
      name: "Surgery",
      skill: "--",
      stat: "--",
      universalBonuses: [],
    };

    migratedData.push(newSurgery);
    doc.system.abilities = migratedData;
  }
}
