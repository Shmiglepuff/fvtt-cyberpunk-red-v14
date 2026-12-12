import SystemUtils from "../../utils/cpr-systemUtils.js";
import { cprFormPrompt } from "../../dialog/cpr-dialog.js";
import { wouldCreateInstallCycle } from "./container/container-utils.js";

const Installable = function Installable() {
  /**
   * Install this item into a container type item.
   *
   * @async
   */
  this.install = async function install() {
    if (!this.actor) {
      return;
    }

    const { actor } = this;
    const installationType = this.type;
    const containerTypes = SystemUtils.getDocTypesFromMixin("container");

    const installationTargets = [];
    const installationTargetTypes = [];

    for (const containerType of containerTypes) {
      for (const item of actor.itemTypes[containerType] ?? []) {
        if (wouldCreateInstallCycle(item, this)) continue;
        if (
          item.system.installedItems.allowed &&
          item.system.installedItems.allowedTypes.includes(installationType) &&
          item.availableInstallSlots() >= this.system.size
        ) {
          if (installationType === "itemUpgrade") {
            if (item.type === this.system.type) {
              installationTargets.push(item);
            }
          } else {
            installationTargets.push(item);
          }
          if (
            installationTargets.includes(item) &&
            !installationTargetTypes.includes(item.type)
          ) {
            installationTargetTypes.push(item.type);
          }
        }
      }
    }

    const dialogPromptHeader =
      installationTargets.length > 0
        ? SystemUtils.Format("CPR.dialog.selectInstallTarget.header", {
            installable: this.name,
          })
        : SystemUtils.Format("CPR.dialog.selectInstallTarget.noOptions", {
            target: this.name,
          });

    let dialogData = {
      header: dialogPromptHeader,
      installationTargetTypes,
      installationTargets,
      size: this.system.size,
    };

    dialogData = await cprFormPrompt({
      data: dialogData,
      title: SystemUtils.Localize("CPR.dialog.selectInstallTarget.title"),
      template: `systems/${game.system.id}/templates/dialog/cpr-select-install-targets-prompt.hbs`,
      modal: true,
    });
    if (!dialogData || dialogData.selectedTarget === null) {
      return;
    }

    const targetItem = actor.getOwnedItem(dialogData.selectedTarget);
    if (targetItem) {
      await targetItem.installItems([this]);
    }
  };

  /**
   * Uninstall this item from one or all containers sequentially so shared ammo
   * stack refunds never race on concurrent writes.
   *
   * @async
   * @param {Object} [options={}]
   * @returns {Promise<Array>}
   */
  this.uninstall = async function uninstall({
    providedContainers = [],
    skipDialog = false,
  } = {}) {
    const { actor } = this;

    let containers;
    if (providedContainers.length > 0) {
      containers = providedContainers.filter(Boolean);
    } else {
      const installedInIds = this.system.installedIn;
      containers = actor
        ? this.actor.getMultipleOwnedItems(installedInIds).filter(Boolean)
        : game.items.filter((i) => installedInIds.includes(i.id));
    }

    if (!skipDialog) {
      const dialogData = await cprFormPrompt({
        data: {
          containers,
          header: SystemUtils.Format(
            "CPR.dialog.uninstallConfirmation.message",
            {
              installableItemName: this.name,
            },
          ),
          isAmmo: this.type === "ammo",
          selectedItems: containers.map((c) => c.id),
          size: this.system.size,
        },
        template: `systems/${game.system.id}/templates/dialog/cpr-uninstall-single-item-prompt.hbs`,
        title: SystemUtils.Localize("CPR.dialog.uninstallConfirmation.title"),
      });

      if (!dialogData) {
        return [];
      }

      const selectedItemIds = Array.isArray(dialogData.selectedItems)
        ? dialogData.selectedItems
        : [dialogData.selectedItems];

      containers = containers.filter((c) => selectedItemIds.includes(c.id));
    }

    const results = [];
    for (const container of containers) {
      results.push(await container.uninstallItems([this]));
    }
    return results;
  };
};

export default Installable;
