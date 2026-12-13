/**
 * Barrel re-exporting embedded-item creation, deletion, stacking, and mook
 * auto-equip pipelines shared by CPRActor and CPRContainerActor.
 */
export { automaticallyStackItems, canStackOnto } from "./actor-stacking.js";
export { createEmbeddedItemsPipeline } from "./actor-embedded-create.js";
export {
  deleteEmbeddedItemsPipeline,
  handleMookDraggedItem,
} from "./actor-embedded-delete.js";
