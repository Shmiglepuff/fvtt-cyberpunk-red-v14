import CPR from "../../../../system/config.js";
import LOGGER from "../../../../utils/cpr-logger.js";
import SystemUtils from "../../../../utils/cpr-systemUtils.js";
import { cprFormPrompt } from "../../../../dialog/cpr-dialog.js";

/**
 * Mook quick-skill-editor wizard with single-pass category grouping and
 * batched embedded item updates.
 *
 * @param {CPRMookActorSheet} sheet
 * @returns {Promise<void>}
 */
export async function runMookSkillWizard(sheet) {
  const skillObj = {};
  const groupedMap = new Map();
  const sortedArray = SystemUtils.SortItemListByName(
    sheet.actor.itemTypes.skill,
  );

  for (const s of sortedArray) {
    const statValue = sheet.actor.system.stats[s.system.stat]?.value ?? 0;
    const skillRef = {
      id: s.id,
      name: s.name,
      level: s.system.level,
      stat: statValue,
      mod: sheet.actor.bonuses?.[SystemUtils.slugify(s.name)] ?? 0,
      _category: s.system.category,
    };
    skillObj[s.id] = skillRef;
    const cat = s.system.category;
    if (!groupedMap.has(cat)) groupedMap.set(cat, []);
    groupedMap.get(cat).push(skillRef);
  }

  const categoryOrder = Object.keys(CPR.skillCategories);
  const totalSkills = sortedArray.length;
  const half = Math.ceil(totalSkills / 2);
  let cumulative = 0;
  let splitIndex = 0;
  for (let i = 0; i < categoryOrder.length; i += 1) {
    const catCount = groupedMap.get(categoryOrder[i])?.length ?? 0;
    if (cumulative + catCount >= half) {
      splitIndex = i;
      break;
    }
    cumulative += catCount;
  }

  const left = {};
  const right = {};
  for (let i = 0; i < categoryOrder.length; i += 1) {
    const cat = categoryOrder[i];
    const skillsInCat = groupedMap.get(cat);
    if (!skillsInCat?.length) continue;
    if (i < splitIndex) left[cat] = skillsInCat;
    else right[cat] = skillsInCat;
  }

  const formData = await cprFormPrompt({
    data: {
      ...foundry.utils.duplicate(skillObj),
      objectLeft: left,
      objectRight: right,
    },
    title: SystemUtils.Localize("CPR.mookSheet.dialog.modSkillTitle"),
    template: `systems/${game.system.id}/templates/dialog/cpr-mod-mook-skill-prompt.hbs`,
  });
  if (!formData) return;

  const updates = [];
  for (const oldSkill of Object.values(skillObj)) {
    const newSkill = formData[oldSkill.id];
    if (newSkill === undefined) continue;
    const newLevel = Math.max(0, Number(newSkill.level));
    if (!Number.isFinite(newLevel) || oldSkill.level === newLevel) continue;
    LOGGER.debug(
      `you changed ${oldSkill.name} from ${oldSkill.level} to ${newLevel}`,
    );
    updates.push({ _id: oldSkill.id, "system.level": newLevel });
  }
  if (updates.length === 0) return;

  await sheet.actor.updateEmbeddedDocuments("Item", updates);
  SystemUtils.DisplayMessage(
    "notify",
    `${updates.length} ${SystemUtils.Localize("CPR.mookSheet.skills.updated")}`,
  );
}
