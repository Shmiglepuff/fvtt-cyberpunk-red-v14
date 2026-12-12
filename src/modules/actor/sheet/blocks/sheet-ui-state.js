import SystemUtils from "../../../utils/cpr-systemUtils.js";

/**
 * Collapsible sections, installed-item drawer visibility, and debounced
 * inventory/skill search filter state for CPRActorSheet.
 */

const CONTENT_FILTER_DEBOUNCE_MS = 150;

export function handleExpandButton(sheet, event) {
  const collapsibleElement = event.currentTarget?.closest(".collapsible");
  if (collapsibleElement) {
    collapsibleElement
      .querySelectorAll(".collapse-icon, .expand-icon")
      .forEach((icon) => icon.classList.toggle("hide"));
  }

  const sectionId = event.currentTarget?.id;
  if (!sectionId) return;

  if (sheet.collapsedSections.includes(sectionId)) {
    sheet.collapsedSections = sheet.collapsedSections.filter(
      (sectionName) => sectionName !== sectionId,
    );
  } else {
    sheet.collapsedSections.push(sectionId);
  }
  sheet.render();
}

export async function handleToggleInstalledVisibility(sheet, event) {
  const itemId = SystemUtils.GetEventDatum(event, "data-item-id");
  if (!itemId) return;

  const iconElement = event.currentTarget?.querySelector("i");
  iconElement?.classList.toggle("fa-flip-vertical");

  const collapsibleContainer = event.currentTarget?.closest(".collapsible");
  const installedRow = collapsibleContainer?.querySelector(
    `div[data-items-wrapper-for-parent="${CSS.escape(itemId)}"]`,
  );

  const persistFlag = async () => {
    const currentFlags =
      sheet.actor.getFlag(game.system.id, "showInstalled") ?? {};
    await sheet.actor.setFlag(game.system.id, "showInstalled", {
      ...currentFlags,
      [itemId]: !currentFlags[itemId],
    });
  };

  if (!installedRow) {
    await persistFlag();
    return;
  }

  installedRow.classList.toggle("item-hidden");
  installedRow.addEventListener("transitionend", persistFlag, { once: true });
}

export function cancelContentFilterDebounce(sheet) {
  if (sheet._contentFilterTimer) {
    clearTimeout(sheet._contentFilterTimer);
    sheet._contentFilterTimer = null;
  }
}

export function handleApplyContentFilter(sheet, event) {
  const filterValue = event.currentTarget?.value ?? "";
  cancelContentFilterDebounce(sheet);
  sheet._contentFilterTimer = setTimeout(async () => {
    sheet._contentFilterTimer = null;
    if (!sheet.element) return;
    sheet.cprContentFilter = filterValue;
    await sheet.render();
    const input = sheet.element?.querySelector(".filter-contents");
    if (input) {
      input.focus();
      input.value = "";
      input.value = filterValue;
    }
  }, CONTENT_FILTER_DEBOUNCE_MS);
}

export function handleClearContentFilter(sheet) {
  cancelContentFilterDebounce(sheet);
  if (sheet.cprContentFilter) {
    sheet.cprContentFilter = "";
    sheet.render();
  }
}

export function persistCollapsedSections(sheet) {
  if (!sheet?.id || !Array.isArray(sheet.collapsedSections)) return;
  SystemUtils.SetUserSetting(
    "sheetConfig",
    "sheetCollapsedSections",
    sheet.collapsedSections,
    sheet.id,
  );
}
