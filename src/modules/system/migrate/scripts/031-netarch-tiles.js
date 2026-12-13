import BaseMigrationScript from "../base-migration-script.js";

export default class NetarchTilesMigration extends BaseMigrationScript {
  static version = 31;

  static name = "Misc: Netarch Tiles";

  async migrateMisc() {
    const scenes = game.scenes.contents;

    for (const scene of scenes) {
      const updates = [];
      for (const tile of scene.tiles.contents) {
        const { src } = tile.texture ?? {};
        if (src?.includes(`systems/${game.system.id}/tiles/netarch`)) {
          const newSrc = src.replace(/PNG/, "WebP").replace(/\.png$/i, ".webp");
          if (newSrc !== src) {
            updates.push({ _id: tile.id, "texture.src": newSrc });
          }
        }
      }
      if (updates.length > 0) {
        await scene.updateEmbeddedDocuments("Tile", updates, { noHook: true });
      }
    }
  }
}
