import CPRItem from "../cpr-item.js";
import LOGGER from "../../utils/cpr-logger.js";
import SystemUtils from "../../utils/cpr-systemUtils.js";
import { cprFormPrompt } from "../../dialog/cpr-dialog.js";

const DEFAULT_NETARCH_OPTIONS = Object.freeze({
  fileExtension: "webp",
  sceneName: null,
  gridSize: 110,
  connectorWidth: 1,
  connectorHeight: 1,
  levelWidth: 3,
  levelHeight: 3,
  cornerOffsetX: 2,
  cornerOffsetY: 2,
});

/**
 * Extend the base CPRItem object with things specific to NET Architectures.
 * @extends {CPRItem}
 */
export default class CPRNetArchItem extends CPRItem {
  constructor(itemData, context) {
    super(itemData, context);
    this.options = {
      ...DEFAULT_NETARCH_OPTIONS,
      filePath: `systems/${game.system.id}/tiles/netarch/WebP`,
    };
    this.animated = false;
    this.scene = null;
    this.tileData = null;
    this.floorDict = {
      "CPR.netArchitecture.floor.options.password": "Password",
      "CPR.netArchitecture.floor.options.file": "File",
      "CPR.netArchitecture.floor.options.controlnode": "ControlNode",
      "CPR.global.programClass.blackice": "BlackIce",
      "CPR.netArchitecture.floor.options.blackIce.asp": "Asp",
      "CPR.netArchitecture.floor.options.blackIce.giant": "Giant",
      "CPR.netArchitecture.floor.options.blackIce.hellhound": "Hellhound",
      "CPR.netArchitecture.floor.options.blackIce.kraken": "Kraken",
      "CPR.netArchitecture.floor.options.blackIce.liche": "Liche",
      "CPR.netArchitecture.floor.options.blackIce.raven": "Raven",
      "CPR.netArchitecture.floor.options.blackIce.scorpion": "Scorpion",
      "CPR.netArchitecture.floor.options.blackIce.skunk": "Skunk",
      "CPR.netArchitecture.floor.options.blackIce.wisp": "Wisp",
      "CPR.netArchitecture.floor.options.blackIce.dragon": "Dragon",
      "CPR.netArchitecture.floor.options.blackIce.killer": "Killer",
      "CPR.netArchitecture.floor.options.blackIce.sabertooth": "Sabertooth",
      "CPR.netArchitecture.floor.options.demon.demon": "Demon",
      "CPR.netArchitecture.floor.options.demon.balron": "Balron",
      "CPR.netArchitecture.floor.options.demon.efreet": "Efreet",
      "CPR.netArchitecture.floor.options.demon.imp": "Imp",
      "CPR.netArchitecture.floor.options.root": "Root",
    };
  }

