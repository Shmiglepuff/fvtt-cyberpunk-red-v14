/**
 * Static NET Architecture tile dictionaries and default scene layout options.
 */

export const DEFAULT_NETARCH_OPTIONS = Object.freeze({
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

export const FLOOR_TILE_DICT = Object.freeze({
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
});

export function parseFloorDv(dv) {
  return /^[0-9]+$/.test(String(dv ?? "")) ? Number(dv) : null;
}

export function resolveFloorTileType(floor) {
  if (
    floor?.content === "CPR.global.programClass.blackice" &&
    floor.blackice !== "--"
  ) {
    return FLOOR_TILE_DICT[floor.blackice] ?? null;
  }
  return FLOOR_TILE_DICT[floor?.content] ?? null;
}
