import LOGGER from "../../utils/cpr-logger.js";
import SystemUtils from "../../utils/cpr-systemUtils.js";

const UpdateRoleOnItemDelete = () => {
  /**
   * When an actor's active role or active netrunning role is deleted, promote
   * another remaining role or clear the affected reference independently.
   */
  Hooks.on("deleteItem", (doc, _options, userId) => {
    if (userId && game.user?.id && userId !== game.user.id) return;
    const actor = doc.parent;
    if (!actor || doc.type !== "role" || !actor.system?.roleInfo) return;

    const { activeRole, activeNetRole } = actor.system.roleInfo;
    const deletedActiveRole = activeRole === doc.name;
    const deletedActiveNetRole = activeNetRole === doc.id;
    if (!deletedActiveRole && !deletedActiveNetRole) return;

    const actorRoles = [...actor.itemTypes.role]
      .filter((r) => r.id !== doc.id)
      .sort((a, b) => a.name.localeCompare(b.name, game.i18n?.lang));

    const updateData = {};

    if (actorRoles.length >= 1) {
      const sameNameRole = actorRoles.find((r) => r.name === activeRole);
      const fallbackRole = sameNameRole ?? actorRoles[0];

      if (deletedActiveRole) {
        if (!sameNameRole) {
          const warning = `${SystemUtils.Localize(
            "CPR.messages.warnDeleteActiveRole",
          )} ${fallbackRole.name}`;
          SystemUtils.DisplayMessage("warn", warning);
        }
        updateData["system.roleInfo.activeRole"] = fallbackRole.name;
      }

      if (deletedActiveNetRole) {
        updateData["system.roleInfo.activeNetRole"] = fallbackRole.id;
      }
    } else {
      if (deletedActiveRole) {
        updateData["system.roleInfo.activeRole"] = "";
      }
      if (deletedActiveNetRole) {
        updateData["system.roleInfo.activeNetRole"] = "";
      }
      SystemUtils.DisplayMessage(
        "warn",
        "CPR.characterSheet.bottomPane.role.noRolesWarning",
      );
    }

    if (Object.keys(updateData).length > 0) {
      Promise.resolve(actor.update(updateData)).catch((err) =>
        LOGGER.error(err),
      );
    }
  });
};

export default UpdateRoleOnItemDelete;