  /**
   * Generate a Netarch scene with floor tiles using either the provided
   * generation config or this item's default options.
   *
   * @param {object} [overrideOptions]
   * @param {boolean} [isAnimated=this.animated]
   */
  async _generateNetarchScene(
    overrideOptions = this.options,
    isAnimated = this.animated,
  ) {
    const opts = {
      ...this.options,
      ...overrideOptions,
    };
    const basePath = String(opts.filePath ?? "").replace(/\/+$/, "");
    const gridSize = Math.max(10, Number(opts.gridSize) || 110);
    const connectorWidth = Math.max(0.1, Number(opts.connectorWidth) || 1);
    const connectorHeight = Math.max(0.1, Number(opts.connectorHeight) || 1);
    const levelWidth = Math.max(0.5, Number(opts.levelWidth) || 3);
    const levelHeight = Math.max(0.5, Number(opts.levelHeight) || 3);
    const cornerOffsetX = Number(opts.cornerOffsetX) || 0;
    const cornerOffsetY = Number(opts.cornerOffsetY) || 0;

    this.tileData = {
      arrow: {
        texture: {
          src: `${basePath}/Arrow.${opts.fileExtension}`,
        },
        width: gridSize * connectorWidth,
        height: gridSize * connectorHeight,
        scale: 1,
        x: 0,
        y: 0,
        rotation: 0,
      },
      level: {
        texture: {
          src: `${basePath}/Root.${opts.fileExtension}`,
        },
        width: gridSize * levelWidth,
        height: gridSize * levelHeight,
        scale: 1,
        x: 0,
        y: 0,
        rotation: 0,
      },
    };

    const floorData = foundry.utils.duplicate(this.system.floors);
    if (floorData.length === 0) {
      SystemUtils.DisplayMessage(
        "error",
        SystemUtils.Localize("CPR.netArchitecture.generation.noFloorError"),
      );
      return;
    }

    if (!opts.sceneName) {
      const targetName = isAnimated ? `${this.name} (animated)` : this.name;
      const existing = game.scenes.find((f) => f.name === targetName);
      if (!existing) {
        await this._duplicateScene(targetName, isAnimated);
      } else {
        this.scene = existing;
        await this._removeAllTiles();
      }
    } else {
      this.scene = game.scenes.find((f) => f.name === opts.sceneName) ?? null;
      if (!this.scene) {
        SystemUtils.DisplayMessage(
          "error",
          SystemUtils.Localize("CPR.netArchitecture.generation.noSceneError"),
        );
        return;
      }
      await this._removeAllTiles();
    }

    if (!this.scene) return;

    const newTiles = [];
    const levelList = [];
    for (const floor of floorData) {
      const level = Number(floor.floor);
      const { branch } = floor;
      const dv = CPRNetArchItem._checkDV(floor.dv);
      const content = this._checkFloorType(floor);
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

      const branchOffset =
        typeof branch === "string" && branch.length > 0
          ? branch.charCodeAt(0) - 97
          : 0;

      const newLevel = foundry.utils.duplicate(this.tileData.level);
      newLevel.x =
        gridSize *
        (cornerOffsetX + (levelWidth + connectorWidth) * (level - 1));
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

      const newArrow = foundry.utils.duplicate(this.tileData.arrow);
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
      const branch = level[1];
      if (!branch || branchCounter.has(branch)) continue;
      branchCounter.add(branch);

      const branchOffset = branch.charCodeAt(0) - 97;
      const newArrow = foundry.utils.duplicate(this.tileData.arrow);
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
      newArrow.width = this.tileData.arrow.width;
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

    await this._addTilesToScene(newTiles);
    await this.scene.view();
    SystemUtils.DisplayMessage(
      "notify",
      SystemUtils.Localize("CPR.netArchitecture.generation.done"),
    );
  }

  /**
   * Duplicate a template scene from the system compendium with a new name.
   *
   * @param {String} newName
   * @param {boolean} [isAnimated=this.animated]
   */
  async _duplicateScene(newName, isAnimated = this.animated) {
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
      this.scene = null;
      return;
    }

    const sceneData =
      typeof game.scenes?.fromCompendium === "function"
        ? game.scenes.fromCompendium(scene)
        : scene.toObject();
    delete sceneData._id;
    sceneData.name = newName;
    sceneData.active = false;
    const created = await Scene.createDocuments([sceneData]);
    this.scene = created[0] ?? game.scenes.find((f) => f.name === newName);
  }

  async _addTilesToScene(tileData) {
    if (!this.scene) {
      LOGGER.log("Error no scene defined!");
      return;
    }
    if (tileData.length === 0) return;
    await this.scene.createEmbeddedDocuments("Tile", tileData);
  }

  async _removeAllTiles() {
    if (!this.scene) return;
    const tileIds = this.scene.tiles.map((t) => t.id);
    if (tileIds.length === 0) return;
    await this.scene.deleteEmbeddedDocuments("Tile", tileIds);
  }

  static _checkDV(dv) {
    const reg = /^[0-9]+$/;
    if (reg.test(dv)) {
      return Number(dv);
    }
    return null;
  }

  _checkFloorType(floor) {
    if (
      floor.content === "CPR.global.programClass.blackice" &&
      floor.blackice !== "--"
    ) {
      return this.floorDict[floor.blackice] ?? null;
    }
    return this.floorDict[floor.content] ?? null;
  }

  /**
   * Prompt for custom generation parameters without permanently mutating this
   * item's default options.
   */
  async _customize() {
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

    await this._generateNetarchScene(genOptions, isAnimated);
  }
}
