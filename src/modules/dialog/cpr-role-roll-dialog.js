import CPRMod from "../rolls/cpr-modifiers.js";
import SystemUtils from "../utils/cpr-systemUtils.js";
import { CPRRollDialog } from "./cpr-roll-dialog.js";

const VARYING_ARMOR_MOD_ID = "cpr-varying-skill-armor-penalty";

/**
 * Role ability roll dialog supporting selectable "varying" skills, swapping
 * Active Effect skill mods, Role skill bonuses, and stat armor penalties
 * cleanly whenever the selected skill changes.
 *
 * @extends {CPRRollDialog}
 */
export class CPRRoleRollDialog extends CPRRollDialog {
  async _prepareContext() {
    const skillIsVarying =
      this.item?.system?.skill === "varying" ||
      this.item?.system?.abilities?.find(
        (a) => a.name === this.rollData.roleName,
      )?.skill === "varying";

    // Resolve "varying" to the first sorted skill BEFORE calling super._prepareContext()
    // so initial render computes filteredMods for the actual selected skill.
    if (
      skillIsVarying &&
      this.rollData.skillName === "varying" &&
      Array.isArray(this.rollData.skillList) &&
      this.rollData.skillList.length > 0
    ) {
      const sortedSkills = [...this.rollData.skillList].sort((a, b) =>
        a.name.localeCompare(b.name, game.i18n?.lang),
      );
      const firstSkill = sortedSkills[0];
      this.rollData.skillName = firstSkill.name;
      this.rollData.skillValue = firstSkill.system.level;
      this.rollData.statName = firstSkill.system.stat;
      this.rollData.statValue = this.actor.getStat(firstSkill.system.stat);
      this._applySkillMods(firstSkill, null);
    }

    const data = await super._prepareContext();
    if (skillIsVarying) {
      data.isVarying = true;
    }
    return data;
  }

  _beforeFormMerge(fd) {
    if (fd.skillName && fd.skillName !== this.rollData.skillName) {
      const skill = this.rollData.skillList?.find(
        (s) => s.name === fd.skillName,
      );
      if (skill) {
        const previousSkill = this.rollData.skillList?.find(
          (s) => s.name === this.rollData.skillName,
        );
        this.rollData.skillValue = skill.system.level;
        this.rollData.statName = skill.system.stat;
        this.rollData.statValue = this.actor.getStat(skill.system.stat);
        this._applySkillMods(skill, previousSkill ?? this.rollData.skillName);
      }
    }
  }

  _applySkillMods(newSkill, previousSkill) {
    const newSkillName =
      typeof newSkill === "string" ? newSkill : (newSkill?.name ?? "");
    const previousSkillName =
      typeof previousSkill === "string"
        ? previousSkill
        : (previousSkill?.name ?? null);

    const allMods = CPRMod.getAllModifiers(this._getActorEffects());
    const roles = this.actor?.itemTypes?.role ?? [];

    if (previousSkillName) {
      const prevSlug = SystemUtils.slugify(previousSkillName);
      const previousSkillMods = CPRMod.getRelevantMods(allMods, [
        prevSlug,
        `${prevSlug}Hearing`,
        `${prevSlug}Sight`,
      ]);
      for (const prevMod of previousSkillMods) {
        if (this.rollData.mods.some((cur) => prevMod.id === cur.id)) {
          this.rollData.removeMod(prevMod.id);
        }
      }
      for (const role of roles) {
        for (const prevRoleMod of role.getRoleMods(previousSkillName)) {
          if (this.rollData.mods.some((cur) => prevRoleMod.id === cur.id)) {
            this.rollData.removeMod(prevRoleMod.id);
          }
        }
      }
      if (this.rollData.mods.some((cur) => cur.id === VARYING_ARMOR_MOD_ID)) {
        this.rollData.removeMod(VARYING_ARMOR_MOD_ID);
      }
    }

    const newSlug = SystemUtils.slugify(newSkillName);
    const newSkillMods = CPRMod.getRelevantMods(allMods, [
      newSlug,
      `${newSlug}Hearing`,
      `${newSlug}Sight`,
    ]);
    for (const m of newSkillMods) {
      if (!m.isSituational || m.onByDefault) {
        this.rollData.addMod([m]);
      }
    }

    for (const role of roles) {
      for (const roleMod of role.getRoleMods(newSkillName)) {
        if (!roleMod.isSituational || roleMod.onByDefault) {
          this.rollData.addMod([roleMod]);
        }
      }
    }

    const statKey =
      typeof newSkill === "object" ? newSkill?.system?.stat : this.rollData.statName;
    if (statKey && typeof this.actor?.getArmorPenaltyMods === "function") {
      const armorPenalty = this.actor.getArmorPenaltyMods(statKey);
      if (armorPenalty) {
        const niceStatName = SystemUtils.Localize(`CPR.global.stats.${statKey}`);
        this.rollData.addMod([
          {
            id: VARYING_ARMOR_MOD_ID,
            value: armorPenalty,
            source: SystemUtils.Format(
              "CPR.rolls.modifiers.sources.armorPenalty",
              { stat: niceStatName },
            ),
          },
        ]);
      }
    }
  }
}

export default CPRRoleRollDialog;
