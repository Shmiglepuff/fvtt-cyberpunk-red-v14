import SystemUtils from "../../../../utils/cpr-systemUtils.js";

/**
 * Active-effect control dispatch and favorites-only skill section visibility
 * toggling for CPRCharacterActorSheet.
 */

export async function manageCharacterEffect(sheet, event) {
  event.preventDefault();
  const action = SystemUtils.GetEventDatum(event, "data-action");
  const effectUuid = SystemUtils.GetEventDatum(event, "data-effect-id");
  const effect = Array.from(sheet.actor.allApplicableEffects()).find(
    (e) => e.uuid === effectUuid,
  );
  switch (action) {
    case "create":
      return sheet.actor.createEffect();
    case "edit":
      return effect?.sheet?.render({ force: true }) ?? null;
    case "copy":
      return effect ? sheet.actor.copyEffect(effect) : null;
    case "delete":
      return effect ? sheet.actor.constructor.deleteEffect(effect) : null;
    case "toggle":
      return effect ? effect.update({ disabled: !effect.disabled }) : null;
    default:
      return null;
  }
}

/**
 * Toggle "show favorites only" for a skill category by mutating
 * `sheet.collapsedSections` directly and performing a single clean re-render.
 *
 * @param {CPRCharacterActorSheet} sheet
 * @param {Event} event
 */
export function toggleCharacterSectionVisibility(sheet, event) {
  const sectionKey =
    event.currentTarget?.dataset?.sectionId || event.currentTarget?.id;
  if (!sectionKey) return;

  const categoryKey = sectionKey.replace(/-showFavorites$/, "");
  const isShowingFavoritesOnly = sheet.collapsedSections.includes(sectionKey);

  if (isShowingFavoritesOnly) {
    // Turning favorites-only off: remove the favorites key and expand the section cleanly.
    sheet.collapsedSections = sheet.collapsedSections.filter(
      (name) => name !== sectionKey && name !== categoryKey,
    );
  } else {
    // Turning favorites-only on: ensure the category is collapsed (hiding non-favorites)
    // and mark the favorites key so favorite rows stay visible.
    if (!sheet.collapsedSections.includes(categoryKey)) {
      sheet.collapsedSections.push(categoryKey);
    }
    sheet.collapsedSections.push(sectionKey);
  }

  sheet.render();
}
