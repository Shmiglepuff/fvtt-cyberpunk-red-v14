import { ContainerUtils } from "./container/container-utils.js";
import {
  availableInstallSlots,
  canInstallItems,
  getInstallableItems,
  getInstalledItems,
  recursiveGetAllInstalledItems,
} from "./container/container-queries.js";
import {
  convertInstalledIdsToObjects,
  createInstalledItemsOnActor,
  createInstalledObjectData,
  flattenInstallTree,
  importInstalledToWorld,
  installItems,
  installWorldItems,
  resetInstalled,
  uninstallItems,
} from "./container/container-operations.js";

export { ContainerUtils };

/**
 * Container mixin facade. All methods live in modular blocks under
 * `src/modules/item/mixins/container/`.
 */
const Container = function Container() {
  this.availableInstallSlots = availableInstallSlots;
  this.getInstalledItems = getInstalledItems;
  this.getInstallableItems = getInstallableItems;
  this.recursiveGetAllInstalledItems = recursiveGetAllInstalledItems;
  this.canInstallItems = canInstallItems;
  this.installItems = installItems;
  this.installWorldItems = installWorldItems;
  this.uninstallItems = uninstallItems;
  this.resetInstalled = resetInstalled;
  this.createInstalledItemsOnActor = createInstalledItemsOnActor;
  this.importInstalledToWorld = importInstalledToWorld;
  this.convertInstalledIdsToObjects = convertInstalledIdsToObjects;
  this.createInstalledObjectData = createInstalledObjectData;
  this.flattenInstallTree = flattenInstallTree;
};

export default Container;
