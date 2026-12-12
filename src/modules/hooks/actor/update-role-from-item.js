const UpdateRoleFromItem = () => {
  /**
   * Sets the Actor role field when a Role Item is added to a character/mook sheet.
   */
  Hooks.on("createItem", async (doc, _options, userId) => {
    if (userId && game.user?.id && userId !== game.user.id) return;
    const actor = doc.parent;
    if (!actor || doc.type !== "role" || !actor.system?.roleInfo) return;

    const updates = {};
    if (actor.system.roleInfo.activeRole === "") {
      updates["system.roleInfo.activeRole"] = doc.name;
    }
    if (
      !actor.itemTypes.role.some(
        (r) => r.id === actor.system.roleInfo.activeNetRole,
      )
    ) {
      updates["system.roleInfo.activeNetRole"] = doc.id;
    }
    if (Object.keys(updates).length > 0) {
      await actor.update(updates);
    }
  });
};

export default UpdateRoleFromItem;
