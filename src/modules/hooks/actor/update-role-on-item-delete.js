import SystemUtils from "../../utils/cpr-systemUtils.js";

const UpdateRoleOnItemDelete = () => {
  /**
   * When an actor's active role is deleted, promote another remaining role or
   * clear activeRole/activeNetRole cleanly.
   */
  Hooks.on("deleteItem", (doc, _options, userId) => {
    if (userId && game.user?.id && userId !== game.user.id) return;
    const actor = doc.parent;
    if (!actor || doc.type !== "role" || !actor.system?.roleInfo) return;
    if (actor.system.roleInfo.activeRole !== doc.name) return;

    const actorRoles = [...actor.itemTypes.role]
      .filter((r) => r.id !== doc.id)
      .sort((a, b) => a.name.localeCompare(b.name, game.i18n?.lang));

    if (actorRoles.length >= 1) {
      const sameNameRole = actorRoles.find(
        (r) => r.name === actor.system.roleInfo.activeRole,
      );
      const newRole = sameNameRole ?? actorRoles[0];
      if (!sameNameRole) {
        const warning = `${SystemUtils.Localize(
          "CPR.messages.warnDeleteActiveRole",
        )} ${newRole.name}`;
        SystemUtils.DisplayMessage("warn", warning);
      }
      actor.update({
        "system.roleInfo.activeRole": newRole.name,
        "system.roleInfo.activeNetRole": newRole.id,
      });
    } else {
      actor.update({
        "system.roleInfo.activeRole": "",
        "system.roleInfo.activeNetRole": "",
      });
      SystemUtils.DisplayMessage(
        "warn",
        "CPR.characterSheet.bottomPane.role.noRolesWarning",
      );
    }
  });
};

export default UpdateRoleOnItemDelete;
