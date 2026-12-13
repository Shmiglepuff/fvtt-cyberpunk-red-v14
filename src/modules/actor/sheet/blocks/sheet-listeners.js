import CPRSheetUtils from "../../../utils/SheetUtils.js";

/**
 * Per-part DOM listener binding for CPRActorSheet. Keeps non-mutating UI
 * navigation/view listeners available to observers while gating every mutating
 * handler behind `sheet.isEditable`.
 *
 * @param {CPRActorSheet} sheet
 * @param {HTMLElement} root
 */
export function attachActorSheetPartListeners(sheet, root) {
  if (!root) return;

  const on = (selector, eventName, handler) => {
    root
      .querySelectorAll(selector)
      .forEach((el) => el.addEventListener(eventName, handler));
  };

  root.querySelectorAll(".item-thumb").forEach((thumbnail) => {
    const itemId = thumbnail.closest("[data-item-id]")?.dataset.itemId;
    const concealed = sheet.actor.items.get(itemId)?.system.concealable;
    thumbnail.classList.toggle(
      "item-concealed",
      Boolean(concealed?.concealable && concealed.isConcealed),
    );
  });

  window.requestAnimationFrame(() => {
    if (!sheet.element) return;
    CPRSheetUtils.setCssClassWidth(sheet.element, ".type-tag");
    const nameInput = sheet.element.querySelector('input[name="name"]');
    if (nameInput) CPRSheetUtils.adjustFontSizeToFit(nameInput);
  });

  // Read-only & local-UI listeners available even on non-editable sheets.
  on(".rollable", "click", (event) => sheet._onRoll(event));
  on(".item-view", "click", (event) => sheet._renderReadOnlyItemCard(event));
  on(".filter-contents", "keyup", (event) => sheet._applyContentFilter(event));
  on(".reset-content-filter", "click", () => sheet._clearContentFilter());
  on(".expand-button", "click", (event) => sheet._expandButton(event));
  on(".toggle-installed-visibility", "click", (event) =>
    sheet._toggleInstalledVisibility(event),
  );

  // Single delegated hover handler instead of 2 closures per inventory row.
  const toggleRowControls = (row, show) => {
    if (!row) return;
    Array.from(row.children).forEach((child) =>
      Array.from(child.children).forEach((gc) =>
        gc.classList.toggle("show", show),
      ),
    );
  };
  root.addEventListener("mouseover", (event) => {
    const row = event.target?.closest?.(".row.item");
    if (!row || !root.contains(row)) return;
    if (event.relatedTarget && row.contains(event.relatedTarget)) return;
    toggleRowControls(row, true);
  });
  root.addEventListener("mouseout", (event) => {
    const row = event.target?.closest?.(".row.item");
    if (!row || !root.contains(row)) return;
    if (event.relatedTarget && row.contains(event.relatedTarget)) return;
    toggleRowControls(row, false);
  });

  if (!sheet.isEditable) return;

  root
    .querySelectorAll('input[type="text"]')
    .forEach((input) =>
      input.addEventListener("focusin", () => input.select()),
    );

  // Mutating sheet actions strictly gated behind `isEditable`.
  on(".ablate", "click", (event) => sheet._ablateArmor(event));
  on(".armor-current-untrack", "click", (event) =>
    sheet._makeArmorCurrentTrack(event),
  );
  on(".armor-current-track", "click", (event) =>
    sheet._makeArmorCurrentUntrack(event),
  );
  on(".item-action", "click", (event) => sheet._itemAction(event));
  on(".item-create", "click", (event) => sheet._createInventoryItem(event));
  on(".reset-deathsave-value", "click", () => sheet._resetDeathSave());
  on(".increase-deathsave-value", "click", () => sheet._increaseDeathSave());
  on(".uninstall-single-item", "click", (event) =>
    sheet._uninstallSingleItem(event),
  );
  on(".item-edit", "click", (event) => sheet._renderItemCard(event));
  on(".roll-critical-injury", "click", () => sheet._rollCriticalInjury());
  on(".fire-checkbox", "click", (event) => sheet._fireCheckboxToggle(event));
  on(".reputation-open-ledger", "click", () => sheet.showLedger("reputation"));
}
