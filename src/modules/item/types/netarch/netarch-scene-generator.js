import LOGGER from "../../../utils/cpr-logger.js";
import SystemUtils from "../../../utils/cpr-systemUtils.js";
import { cprFormPrompt } from "../../../dialog/cpr-dialog.js";
import { DEFAULT_NETARCH_OPTIONS } from "./netarch-config.js";
import { buildNetarchTileLayout } from "./netarch-layout.js";

/**
 * Scene creation/cleanup, tile writing, and customization dialog for
 * CPRNetArchItem (keeps Scene references strictly local so Items never retain
 * leaked Scene references in memory).
 */

async function duplicateTemplateScene(newName, isAnimated) {
  const sceneName = isAnimated
    ? "Netarch Template - Animated"
    : "Netarch Template";
  const scene = await SystemUtils.GetCompendiumDoc(
    `${game.system.id}.other_scenes`,
    sceneName,
  );
  if (!scene) {
    LOGGER.error(
      `CPRNetArchItem._duplicateScene: Unable to load template scene "${sceneName}".`,
    );
    return null;
  }

  const sceneData =
    typeof game.scenes?.fromCompendium === "function"
      ? game.scenes.fromCompendium(scene)
      : scene.toObject();
  delete sceneData._id;
  sceneData.name = newName;
  sceneData.active = false;
  const created = await Scene.createDocuments([sceneData]);
  return created[0] ?? game.scenes.find((f) => f.name === newName) ?? null;
}

async function clearSceneTiles(scene) {
  if (!scene) return;
  const tileIds = scene.tiles.map((t) => t.id);
  if (tileIds.length > 0) {
    await scene.deleteEmbeddedDocuments("Tile", tileIds);
  }
}

export async function generateNetarchScene(
  item,
  overrideOptions = item.options,
  isAnimated = item.animated,
) {
  const opts = {
    ...item.options,
    ...overrideOptions,
  };

  const floorData = foundry.utils.duplicate(item.system.floors);
  if (floorData.length === 0) {
    SystemUtils.DisplayMessage(
      "error",
      SystemUtils.Localize("CPR.netArchitecture.generation.noFloorError"),
    );
    return;
  }

  let scene;
  if (!opts.sceneName) {
    const targetName = isAnimated ? `${item.name} (animated)` : item.name;
    const existing = game.scenes.find((f) => f.name === targetName);
    if (!existing) {
      scene = await duplicateTemplateScene(targetName, isAnimated);
    } else {
      scene = existing;
      await clearSceneTiles(scene);
    }
  } else {
    scene = game.scenes.find((f) => f.name === opts.sceneName) ?? null;
    if (!scene) {
      SystemUtils.DisplayMessage(
        "error",
        SystemUtils.Localize("CPR.netArchitecture.generation.noSceneError"),
      );
      return;
    }
    await clearSceneTiles(scene);
  }

  if (!scene) return;

  const newTiles = buildNetarchTileLayout(floorData, opts);
  if (newTiles.length > 0) {
    await scene.createEmbeddedDocuments("Tile", newTiles);
  }
  await scene.view();
  SystemUtils.DisplayMessage(
    "notify",
    SystemUtils.Localize("CPR.netArchitecture.generation.done"),
  );
}

export async function promptCustomizeNetarchScene(item) {
  let formData = {
    animated: false,
    customTiles: false,
    filePath: `systems/${game.system.id}/tiles/netarch/WebP/`,
    fileExtension: "webp",
    sceneName: "",
    gridSize: 110,
    connectorWidth: 1,
    connectorHeight: 1,
    levelWidth: 3,
    levelHeight: 3,
    cornerOffsetX: 2,
    cornerOffsetY: 2,
    returnType: "string",
  };

  formData = await cprFormPrompt({
    data: formData,
    title: SystemUtils.Localize("CPR.dialog.netArchitectureGeneration.title"),
    template: `systems/${game.system.id}/templates/dialog/cpr-netarch-scene-generation-prompt.hbs`,
  });
  if (!formData) return;

  const genOptions = {
    ...DEFAULT_NETARCH_OPTIONS,
    filePath: `systems/${game.system.id}/tiles/netarch/WebP`,
  };
  let isAnimated = false;

  if (formData.customTiles) {
    genOptions.filePath = formData.filePath;
    genOptions.fileExtension = formData.fileExtension;
    genOptions.gridSize = Number(formData.gridSize);
    genOptions.connectorWidth = Number(formData.connectorWidth);
    genOptions.connectorHeight = Number(formData.connectorHeight);
    genOptions.levelWidth = Number(formData.levelWidth);
    genOptions.levelHeight = Number(formData.levelHeight);
    genOptions.cornerOffsetX = Number(formData.cornerOffsetX);
    genOptions.cornerOffsetY = Number(formData.cornerOffsetY);
    if (formData.sceneName !== "") {
      genOptions.sceneName = formData.sceneName;
    }
  } else if (formData.animated) {
    genOptions.filePath = `systems/${game.system.id}/tiles/netarch/WebM`;
    genOptions.fileExtension = "webm";
    isAnimated = true;
  }

  await generateNetarchScene(item, genOptions, isAnimated);
}
