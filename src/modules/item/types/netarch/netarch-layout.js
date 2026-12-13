import SystemUtils from "../../../utils/cpr-systemUtils.js";
import { parseFloorDv, resolveFloorTileType } from "./netarch-config.js";

/**
 * Pure grid/connector tile geometry builder for NET Architecture scenes.
 */

function branchIndexOf(branch) {
  if (typeof branch !== "string" || branch.length === 0) return 0;
  return Math.max(0, branch.toLowerCase().charCodeAt(0) - 97);
}

/**
 * Compute tile documents (floors + horizontal/vertical branch arrows) for a
 * NET Architecture floor list.
 *
 * @param {Array<object>} floorData
 * @param {object} opts
 * @returns {Array<object>}
 */
export function buildNetarchTileLayout(floorData, opts) {
  const basePath = String(opts.filePath ?? "").replace(/\/+$/, "");
  const gridSize = Math.max(10, Number(opts.gridSize) || 110);
  const connectorWidth = Math.max(0.1, Number(opts.connectorWidth) || 1);
  const connectorHeight = Math.max(0.1, Number(opts.connectorHeight) || 1);
  const levelWidth = Math.max(0.5, Number(opts.levelWidth) || 3);
  const levelHeight = Math.max(0.5, Number(opts.levelHeight) || 3);
  const cornerOffsetX = Number(opts.cornerOffsetX) || 0;
  const cornerOffsetY = Number(opts.cornerOffsetY) || 0;

  const tileTemplates = {
    arrow: {
      texture: { src: `${basePath}/Arrow.${opts.fileExtension}` },
      width: gridSize * connectorWidth,
      height: gridSize * connectorHeight,
      scale: 1,
      x: 0,
      y: 0,
      rotation: 0,
    },
    level: {
      texture: { src: `${basePath}/Root.${opts.fileExtension}` },
      width: gridSize * levelWidth,
      height: gridSize * levelHeight,
      scale: 1,
      x: 0,
      y: 0,
      rotation: 0,
    },
  };

  const newTiles = [];
  const levelList = [];

  for (const floor of floorData) {
    const level = Number(floor.floor);
    const { branch } = floor;
    const dv = parseFloorDv(floor.dv);
    const content = resolveFloorTileType(floor);
    if (!Number.isFinite(level)) {
      SystemUtils.DisplayMessage(
        "error",
        SystemUtils.Localize(
          "CPR.netArchitecture.generation.floorFormattingError",
        ),
      );
      continue;
    }
    levelList.push([level, branch]);

    const branchOffset = branchIndexOf(branch);
    const newLevel = foundry.utils.duplicate(tileTemplates.level);
    newLevel.x =
      gridSize * (cornerOffsetX + (levelWidth + connectorWidth) * (level - 1));
    newLevel.y =
      gridSize *
      (cornerOffsetY + (levelHeight + connectorHeight) * branchOffset);

    if (content) {
      if (
        (content === "Password" ||
          content === "File" ||
          content === "ControlNode") &&
        [6, 8, 10, 12].includes(dv)
      ) {
        newLevel.texture.src = `${basePath}/${content}DV${dv}.${opts.fileExtension}`;
      } else {
        newLevel.texture.src = `${basePath}/${content}.${opts.fileExtension}`;
      }
    }
    newTiles.push(newLevel);

    const newArrow = foundry.utils.duplicate(tileTemplates.arrow);
    newArrow.x =
      gridSize *
      (cornerOffsetX -
        connectorWidth +
        (levelWidth + connectorWidth) * (level - 1));
    newArrow.y =
      gridSize *
      (cornerOffsetY +
        (levelHeight - connectorHeight) / 2 +
        (levelHeight + connectorHeight) * branchOffset);
    newTiles.push(newArrow);
  }

  // Numeric floor sort so Floor 10 sorts after Floor 9, not before Floor 2.
  levelList.sort(
    (a, b) =>
      a[0] - b[0] || String(a[1] ?? "").localeCompare(String(b[1] ?? "")),
  );

  const branchCounter = new Set(["a"]);
  for (const level of levelList) {
    const branch = String(level[1] ?? "").toLowerCase();
    if (!branch || branchCounter.has(branch)) continue;
    branchCounter.add(branch);

    const branchOffset = branchIndexOf(branch);
    const newArrow = foundry.utils.duplicate(tileTemplates.arrow);
    let deltaHeight = connectorHeight + (levelHeight - connectorHeight) / 2;
    let deltaWidth = (levelWidth + connectorHeight) / 2;

    newArrow.rotation = 90;
    while (deltaHeight >= connectorWidth) {
      newArrow.x =
        gridSize *
        (cornerOffsetX +
          (levelWidth + connectorWidth) * (level[0] - 2) +
          (levelWidth - connectorWidth) / 2);
      newArrow.y =
        gridSize *
        (cornerOffsetY +
          (levelHeight - connectorHeight) / 2 +
          (levelHeight + connectorHeight) * branchOffset -
          deltaHeight +
          (connectorWidth - connectorHeight) / 2);
      if (deltaHeight < 2 * connectorWidth) {
        newArrow.x -=
          (newArrow.width / 2) * (deltaHeight / connectorWidth - 1);
        newArrow.y +=
          (newArrow.width / 2) * (deltaHeight / connectorWidth - 1);
        newArrow.width *= deltaHeight / connectorWidth;
        deltaHeight = 0;
      }
      newTiles.push(foundry.utils.duplicate(newArrow));
      deltaHeight -= connectorWidth;
    }

    newArrow.rotation = 0;
    newArrow.width = tileTemplates.arrow.width;
    while (deltaWidth >= connectorWidth) {
      newArrow.x =
        gridSize *
        (cornerOffsetX +
          (levelWidth + connectorWidth) * (level[0] - 2) +
          (levelWidth - connectorHeight) / 2 +
          deltaWidth -
          connectorWidth);
      newArrow.y =
        gridSize *
        (cornerOffsetY +
          (levelHeight - connectorHeight) / 2 +
          (levelHeight + connectorHeight) * branchOffset);
      if (deltaWidth < 2 * connectorWidth) {
        newArrow.x -= newArrow.width * (deltaWidth / connectorWidth - 1);
        newArrow.width *= deltaWidth / connectorWidth;
        deltaWidth = 0;
      }
      newTiles.push(foundry.utils.duplicate(newArrow));
      deltaWidth -= connectorWidth;
    }
  }

  return newTiles;
}
