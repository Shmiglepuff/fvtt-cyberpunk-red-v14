import HudInterface from "../../hud/interface.js";

const AddDvTokenHud = () => {
  /**
   * Add DV table selector icon to TokenHUD using native DOM (idempotent).
   */
  Hooks.on("renderTokenHUD", async (hud, html, token) => {
    const root = html instanceof HTMLElement ? html : html?.[0];
    const leftCol = root?.querySelector("div.left");
    if (!leftCol || leftCol.querySelector(".dv-table-selector")) return;

    const dvHudTemplate = `systems/${game.system.id}/templates/hud/dv.hbs`;
    const cprDvTable =
      token?.flags?.[game.system.id]?.cprDvTable?.name ?? "";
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

    button.addEventListener("click", () => {
      HudInterface.SetDvTable(token, hud.object);
      hud.clear();
    });
    leftCol.appendChild(button);
  });
};

export default AddDvTokenHud;
