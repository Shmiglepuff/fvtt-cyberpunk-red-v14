import SystemUtils from "../../../utils/cpr-systemUtils.js";

const PersistSectionViews = () => {
  /**
   * Persist collapsed sections of ApplicationV2 actor sheets when closed.
   */
  const persist = (actorSheet) => {
    if (!Array.isArray(actorSheet?.collapsedSections)) return;
    SystemUtils.SetUserSetting(
      "sheetConfig",
      "sheetCollapsedSections",
      actorSheet.collapsedSections,
      actorSheet.id,
    );
  };

  Hooks.on("closeCPRCharacterActorSheet", persist);
  Hooks.on("closeCPRMookActorSheet", persist);
  Hooks.on("closeCPRContainerActorSheet", persist);
};

export default PersistSectionViews;
