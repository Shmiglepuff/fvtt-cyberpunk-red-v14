import BaseMigrationScript from "../base-migration-script.js";

/**
 * For cyberware items with an incorrectly set 'programs' in `allowedTypes`,
 * remove 'programs' and add 'program'.
 */
export default class ReplaceProgramsWithProgram extends BaseMigrationScript {
  static version = 36;

  static name = "Cyberware: change `allowedTypes` 'programs' to 'program'";

  static documentFilters = {
    Item: { types: [], mixins: ["container"] },
    Actor: { types: [], mixins: ["container"] },
  };

  static _normalizeAllowedTypes(doc) {
    const types = doc.system?.installedItems?.allowedTypes;
    if (Array.isArray(types) && types.includes("programs")) {
      doc.system.installedItems.allowedTypes = Array.from(
        new Set(["program", ...types.filter((t) => t !== "programs")]),
      );
    }
  }

  async updateActor(doc) {
    ReplaceProgramsWithProgram._normalizeAllowedTypes(doc);
  }

  async updateItem(doc) {
    ReplaceProgramsWithProgram._normalizeAllowedTypes(doc);
  }
}
