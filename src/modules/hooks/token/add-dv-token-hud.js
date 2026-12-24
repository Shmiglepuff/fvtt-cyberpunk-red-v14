import { dvTableLabel } from "../../hud/dv-display.js";
import HudInterface from "../../hud/interface.js";
import LOGGER from "../../utils/cpr-logger.js";

// Keep the two tool columns readable as the scene zooms. The centre
// resource fields still follow the bounds of the underlying token.
function scaleTokenControls(root, scale) {
  if (!root || !(scale > 0)) return;
  const factor = String(Math.min(3, Math.max(0.5, 1 / scale)));
  if (root.style.getPropertyValue("--cpr-tool-scale") !== factor) {
    root.style.setProperty("--cpr-tool-scale", factor);
  }
}

const AddDvTokenHud = () => {
  Hooks.on("canvasPan", (board, position) => {
    const hud = board.tokens?.hud;
    if (hud?.rendered) scaleTokenControls(hud.element, position?.scale);
  });

  /**
   * Add DV table selector icon to TokenHUD using native DOM (idempotent, Foundry v14 ApplicationV2).
   */
  Hooks.on("renderTokenHUD", async (hud, html, token) => {
    const root = html instanceof HTMLElement ? html : html?.[0];
    scaleTokenControls(root, canvas.stage?.scale.x);
    const leftCol = root?.querySelector("div.left");
    if (!leftCol || leftCol.querySelector(".dv-table-selector")) return;

    const dvHudTemplate = `systems/${game.system.id}/templates/hud/dv.hbs`;
    const cprDvTable =
      hud.document?.getFlag(game.system.id, "cprDvTable")?.name ??
      token?.flags?.[game.system.id]?.cprDvTable?.name ??
      "";
    const dvDisplay = await foundry.applications.handlebars.renderTemplate(
      dvHudTemplate,
      { cprDvTable: dvTableLabel(cprDvTable) },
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
