import BaseMigrationScript from "../base-migration-script.js";
import { IMG_MAP } from "./data/ammo-icons-map.js";

export { IMG_MAP };

export default class AmmoIconConversion extends BaseMigrationScript {
  static version = 40;

  static name = "Item: Convert Ammo Icons from '.png' to '.svg'";

  static documentFilters = {
    Item: { types: [], mixins: [] },
  };

  async updateItem(doc) {
    const { img } = doc;
    if (IMG_MAP[img]) {
      doc.img = IMG_MAP[img];
    }
  }
}
