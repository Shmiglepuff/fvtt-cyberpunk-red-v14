import { enabled } from "../corgo/rules.js";
import CPR from "../config.js";
import SystemUtils from "../../utils/cpr-systemUtils.js";

const ROLE_KEYS = Object.keys(CPR.roleList);

export default function registerLocalizationSkillHelpers() {
  Handlebars.registerHelper("cprGetSkillStat", (skill, actor) => {
    const skillStat = skill?.system?.stat;
    return actor?.system?.stats?.[skillStat]?.value ?? 0;
  });

  /**
   * Skill tooltip keys preserved for unused-string CI checks:
   * "CPR.global.itemType.skill.accountingToolTip"
   * "CPR.global.itemType.skill.actingToolTip"
   * "CPR.global.itemType.skill.airVehicleTechToolTip"
   * "CPR.global.itemType.skill.animalHandlingToolTip"
   * "CPR.global.itemType.skill.archeryToolTip"
   * "CPR.global.itemType.skill.athleticsToolTip"
   * "CPR.global.itemType.skill.athleticsAndContortionistToolTip"
   * "CPR.global.itemType.skill.autofireToolTip"
   * "CPR.global.itemType.skill.basicTechToolTip"
   * "CPR.global.itemType.skill.basicTechAndWeaponstechToolTip"
   * "CPR.global.itemType.skill.brawlingToolTip"
   * "CPR.global.itemType.skill.briberyToolTip"
   * "CPR.global.itemType.skill.bureaucracyToolTip"
   * "CPR.global.itemType.skill.businessToolTip"
   * "CPR.global.itemType.skill.compositionToolTip"
   * "CPR.global.itemType.skill.compositionAndEducationToolTip"
   * "CPR.global.itemType.skill.concealOrRevealObjectToolTip"
   * "CPR.global.itemType.skill.concentrationToolTip"
   * "CPR.global.itemType.skill.contortionistToolTip"
   * "CPR.global.itemType.skill.conversationToolTip"
   * "CPR.global.itemType.skill.criminologyToolTip"
   * "CPR.global.itemType.skill.cryptographyToolTip"
   * "CPR.global.itemType.skill.cybertechToolTip"
   * "CPR.global.itemType.skill.danceToolTip"
   * "CPR.global.itemType.skill.deductionToolTip"
   * "CPR.global.itemType.skill.demolitionsToolTip"
   * "CPR.global.itemType.skill.driveLandVehicleToolTip"
   * "CPR.global.itemType.skill.educationToolTip"
   * "CPR.global.itemType.skill.electronicsAndSecurityTechToolTip"
   * "CPR.global.itemType.skill.enduranceToolTip"
   * "CPR.global.itemType.skill.enduranceAndResistTortureAndDrugsToolTip"
   * "CPR.global.itemType.skill.evasionToolTip"
   * "CPR.global.itemType.skill.firstAidToolTip"
   * "CPR.global.itemType.skill.forgeryToolTip"
   * "CPR.global.itemType.skill.gambleToolTip"
   * "CPR.global.itemType.skill.handgunToolTip"
   * "CPR.global.itemType.skill.heavyWeaponsToolTip"
   * "CPR.global.itemType.skill.humanPerceptionToolTip"
   * "CPR.global.itemType.skill.interrogationToolTip"
   * "CPR.global.itemType.skill.landVehicleTechToolTip"
   * "CPR.global.itemType.skill.languageToolTip"
   * "CPR.global.itemType.skill.languageStreetslangToolTip"
   * "CPR.global.itemType.skill.librarySearchToolTip"
   * "CPR.global.itemType.skill.lipReadingToolTip"
   * "CPR.global.itemType.skill.localExpertToolTip"
   * "CPR.global.itemType.skill.martialArtsToolTip"
   * "CPR.global.itemType.skill.meleeWeaponToolTip"
   * "CPR.global.itemType.skill.paintOrDrawOrSculptToolTip"
   * "CPR.global.itemType.skill.paramedicToolTip"
   * "CPR.global.itemType.skill.perceptionToolTip"
   * "CPR.global.itemType.skill.personalGroomingToolTip"
   * "CPR.global.itemType.skill.persuasionToolTip"
   * "CPR.global.itemType.skill.persuasionAndTradingToolTip"
   * "CPR.global.itemType.skill.photographyAndFilmToolTip"
   * "CPR.global.itemType.skill.pickLockToolTip"
   * "CPR.global.itemType.skill.pickLockAndPickPocketToolTip"
   * "CPR.global.itemType.skill.pickPocketToolTip"
   * "CPR.global.itemType.skill.pilotAirVehicleToolTip"
   * "CPR.global.itemType.skill.pilotSeaVehicleToolTip"
   * "CPR.global.itemType.skill.playInstrumentToolTip"
   * "CPR.global.itemType.skill.resistTortureOrDrugsToolTip"
   * "CPR.global.itemType.skill.ridingToolTip"
   * "CPR.global.itemType.skill.scienceToolTip"
   * "CPR.global.itemType.skill.seaVehicleTechToolTip"
   * "CPR.global.itemType.skill.shoulderArmsToolTip"
   * "CPR.global.itemType.skill.stealthToolTip"
   * "CPR.global.itemType.skill.streetwiseToolTip"
   * "CPR.global.itemType.skill.tacticsToolTip"
   * "CPR.global.itemType.skill.trackingToolTip"
   * "CPR.global.itemType.skill.tradingToolTip"
   * "CPR.global.itemType.skill.wardrobeAndStyleToolTip"
   * "CPR.global.itemType.skill.weaponstechToolTip"
   * "CPR.global.itemType.skill.wildernessSurvivalToolTip"
   */
  Handlebars.registerHelper("cprGetSkillToolTipKey", (skillObj) => {
    if (!skillObj) return "";
    let tooltip = skillObj.system?.description?.value ?? "";
    if (tooltip === "" && skillObj.system?.core) {
      const tooltipKey = `CPR.global.itemType.skill.${SystemUtils.slugify(
        skillObj.name,
      )}ToolTip`;
      tooltip = SystemUtils.Localize(tooltipKey);
    }
    return tooltip || skillObj.name;
  });

  // Preserves exact legacy helper name ("cprGetLocalizedlNameKey") used across templates.
  Handlebars.registerHelper(
    "cprGetLocalizedlNameKey",
    (object, type = false) => {
      if (!object) return "";
      const objectType = typeof object === "string" ? type : object.type;
      const name = typeof object === "string" ? object : object.name;
      const slug = SystemUtils.slugify(name);
      let localizedKey = "";

      switch (objectType) {
        case "skill":
          localizedKey = `CPR.global.itemType.skill.${slug}`;
          break;
        case "role":
          if (enabled("rocker") && /^(rockerboy|рокербой|рокер)$/iu.test(name))
            return "CPR.corgo.rockerLabel";
          localizedKey = `CPR.global.role.${slug}.name`;
          break;
        case "roleAbility": {
          for (const role of ROLE_KEYS) {
            const candidate = `CPR.global.role.${role}.ability.${slug}`;
            if (SystemUtils.Localize(candidate) !== candidate) {
              localizedKey = candidate;
              break;
            }
          }
          break;
        }
        case "programClass":
          localizedKey = `CPR.global.programClass.${slug}`;
          break;
        default:
          break;
      }

      if (!localizedKey) return name;
      return SystemUtils.Localize(localizedKey) === localizedKey
        ? name
        : localizedKey;
    },
  );

  Handlebars.registerHelper("cprSortCoreSkills", (skillObjArray) =>
    SystemUtils.SortItemListByName(skillObjArray),
  );

  Handlebars.registerHelper("cprGetMookSkills", (array) =>
    SystemUtils.SortItemListByName(array).filter((skill) => {
      if ((skill.system?.level ?? 0) !== 0) return true;
      const actor = skill.parent;
      if (!actor?.system?.skills) return false;
      const slug = SystemUtils.slugify(skill.name);
      return (actor.system.skills[slug]?.mods ?? 0) !== 0;
    }),
  );
}
