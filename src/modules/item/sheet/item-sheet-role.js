import SystemUtils from "../../utils/cpr-systemUtils.js";
import selectRoleBonuses from "../../dialog/cpr-select-role-bonuses-prompt.js";
import { cprConfirm, cprFormPrompt } from "../../dialog/cpr-dialog.js";
import RoleAbilitySchema from "../../datamodels/item/components/role-ability-schema.js";
import { getRoleSelectOptions } from "./item-sheet-context.js";

/**
 * Role ability and role-bonus editor dialogs for CPRItemSheet.
 */

async function resolveRoleSkills(item) {
  if (item.isOwned && item.actor?.type !== "container") {
    return item.actor.itemTypes.skill;
  }
  const coreSkills = await SystemUtils.GetCoreSkills();
  const customSkills = game.items.filter((i) => i.type === "skill");
  return SystemUtils.SortItemListByName(coreSkills.concat(customSkills));
}

function stripSelectOptions(formData) {
  const cleaned = { ...formData };
  delete cleaned.statOptions;
  delete cleaned.skillOptions;
  delete cleaned.multiplierOptions;
  return cleaned;
}

function resolveSkillSelection(skillValue, allSkills) {
  if (skillValue === "varying") return "varying";
  if (skillValue === "--" || !skillValue) return "--";
  return allSkills.find((a) => a.name === skillValue) ?? "--";
}

export async function handleSelectRoleBonuses(sheet, event) {
  const cprRoleData = foundry.utils.duplicate(sheet.item.system);
  const roleType = SystemUtils.GetEventDatum(event, "data-role-type");
  const subRoleName = SystemUtils.GetEventDatum(event, "data-ability-name");
  const sortedAllSkills = SystemUtils.SortItemListByName(
    await resolveRoleSkills(sheet.item),
  );
  const subRole = cprRoleData.abilities.find((a) => a.name === subRoleName);
  const abilityData = subRole ?? cprRoleData;

  const dialogData = await selectRoleBonuses({
    skillList: sortedAllSkills,
    roleData: abilityData,
  });
  if (!dialogData) return;

  if (roleType === "mainRole") {
    await sheet.item.update({ system: dialogData.roleData });
  } else {
    await sheet.item.update({ "system.abilities": cprRoleData.abilities });
  }
}

export async function handleRoleAbilityAction(sheet, event) {
  const index = Number(SystemUtils.GetEventDatum(event, "data-index"));
  const action = SystemUtils.GetEventDatum(event, "data-action-type");

  const abilities = foundry.utils.duplicate(sheet.item.system.abilities ?? []);

  if (action === "delete") {
    const confirmSetting = game.settings.get(
      game.system.id,
      "deleteItemConfirmation",
    );
    if (confirmSetting) {
      const dialogMessage = `${SystemUtils.Localize(
        "CPR.dialog.deleteConfirmation.message",
      )} ${SystemUtils.Localize("CPR.itemSheet.role.deleteConfirmation")}?`;
      const confirmDelete = await cprConfirm(dialogMessage, {
        title: SystemUtils.Localize("CPR.dialog.deleteConfirmation.title"),
      });
      if (!confirmDelete) return;
    }
    if (Number.isInteger(index) && index >= 0 && index < abilities.length) {
      abilities.splice(index, 1);
      await sheet.item.update({ "system.abilities": abilities });
    }
    return;
  }

  const allSkills = await resolveRoleSkills(sheet.item);
  const selectOptions = getRoleSelectOptions(allSkills, {
    includeMultiplier: true,
  });

  if (action === "create") {
    const formData = await cprFormPrompt({
      data: {
        ...new RoleAbilitySchema(),
        ...selectOptions,
      },
      title: SystemUtils.Localize("CPR.dialog.createEditRoleAbility.title"),
      template: `systems/${game.system.id}/templates/dialog/cpr-role-ability-prompt.hbs`,
    });
    if (!formData) return;

    const cleanAbility = stripSelectOptions(formData);
    cleanAbility.skill = resolveSkillSelection(cleanAbility.skill, allSkills);
    abilities.push(cleanAbility);
  } else if (action === "edit") {
    const abilityData = abilities[index];
    if (!abilityData) return;

    const abilityDataSkill =
      abilityData.skill !== "--" && abilityData.skill !== "varying"
        ? (abilityData.skill?.name ?? abilityData.skill)
        : abilityData.skill;

    const formData = await cprFormPrompt({
      data: {
        ...abilityData,
        ...selectOptions,
        skill: abilityDataSkill,
      },
      title: SystemUtils.Localize("CPR.dialog.createEditRoleAbility.title"),
      template: `systems/${game.system.id}/templates/dialog/cpr-role-ability-prompt.hbs`,
    });
    if (!formData) return;

    const cleanAbility = stripSelectOptions(formData);
    cleanAbility.skill = resolveSkillSelection(cleanAbility.skill, allSkills);
    abilities.splice(
      index,
      1,
      foundry.utils.mergeObject(abilityData, cleanAbility),
    );
  } else {
    return;
  }

  abilities.sort((a, b) =>
    String(a?.name ?? "").localeCompare(String(b?.name ?? ""), game.i18n?.lang),
  );
  await sheet.item.update({ "system.abilities": abilities });
}
