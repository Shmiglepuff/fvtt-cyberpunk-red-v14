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

export function toggleCharacterSectionVisibility(sheet, event) {
  const collapsibleElement = event.currentTarget?.closest(".collapsible");
  if (!collapsibleElement) return;
  const skillCategory = event.currentTarget.id.replace("-showFavorites", "");
  const categoryTarget = collapsibleElement.querySelector(
    `#${CSS.escape(skillCategory)}`,
  );

  if (
    collapsibleElement.querySelector(".collapse-icon")?.classList.contains("hide")
  ) {
    categoryTarget?.click();
  }
  collapsibleElement
    .querySelectorAll(".show-favorites, .hide-favorites")
    .forEach((el) => el.classList.toggle("hide"));

  const itemOrderedList = collapsibleElement.querySelector(":scope > ol");
  const itemList = itemOrderedList
    ? Array.from(itemOrderedList.children).filter((c) => c.tagName === "LI")
    : [];
  for (const lineItem of itemList) {
    if (
      lineItem.classList.contains("item") &&
      lineItem.classList.contains("favorite")
    ) {
      lineItem.classList.toggle("hide");
    }
  }

  if (
    collapsibleElement.querySelector(".show-favorites")?.classList.contains("hide")
  ) {
    if (!sheet.collapsedSections.includes(event.currentTarget.id)) {
      sheet.collapsedSections.push(event.currentTarget.id);
    }
  } else {
    sheet.collapsedSections = sheet.collapsedSections.filter(
      (sectionName) => sectionName !== event.currentTarget.id,
    );
    categoryTarget?.click();
  }
}
