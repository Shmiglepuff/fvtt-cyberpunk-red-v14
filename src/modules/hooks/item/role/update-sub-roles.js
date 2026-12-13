import Rules from "../../../utils/cpr-rules.js";

const UpdateSubRoles = () => {
  /**
   * Warn the editing user when a Role Item's sub-ability ranks exceed the Role rank.
   */
  Hooks.on("updateItem", (doc, updateData, _options, userId) => {
    if (userId && game.user?.id && userId !== game.user.id) return;
    if (
      doc.type !== "role" ||
      (updateData?.system?.abilities === undefined &&
        updateData?.system?.rank === undefined)
    ) {
      return;
    }

    const roleRank = doc.system.rank;
    let subRolesValue = 0;
    for (const a of doc.system.abilities) {
      if (a.multiplier !== "--") {
        subRolesValue += a.rank * a.multiplier;
      }
    }
    if (subRolesValue > roleRank) {
      Rules.lawyer(false, "CPR.messages.invalidRoleData");
    }
  });
};

export default UpdateSubRoles;
