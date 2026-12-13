import CPR from "../system/config.js";
import SystemUtils from "../utils/cpr-systemUtils.js";

/**
 * Option builders and key-input element factories for CPRActiveEffectSheet.
 */

export function getSkillOptionConfigs(effect) {
  const skillMap = { ...CPR.activeEffectKeys.skill };
  const skillList = [...game.items.filter((i) => i.type === "skill")];
  const parent = effect.parent;
  if (parent?.documentName === "Item" && parent.isOwned && parent.parent) {
    skillList.push(...parent.parent.items.filter((i) => i.type === "skill"));
  } else if (parent?.documentName === "Actor") {
    skillList.push(...parent.items.filter((i) => i.type === "skill"));
  }

  for (const skill of skillList) {
    skillMap[`bonuses.${SystemUtils.slugify(skill.name)}`] = skill.name;
  }

  const changes = effect.system?.changes ?? effect.changes ?? [];
  const usedKeys = new Set(changes.map((c) => c.key));

  return Object.entries(skillMap)
    .map(([key, value]) => ({
      value: key,
      label: SystemUtils.Localize(value),
      disabled: usedKeys.has(key),
    }))
    .sort((a, b) => a.label.localeCompare(b.label));
}

export function getOtherOptionConfigs(effect) {
  const configs = {};
  const changes = effect.system?.changes ?? effect.changes ?? [];
  const usedKeys = new Set(changes.map((c) => c.key));

  Object.entries(CPR.activeEffectKeys).forEach(([categoryKey, data]) => {
    configs[categoryKey] = Object.entries(data).map(([effectKey, value]) => ({
      value: effectKey,
      label: SystemUtils.Localize(value),
      disabled: usedKeys.has(effectKey),
    }));
  });

  return configs;
}

/**
 * Pick the first unused key for a category (or `""` for `"custom"`).
 *
 * @param {ActiveEffect} effect
 * @param {string} category
 * @returns {string}
 */
export function pickDefaultKeyForCategory(effect, category) {
  if (category === "custom") return "";
  const options =
    category === "skill"
      ? getSkillOptionConfigs(effect)
      : (getOtherOptionConfigs(effect)[category] ?? []);
  const firstUnused = options.find((opt) => !opt.disabled);
  return firstUnused?.value ?? options[0]?.value ?? "";
}

/**
 * Build the key `<select>` or `<input>` SafeString for each modifier row,
 * ensuring each row's own currently selected key is NOT marked disabled.
 *
 * @param {ActiveEffect} effect
 * @param {Array<object>} modList
 */
export function populateChangeKeyInputs(effect, modList) {
  let skillOptionConfigs = null;
  let otherOptionConfigs = null;

  const enableOwnValue = (options, currentValue) =>
    options.map((opt) =>
      opt.value === currentValue ? { ...opt, disabled: false } : opt,
    );

  modList.forEach((change, i) => {
    const name = `system.changes.${i}.key`;
    const selectClasses = ["key-key", "force-submit"];
    const value = change.key;

    if (change.category === "custom") {
      const textInput = foundry.applications.fields.createTextInput({
        name,
        value,
      });
      textInput.classList.add("key-input", "force-submit");
      change.keyInput = new Handlebars.SafeString(textInput.outerHTML);
      return;
    }

    let baseOptions;
    if (change.category === "skill") {
      if (!skillOptionConfigs) {
        skillOptionConfigs = getSkillOptionConfigs(effect);
      }
      baseOptions = skillOptionConfigs;
    } else {
      if (!otherOptionConfigs) {
        otherOptionConfigs = getOtherOptionConfigs(effect);
      }
      baseOptions = otherOptionConfigs[change.category] ?? [];
    }

    const select = foundry.applications.fields.createSelectInput({
      name,
      options: enableOwnValue(baseOptions, value),
      value,
    });
    select.classList.add(...selectClasses);
    change.keyInput = new Handlebars.SafeString(select.outerHTML);
  });
}
