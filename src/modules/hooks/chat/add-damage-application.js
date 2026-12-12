import SystemUtils from "../../utils/cpr-systemUtils.js";

const DEFAULT_CRIT_BONUS = 5;
const DEFAULT_ABLATION = 1;

const AddDamageApplication = () => {
  Hooks.on("renderChatMessageHTML", (message, htmlElement) => {
    const rolls = message?.rolls;
    if (!rolls?.length) return;

    let matchedRoll = null;
    let dmgDie = null;
    for (const roll of rolls) {
      const found = roll.dice?.find((die) => die?.options?.cprDamage === true);
      if (found) {
        matchedRoll = roll;
        dmgDie = found;
        break;
      }
    }
    if (!dmgDie || !matchedRoll) return;

    const root =
      htmlElement instanceof HTMLElement ? htmlElement : htmlElement?.[0];
    if (!root || root.querySelector('[data-action="applyDamage"]')) return;

    const isCrit = dmgDie.options.cprDamageIsCrit === true;
    const bonusDamage = isCrit
      ? (dmgDie.options.cprCritBonus ?? DEFAULT_CRIT_BONUS)
      : 0;
    const ablation = dmgDie.options.cprAblation ?? DEFAULT_ABLATION;

    const applyTooltip = foundry.utils.escapeHTML(
      SystemUtils.Localize("CPR.chat.damageApplication.applyDamageSelected"),
    );
    const damageLabel = foundry.utils.escapeHTML(
      SystemUtils.Localize("CPR.global.generic.damage"),
    );
    const critLabel = isCrit
      ? `<span class="cpr-native-damage-crit">${foundry.utils.escapeHTML(
          SystemUtils.Localize("CPR.chat.damageApplication.criticalDamage"),
        )} ${bonusDamage}</span>`
      : "";

    const container = document.createElement("div");
    container.className = "cpr-native-damage";
    container.innerHTML =
      `<a class="clickable" data-action="applyDamage" data-scope="global"` +
      ` data-total-damage="${matchedRoll.total}" data-bonus-damage="${bonusDamage}"` +
      ` data-damage-location="body" data-damage-lethal="true" data-ablation="${ablation}"` +
      ` data-ignore-armor-percent="0" data-ignore-below-sp="0">` +
      `<i class="fas fa-bolt" data-tooltip="${applyTooltip}"></i> ` +
      `<span>${damageLabel}</span></a>${critLabel}`;

    const content = root.querySelector(".message-content") ?? root;
    content.appendChild(container);
  });
};

export default AddDamageApplication;
