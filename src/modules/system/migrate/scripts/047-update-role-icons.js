import BaseMigrationScript from "../base-migration-script.js";

const ROLE_ICON_MAP = Object.freeze({
  Exec: "systems/cyberpunk-red-core/icons/compendium/roles/exec.svg",
  Fixer: "systems/cyberpunk-red-core/icons/compendium/roles/fixer.svg",
  Lawman: "systems/cyberpunk-red-core/icons/compendium/roles/lawman.svg",
  Media: "systems/cyberpunk-red-core/icons/compendium/roles/media.svg",
  Medtech: "systems/cyberpunk-red-core/icons/compendium/roles/medtech.svg",
  Netrunner: "systems/cyberpunk-red-core/icons/compendium/roles/netrunner.svg",
  Nomad: "systems/cyberpunk-red-core/icons/compendium/roles/nomad.svg",
  Rockerboy: "systems/cyberpunk-red-core/icons/compendium/roles/rockerboy.svg",
  Solo: "systems/cyberpunk-red-core/icons/compendium/roles/solo.svg",
  Tech: "systems/cyberpunk-red-core/icons/compendium/roles/tech.svg",
});

/**
 * Applies new unique role icons to existing role items.
 */
export default class UpdateRoleIcons extends BaseMigrationScript {
  static version = 47;

  static name = "Update icons to match Role";

  static documentFilters = {
    Item: { types: ["role"], mixins: [] },
  };

  async updateItem(doc) {
    const oldImage =
      "systems/cyberpunk-red-core/icons/compendium/default/Default_Role.svg";
    if (doc.type === "role" && doc.img === oldImage) {
      const roleName = doc.flags?.babele?.originalName ?? doc.name;
      if (ROLE_ICON_MAP[roleName]) {
        doc.img = ROLE_ICON_MAP[roleName];
      }
    }
  }
}
