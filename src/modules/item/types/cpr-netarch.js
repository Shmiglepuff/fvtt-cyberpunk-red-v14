import CPRItem from "../cpr-item.js";
import {
  DEFAULT_NETARCH_OPTIONS,
  FLOOR_TILE_DICT,
  parseFloorDv,
  resolveFloorTileType,
} from "./netarch/netarch-config.js";
import {
  generateNetarchScene,
  promptCustomizeNetarchScene,
} from "./netarch/netarch-scene-generator.js";

/**
 * NET Architecture Item facade delegating static config, grid geometry, and
 * scene generation to modular blocks under `src/modules/item/types/netarch/`.
 *
 * @extends {CPRItem}
 */
export default class CPRNetArchItem extends CPRItem {
  static FLOOR_DICT = FLOOR_TILE_DICT;

  constructor(itemData, context) {
    super(itemData, context);
    this.options = {
      ...DEFAULT_NETARCH_OPTIONS,
      filePath: `systems/${game.system.id}/tiles/netarch/WebP`,
    };
    this.animated = false;
  }

  async _generateNetarchScene(
    overrideOptions = this.options,
    isAnimated = this.animated,
  ) {
    return generateNetarchScene(this, overrideOptions, isAnimated);
  }

  async _customize() {
    return promptCustomizeNetarchScene(this);
  }

  static _checkDV(dv) {
    return parseFloorDv(dv);
  }

  // eslint-disable-next-line class-methods-use-this
  _checkFloorType(floor) {
    return resolveFloorTileType(floor);
  }
}
