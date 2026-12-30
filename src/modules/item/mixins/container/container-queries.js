import {
  card as linkNumber,
  installed as attached,
  applies as feature,
} from "../../../automation/rules.js";
import { settings, text } from "../../../system/corgo/rules.js";
import {
  powerSize,
  effectiveUsed,
  conflicts,
} from "../../../system/corgo/gear.js";
import LOGGER from "../../../utils/cpr-logger.js";
import SystemUtils from "../../../utils/cpr-systemUtils.js";
import {
  lookupContainerItem,
  resolveContainerActor,
  wouldCreateInstallCycle,
} from "./container-utils.js";

/**
 * Read-only query and validation methods for the Container mixin.
 */

export function availableInstallSlots() {
  const itemTemplates = SystemUtils.getDocTypesFromMixin("upgradable");
  let totalSlots = this.system.installedItems.slots;
  if (itemTemplates.includes(this.type)) {
    const upgradeData = this.getTotalUpgradeValues("slots");
    totalSlots =
      upgradeData.type === "override"
        ? upgradeData.value
        : totalSlots + upgradeData.value;
  }
  return parseInt(totalSlots - effectiveUsed(this), 10);
}

export function getInstalledItems(type = false) {
  const actor = resolveContainerActor(this);
  const installedItems = [];

  for (const id of this.system.installedItems.list) {
    const item = lookupContainerItem(actor, id);
    if (item && (!type || item.type === type)) {
      installedItems.push(item);
    }
  }
  if (
    this.type === "cyberdeck" &&
    actor?.items &&
    ["program", "itemUpgrade"].includes(type)
  ) {
    for (const parent of actor.items) {
      if (!parent.system?.installedItems?.list?.length || parent.id === this.id)
        continue;
      const profile = linkNumber(parent);
      if (
        ((type === "program" && profile === 69) ||
          (type === "itemUpgrade" && profile === 91)) &&
        attached(actor, parent) &&
        feature(profile)
      ) {
        for (const childId of parent.system.installedItems.list) {
          const child = actor.items.get(childId);
          if (child?.type === type && !installedItems.includes(child))
            installedItems.push(child);
        }
      }
    }
  }
  return installedItems;
}

export function getInstallableItems(type = false) {
  const actor = resolveContainerActor(this);
  const allowedTypes = type ? [type] : this.system.installedItems.allowedTypes;

  const sourceCollection = actor ? actor.items : game.items;
  return sourceCollection.filter((i) => {
    if (!allowedTypes.includes(i.type)) return false;
    if (i.type === "itemUpgrade" && this.type !== i.system.type) return false;
    return true;
  });
}

export function recursiveGetAllInstalledItems() {
  const installedItems = [];
  const containerTypes = SystemUtils.getDocTypesFromMixin("container");
  const actor = resolveContainerActor(this);

  if (!this.system.hasInstalled) return installedItems;

  const visited = new Set(this.documentName === "Item" ? [this.id] : []);
  const queue = [...this.system.installedItems.list];

  while (queue.length > 0) {
    const id = queue.shift();
    if (!id || visited.has(id)) continue;
    visited.add(id);

    const item = lookupContainerItem(actor, id);
    if (!item) continue;

    installedItems.push(item);
    if (
      containerTypes.includes(item.type) &&
      item.system?.installedItems?.list?.length > 0
    ) {
      for (const childId of item.system.installedItems.list) {
        if (!visited.has(childId)) queue.push(childId);
      }
    }
  }
  return installedItems;
}

export function canInstallItems(itemList) {
  if (!Array.isArray(itemList)) {
    LOGGER.debug(
      `CPRActor.canInstallItems argument is not an array: ${itemList}`,
    );
    return false;
  }

  const opts = settings();
  if (
    this.documentName === "Item" &&
    (opts.underbarrel ||
      opts.tuning ||
      opts.capacity ||
      opts.locked ||
      opts.weaponMods ||
      opts.armor ||
      opts.shields ||
      opts.chrome ||
      opts.vehicle)
  ) {
    const error = conflicts(this, this.getInstalledItems(), itemList, opts);
    if (error) {
      SystemUtils.DisplayMessage("warn", text("error." + error));
      return false;
    }
  }
  let result = this.system.installedItems.allowed;
  const alreadyInstalledIds = new Set(this.system.installedItems.list ?? []);
  let totalInstallationSize = 0;
  let incomingSlotBonus = 0;
  let incomingSlotOverride = -100000;

  for (const item of itemList) {
    if (!item) {
      result = false;
      continue;
    }

    if (alreadyInstalledIds.has(item.id)) continue;

    if (wouldCreateInstallCycle(this, item)) {
      SystemUtils.DisplayMessage(
        "error",
        SystemUtils.Format("CPR.messages.installInvalidType", {
          target: this.name,
          item: item.name,
        }),
      );
      result = false;
      continue;
    }

    const upgradeTargetMismatch =
      item.type === "itemUpgrade" &&
      this.documentName === "Item" &&
      this.type !== item.system.type;

    if (
      !upgradeTargetMismatch &&
      this.system.installedItems.allowedTypes.includes(item.type) &&
      SystemUtils.getMixins(item.type).includes("installable")
    ) {
      totalInstallationSize += powerSize(item);
      if (item.type === "itemUpgrade") {
        const slotMod = item.system.modifiers?.slots;
        if (typeof slotMod?.value === "number" && slotMod.value !== 0) {
          if (slotMod.type === "override") {
            incomingSlotOverride = Math.max(
              incomingSlotOverride,
              slotMod.value,
            );
          } else {
            incomingSlotBonus += slotMod.value;
          }
        }
      }
    } else {
      SystemUtils.DisplayMessage(
        "error",
        SystemUtils.Format("CPR.messages.installInvalidType", {
          target: this.name,
          item: item.name,
        }),
      );
      result = false;
    }
  }

  if (this.documentName === "Item") {
    let availableSlots = this.availableInstallSlots();
    if (incomingSlotOverride !== -100000) {
      const baseSlots = this.system.installedItems.slots ?? 0;
      const used = effectiveUsed(this);
      availableSlots = Math.max(availableSlots, incomingSlotOverride - used);
      if (incomingSlotOverride > baseSlots) {
        availableSlots = incomingSlotOverride - used;
      }
    } else if (incomingSlotBonus !== 0) {
      availableSlots += incomingSlotBonus;
    }
    if (totalInstallationSize > availableSlots) {
      SystemUtils.DisplayMessage(
        "error",
        SystemUtils.Format("CPR.messages.installInsufficientSlots", {
          item: this.name,
        }),
      );
      result = false;
    }
  }

  return result;
}
