import HudInterface from "../../hud/interface.js";
import LOGGER from "../../utils/cpr-logger.js";

const AddDvTokenHud = () => {
  /**
   * Add DV table selector icon to TokenHUD using native DOM (idempotent, Foundry v14 ApplicationV2).
   */
  Hooks.on("renderTokenHUD", async (hud, html, token) => {
    const root = html instanceof HTMLElement ? html : html?.[0];
    const leftCol = root?.querySelector("div.left");
    if (!leftCol || leftCol.querySelector(".dv-table-selector")) return;

    const dvHudTemplate = `systems/${game.system.id}/templates/hud/dv.hbs`;
    const cprDvTable =
      hud.document?.getFlag(game.system.id, "cprDvTable")?.name ??
      token?.flags?.[game.system.id]?.cprDvTable?.name ??
      "";
    const dvDisplay = await foundry.applications.handlebars.renderTemplate(
      dvHudTemplate,
      { cprDvTable },
    );

    // Guard against duplicate insertion if TokenHUD re-rendered while awaiting.
    if (!leftCol.isConnected || leftCol.querySelector(".dv-table-selector")) {
      return;
    }

    const wrapper = document.createElement("template");
    wrapper.innerHTML = dvDisplay.trim();
    const button = wrapper.content.firstElementChild;
    if (!button) return;

    const tokenObj = hud.object;
    const tokenDoc = hud.document ?? token;
    button.addEventListener("click", () => {
      Promise.resolve(HudInterface.SetDvTable(tokenDoc, tokenObj)).catch(
        (err) => LOGGER.error(err),
      );
      if (typeof hud.close === "function") hud.close();
      else if (typeof hud.clear === "function") hud.clear();
    });
    leftCol.appendChild(button);
  });
};

export default AddDvTokenHud;
