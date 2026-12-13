import { cprConfirm } from "../../../dialog/cpr-dialog.js";
import CPRSystemUtils from "../../../utils/cpr-systemUtils.js";
import CPR from "../../config.js";

/**
 * Module and world compendium selection logic for MigrationApp.
 */

const MIGRATABLE_PACK_TYPES = ["Actor", "Item", "Scene"];

export function getModPackOptions() {
  const modPackOptions = {};
  game.modules.forEach((module) => {
    if (CPR.migrationIgnoredModules.includes(module.id)) return;
    const filteredPacks = module.packs.filter(
      (p) =>
        MIGRATABLE_PACK_TYPES.includes(p.type) &&
        (!p.system || p.system === game.system.id),
    );
    if (filteredPacks.size === 0) return;
    modPackOptions[module.id] = filteredPacks.map((p) => p.id);
  });
  return modPackOptions;
}

export function buildPackSelectionContext(modPackOptions) {
  const defaultMods = game.settings.get(game.system.id, "moduleMigrationIds");
  const packModules = {};
  let hasInactiveModules = false;

  Object.keys(modPackOptions).forEach((moduleId) => {
    const mod = game.modules.get(moduleId);
    const active = Boolean(mod?.active);
    if (!active) hasInactiveModules = true;
    packModules[moduleId] = {
      title: mod?.title ?? moduleId,
      active,
      selected: active && defaultMods.includes(moduleId),
    };
  });

  const worldPacks = {};
  game.packs
    .filter(
      (p) =>
        MIGRATABLE_PACK_TYPES.includes(p.metadata.type) &&
        p.metadata.packageType === "world",
    )
    .forEach((p) => {
      worldPacks[p.metadata.id] = p.metadata.label;
    });

  return { packModules, hasInactiveModules, worldPacks };
}

export async function openModuleManagement() {
  const existingApp = foundry.applications.instances.get("module-management");
  const moduleManagement =
    existingApp || new foundry.applications.sidebar.apps.ModuleManagement();

  await moduleManagement.render({ force: true });
  moduleManagement.bringToFront?.();
}

export async function togglePackSelection(event, target) {
  const checkbox = target.querySelector('input[type="checkbox"]');
  if (event.target !== checkbox) return;

  if (target.dataset.moduleActive !== "true") {
    event.preventDefault();
    checkbox.checked = false;
    target.classList.remove("text-pill");

    const { moduleId } = target.dataset;
    const mod = game.modules.get(moduleId);
    const moduleTitle = mod?.title ?? moduleId;

    const openManager = await cprConfirm(
      CPRSystemUtils.Format("CPR.migration.app.inactiveModuleDialogContent", {
        moduleTitle,
      }),
      {
        title: CPRSystemUtils.Localize(
          "CPR.migration.app.inactiveModuleDialogTitle",
        ),
        yes: {
          label: "CPR.migration.buttons.moduleManagement",
          icon: "fa-solid fa-cubes",
        },
        no: {
          label: "CPR.migration.buttons.dismiss",
          icon: "fa-solid fa-xmark",
        },
      },
    );

    if (openManager) {
      await openModuleManagement();
    }
    return;
  }

  target.classList.toggle("text-pill", checkbox.checked);
}

/**
 * Read checked module checkboxes directly from the DOM (avoiding FormDataExtended's
 * boolean coercion when a single checkbox is rendered) and persist default choices.
 *
 * @param {MigrationApp} app
 * @returns {Promise<void>}
 */
export async function confirmPackSelection(app) {
  const formElement = app.element?.querySelector("form");
  if (!formElement) {
    app.modChoiceIds = [];
    app.modPackChoiceIds = [];
    return;
  }

  const moduleChoiceIds = Array.from(
    formElement.querySelectorAll('input[name="moduleChoices"]:checked'),
  )
    .map((input) => input.value)
    .filter((id) => id && game.modules.get(id)?.active);

  const saveSelection = Boolean(
    formElement.querySelector('input[name="saveSelection"]')?.checked,
  );
  if (saveSelection) {
    await game.settings.set(
      game.system.id,
      "moduleMigrationIds",
      moduleChoiceIds,
    );
  }

  const chosenPackIds = [];
  Object.entries(app.modPackOptions).forEach(([moduleId, packIdList]) => {
    if (!moduleChoiceIds.includes(moduleId)) return;
    chosenPackIds.push(...packIdList);
  });
  app.modChoiceIds = moduleChoiceIds;
  app.modPackChoiceIds = chosenPackIds;
}
