import SystemUtils from "../../utils/cpr-systemUtils.js";

// Keep machine paths intact for Foundry. Skip custom labels supplied by
// another system component or a module.
function labelResource(select) {
  for (const option of select.options) {
    if (
      !option.hasAttribute("value") ||
      !option.value ||
      option.text.trim() !== option.value
    )
      continue;
    const path = option.value
      .replace(
        /^derivedStats\.deathSave\.value$/,
        "derivedStats.deathSave.target",
      )
      .replace(/\.value$/, "");
    const vendor = /^vendor\.itemTypes\.(\w+)\.purchasePercentage$/.exec(path);
    const key = vendor
      ? "CPR.global.itemTypes." + vendor[1]
      : "CPR.tokenFields." + path;
    if (!game.i18n.has(key)) continue;
    const label = SystemUtils.Localize(key);
    option.text = vendor
      ? SystemUtils.Format("CPR.tokenFields.purchase", { type: label })
      : label;
    option.title = option.value;
  }
}

function labelFields(_app, element) {
  const root = element instanceof HTMLElement ? element : element?.[0];
  if (!root) return;
  for (const select of root.querySelectorAll(
    'select[name="bar1.attribute"], select[name="bar2.attribute"], select[name="core.combatTrackerConfig.resource"]',
  ))
    labelResource(select);
  const option = root.querySelector(
    'select[name="movementAction"] option[value=""]',
  );
  if (option?.text === "Default")
    option.text = SystemUtils.Localize("CPR.tokenFields.defaultMovement");
}

export default function registerConfigLabels() {
  Hooks.on("renderTokenConfig", labelFields);
  Hooks.on("renderCombatTrackerConfig", labelFields);
}
