const CloseUnlinkedSheetOnDelete = () => {
  /**
   * Close any open ApplicationV2 actor sheet belonging to a deleted unlinked token
   * so orphaned synthetic-actor sheets don't throw errors.
   */
  Hooks.on("deleteToken", (tokenDocument) => {
    if (tokenDocument.isLinked) return;
    const sheet = tokenDocument.actor?.sheet;
    if (sheet?.rendered) {
      sheet.close();
    }
  });
};

export default CloseUnlinkedSheetOnDelete;
