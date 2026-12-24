import { bindDvPreview, dvTableLabel } from "./dv-display.js";
import { cprFormPrompt } from "../dialog/cpr-dialog.js";
import SystemUtils from "../utils/cpr-systemUtils.js";

/**
 * HUD helper for selecting the active ranged-attack DV table on a token.
 */
export default class HudInterface {
  /**
   * Prompt the user to select a DV table and persist it on the token.
   *
   * @param {object} tokenData - Token render context / document data
   * @param {Token|TokenDocument|null} [tokenRef=null] - Direct token reference from TokenHUD
   */
  static async SetDvTable(tokenData, tokenRef = null) {
    const dvTables = (await SystemUtils.GetDvTables()).filter(
      (table) => table.name !== "DV Generic",
    );

    const currentDvName =
      tokenData?.flags?.[game.system.id]?.cprDvTable?.name ??
      dvTables[0]?.name ??
      "";

    const formData = await cprFormPrompt({
      data: {
        dvTables: dvTables.map(({ name }) => ({
          name,
          label: dvTableLabel(name),
        })),
        dvTable: currentDvName,
      },
      title: SystemUtils.Localize("CPR.dialog.dv.hudPromptTitle"),
      width: 440,
      render: (_event, dialog) => bindDvPreview(dialog, dvTables),
      template: `systems/${game.system.id}/templates/dialog/hud/cpr-dv-prompt.hbs`,
    });
    if (!formData) return;

    const chosenTable = formData.dvTable ?? "";
    const token =
      tokenRef ??
      canvas.tokens?.get(tokenData?._id) ??
      canvas.tokens?.controlled?.find((x) => x.id === tokenData?._id);
    if (!token) return;

    await SystemUtils.SetDvTable(token, chosenTable);
    if (token.actor?.sheet?.rendered) {
      token.actor.sheet.render();
    }
  }
}
