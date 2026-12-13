import CPRSheetUtils from "../../../utils/SheetUtils.js";
import SystemUtils from "../../../utils/cpr-systemUtils.js";

const { Tabs } = foundry.applications.ux;

/**
 * DOM tab wiring and listener binding for CPRItemSheet.
 */

function bindEvents(root, selector, eventName, handler) {
  root
    .querySelectorAll(selector)
    .forEach((el) => el.addEventListener(eventName, handler));
}

export function bindItemSheetRender(
  sheet,
  root,
  { initialTab, onTabChange },
) {
  new Tabs({
    navSelector: ".navtabs-item",
    contentSelector: ".item-bottom-content-section",
    initial: initialTab,
    callback: (_event, _tabs, active) => {
      onTabChange(active);
    },
  }).bind(root);

  window.requestAnimationFrame(() => {
    if (sheet.element) {
      CPRSheetUtils.setCssClassWidth(sheet.element, ".type-tag");
    }
  });

  const on = (selector, evt, handler) => bindEvents(root, selector, evt, handler);

  // Read-only navigation actions remain available to observers and read-only sheets.
  on(".item-view", "click", (event) => sheet._renderReadOnlyItemCard(event));
  on(".netarch-item-link", "click", (event) => sheet._openItemFromId(event));

  if (!sheet.isEditable) return;

  root
    .querySelectorAll('input[type="text"]')
    .forEach((input) =>
      input.addEventListener("focusin", () => input.select()),
    );

  on(".item-checkbox", "click", (event) => sheet._itemCheckboxToggle(event));
  on(".item-multi-option", "click", (event) => sheet._itemMultiOption(event));
  on(".source-action", "click", (event) => sheet._sourceAction(event));
  on(".select-compatible-ammo", "click", () => sheet._selectCompatibleAmmo());
  on(".netarch-level-action", "click", (event) =>
    sheet._netarchLevelAction(event),
  );
  on(".netarch-roll-level", "click", () => sheet._netarchGenerateFromTables());
  on(".role-ability-action", "click", (event) =>
    sheet._roleAbilityAction(event),
  );
  on(".select-role-bonuses", "click", (event) =>
    sheet._selectRoleBonuses(event),
  );
  on(".manage-installed-programs", "click", () =>
    sheet._manageInstalledItems("program"),
  );
  on(".manage-installed-upgrades", "click", () =>
    sheet._manageInstalledItems("itemUpgrade"),
  );
  on(".manage-installed-items", "click", () => sheet._manageInstalledItems());
  on(".uninstall-single-item", "click", (event) =>
    sheet._uninstallSingleItem(event),
  );
  on(".manage-installable-types", "click", (event) =>
    sheet._manageInstallableTypes(event),
  );
  on(".netarch-generate-auto", "click", () => {
    if (game.user.isGM) {
      sheet.item._generateNetarchScene();
    } else {
      SystemUtils.DisplayMessage(
        "error",
        SystemUtils.Localize("CPR.netArchitecture.generation.noGMError"),
      );
    }
  });
  on(".netarch-generate-custom", "click", () => {
    if (game.user.isGM) {
      sheet.item._customize();
    } else {
      SystemUtils.DisplayMessage(
        "error",
        SystemUtils.Localize("CPR.netArchitecture.generation.noGMError"),
      );
    }
  });
  on(".effect-control", "click", (event) => sheet.item.manageEffects(event));
  on(".set-usage", "change", (event) => sheet._setUsage(event));
}
