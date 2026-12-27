import SystemUtils from "../../../utils/cpr-systemUtils.js";

/**
 * Collapsible sections, installed-item drawer visibility, and debounced
 * inventory/skill search filter state for CPRActorSheet.
 */

const CONTENT_FILTER_DEBOUNCE_MS = 150;

export function handleExpandButton(sheet, event) {
  const sectionId =
    event.currentTarget?.dataset?.sectionId || event.currentTarget?.id;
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

  // Observers can expand/collapse the local DOM drawer without mutating actor flags.
  const persistFlag = async (isExpanded) => {
    if (!sheet.isEditable || !sheet.actor?.isOwner) return;
    const currentFlags =
      sheet.actor.getFlag(game.system.id, "showInstalled") ?? {};
    if (Boolean(currentFlags[itemId]) === isExpanded) return;
    await sheet.actor.setFlag(game.system.id, "showInstalled", {
      ...currentFlags,
      [itemId]: isExpanded,
    });
  };

  if (!installedRow) {
    const currentFlags =
      sheet.actor.getFlag(game.system.id, "showInstalled") ?? {};
    await persistFlag(!currentFlags[itemId]);
    return;
  }

  const isNowHidden = installedRow.classList.toggle("item-hidden");
  const isNowExpanded = !isNowHidden;
  if (!sheet.isEditable || !sheet.actor?.isOwner) return;

  // Under `prefers-reduced-motion: reduce`, transitions may be 0s and never fire
  // `transitionend`. Persist immediately when duration is zero or use a fallback timer.
  const duration =
    typeof getComputedStyle === "function"
      ? parseFloat(getComputedStyle(installedRow).transitionDuration) || 0
      : 0;
  if (duration <= 0) {
    await persistFlag(isNowExpanded);
    return;
  }

  let settled = false;
  const finish = () => {
    if (settled) return;
    settled = true;
    persistFlag(isNowExpanded);
  };
  installedRow.addEventListener("transitionend", finish, { once: true });
  setTimeout(finish, Math.ceil(duration * 1000) + 50);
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
    const previous = sheet.element.querySelector(".filter-contents");
    // Tabbing past the search box or moving on to another field while
    // filtering must never redirect subsequent typing back to search.
    const focused = previous?.matches(":focus");
    const start = previous?.selectionStart;
    const end = previous?.selectionEnd;
    sheet.cprContentFilter = filterValue;
    await sheet.render();
    const input = sheet.element?.querySelector(".filter-contents");
    if (
      focused &&
      input &&
      !sheet.element.querySelector(":focus:not(.filter-contents)")
    ) {
      input.focus();
      input.setSelectionRange(start, end);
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
