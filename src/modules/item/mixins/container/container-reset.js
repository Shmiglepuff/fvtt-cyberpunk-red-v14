import SystemUtils from "../../../utils/cpr-systemUtils.js";
import { resolveContainerActor } from "./container-utils.js";

/**
 * Full container installed-item reset helper (unloading ammo, derezzing Black
 * ICE tokens, clearing install lists/slots while preserving core cyberware).
 */

export async function resetInstalled(all = false) {
  const actor = resolveContainerActor(this);
  const installedItems =
    this.documentName === "Actor" && all
      ? this.items
      : this.recursiveGetAllInstalledItems();
  const containerTypes = SystemUtils.getDocTypesFromMixin("container");
  const installableTypes = SystemUtils.getDocTypesFromMixin("installable");
  const loadableTypes = SystemUtils.getDocTypesFromMixin("loadable");
  const relevantItems = installedItems.filter(
    (i) =>
      containerTypes.includes(i.type) || installableTypes.includes(i.type),
  );

  // Unload loadable items and derez any spawned Black ICE tokens before clearing lists.
  if (
    this.documentName === "Item" &&
    loadableTypes.includes(this.type) &&
    this.system.hasAmmoLoaded
  ) {
    await this.unload();
  }
  for (const item of relevantItems) {
    if (loadableTypes.includes(item.type) && item.system.hasAmmoLoaded) {
      await item.unload();
    }
    if (
      item.type === "cyberdeck" &&
      typeof item.uninstallPrograms === "function"
    ) {
      const rezzed = item.system.rezzedPrograms ?? [];
      if (rezzed.length > 0) {
        await item.uninstallPrograms(rezzed);
      }
    }
  }
  if (
    this.documentName === "Item" &&
    this.type === "cyberdeck" &&
    typeof this.uninstallPrograms === "function"
  ) {
    const rezzed = this.system.rezzedPrograms ?? [];
    if (rezzed.length > 0) {
      await this.uninstallPrograms(rezzed);
    }
  }

  const keepInstalledList = [];
  const updateList = [];
  const sys = game.system.id;

  for (const item of relevantItems) {
    const updateData = { _id: item.id };

    if (item.system.installedItems?.list) {
      updateData["system.installedItems.list"] = [];
    }
    if (item.system.installedItems?.slots !== undefined) {
      updateData["system.installedItems.usedSlots"] = 0;
    }
    if (item.type === "program") {
      updateData["system.isRezzed"] = false;
      updateData[`flags.${sys}.-=biTokenId`] = null;
      updateData[`flags.${sys}.-=sceneId`] = null;
    }
    if (item.system.core) {
      keepInstalledList.push(item.id);
    }
    updateList.push(updateData);
  }

  const resetPayload = { "system.installedItems.list": keepInstalledList };
  if (this.documentName === "Item") {
    resetPayload["system.installedItems.usedSlots"] = 0;
  }
  await this.update(resetPayload);
  if (updateList.length === 0) return [];
  if (actor) {
    return actor.updateEmbeddedDocuments("Item", updateList);
  }
  return Item.updateDocuments(updateList);
}
