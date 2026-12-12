import SystemUtils from "../utils/cpr-systemUtils.js";
import { cprFormPrompt } from "./cpr-dialog.js";

function toArray(value) {
  if (Array.isArray(value)) return value;
  return value ? [value] : [];
}

/**
 * Show the "Select Role Bonuses" dialog and process its result.
 *
 * @param {object} dialogData - { skillList, roleData } for the form
 * @returns {Promise<object|null>}
 */
export default async function selectRoleBonuses(dialogData) {
  return cprFormPrompt({
    data: dialogData,
    title: SystemUtils.Localize("CPR.dialog.selectRoleBonuses.title"),
    template: `systems/${game.system.id}/templates/dialog/cpr-select-role-bonuses-prompt.hbs`,
    process: (formData, data) => {
      const bonuses = [];
      for (const s of toArray(formData.selectedSkills)) {
        if (!s) continue;
        const skill = data.skillList.find((a) => a.name === s);
        if (skill) bonuses.push(skill);
      }

      const rawRatio = Number(formData.bonusRatio);
      const bonusRatio =
        !Number.isFinite(rawRatio) || rawRatio <= 0 ? 1 : rawRatio;

      foundry.utils.mergeObject(data.roleData, {
        bonusRatio,
        bonuses,
        universalBonuses: toArray(formData.universalBonuses).filter(Boolean),
        isSituational: Boolean(formData.isSituational),
        onByDefault: Boolean(formData.onByDefault),
      });
      return data;
    },
  });
}
